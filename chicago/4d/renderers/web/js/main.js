import { soundLevelsFrom } from './settings-app.js';
import { MUTE_KEYS, flipSound, isMuted } from './sound-keys.js';
/**
 * main.js — boot, loop, and the test harness handle.
 *
 *   ?year=1835     which scene (default 1835)
 *   ?anchor=fort   start at a named camera anchor from the scene file
 *   ?jaunt=<id>    begin one of the scene's jaunts once the town is ready
 *   ?structure=<id>&version=<label>
 *                  swap ONE structure for a committed alternate build of it
 *                  (T-1727; structure-versions.js). version=default names the
 *                  canonical record; an unknown id or label loads the default and
 *                  the HUD says so.
 *   ?data= ?assets=  override where the dataset lives
 *   ?debug=1       print budgets to the console after boot
 *
 * `window.__chicago4d` is the harness handle. `tools/smoke_renderer.mjs` drives
 * the real page through it: it is a view onto the running scene, not a parallel
 * code path, so a test that passes means the thing a visitor loads works.
 */

import * as THREE from 'three';

/** The horizontal field of view the walk holds (Hor+ — the vertical follows the
 *  aspect, see resize()). Named because the framing rule reads it too. */
const H_FOV_DEG = 76;
const DEG = Math.PI / 180;
// T-4579: how far the 1835 visitor first moves before the town's rooms are read (the first-visit budget)
const INTERIORS_WAKE_M = 2;
/** T-4141: how far (m) past a train's body people keep when it goes by (trains-1871.js trainAt). */
const TRAIN_KEEP_OFF_M = 0.6;
/** T-4141: no day's place or job stands within this (m) of a running track's centre line: half a car's
 *  width (1.45 m), TRAIN_KEEP_OFF_M and a body's half width, and a little. */
const RAIL_CLEAR_M = 2.6;
/** T-4141: how far (m) a place in a railway's clearance is looked about for a clear one. */
const RAIL_SHIFT_M = 8;
/** T-4132: job and texture-transcoder threads on a memory-saving device (main.js `lowMem`). */
const LOW_MEMORY_WORKERS = 2;
/** T-4009: how long such a device keeps a worker with nothing to do (jobs/pool.js, ktx2.js, entry-job.mjs). */
const WORKER_REST_MS = 12000;
/** T-3816: free roam through the Great Fire starts here, five minutes before the barn is drawn
 *  catching (fire-clock.js BARN_CATCH, 8:55), so the clock's words and the flames agree. */
const FIRE_ROAM_FROM = '1871-10-08T20:50';
/** T-3893: where After the fire opens when its data has not loaded yet (after-fire.js AFTER_START). */
const AFTER_ROAM_START = '1871-10-11T10:00';
/** The fire roam's clock ends here (fire-clock.js CLOCK_TO); a later fire time is After the fire's. */
const FIRE_ROAM_TO = '1871-10-10T04:00';
/** T-4123: the years with treks (data/treks/<year>.json); the module loads only in these. */
const TREK_YEARS = new Set(['1812', '1835', '1871', '1893', '1893_downtown', '1904', '1933']);

import { createBoot, createCheckpoint, yieldToPaint, stageLayer, sceneWindow } from './boot-phases.js';
import { createForecast, createNetMeter, expectedBytes } from './boot-forecast.js';
import { createGateFrame } from './gate-frame.js';
import { createArrival } from './arrival.js';
import { mountGateRail, mountTips, captureFold } from './gate-device.js';
import { mountTracker } from './tracker.js';
import { civilYearFromSceneId } from './scene-presentation.js';
import { createJourney } from './journey.js';
import { fieldLog, count as countField } from './field-log.js'; // T-2660
import { normalMoment, parseMoment, momentLink, momentFits, nearestOpen, stampMoment, landMoment } from './moment.js';
import { huntSet, huntSpotSafe, huntDay, huntRounds } from './photo-hunt.js';
import './strings/moment.js';
// T-3672: a teacher's route, read from its link once and opened after the landing.
import { parseRouteLink, routeSession, routeCatalog, activeRoute, ROUTE_YEARS } from './teacher-route.js';
import './strings/route.js';
import { wireFieldLogView } from './field-log-view.js';
import { recall as recallHome } from './recall.js';
import { createGestureGate } from './gesture-gate.js';
import { signInGate, showAccount } from './sign-in.js';
import { showSavedData } from './student-data.js';
import { cloudSaveFor, startCloudSave, cloudSaveLine } from './cloud-save.js';
import { startClasses, classSession } from './classes-view.js';
import { createTogether } from './class-together-view.js';
import { fieldNotebook } from './field-notebook.js';
import { SIGN_IN } from './sign-in-config.js';
import { syncReading, setLevelsSource, loadSceneLevels, readingTabs, forgetAge } from './reading-level.js';
import { loadScene, startSceneReads, resolveBases, allowsWalkCamera, hasInspectionLod, detailAssetUrl,
  createLatestDetailSwitch, disposeLoadedAsset, bootPoolFromSearch } from './scene-loader.js';
import { readVersionRequest } from './structure-versions.js';
import { createWorld } from './world.js';
import { createTerrain, enuToWorld, fetchPrebuiltBase, fetchPrebuiltGround, groundTiling, hazeReachM } from './terrain.js';
import { createBuildings } from './buildings.js';
import { fastCull, installFastCull } from './batch-cull-index.js';
import { setSpatialBatchPrepare } from './spatial-batch.js';
import { readGlassRequest, glassForDetail } from './glass.js';
import { createConfidenceView } from './confidence.js';
import { createRoughSurfaceLighting } from './rough-surface-lighting.js';
import { renderBudget, yearDetailLevels } from './render-budget.js';
import { toggleByGrade, restoreLooks, applyPreset } from './confidence-presets.js';
import { createConfidenceLegend } from './confidence-legend.js';
import { createIntent, createBackendSwitch } from './controls/intent.js';
import { createPointerLockBackend, isTyping } from './controls/pointerlock.js';
import { createDesktopKeyCapture, createWalkRelease, ownsKeyboard } from './controls/keyboard.js';
import { createTouchBackend, prefersTouch } from './controls/touch.js';
import { createGamepadBackend } from './controls/gamepad.js';
import { controller } from './controls/controller-profile.js';
import { mountControllerSetup, mountControllerHud } from './controls/controller-ui.js';
import { createNearbyMenu, nearbyBoarding, NEARBY_CLOSES, nearbyRide, nearbyEntrance, renderNearby, rowsSignature, splitTitle } from './nearby-menu.js';
import { iconSvg } from './menu-icons.js';
import { formatDistance } from './units.js';
import { viewportSize } from './viewport.js';
import { isStandaloneHeadset, vrScale } from './controls/xr-detect.js'; // T-3627: the session half loads where a headset is offered
import { createWindowMode, windowAt, toLocal as toLocalLL } from './controls/window.js';
import { bindFairArrival, isFairScene } from './fair-arrival.js';
import { is1893, isDistrict1893, isCity1893, districtName1893 } from './districts-1893.js';
import { createWalker, footprintsFrom, footprintToWorld, decksFrom, WALK, HEADROOM_MARGIN_M } from './walker.js';
import { profiledGroundHeight, figureGroundHeight } from './deck-surface.js';
import { passageGroundFrom } from './passage-ground.js';
import { createFlora } from './flora.js';
import { createPlantVisitors } from './plant-visitors.js';
import { createTrees } from './trees.js';
import { grownGroupName, liveCrowns, crownsEpoch } from './tree-instances.js'; // crowns: T-4165 (A4)
import { createPopup } from './popup.js';
import { loadReaderText, readerCopy } from './reader-text.js';
import { localCatalog, localJaunt } from './jaunt-language.js';
import { showHumanRoleCard, closeWalkUpRoleCard } from './human-role-card.js';
import { createWelcome } from './welcome.js';
import { roamStarts, startChoice } from './roam-starts.js';
import { startRow, addStartPick, splitPlaceLine } from './roam-start-pick.js';
import { createYearPack } from './year-pack.js';
import { createDestinations } from './destinations.js';
import { createHud } from './hud.js';
import { createNavigation } from './navigation.js';
import { createStreets, fetchPrebuiltStreets } from './streets.js';
import { createEnclosures } from './enclosures.js';
import { loadOrdinanceLimits } from './ordinances.js';
import { loadAgencies } from './agencies.js';
import { createFencedGround, fetchPrebuiltYards } from './yards.js';
import { createSignage } from './signage.js';
import { createYardGoods } from './yard.js';
import { createParkedTransport } from './parked-transport.js';
import { createStandingHorses } from './standing-horses.js';
import { keptGround } from './kept-ground.js';
import { createFrontage, fetchPrebuiltFrontage, pageBuild } from './frontage.js';
import { setPickRenderer, setPickLog, pickResources } from './gpu-pick.js';
import { createResidentWalk } from './resident-estimate.js';
import { createFarMerge } from './far-merge.js';
import { releaseAfterUpload, uploadLayerNow, uploadLayerSliced, uploadSceneSliced, uploadReleaseState, releaseSources, releaseSourceRow,
  closeUploadedImages, freeUploadedPictures, waitForGpu, touchArrivalUploads, RELEASE_KEEP, setReadBackContext, pinReadBacks, readBackAfterUpload } from './upload-release.js';
import { useFirstVertex } from './provoking-vertex.js';
import { compactStreams } from './compact-streams.js';
import { createTextureResidency, hasReleasedTextureLevels, hasRequiredSourceTextures } from './texture-residency.js';
import { createCrashGuard, markVisitTransfer, releaseOnDeparture, retireSceneBuffers } from './crash-guard.js';
import { countDriverDraws } from './driver-draws.js';
import { prepareRenderer } from './renderer-start.js';
import { releaseShadersOnDelete } from './shader-release.js';
import { createBlackbox, wasCut, summary as blackboxSummary, report as blackboxReport, SAMPLE_MS as BLACKBOX_SAMPLE_MS } from './blackbox.js';
import { createBugReports, mountBugKey, frameJpeg } from './bug-report.js';
import { mountRing } from './instrument-ring.js';
import { createWharves } from './wharves.js';
import { createWorkingBank } from './working-bank.js';
import { createBoats } from './boats.js';
import { createVessels } from './vessels.js';
import { hasLandingDeck, insideDeck } from './deck-surface.js';
import { mountHumans, useFightMotions, setHumanPixelScale, setHumanPeopleBudget, humanPeopleBudget } from './humans.js';
import { photoFaceTextureStats } from './human-skin.js';
import { loadSkinPores } from './skin-light.js';
import { setPhotoFaceCapacity, watchPhotoContext } from './photo-face-pages.js';
import { createCrowd, MID } from './crowd.js';
import { createFireCrowd, alongChain } from './fire-crowd.js';
import { createFireRefuges, clearOfRefugeWalls } from './fire-refuges.js';
import { createTownCrowd, porchPosts, furniturePosts, POST_R } from './town-crowd-1871.js';
import { createStreetDoors } from './street-doors-1871.js';
import { createDepotCrowd } from './depot-crowd-1871.js';
import { createBallCrowd, tierDecks as ballTierDecks } from './ball-crowd-1871.js';
import { createHumanDuties } from './human-duties.js';
import { createWalkViews } from './walk-views.js';
import { createHumanDays, createDayRouter, clearWayOf, standOutOf, JAUNT_LOCALS } from './human-days.js';
import { createGroupTalk } from './group-talk.js';
import * as groupPace from './group-pace.js';
import { streetKnots } from './street-knots.js';
import * as humanTasks from './human-tasks.js';
import { createJauntHosts } from './jaunt-hosts.js';
import { createLipTimings } from './human-lip-timings.js';
import { createTourApproach } from './tour-approach.js'; // T-4293: the tour's route and speaker, for the people's build queue
import { standOk, pickStand } from './jaunt-start.js'; // the teen playtest: a jaunt stop faces what it names
import { createHumanSpacing, BODY_R_M } from './human-spacing.js';
import { createTeamBodies } from './team-bodies.js';
import { suitWords, bodyOf } from './human-menswear.js'; // T-3553: a man's card names his suit
import { createHouseBarriers, BARRIER_STAND_M } from './house-barriers.js';
import { createInteractions, createInteractKey, actionStyle, isDoorAction } from './interact.js';
import { createUseOutline, personOutlined, createDoorGlow, glowDoors } from './use-outline.js';
import { createFrameFaults } from './frame-faults.js'; // T-4052
import { createMetFoundWatch, scenePlaceIndex, sceneTitle, metFound, placeTitle } from './met-found.js';
import { logbook } from './logbook.js'; // T-4118: the Log book (local only)
import { pack as packItems, offersAt as packOffers, itemWords as packWords } from './pack-items.js'; // T-4118: the Pack
import { setDriveWall } from './drive-view.js'; // T-4170: a ride's view from behind kept out of walls
import { createFollow } from './follow.js';
import { createPeopleLook } from './people-look.js';
import { nearestFigure, personWins } from './figure-pick.js';
import { createPersonAttention } from './person-attention.js';
import { createEncounterCamera } from './encounter-camera.js';
import { createNameCards, cardTheme, gradeOf, nameCardGrades } from './name-cards.js';
import { supportsTownTransport } from './transport-scenes.js';
import { createWells } from './wells.js';
import { createTimeStream } from './time-stream.js';
import { createTimePortal } from './time-portal.js';
import { createTransitMusic, transitLevel, launchCarries } from './transit-music.js';
import { createTelemetry } from './arrival-telemetry.js';
import { paintArrivalDevice } from './arrival-device.js';
import { setDraftHorseTextureCap } from './draft-horse-assets.js';
import { setCanvasRelease, canvasReleaseState } from './canvas-release.js'; // T-4036
import { t, applyStrings, LANG } from './strings/index.js';
import './strings/arrival.js';
import './strings/navigator.js'; // T-3571: the mute keys' titles
import './strings/frame-faults.js'; // T-4052
import { createFlags } from './flags.js';
import { createWeatherView, isWeatherSetting } from './weather-view.js';
import { applyCloudExpert, CLOUD_SETTING_KEYS } from './cloud-settings.js';
import { createFortGates, gatesOnRoute } from './fort-gates.js';
import { createHouseDoors, registerDoorPlans, doorAsPassage as houseDoorAsPassage } from './house-doors.js';
import { floorDecks, stairSurface } from './house-floors.js';
import { createHouseErrands } from './house-errands.js';
import { blockLoop, footprintCentre, walkDoing, BLOCK_WAYS } from './block-walk.js';
import { createNightLights } from './night-lights.js';
import { createFigureLight } from './figure-light.js';
import { createFigureContact, setContactSink, contactFade } from './figure-contact.js';
import { initKTX2, ktx2State, loadCompressed, countSheet, retireTextureWorkers } from './ktx2.js';
import { jobsState, limitJobWorkers, restJobWorkers, retireJobWorkers } from './jobs/pool.js';
import { roomAdvice, readBitness } from './browser-room.js';
import { createGardens } from './gardens.js';
import { TIME_NAMES, isTimeValue, minutesOf } from './time-of-day.js';
import { isWallVineMaterial as isWallVine } from './leaf-light.js';
import { viewingDay } from './tree-phenology.js';
import { FAIR_1893, fairDayFrom, setFairDay, fairDay, dayNotes, FAIR_PRESETS, stepFairDay, isFairDay } from './fair-calendar-1893.js';
import { SEASONS, SEASON_TREE_MODE, seasonCrown, FOLIAGE, seasonDate, seasonForDate, seasonUniforms, applySeasonLook, patchSeason, patchFoliage, isSeasonPatched }
  from './season.js';
import { layerLoader, isModuleLoadError, inertStreetGrid, inertStreetTrees, inertStreetFurniture, inertBackYards, inertFrontYards, inertRailway, inertContext, inertCrossings } from './inert-layers.js';
import { createViewOcclusion } from './view-occlusion.js';
import { mountExclusions } from './exclusions.js';
import { mountPopulation } from './population.js';
import { mountOrderBook } from './orderbook.js';
import { mountFauna } from './fauna.js';
import { mountPlants } from './plants.js';
import { mountResidents } from './residents.js';
import { mountGround } from './ground.js';
import { mountCityCensus } from './census.js';
import { mountLiberties } from './liberties.js';
import { createRouter, WINDOW_CELLS } from './route.js';
const ROUTE_CELLS_LOW_MEMORY = 4e6;
import { createTravel, PACES } from './travel.js';
import { createSkyline } from './flight-clearance.js'; // T-3734
import { mountPeople } from './people.js';
import { openPictureViewer } from './pictures.js';
import { directoryBusinesses, directoryRecord } from './directory-businesses-1871.js';
import { firmCrosswalk, mountBusinesses } from './businesses.js';
import { createEvidenceHub } from './evidence.js';
import { parseNavLink, createNavHistory } from './nav-link.js';
import { createNavigator, PHONE_MAX_PX, FRONT_M as NAV_FRONT_M } from './navigator.js';
import { createTownReader } from './town-reader.js'; // T-4165 (A3)
import { displayName } from './display-name.js';
import { paintAbout } from './about.js';
import { createResearcherMode } from './researcher.js';
import { createTour, theName, tourTurnSeconds } from './tour.js';
import { createTourOverlay } from './tour-overlay.js';
import { markTerms } from './term-tips.js';
import { createRoamTip } from './roam-tip.js';
import { createTourOffer, createHints, takeJumped, HINT_MS } from './tour-offer.js';
import { createLicense } from './license.js';
import { isReconstructed } from './place-kinds.js';
import { plateFor as jauntPlate } from './pictures.js';
import { jauntModeFor, jauntChoice, styleWords } from './getting-there.js';
import { createGuide, mountGuideChip } from './guide-me.js'; // T-4031: Guide me
import { appsForScene } from './apps/index.js';
import { install as installDrawerHost, goToPick } from './apps/drawer-host.js';
import { createTarget } from './target.js';
import { createTargetTag, tagName } from './target-tag.js';
import { createShowMe, plan as planShowMe, crosses as crossesShowMe } from './show-me.js';
import { spotTarget } from './photos-tab.js';
import { createWhere, screenDate, spokenDay, facingWords } from './where.js';
import * as timeNavMod from './time-nav.js';
import { isoOf as fireMapIsoOf, minutesOf as fireMapMinutesOf } from './fire-map.js';
import { loadModernStreets } from './modern-streets.js';
import { resolveSharpness } from './sharpness.js';
import { createFrameGovernor, GOVERNOR } from './frame-governor.js';
import { createDetailStager, poseEveryAt } from './detail-stager.js';
import { keepSkinsCurrent } from './skins-current.js';
import { createSharpen, sharpenWanted } from './sharpen.js';
import { farHouses } from './far-houses-1893.js';
import { streetLightingFor, lightContext, indirectMask } from './prairie-light.js';
import { resolveStreetRealism } from './street-realism.js';
import { createUltra, ultraEligible, resolveUltra, ultraWanted, ULTRA } from './ultra.js';
import { isWeakDesktop, resolveAntialias, resolvePacing, describeDrawing, resolveSharpen } from './graphics-settings.js'; // T-3736
import { mountPacingRead } from './pacing-read.js';
import { decide as deviceChoice, profileDevice, arrivalChoice, readCached as cachedDeviceProfile, resolvePeopleBudget } from './device-profile.js';
import { createPlantPassage } from './plant-passage.js';
import { advanceGust, syncGustUniform } from './wind-gust.js';
import { createTodayView } from './today-view.js';
import { createRegistration } from './today-register.js';
import { announce } from './a11y-announce.js'; // T-3671: the screen reader's status line
import { isExtra, extraLabel } from './stand-ins.js';
import { withStory } from './tale-actions.js'; // T-3627: the teller itself (tale-teller.js) loads when first asked
import { reducedMotion, motionQuery } from './motion.js'; // T-3671: the one motion choice
import { installDisposalSafeCompilation, warmBeforeDraw, compileInTurn, createXrayWarmup, compileFirstView, desktopBootPacing, createFigurePrimer, markFrameEnd, clearFrameEnd, deferGpuRead } from './program-warm.js';
import { createFreezeSpinner } from './freeze-spinner.js'; // a ring under the crosshair while a frame runs long
import { createTransitRide, boardUnderAim } from './transit-ride.js'; // T-3978: board the 1871 trains, horse cars and omnibuses
import { createBoardWay, eyeTo, eyeOf } from './board-way.js'; // T-3553: the eye's own way on and off what it rides
// T-3732 (docs/SITE-BUDGET.md § 4s): a layer the scene does not list is never downloaded. Each
// of these factories, handed no data base, returns its empty layer and nothing else, so until
// T-3732 the 1835 first visit fetched 0.16 MB of 1904 code (the street grid, parkway elms, gas
// lamps, yards, railway and context city) and the crossings to be told "nothing here". Each name
// below is the factory itself where the layer is drawn, imported then, and the same empty layer
// (inert-layers.js, which the factory also builds from) where it is not. The test is the
// factory's own first one; tools/test_inert_layers.mjs holds the two forms equal.
const LAYER_MODULES = Object.freeze({
  street_grid: () => import('./street-grid.js'),
  street_trees: () => import('./street-trees.js'),
  street_furniture: () => import('./street-furniture.js'),
  back_yards: () => import('./back-yards.js'),
  front_yards: () => import('./front-yards.js'),
  railway: () => import('./railway.js'),
  context: () => import('./context.js'),
  crossings: () => import('./crossings.js'),
});
const loadLayer = layerLoader(LAYER_MODULES);
const lazyLayer = (layer, name, given, empty) => (opts = {}) => (given(opts)
  ? loadLayer(layer).then((m) => m[name](opts)).catch((error) => {
    if (!isModuleLoadError(error)) throw error;
    // This identifies the requesting layer, not necessarily the missing file.
    throw Object.assign(new TypeError(error.message, { cause: error }), { layer });
  }) : Promise.resolve(empty(opts)));
const hasBase = (o) => !!o.dataBase;
const createStreetGrid = lazyLayer('street_grid', 'createStreetGrid', hasBase, inertStreetGrid);
const createStreetTrees = lazyLayer('street_trees', 'createStreetTrees', hasBase, inertStreetTrees);
const createStreetFurniture = lazyLayer('street_furniture', 'createStreetFurniture', hasBase, inertStreetFurniture);
const createBackYards = lazyLayer('back_yards', 'createBackYards', (o) => !!(o.dataBase || o.doc), inertBackYards);
const createFrontYards = lazyLayer('front_yards', 'createFrontYards', (o) => !!(o.dataBase || o.back?.lots?.length), inertFrontYards);
const createRailway = lazyLayer('railway', 'createRailway', hasBase, inertRailway);
const createContext = lazyLayer('context', 'createContext', hasBase, inertContext);
const createCrossings = lazyLayer('crossings', 'createCrossings', hasBase, inertCrossings);

const VERSION = '0.1.0';

/**
 * T-0150 — HOW FAR DOWN A STREET THE DERIVED FURNITURE IS DRAWN AT `light`, IN
 * METRES, AND THE MEASUREMENT THAT SET IT.
 *
 * T-0149's first piece. T-0135 walked five named stands instead of one and found
 * the town far over every ceiling at the two AXIAL views — Lake Street east from
 * Canal, and the forks from Wolf Point — because a long open sightline is where
 * the 2026-08-21 chunking cannot help: nothing is behind the camera, so no chunk
 * is culled and every one of them is a draw call the sightline has to pay. The
 * owner raised the ceilings to carry it ("raise it, I think") and opened T-0149
 * to win the floor back by TRIMMING the axial view rather than by carrying it,
 * naming a furniture distance cull as the first thing to try.
 *
 * MEASURED BEFORE IT WAS SET, at the whole stand set and at both release
 * viewports, with `tools/measure_furniture_reach.mjs` — which drives the shipped
 * cull rather than a model of it, holds the clock so the wind is not measured as
 * a change, and reports a residual of the baseline against itself (0 everywhere)
 * so the deltas below are known to be signal. Source tree, `light`:
 *
 *   desktop 1280x800        drawn whole      at 350 m       saved   frame 48^2
 *   Lake at Canal, east   998,073 / 177   745,933 /  70   252,140 / 107   0.01 / 4
 *   the forks             990,772 / 156   782,316 /  71   208,456 /  85   0.00 / 0
 *   Lake and Market       733,530 /  99   682,216 /  77    51,314 /  22   0.00 / 0
 *   the open aerial       617,538 /  83   588,198 /  66    29,340 /  17   0.03 / 6
 *   the Sauganash at 26 m 590,322 /  68   582,882 /  62     7,440 /   6   0.00 / 0
 *
 *   mobile 390x780
 *   Lake at Canal, east   966,541 / 167   717,793 /  65   248,748 / 102   0.00 / 2
 *   the forks             933,656 / 138   743,432 /  63   190,224 /  75   0.00 / 0
 *   Lake and Market       565,060 /  78   555,970 /  70     9,090 /   8   0.00 / 0
 *   the open aerial       511,561 /  65   506,891 /  59     4,670 /   6   0.00 / 3
 *   the Sauganash at 26 m 542,696 /  59   541,424 /  57     1,272 /   2   0.00 / 0
 *
 * So the worst stand at `light` goes from 998,073 triangles and 177 draw calls
 * to 745,933 and 70 — a quarter of the geometry and SIXTY PER CENT OF THE CALLS,
 * for a frame that moves by a worst cell of 4 counts out of 255 where the gates
 * that prove a whole layer is visible need 6 and a mean of 0.30.
 *
 * WHY 350 AND NOT 300, WHICH IS THE FIGURE T-0149 NAMES. Both were measured. At
 * 300 m the worst stand gives another 5,954 triangles and 3 calls — and the OPEN
 * AERIAL, the only stand in the table whose picture changes at all, doubles from
 * mean 0.03 / worst 6 to mean 0.06 / worst 13, and then runs away to 0.18 / 23 at
 * 250 m. That stand is a camera 175 m up, so its slant range reaches the whole
 * town at once and the cull arrives everywhere in the frame together; it is the
 * one view where furniture leaving is something you could see. 350 m is the knee:
 * it keeps 252,140 of the 258,094 triangles and 107 of the 110 calls that 300 m
 * would win, and halves the only cost the instrument can find.
 *
 * WHY NOT 400, WHICH COSTS THE AERIAL NOTHING AT ALL (0.01 / 6). It leaves 28,904
 * triangles and 37 calls on the table at the worst stand for a reading the aerial
 * already matches at 350. The trade was taken toward the tier's own purpose,
 * which is the machine that needs the floor.
 *
 * THE PIXEL ARGUMENT, for the record and not as the bar. This camera is 62
 * degrees over 800 CSS pixels, so a 1.2 m fence pale subtends 739 · 1.2 / d
 * pixels: 2.5 at 350 m, 2.2 at 400 m, 3.0 at 300 m. That is the intuition — a
 * pale at this range is a couple of pixels of a line — but the number above was
 * set from the frame measurement, because "how many pixels tall is a pale" and
 * "does the picture change when the fence goes" are different questions and only
 * the second one is the one being answered.
 */
/*
 * T-1976, 2026-10-02 — 350 m BECOMES 250 m, AND THIS TIME THE AERIAL'S COST IS
 * TAKEN ON PURPOSE. Light had grown back over its own 825,000 across the ~60
 * owner-requested parcels of 2026-09-26..10-02 (944,550 at the forks on desktop,
 * 102 calls at Lake and Market against the 90-call floor), and AGENTS.md says the
 * floor is trimmed, not raised. Read on the published mirror of dev, desktop
 * 1280x800, by driving the shipped cull (`setFurnitureReach`) at one page load
 * with the 48² signature against 350 m, ground at its old 600 m:
 *   reach   the forks        Lake at Canal    Lake and Market   the open aerial
 *   350 m   947,294 /  75    945,213 /  79    818,341 / 102     932,220 / 86
 *   300 m   885,388 /  66        —            802,281 /  92         —
 *   250 m   878,840 /  63    833,657 /  62    754,381 /  80     878,218 / 67
 * with the frame at 250 m reading 0.00 / 0 at the forks and Lake and Market,
 * 0.01 / 4 down Lake Street and 0.05 / 9 from the air. Lake at Canal is the stand
 * that decides it: its whole excess is frontage down the axis, so no other lever
 * here reaches it (300 m leaves it at 847,663 even with the ground trimmed below).
 * The aerial is still the one view where furniture leaving can be seen, and the
 * trade is taken toward the tier's own purpose for the reason 350 was: the
 * machine that needs the floor. 200 m was not tried; T-0150 already read the
 * aerial running away below 250.
 */
const FURNITURE_REACH_LIGHT_M = 250;

/**
 * T-1976 — HOW FAR OUT THE DETAILED GROUND IS DRAWN AT `light`, IN METRES.
 *
 * Every tier drew the 2.5 m-sampled ground tiles out to terrain.js's
 * GROUND_DETAIL_REACH_M (600 m), with the continuous 15 m base carrying it
 * beyond. At `light` that is 222,772 triangles and 16 calls at the forks — the
 * second-largest layer in the frame — so this rung now hands the ground to the
 * base sooner. Nothing is un-built: the base is the same heightfield, already
 * drawn under every tile. Read with `setGroundDetailReach`, published mirror,
 * desktop, light, furniture at 250 m:
 *   reach   the forks   the open aerial (frame vs 600 m + 350 m furniture)
 *   600 m   878,840     878,218   0.05 / 9
 *   240 m   820,079     804,574   0.13 / 9
 *   120 m   805,315     754,282   0.37 / 44
 * 240 m is one tile (`GROUND_TILE_TARGET_M`) and the knee: 120 m moves the aerial
 * by a worst cell of 44 — the 15 m base showing through where the river banks
 * fold — and 240 m leaves every ground stand at a worst cell of 0 or 1. `full`
 * and `balanced` keep 600 m (null = terrain.js's own).
 */
const GROUND_DETAIL_REACH_LIGHT_M = 240;

/**
 * THE MIDDLE RUNG GETS A REACH TOO — T-0241, 2026-08-27, and it is the tier
 * ladder finally being a ladder.
 *
 * `light` has had a reach since T-0150 and `balanced` had NONE, so "turn the
 * quality down and less is drawn" was true of the bottom rung and false of the
 * one above it: `balanced` drew every plank walk, fence, barrel, wharf deck and
 * moored hull in Chicago at any distance, exactly as `full` does. That is what
 * refused Washington Street. With the street laid, `balanced` read 1,259,442 at
 * the axial stand against its 1,210,000 — OVER by 49,442 — while `full` passed
 * with 14,613 clear and `light` with 23,440. One rung, and not the town.
 *
 * The three honest routes past that were named in T-0241 and two of them were
 * already spent: T-0056 measured the enclosure layer and found it ALREADY
 * thinning at `balanced`, and T-0223's cull had landed and been given back as
 * T-0229's ceiling restoration. A sixth re-basing is what T-0223, T-0229 and
 * T-0237 exist to make harder. So: the trim.
 *
 * MEASURED BEFORE IT WAS SET, same instrument as `light` above
 * (`tools/measure_furniture_reach.mjs`, now with `--level` so it can be pointed
 * at a tier other than the floor), published mirror, WITH Washington laid, at
 * T-0135's five stands and both release viewports:
 *
 *   desktop 1280x800        drawn whole      at 800 m        saved   frame 48^2
 *   Lake at Canal, east   1,259,442 / 151  1,190,670 / 146   68,772   0.00 / 0
 *   the forks             1,245,668 / 157  1,195,188 / 152   50,480   0.00 / 0
 *   Lake and Market         969,677 / 157    969,677 / 157        0   0.00 / 0
 *   the open aerial         792,819 / 122    792,387 / 121      432   0.00 / 0
 *   the Sauganash at 26 m   811,265 / 115    810,401 / 113      864   0.00 / 0
 *
 *   mobile 390x780
 *   Lake at Canal, east   1,201,716 / 151  1,133,376 / 147   68,340   0.00 / 0
 *   the forks             1,101,700 / 142  1,062,216 / 136   39,484   0.00 / 0
 *   Lake and Market         784,108 / 143    784,108 / 143        0   0.00 / 0
 *   the open aerial         663,078 / 101    663,078 / 101        0   0.00 / 0
 *   the Sauganash at 26 m   733,227 / 105    733,227 / 105        0   0.00 / 0
 *
 * THE FRAME DOES NOT MOVE. Not "moves a little": the 48² signature reads a worst
 * cell of ZERO against the same frame drawn whole, at every stand, at both
 * viewports, with the clock held — where the residual of the baseline against
 * itself is also 0, so the instrument is known to be reading signal. `light`'s
 * own 350 m could not say that; it moves the open aerial by a worst cell of 6.
 * Say the limit of the claim as plainly as the claim: a 48² signature is a
 * downsample, and at 800 m a 1.2 m fence pale subtends 1.1 CSS pixels of this
 * frame, which is below what it can resolve. What is being asserted is that
 * nothing this instrument can see changes, and the pixel arithmetic says why.
 *
 * WHY 800 AND NOT 700, WHICH SAVES NEARLY TWICE AS MUCH (126,070 at the axial
 * stand). Because a cull is a deletion and the rule here is to cut as little as
 * buys the room. 800 m is the LONGEST reach in the sweep that gets `balanced`
 * inside its ceiling, and it lands the tier on 1,195,188 of 1,210,000 — 1.2 %
 * clear, against `full`'s 1.0 % and `light`'s 3.0 %. The ladder keeps its shape,
 * which is the test this table has been re-taught five times, and 700 m stays on
 * the table for whatever asks for room next rather than being spent here.
 *
 * WHAT THIS IS NOT: a ceiling raise. Nothing in `DETAIL` below moves.
 */
const FURNITURE_REACH_BALANCED_M = 800;

/**
 * Scene detail: how much geometry the visitor asks for.
 *
 * 600 000 triangles used to be a single hard ceiling written into the release
 * gate, and it had quietly become an architectural constraint — the reason a
 * finished parcel of buildings could not be added was a number, not a machine.
 * A ceiling is the wrong instrument for that. It is now a CHOICE with three
 * settings, the gate holds each one to ITS OWN ceiling, and the town can grow
 * into the top of the range while anyone on a slow machine steps down.
 *
 * `densityScale` scales the flora and tree CAPS only — the same species in the
 * same places, fewer of them. It never changes where a plant may stand, which
 * is evidence rather than performance. Buildings, terrain and the river do not
 * scale at all: the reconstruction is not allowed to get less true because a
 * machine is slow, so what gives way is the sward, which is the only layer whose
 * count is a rendering decision rather than a claim.
 *
 * ---------------------------------------------------------------------------
 * T-0115 — WHY THE SWARD ALONE COULD NOT HOLD THE BOTTOM RUNG, AND WHAT ELSE
 * GIVES WAY NOW.
 *
 * The paragraph above is the design as written, and by August 2026 it had
 * stopped being arithmetically possible. Measured on the published mirror at
 * the release gate's own stand (`frame('sauganash_hotel', 26)`), desktop:
 *
 *   full     850,657 of 1,000,000    85 % of its ceiling
 *   balanced 769,279 of   800,000    96 %
 *   light    668,293 of   600,000   111 %  — over, and the reason for T-0115
 *
 * The ladder PROMISES a 40 % step from `full` to `light` — that is what
 * 1,000,000 → 600,000 says. It DELIVERED 21.4 %. It could not deliver more,
 * because the setting had a lever on only 39 % of the frame: flora and trees.
 * The other 61 % — terrain, buildings, streets, fences, yard goods, plank
 * walks, signboards, wharves, boats, and the sun's second pass over all of
 * them — was drawn identically at every level. **A 40 % cut cannot be taken
 * out of 39 % of a scene.** Everything the town grew after the tiers were
 * written was grown outside the tiers' reach, which is exactly how the ceiling
 * eroded: nothing was wrong with any one merge, and the control had no hold on
 * any of them.
 *
 * The ceiling is NOT re-budgeted. What is added is two more things that give
 * way at `light`, chosen by the same test the sward passes — a rendering
 * decision rather than a claim — and both of them are the SUN rather than the
 * town:
 *
 *   `shadowReachM` — how far from the visitor the sun's shadow is cast. At
 *   `light` the box steps back to the ±120 m this project shipped between
 *   R-W3b(a) and R-W5a2, and the map halves with it so the TEXEL is unchanged
 *   (world.js `setShadowRig`). Nothing a visitor stands next to gets softer;
 *   what the step costs is reach — past 120 m the town meets the ground with
 *   nothing under it — and it also quarters the shadow map's memory, which is
 *   the largest single GPU allocation this scene makes and the one a weak
 *   machine feels first.
 *
 *   `furnitureCastsShadow` — whether the DERIVED FURNITURE casts into the
 *   shadow map at all. A fence, a barrel, a plank walk, a dock and a moored
 *   hull are drawn from committed records and their PRESENCE is a claim; the
 *   stripe each one lays on the ground is lighting, and lighting is not a
 *   claim. At `light` they stand exactly where they stand, drawn exactly as
 *   they are drawn, still RECEIVING the shadows of the buildings and the timber
 *   around them — they just stop being drawn a second time for the sun.
 *   Buildings, terrain and the timber keep casting at every level: a town whose
 *   houses and trees met the ground with nothing under them is the defect
 *   R-W3b(a) exists to have fixed, and this does not reopen it. The hanging
 *   signboards keep casting too, and FURNITURE_LAYERS below says why with the
 *   measurement that decided it.
 *
 * Measured together at the same stand: desktop 668,293 → 584,761 of 600,000,
 * 55 → 49 draw calls. Recorded in docs/LIBERTIES.md L156, which is L121's
 * entry for the wood one layer over.
 *
 * ---------------------------------------------------------------------------
 * T-0067 — AND THE THIRD THING THAT GIVES WAY, WHICH IS TIMBER RATHER THAN SUN.
 *
 * T-0115's ledger left two costed findings for whoever took the fence tickets,
 * and this is the second of them: a picket pale is a 10-triangle prism whose two
 * 22 mm edge faces and 22 mm top cap are SIX of those ten — three quarters of
 * the geometry for a fortieth of the silhouette. At `light` a pale is drawn as a
 * zero-thickness double-sided plank instead (`enclosures.js` `pushBox`), which
 * is 4 triangles: same width, same height, same place, same rhythm, and a
 * thickness you could only see by standing on the fence line and looking along
 * it. It passes the same test the sward and the shadow reach pass — a rendering
 * decision rather than a claim — and it is the lever that keeps the fence
 * tickets affordable, because every pale T-0067, T-0068 and T-0069 add now costs
 * 4 triangles at `light` rather than 10.
 *
 * T-0068 extended the same plank to `balanced`, and for the tier's own sake: the
 * middle tier had never taken anything off this layer, so a pale cost the same
 * ten triangles there as at `full` and the town's fences scaled identically at
 * both. With 3.5 km of lot line on the layer that put `balanced` at 794,000 of
 * its 800,000 while `full` sat 150,000 clear of its own — a ceiling doing no
 * work. `balanced` now gives up the 22 mm, worth about 56,000 triangles, and
 * `full` still draws the prism. `enclosures.js` `PLANK_LEVELS` is where that
 * lives, and no triangle ceiling moved to pay for any of it.
 *
 * (T-0115's FIRST finding, chunking the town-wide fence mesh so the frustum can
 * cull it, is not a tier at all — it costs a visitor nothing at any level and is
 * simply how `enclosures.js` builds now.)
 *
 * ---------------------------------------------------------------------------
 * T-0135, 2026-08-22 — THE CEILINGS RE-ARGUED AGAINST THE WORST STAND, AND
 * DELIBERATELY NOT MOVED.
 *
 * Every figure above, and every figure in `BUDGET` below, was read at ONE
 * camera: `frame('sauganash_hotel', 26)`. The release gate now walks a named set
 * of five stands and holds each tier to its ceiling at the worst of them
 * (`tools/smoke_renderer.mjs` `STANDS`, where each stand's reason is written).
 * This is the first reading of that set — source tree, 1280x800, desktop:
 *
 *                              full        balanced      light      light calls
 *   Lake at Canal, east    1,320,377     1,144,787     992,617          177
 *   the forks, Wolf Point  1,318,202     1,137,646     984,612          156
 *   Lake and Market        1,112,086       943,776     729,844           99
 *   the open aerial          971,455       808,920     615,266           83
 *   the Sauganash at 26 m    960,515       815,021     587,798           68
 *   ---------------------------------------------------------------------
 *   ceiling                1,000,000       900,000     600,000       80 (floor)
 *
 * Worst draw calls, `full`: 200 at Lake at Canal against a budget of 140.
 *
 * SO THE TOWN IS 32 % OVER AT `full`, 27 % OVER AT `balanced` AND 65 % OVER AT
 * `light` at the stands a visitor can walk to — and it was over before this
 * ticket, and before any of the four parcels that raised the ceiling on
 * 2026-08-21. Nothing regressed here. What changed is that something finally
 * looked.
 *
 * THE NUMBERS ARE NOT MOVED, and that is a decision rather than an oversight.
 * AGENTS.md's own ruling has two halves and this run can only honour one of
 * them. "Just raise it" is the first half; "`light` is the floor and stays the
 * floor" is the second, and raising `light` to carry 992,617 would put the
 * bottom rung ABOVE the ceiling `full` carries today. That is not a re-budget,
 * it is the ladder ceasing to exist — and the tier a weak machine boots into is
 * the one promise in this table that is made to a person rather than to a
 * number. Raising `full` and `balanced` while `light` sat 65 % over would be
 * worse still: a ceiling moved to fit the camera that flatters it, which is the
 * exact defect T-0135 was opened to end.
 *
 * The ladder itself still works — 25 % from `full` to `light` at Lake at Canal
 * against 39 % at the reference stand — so the honest reading is that the
 * ceilings were authored as REFERENCE-STAND numbers and the scene has outgrown
 * the shape of the question, not merely its answer. The two routes T-0135 names
 * are both open (raise, or trim the axial view to fit), and choosing between
 * them is the owner's: it trades a promise about weak machines against a
 * rendering programme. Recorded here, at the definition site, per the ruling's
 * third half — MEASURE, THEN MOVE. This is the measure. The move is his.
 */
const DETAIL_DECLARED = {
  // RAISED 2026-08-22 TO CARRY THE WORST STAND, ON THE OWNER'S RULING ("raise
  // it, I think"), and this is the entry that says what it cost. T-0135 built
  // the instrument that walks five named stands instead of one and found the
  // town 32% over at `full`, 27% at `balanced` and 65% at `light` — at
  // viewpoints the Go-to menu already offers. Nothing had regressed; the
  // ceilings were authored as reference-stand numbers and only the reference
  // stand was ever measured.
  //
  // WHAT WAS GIVEN UP, SAID PLAINLY: `light` now carries 1,050,000, which is
  // MORE than `full` promised the day before this commit. The bottom rung is
  // heavier than the old top rung, so `light` is no longer a floor a weak
  // machine can be promised — it is merely the cheapest of three expensive
  // tiers. That was the trade the owner took knowingly, and T-0149 exists to
  // win the floor back by trimming the axial view (distance culling or an LOD
  // down a long street) rather than by pretending the number is small.
  //
  // These are worst-stand numbers now, not reference-stand numbers, with about
  // 6% of headroom over the measured worst. The next parcel that breaches them
  // is breaching a bar that means something.
  //
  // T-0150, 2026-08-23 — AND THE FIRST INSTALMENT ON THAT DEBT IS PAID, THOUGH
  // NOT THE CEILINGS THEMSELVES. `furnitureReachM` below distance-culls the
  // derived furniture at `light` only, and the worst stand now reads 745,933
  // triangles and 70 draw calls where it read 998,073 and 177 — so the bottom
  // rung has stopped being the heaviest thing this project ever shipped, and
  // `light` sits 29% under its own ceiling instead of 5%. The NUMBERS in this
  // table are deliberately untouched all the same: re-lowering them is T-0147,
  // and it is a separate ticket precisely so that the trim has to be measured
  // before the ceiling is allowed to follow it down. A ceiling lowered in the
  // same breath as the trim that justified it is a ceiling nobody checked.
  // ── THE 2026-08-27 RAISE IS TAKEN BACK OUT, T-0229 ─────────────────────────
  //
  // For one day these two numbers read 1,425,000 and 1,260,000. They were
  // raised on the owner's decision to clear a breach that was real and whose
  // cause was measured and was NOT the town's content: `trees.js` submitted
  // kilometre-wide quadrant meshes whole to a ±240 m shadow box, so the sun
  // drew 180,100 triangles of timber it could not cast — 14.4 % of the worst
  // frame, roughly four times the headroom either ceiling needed (T-0223's
  // layer table). The raise was filed WITH an expiry TICKET rather than as a
  // comment promising to be temporary, and this is that ticket closing.
  //
  // T-0223 landed the cull: the near timber is chunked on a 120 m lattice and
  // submitted as one batched multi-draw, so the sun's box and the view frustum
  // both cull it per cell. Re-read afterwards on the published mirror with
  // `tools/measure_detail_ceilings.mjs` — the instrument that reproduces the
  // gate's own five-stand sweep to the triangle — at the WORST of T-0135's five
  // stands, on the tree these constants ship in:
  //
  //              desktop 1280x800              mobile 390x780        here
  //   full       1,252,879 (the forks)         1,145,313 (Lake)   1,400,000
  //   balanced   1,084,292 (the forks)         1,020,684 (Lake)   1,210,000
  //   light        703,610 (the forks)           649,296 (Lake)   1,050,000
  //
  // So `full` comes home with 147,121 triangles clear and `balanced` with
  // 125,708 — about 10 % of each ceiling. The raise had bought 12,880 at `full`,
  // and T-0237 measured 91 % of that spent within twelve hours by content
  // landing behind it: a ceiling raised to be temporary was consumed faster
  // than the trim that was meant to retire it could land.
  //
  // THE WORST STAND MOVED WITH THE CULL, from Lake Street at Canal to the forks
  // at Wolf Point, and that is the five-stand sweep earning its place. A
  // one-camera instrument pointed down the axial street reads 1,207,211 at
  // `full` here — 45,668 triangles short of the frame that actually costs the
  // most, and it was the axial street that was the worst stand before the cull.
  //
  // T-0229's escape clause was that if the cull recovered materially less than
  // 180,100 these ceilings had to be re-argued from a fresh measurement rather
  // than quietly kept at the raised numbers. It did not: both tiers land under
  // the ORIGINAL figures at both viewports, so the original figures are what
  // stand here and nothing in this table is provisional any more.
  //
  // FIVE RE-BASINGS OF THESE CEILINGS ARE RECORDED ABOVE THIS LINE AND THIS IS
  // THE FIRST ONE EVER GIVEN BACK. That is the count a sixth raise has to argue
  // against, and it is now a count of five raises and one return.
  // ── SIXTH RE-BASING, 2026-09-03, ON THE OWNER'S EXPLICIT RULING ──────────────
  // The count above was "five raises and one return", and said a sixth "has to
  // argue against" it. This is the argument, and the ruling that authorises it.
  //
  // THE RULING, verbatim: "i answered raise with stated headroom and a named
  // retirement from before but it may have been lost." It had been: PR #599
  // named T-0441 as the ticket holding the fork, and T-0441 WAS NEVER FILED —
  // a clean id gap between T-0440 and T-0442 — so four PRs sat parked for four
  // days on a question the ledger had never been asked. T-0673 is that receipt.
  // Told the raise would have to touch `light` as well, he ruled again, in as
  // many words: "raise all 3".
  //
  // WHERE IT IS NOT SPENT, and this is the first thing measured rather than the
  // last. `tools/measure_detail_ceilings.mjs --only desktop`, dev, 2026-09-03:
  //
  //   full      1,385,925 of 1,400,000   14,075 clear
  //   balanced  1,211,986 of 1,225,000   13,014 clear
  //   light       769,379 of   785,000   15,621 clear
  //
  // PR #599 (T-0432, four roofs, +2,174) and PR #601 (T-0431) had been parked as
  // breaches against a `balanced` of 1,210,000 — a figure this table left behind
  // on 2026-08-24 — and against a dev with 1,566 of room. They fit today with
  // ~10,840 to spare. THE RAISE IS NOT TAKEN FOR THEM. A ceiling raised to carry
  // a record that already fits is the exact fault the entries above forbid.
  //
  // WHAT IT IS SPENT ON. PR #432 (T-0219, the heightfield south to Madison) is
  // the one parcel that genuinely does not fit. Its tree was re-measured today
  // and reproduces its own PR's figures to the triangle, so the parcel cost is
  // isolated against the dev it was cut from and applied to the dev it would
  // land on:
  //
  //   tier      dev now    + parcel   would read   old ceiling   over by
  //   full     1,385,925    56,016     1,441,941    1,400,000     41,941
  //   balanced 1,211,986    51,208     1,263,194    1,225,000     38,194
  //   light      769,379    39,830       809,209      785,000     24,209
  //
  // WHERE THE NEW NUMBERS COME FROM, so they are a principle and not "enough for
  // me": each tier keeps AT LEAST THE ABSOLUTE HEADROOM IT CARRIES TODAY over
  // the measured worst stand with #432 in, rounded up to the nearest 5,000. The
  // ladder therefore keeps its shape; no tier is given proportionally more room
  // than it has now, and nothing was chosen to fit one record.
  //
  //   full      1,400,000 -> 1,460,000   18,059 clear (1.24 %)
  //   balanced  1,225,000 -> 1,280,000   16,806 clear (1.31 %)
  //   light       785,000 ->   825,000   15,791 clear (1.91 %)
  //
  // `light` IS RAISED, AND THAT BREAKS A STANDING CONSTRAINT THIS TABLE HAS KEPT
  // THROUGH EVERY PREVIOUS RE-BUDGET — "the floor a weak machine boots into is
  // not spent here". It is broken deliberately and only on the owner's second,
  // specific answer after being told that is what it would cost. A weak machine
  // now boots into a tier that draws 809,209 where it drew 769,379. Whoever
  // takes the retirement below should take `light` back FIRST.
  //
  // THE RETIREMENT IS T-0672, and it is written to be one that can actually fall
  // due. T-0229's expiry was blocked behind a flora ticket and would never have
  // come due (T-0231 records exactly that), so T-0672 depends on nothing: it
  // re-measures after #432 lands and lowers each tier back to the measured worst
  // plus the headroom carried here. `tools/measure_research_spend.py --tighten`
  // is the same shape one layer over — reclaiming slack is free and needs no
  // argument, only spending it does.
  //
  // NOT YET VERIFIED ON THE MERGED TREE, and this is the one weakness in the
  // numbers. #432 has been conflicted since 2026-08-28 and its re-derive needs
  // Blender, which the session that took this ruling did not have. The parcel
  // cost above is a measured 2026-08-28 delta applied to today's dev, not a
  // reading of the merged tree. T-0672 re-measures the moment #432 is green, and
  // if the merged tree reads under these numbers they come DOWN to it.
  //
  // -- T-1975, 2026-10-02 -- THE SEVENTH RE-BASING: `full` AND `balanced` ARE
  // SET TO THE TOWN THE OWNER ASKED FOR, AND `light` IS NOT --
  //
  // A CONSCIOUS RE-BUDGET, NOT A WEAKENED ASSERTION, and it is the owner's ask
  // in as many words: T-1215 ("converge the reconstructed town … the budgets
  // re-measured and set"), cut down through T-1969 and T-1974 to this piece.
  // The parcels that filled the frame are the ones he asked for — about sixty
  // merged 2026-09-26..10-02: every house finished by who lives in it, a privy
  // and a stable behind it, the walks and street edge dealt by business, the
  // boarding houses, the yards' goods. AGENTS.md's ruling of 2026-08-21 is the
  // rule ("the scene needing it IS the justification") and its three
  // constraints are the whole of what is done here.
  //
  // MEASURED FIRST. `tools/measure_detail_ceilings.mjs`, published mirror of
  // dev @ 652ca8ea, T-0135's five stands, BOTH release viewports — the reading
  // is committed as docs/measurements/t-1975-detail-ceilings-{desktop,mobile}.json:
  //
  //   tier      desktop 1280x800 worst          mobile 390x780 worst
  //   full      1,705,768 at Lake at Canal       1,556,676 at Lake at Canal
  //   balanced  1,472,889 at Lake at Canal       1,332,135 at Lake at Canal
  //   light       944,550 at the forks             845,385 at Lake at Canal
  //   calls       222 at Lake at Canal, `full`     215 at Lake at Canal, `full`
  //
  // NO ONE PARCEL TO BISECT, which is what T-1154 asked for in its day and
  // cannot be answered now: `full` read 1,383,428 worst on 2026-09-26 (the
  // `measured` line below) and the 322,340 since is spread over the sixty.
  // Each parcel was the owner's; none of them is a regression to take back.
  //
  // WHERE THE NEW NUMBERS COME FROM — the rule of the sixth re-basing and of
  // T-0672, unchanged, so the ladder keeps its shape and nothing is chosen to
  // fit one record: the measured worst stand at either viewport plus the
  // ABSOLUTE headroom T-0672 recorded for the tier, rounded up to 5,000.
  //
  //   full      1,705,768 + 18,059 = 1,723,827  ->  1,460,000 -> 1,725,000
  //   balanced  1,472,889 + 16,806 = 1,489,695  ->  1,280,000 -> 1,490,000
  //
  // NO PRE-EMPTIVE ROOM. The headroom is T-0672's and no more, so the next
  // parcel that reaches it (T-1959's woodpiles read +70,928 at Lake at Canal
  // on PR #272) brings its own number and argues its own raise here.
  //
  // -- T-1959, 2026-10-02 -- THE WOODPILES' OWN NUMBER, AS PROMISED ABOVE --
  //
  // 298 woodpiles, one mesh for the whole town (yard.js says why: the call
  // budget binds, and one mesh costs two calls everywhere), read with
  // `tools/woodpile_shots.mjs --anchor lake_at_canal` as the same pose with
  // the record refused at the network: +70,928 triangles and +2 calls at
  // `full`, and the same at every stand because the frustum keeps the whole
  // mesh. Then the sweep, published mirror of the branch on dev @ 768e0a57,
  // committed as docs/measurements/t-1959-detail-ceilings-desktop.json:
  //
  //   full      1,778,094 at Lake at Canal (1,707,166 without the woodpiles)
  //   balanced  1,545,215 at Lake at Canal (1,474,287 without)
  //   calls     224 at Lake at Canal, `full` -- inside 240, which does not move
  //
  // The same rule, worst stand plus T-0672's absolute headroom, rounded up to
  // 5,000; the desktop is the worst viewport (390x780 read 1,556,676 on dev
  // and a mesh cannot add more than its own 70,928 there):
  //
  //   full      1,778,094 + 18,059 = 1,796,153  ->  1,725,000 -> 1,800,000
  //   balanced  1,545,215 + 16,806 = 1,562,021  ->  1,490,000 -> 1,565,000
  //
  // `light` DOES NOT PAY FOR THEM: it does not draw them (`light.woodpiles`
  // below), and it read 944,714 / 102 calls to the triangle with or without,
  // before T-1976's trim brought it back inside 825,000.
  //
  // `light` DOES NOT MOVE, and it is OVER: 944,550 at the forks on desktop
  // against 825,000, 845,385 on mobile, and 102 calls at Lake and Market against
  // its 90-call floor. "`light` is the floor and stays the floor" — the tier a
  // weak machine boots into is not spent by a re-budget. It is won back by a
  // trim, and that is T-1976, which carries the layer-by-layer reading of the
  // forks. T-0672 still owes the return of the 2026-09-03 raise of this rung.
  //
  // T-1987, 2026-10-02 — THE ROAD'S OWN RAISE, on top of the woodpiles'. The
  // owner's grass growing over the dirt as he walked up to it was the ground
  // rising through road panels that sagged under it; the cure lays those
  // panels on the cells' ridge (streets.js, THE RIDGE DRAPE), and the street
  // layer is drawn whole, so it costs the same at every stand. First read on
  // dev @ 1da76db5 with `tools/measure_detail_ceilings.mjs --against`, desktop
  // 1280x800 (docs/measurements/T-1987-road-ridge-cost.md): +43,634, worst
  // 1,708,512 -> 1,752,146 at Lake at Canal. Read again on the street layer
  // itself after T-1956's terrain rebake and with the shoulders' edge halved
  // rather than laddered: 105,675 -> 154,303 triangles, +48,628, at every stand.
  // On the woodpiles' readings above, by the same rule:
  //
  //   full      1,778,094 + 48,628 = 1,826,722 + 18,059 = 1,844,781 -> 1,845,000
  //   balanced  1,545,215 + 48,628 = 1,593,843 + 16,806 = 1,610,649 -> 1,615,000
  //
  // Mobile reads lower at both tiers, so desktop sets it. `light` is NOT
  // spent: there the road keeps its refined grids (105,579, 96 under before).
  //
  // WHAT IS NOT RE-DERIVED: the timber's per-level thinning ratio (trees.js,
  // L121's refresh, 1 / 0.877 / 0.565) was read off these ceilings on
  // 2026-09-15. Re-reading it against 1,725,000 / 1,490,000 / 825,000 would
  // change the wood a visitor sees at `balanced` and `light`, which is not a
  // budget's job; it stays as stated there.
  //
  // T-0192, 2026-10-03 — THE CROSS STREETS' OWN RAISE. The seven north-south
  // streets (Market to State) take the plank walk the four east-west streets
  // carry, by the same rule: 46 platted faces, +4,764.9 m of walk and +47 board
  // crossings, the record going 47 faces / 3,865.7 m to 93 / 8,630.6 m. It was
  // refused on 2026-08-29 for want of headroom; T-1969/T-1975 re-set the
  // budget, and the owner's queue note of 2026-10-03 asked for the seven to be
  // priced and argued HERE, with `light` the floor. Read with
  // `tools/measure_detail_ceilings.mjs`, published mirrors of dev @ d8b7748d
  // and of this branch, T-0135's five stands, desktop 1280x800, same run:
  //
  //   tier      dev worst                 with the seven            delta there
  //   full      1,857,267 Lake at Canal   2,120,153 Lake at Canal   +262,886
  //   balanced  1,626,744 Lake at Canal   1,801,124 Lake at Canal   +174,380
  //   light       851,431 the forks         856,275 the forks          +4,844
  //   calls       224 at `full`             259 at `full`                 +35
  //
  // dev was ALREADY over `full` and `balanced` (by 12,267 and 11,744) before a
  // board was laid — parcels merged since T-1987 — so the rule below carries
  // that too; it is the rule of T-1975 and T-1987, unchanged: worst stand plus
  // T-0672's recorded headroom, rounded up to 5,000.
  //
  //   full      2,120,153 + 18,059 = 2,138,212 -> 2,140,000
  //   balanced  1,801,124 + 16,806 = 1,817,930 -> 1,820,000
  //   calls     259 + 15 = 274 -> 275 (`BUDGET` below)
  //
  // Mobile reads lower at every tier, so desktop sets it. `light` IS NOT
  // SPENT: it does not draw the cross streets' walks (`light.crossStreetWalks`),
  // which takes Lake and Market from 798,916 back to 738,536 and the open aerial
  // from 838,167 to 822,297 — inside 825,000. What is left at `light` (+4,844 at
  // the forks, +9,204 at the aerial) is not the boards, which are hidden there;
  // the walks still keep the sward and the planting off their own strips at
  // every tier, and that redistribution is the inferred remainder — it was not
  // attributed layer by layer on dev. The forks were over on dev already;
  // that rung is T-1976's to win back by a trim, not this ticket's to spend.
  // T-2015, 2026-10-03: final integration with dev b06a063a includes the
  // T-0192 cross-street walks and T-2014 distant shrubs. Six published stands,
  // desktop 1280x800 and narrow 390x780, two production steps per settled view:
  // full worst 2,456,812 at west prairie; balanced worst 1,860,932 there.
  // Preserve the defended margins, rounding UP to 5,000:
  // full +18,059 -> 2,475,000; balanced +16,806 -> 1,880,000.
  // These price the combined scene; they do not attribute other PRs' geometry
  // to the foliage upgrade. The owner explicitly authorized measured raises.
  // Receipt: docs/RESEARCH/vegetation-quality/integrated-ceilings.json.
  // The ordinary animation-loop smoke remains the release gate.
  // T-2035/T-2037: persistent same-root clumps retain visible plants during
  // motion. Integrated desktop six-stand maxima after zero-area tip removal:
  // full 2,820,988 +18,059 ->2,840,000; balanced 2,127,277 +16,806 ->2,145,000.
  // The owner authorized measured increases at 16:35 CDT, 2026-10-03.
  // Draw-call limits remain unchanged; these costs are not an FPS benchmark.
  //
  // -- T-0672, 2026-10-04 -- THE RETURN: EVERY TIER COMES BACK DOWN --
  //
  // Lowering is free and needs no argument; it can only make the gate stricter.
  // Read with `tools/measure_detail_ceilings.mjs`, published mirror of dev @
  // 7504e4fc (#432 in), six stands, both release viewports; the reading is
  // committed as docs/measurements/t-0672-detail-ceilings.json:
  //
  //   tier      desktop 1280x800 worst       390x780 worst
  //   full      2,665,994 west prairie       2,433,217 west prairie
  //   balanced  2,072,747 Lake at Canal      1,913,781 Lake at Canal
  //   light       988,055 west prairie         893,194 west prairie
  //
  // Desktop sets all three. T-0672's rule, unchanged: worst stand plus the
  // absolute headroom it recorded, rounded up to 5,000.
  //
  //   full      2,665,994 + 18,059 = 2,684,053  ->  2,840,000 -> 2,685,000
  //   balanced  2,072,747 + 16,806 = 2,089,553  ->  2,145,000 -> 2,090,000
  //   light       988,055 + 15,791 = 1,003,846  ->  1,040,000 -> 1,005,000
  //
  // `light` does NOT return to 785,000. The owner authorized its raises past
  // that figure twice on 2026-10-03 (T-2015, T-2035/T-2037, above), after
  // T-0672 was written, so the later ruling stands and this takes back only
  // the slack the town no longer uses. Nothing in the renderer moves. The
  // draw-call caps are unchanged (worst 275 at `full`, 81 at `light`).
  // PR #498 integration, 2026-10-07: conscious re-budget under AGENTS.md's
  // 2026-08-21 owner ruling. The 2026-10-04 ceilings above described dev
  // 7504e4fc, before the subsequent requested parcels. Current dev dbc788b2
  // itself fails all three triangle gates and the call gate on mobile; Wells
  // f899a73d adds the requested thirteen houses, not a reason to shrink them.
  // First retain Light's floor by batching ORIGINAL ground triangles and
  // applying its unchanged 240 m reach to small pieces. Then measure all six
  // published stands at both release viewports, through production setDetail
  // and two production steps plus GPU finish (Chrome headless shell 151).
  // docs/measurements/pr498-ground-batching.json retains the instrument,
  // pre-budget source hashes, full readings and its stored-Light boot choice.
  // No consumer FPS claim; the complete normal-loop smoke remains the gate.
  //
  // full:     3,139,013 (desktop West prairie) + 18,059 = 3,157,072 -> 3,160,000
  // balanced: 2,270,978 (desktop West prairie) + 16,806 = 2,287,784 -> 2,290,000
  // These are T-0672's original absolute margins, rounded up to 5,000; no
  // room is priced for a future parcel. Light remains 1,005,000 and 90 calls.
  //
  // T-2338, 2026-10-11: a conscious re-budget under the same 2026-08-21 ruling,
  // NOT a weakened assertion. Four owner-requested parcels since the last
  // passing tree (d3aa85ea5) put desktop parts 3-6 red: T-2278's openings kit
  // (windows, doors and trim on every 1835 building, +134,752 GLB triangles
  // town-wide, +104,996 of it trim) and T-2281/T-2282/T-2287's chained and
  // lettered signs. At West prairie, `light`, each group hidden in turn:
  // structures 419,859 -> 534,635, signage 5,952 -> 39,408, the sun's pass
  // 44,090 -> 65,362. Published mirror of dev 0a2491b51, six stands, both
  // release viewports, `--stepped`; docs/measurements/t-2338-detail-ceilings.json:
  //
  //   tier      desktop 1280x800 worst       390x780 worst
  //   full      3,379,890 West prairie       2,917,682 West prairie
  //   balanced  2,515,971 West prairie       2,217,707 West prairie
  //   light     1,173,622 West prairie         997,804 West prairie
  //
  // full:     3,379,890 + 18,059 = 3,397,949 -> 3,400,000
  // balanced: 2,515,971 + 16,806 = 2,532,777 -> 2,535,000
  // T-0672's absolute margins again, rounded up to 5,000; nothing priced for
  // the next parcel. `light` is NOT moved here: it is the floor, its raises
  // have only ever been the owner's (T-2015, T-2035), and T-2339 puts that
  // question to the owner. Draw calls are unchanged (worst 317, mobile prairie).
  // Period transport integration, 2026-10-19: fresh production-step pricing
  // after upstream T-2807's visible woods/tree integration. The tree parcel
  // changed the scene; separately, the corrected measurement takes two forced
  // production steps before reading renderer.info, rather than relying on two
  // RAF callbacks to have rendered a fresh, fully stepped scene. The difference
  // from earlier unforced CI samples is not attributed wholly to new trees.
  // At measured source379e7d3d, trees.js/tree-model.js match frozen e5e726ba8;
  // main.js differs only by the human role-card import/listener, with no actors.
  // This is the pricing snapshot, before the later a369c613 UI/dev merge.
  // Six stands x three tiers x both release viewports,
  // keep-geometry=1, two production steps and GPU finish: initial 27 rows plus
  // continuation 9 rows, validated as 36 unique measurements. This is split
  // diagnostic pricing, not one completed CI smoke run. Exact readings:
  // docs/measurements/period-transport-fresh-detail-2026-10-19.json.
  // Both full/balanced maxima are desktop West prairie:
  // full:     3,449,919 + 18,059 = 3,467,978 -> 3,470,000 (20,081 clear)
  // balanced: 2,607,952 + 16,806 = 2,624,758 -> 2,625,000 (17,048 clear)
  // Preserve T-0672's absolute margins, rounded up to 5,000. Light remains
  // 1,190,000 (measured 1,154,091). General draw-call cap stays 330; the
  // separate light floor stays 90 (measured 89: only one call clear). Earlier notes
  // and measured strings below are retained as the history of these rungs.
  // T-3605, 2026-11-15: the owner's Gifford street faces (19 roofs round the
  // first Tremont, Lake and Dearborn) read 3,476,313 at desktop West prairie in
  // the content build's desktop part 5 (run 43766993479), 6,313 over. Same
  // ruling, same margin: 3,476,313 + 18,059 = 3,494,372 -> 3,495,000. Balanced,
  // Light and every draw-call limit are unchanged; nothing priced ahead.
  // T-3622, 2026-11-17: the owner's (a) on Manager's 4D Board — raise all three,
  // nothing in the scene changes. T-3612's schooners and T-3605's street faces put
  // desktop West prairie over every rung. The question priced (a) on c8649f3cd;
  // the stand kept climbing, so the same rule is applied to the gate's own reading
  // on the day: the content build's desktop part 5 (run 44005328098, job
  // 133783569052, the same figures on #2125 3b25f122c and #2129 f01e96648) read
  //   full     3,584,847 + 18,059 = 3,602,906 -> 3,605,000
  //   balanced 2,728,359 + 16,806 = 2,745,165 -> 2,750,000
  //   light    1,287,071 + 15,791 = 1,302,862 -> 1,305,000 (the fourth Light raise)
  // The phone stays inside the old floor. Draw-call limits, reaches and shadow tiers
  // are unchanged. That stand's count moves, most likely with the sailing schooners
  // (vessels.js circuits on its own clock): a local measure_detail_ceilings sweep
  // of the same tree read full 3,491,683 / balanced 2,666,382 / light 1,268,729
  // there. It matched CI within 1,700 triangles at the three stands that see no water
  // (Lake at Canal, Lake and Market, the aerial) and differed at the three that do
  // (West prairie, the forks, the Sauganash). CI's reading is the higher one and
  // the one priced. docs/measurements/t-3622-detail-ceilings.md has both.
  // T-3656, 2026-11-18: owner authorized an appropriate budget raise after the
  // published desktop run read 3,607,087 at West prairie (6,813 calls). Apply
  // the standing margin: 3,607,087 + 18,059 = 3,625,146, rounded up to 5,000.
  // This changes only the allowance; scene geometry, other tiers and draw-call
  // limits stay as measured. Vessel motion remains a likely, unproven source
  // of the spread. docs/measurements/t-3656-full-detail-budget.md records it.
  full:     { triangles: 3630000, shadowReachM: 240, furnitureCastsShadow: true,
              furnitureReachM: null, groundDetailReachM: null,
              // T-3146: Full as well as Light runs T-2529's sun-pass test
              // (shadow-casters.js), unchanged: a structure piece is left out of
              // the shadow map only when its whole swept shadow lies outside one
              // plane of the view frustum. On Prairie 38 m east and 30 m south of
              // Glessner looking at it, 4,677,248 -> 4,383,566 against 4,600,000;
              // on 18th 45 m west and 32 m north, 4,601,509 -> 4,594,157 (the sun
              // throws Glessner's shadow toward that camera, so it keeps casting).
              // Every pixel of each held frame reads the same off and on.
              // Receipts: docs/RESEARCH/glessner-close-budget-3146/.
              castersTowardView: true,
              // T-0135's ruling asks every rung to say WHAT IT IS FOR and WHAT
              // MEASUREMENT SET IT, because "a rung that cannot say what it
              // protects is the next version of this ticket". The archaeology
              // above stays — it is how the number got here — and these two
              // lines are the answer a reader needs before any of it.
              protects: 'the machine this project targets: a desktop with a real '
                + 'GPU, running the town at 1280x800 with every layer at full detail',
              measured: '3,630,000 set 2026-11-18 (T-3656, owner authorized): published '
                + 'desktop West prairie read 3,607,087 with 6,813 calls (run '
                + '44372747109, stage 5); +18,059 rounded up to 5,000. '
                + 'docs/measurements/t-3656-full-detail-budget.md. '
                + 'Previously 3,605,000 set 2026-11-17 (T-3622, owner answer a): the content '
                + 'build read 3,584,847 at desktop West prairie with T-3612\u2019s schooners '
                + 'in (run 44005328098, part 5); +18,059 rounded up to 5,000. '
                + 'Previously 3,495,000 set 2026-11-15 (T-3605): the content build read '
                + '3,476,313 at desktop West prairie with the owner-asked Gifford street '
                + 'faces in (run 43766993479, part 5); +18,059 rounded up to 5,000. '
                + 'Previously 3,470,000 set 2026-10-19: fresh production-step split diagnostic '
                + 'pricing after T-2807 tree integration; 36 unique rows, six stands '
                + 'at both viewports and all tiers, 27 initial plus 9 continuation. '
                + 'At measured379e7d3d, tree modules match e5e726ba8; main differs by human '
                + 'role-card import/listener, with no human actors placed. Worst 3,449,919 at '
                + 'desktop West prairie, +18,059 rounded up to 5,000. Measurement '
                + 'freshness correction is separate from the visible tree parcel; '
                + 'the whole increase is not attributed to trees. '
                + 'docs/measurements/period-transport-fresh-detail-2026-10-19.json. '
                + 'Previously 3,400,000 set 2026-10-11 (T-2338): published dev 0a2491b51 after '
                + 'the owner-requested openings kit (T-2278) and chained signs (T-2281), '
                + 'six stands at both viewports: worst 3,379,890 at desktop West prairie; '
                + '+18,059 rounded up to 5,000. docs/measurements/t-2338-detail-ceilings.json. '
                + 'Previously 3,160,000 set 2026-10-07 (PR #498 integration): published Wells '
                + 'f899a73d plus exact ground batching, six stands at both viewports: '
                + 'worst 3,139,013 at desktop West prairie; +18,059 rounded up to '
                + '5,000. docs/measurements/pr498-ground-batching.json. Previously '
                + '2,685,000 set 2026-10-04 (T-0672), the return: dev 7504e4fc, '
                + 'six published stands, worst 2,665,994 and 250 calls at west prairie, '
                + '1280x800 (390x780 read 2,433,217); +18,059 rounded up to 5,000. '
                + 'Previously 2,840,000 set 2026-10-03 (T-2035/T-2037), owner-authorized '
                + 'at 16:35 CDT. Integrated dev a9c98af7, six published desktop '
                + 'stands after zero-area tuft-tip removal: worst 2,820,988 and '
                + '282 calls at west prairie; +18,059 rounded up to 5,000. '
                + 'Same-root vegetation carries remain visible during motion. '
                + 'Previously 2,475,000 set 2026-10-03 (T-2015), including dev b06a063a: '
                + 'six published stands, worst 2,456,812 at west prairie, 1280x800; '
                + 'the defended 18,059 rounded up to 5,000. Before it: '
                + '2,140,000 set 2026-10-03 (T-0192) for the seven cross '
                + "streets' plank walks: worst 2,120,153 at Lake Street at Canal at "
                + '1280x800 with them, +262,886 there on dev @ d8b7748d, plus '
                + "T-0672's 18,059 rounded up to 5,000. Before it: "
                + '1,845,000 set 2026-10-02 (T-1987) for the road laid on the '
                + "cells' ridge, +48,628 at every stand on 1,778,094 (the block above "
                + "`full`), plus T-0672's 18,059 rounded up to 5,000. Before it: "
                + '1,800,000 set 2026-10-02 (T-1959), the woodpiles\u2019 own '
                + 'number by T-1975\u2019s rule: worst 1,778,094 at Lake Street at Canal '
                + 'at 1280x800 with them, 70,928 of it theirs \u2014 21,906 clear, '
                + "T-0672's 18,059 rounded up to 5,000. Before it: "
                + '1,725,000 set 2026-10-02 (T-1975, the seventh re-basing, on '
                + "the owner's T-1215 \u201cthe budgets re-measured and set\u201d), from "
                + '1,460,000. Read on dev @ 652ca8ea, published mirror, T-0135\'s five '
                + 'stands: worst 1,705,768 at Lake Street at Canal at 1280x800 and '
                + '1,556,676 there at 390x780 \u2014 19,232 clear, 1.1 %, which is '
                + "T-0672's recorded 18,059 rounded up to 5,000 and nothing more" },
  // RE-BUDGETED 2026-08-21, 800000 -> 900000, on the owner's ruling that a
  // ceiling is a number this project chose rather than a claim about 1835.
  // Four parcels landed the same day - the street edge, the lot-line fences,
  // the fenced ground and sixty-four wagons - and stacked they read 814,860
  // here where each alone had fitted. The old figure was set before any of
  // them existed and nothing re-measured it as the town filled in. `light`
  // is UNTOUCHED at 600000 and still passes: the tier a weak machine boots
  // into keeps its floor, and this raise is spent only by machines that
  // asked for the middle setting.
  //
  // RE-BUDGETED AGAIN 2026-08-24, 1210000 -> 1225000 (T-0098), and the entry
  // above asked for exactly this to be justified: "the next parcel that
  // breaches them is breaching a bar that means something." It measured what
  // the bar means before moving it, twice, at the release smoke's own worst
  // stand (Lake Street at Canal, east down the axis, desktop 1280x800):
  //
  //   dev alone, this parcel unmounted     1,209,926 of 1,210,000   PASS by 74
  //   dev plus a twelve-stem tree stand    1,213,446 of 1,210,000   FAIL by 3,446
  //
  // SEVENTY-FOUR TRIANGLES. That is a quarter of one tree, on a frame of 1.2
  // million. The bar had not been reached by a parcel that overspent it; it had
  // been reached, full stop, and the next VISIBLE parcel of any size at all was
  // going to fail it whatever it was - which is a fact about the ceiling and not
  // about the parcel that found it. `full` was measured in the same runs with
  // 16,852 (1.2 %) of headroom, so the ladder was not uniformly full: the middle
  // rung alone had been squeezed to nothing.
  //
  // WHERE 1,225,000 COMES FROM, so it is a principle and not "enough for me":
  // it gives `balanced` the same PROPORTIONAL headroom `full` carries today
  // (about 1 %) over the measured worst stand WITH this parcel in. The ladder
  // keeps its shape; nothing was chosen to fit one record.
  //
  // WHAT WAS NOT DONE, and both halves matter. `light` IS UNTOUCHED at 1050000
  // and reads 815,777 - 22 % under its own ceiling. The floor a weak machine
  // boots into is not spent here, which is the standing constraint on every
  // re-budget this table has taken. And this raise does NOT buy room for the
  // parcel after this one: it restores about 1 % and no more, and the trim that
  // would actually win the middle rung back is still T-0149 (the axial view) and
  // T-0147 (the ceilings that follow a trim down). A ceiling raised to carry one
  // record is not a ceiling anybody should spend twice.
  // SUPERSEDED 2026-08-27, and the re-budget above is DEFERRED rather than
  // dismissed: it was careful reasoning that later measurement overtook, twice.
  //
  //   (i)  It rests on `balanced` measuring 1,213,446 at the worst stand. dev
  //        measures 1,252,802 there today, so 1,225,000 no longer clears the
  //        breach it was raised to clear. It also rests on `full` carrying
  //        1.2 % headroom; `full` is now OVER, at 1,412,120 of 1,400,000. Both
  //        halves of the proportional-headroom argument have moved.
  //   (ii) T-0223 measured what actually occupies the frame, which nobody had:
  //        `trees` draws 360,926 triangles out of 181,900 it owns -- the whole
  //        layer twice -- because trees.js submits kilometre-wide quadrant
  //        meshes whole to a +/-240 m shadow box. 180,100 triangles, 14.4 % of
  //        the frame, cast nothing any pixel of the shadow map can hold.
  //
  // Re-basing a ceiling with that still in it budgets for work the renderer
  // should not be doing, and it would be the fifth raise. So the number stays
  // at 1,210,000 and the budget question lives entirely in T-0223, which orders
  // the trim first and the ceiling after. The tree stand this parcel adds ships
  // regardless; its own smoke leg is red on dev with or without it.
  // Raised with `full` above on 2026-08-27 and RETURNED WITH IT (T-0229): it
  // read 1,260,000 for a day, on a worst stand of 1,252,802 that measured
  // 1,083,932 once T-0223's cull landed. The reading, both viewports, is in the
  // block above `full` rather than written out twice.
  // T-0241 GIVES THIS RUNG A FURNITURE REACH, 800 m — the first trim `balanced`
  // has ever carried, and the whole reading is at `FURNITURE_REACH_BALANCED_M`
  // above. The ceiling was UNTOUCHED at 1,210,000 by that entry; what changed is
  // what the tier draws, which is the other way round from every entry above it.
  //
  // -- 2026-08-31 -- T-0098's RULING IS APPLIED HERE, SEVEN DAYS LATE --
  //
  // The re-budget to 1,225,000 recorded above on 2026-08-24, and repeated in
  // `docs/LIBERTIES.md`, was written into the comment and into the ledger and
  // NEVER INTO THE VALUE. `git log -S"triangles: 1225000"` on this file is
  // empty: the number has read 1,210,000 without interruption since before that
  // ruling was made. The 1,260,000 in the ledger's table is a different episode
  // — T-0229 raised it with `full` and returned it with `full` a day later, from
  // 1,260,000 and not from 1,225,000 — so T-0098's figure was never in force and
  // was never revoked. It is simply missing, and this applies it unchanged.
  //
  // What it unblocks, measured: PR #599 stood at 1,210,608 at the release
  // smoke's worst stand and failed by 608 against the un-applied number. It is
  // inside this one by 14,392, and so is #601's block. T-0098's own sizing still
  // holds — this gives `balanced` about the 1 % headroom `full` carries, and buys
  // no room for the parcel after these; T-0149 and T-0147 still own the trim
  // that would win the rung back.
  // T-1975, 2026-10-02: 1,280,000 -> 1,490,000 in the seventh re-basing — the
  // reading and the rule are in the block above `full`.
  // T-1987, 2026-10-02: 1,565,000 -> 1,615,000 for the road's ridge, by the
  // same rule — the reading is in the block above `full`.
  // T-0672, 2026-10-04: 2,145,000 -> 2,090,000, the return — the reading and
  // the rule are in the block above `full`.
  // T-2338, 2026-10-11: 2,290,000 -> 2,535,000 with `full` — the reading and
  // the rule are in the block above `full`.
  // T-3622, 2026-11-17: 2,675,000 -> 2,750,000 with `full` — the reading and
  // the rule are in the block above `full`.
  balanced: { triangles: 2750000, shadowReachM: 240, furnitureCastsShadow: true,
              furnitureReachM: FURNITURE_REACH_BALANCED_M, groundDetailReachM: null,
              // T-3535: the same conservative sun-pass cull as Full and Light.
              // At West prairie: 2,658,284 -> 2,591,747 triangles, identical pixels.
              // docs/RESEARCH/balanced-shadow-budget-3535/ holds the comparison.
              castersTowardView: true,
              protects: 'the median visitor: integrated graphics on an ordinary '
                + 'laptop, which is what most people arrive on',
              measured: '2,750,000 set 2026-11-17 (T-3622, owner answer a): the content '
                + 'build read 2,728,359 at desktop West prairie (run 44005328098, part 5); '
                + '+16,806 rounded up to 5,000. Previously '
                + '2,675,000 consciously re-budgeted 2026-11-10: retained native '
                + '9dd9ba7d actual six-stand smoke measured 2,657,398 at desktop West '
                + 'prairie; new cap leaves17,602 before the priced final group. '
                + 'Light, ordinary Full and draw-call limits are unchanged. Previously '
                + '2,625,000 set 2026-10-19: same fresh production-step split '
                + 'diagnostic pricing (27 initial plus 9 continuation rows), six '
                + 'stands at both viewports and all tiers; worst 2,607,952 at '
                + 'desktop West prairie, +16,806 rounded up to 5,000. '
                + 'docs/measurements/period-transport-fresh-detail-2026-10-19.json. '
                + 'Previously 2,535,000 set 2026-10-11 (T-2338): same published six-stand, '
                + 'two-viewport sweep of dev 0a2491b51, worst 2,515,971 at desktop West '
                + 'prairie; +16,806 rounded up to 5,000. Previously '
                + '2,290,000 set 2026-10-07 (PR #498 integration): same published '
                + 'six-stand, two-viewport sweep, worst 2,270,978 at desktop West '
                + 'prairie; +16,806 rounded up to 5,000. Previously '
                + '2,090,000 set 2026-10-04 (T-0672), the return: dev 7504e4fc, '
                + 'six published stands, worst 2,072,747 and 233 calls at Lake Street '
                + 'at Canal, 1280x800 (390x780 read 1,913,781); +16,806 rounded up to '
                + '5,000. Previously 2,145,000 set 2026-10-03 (T-2035/T-2037), owner-authorized '
                + 'at 16:35 CDT. Integrated dev a9c98af7, six published desktop '
                + 'stands after zero-area tuft-tip removal: worst 2,127,277 and '
                + '248 calls at west prairie; +16,806 rounded up to 5,000. '
                + 'Same-root carries and exact distant walk tops remain visible. '
                + 'Previously 1,880,000 set 2026-10-03 (T-2015), including dev b06a063a: '
                + 'six published stands, worst 1,860,932 at west prairie, 1280x800; '
                + 'the defended 16,806 rounded up to 5,000. Before it: '
                + '1,820,000 set 2026-10-03 (T-0192) for the seven cross '
                + "streets' plank walks: worst 1,801,124 at Lake Street at Canal at "
                + "1280x800 with them, +174,380 there, plus T-0672's 16,806 rounded "
                + 'up to 5,000. Before it: '
                + '1,615,000 set 2026-10-02 (T-1987) for the road laid on the '
                + "cells' ridge, +48,628 at every stand on 1,545,215, plus T-0672's "
                + '16,806 rounded up to 5,000. Before it: '
                + '1,565,000 set 2026-10-02 (T-1959) for the woodpiles by the '
                + 'same rule: worst 1,545,215 at Lake Street at Canal at 1280x800 with '
                + 'them, 70,928 of it theirs \u2014 19,785 clear. Before it: '
                + '1,490,000 set 2026-10-02 (T-1975) in the same re-basing and '
                + 'by the same rule. Read on dev @ 652ca8ea, published mirror: worst '
                + '1,472,889 at Lake Street at Canal at 1280x800 and 1,332,135 there at '
                + "390x780 \u2014 17,111 clear, 1.1 %, T-0672's recorded 16,806 rounded "
                + 'up to 5,000' },
  // -- T-0147, 2026-08-27 -- AND THE FLOOR IS WON BACK: 1,050,000 -> 785,000 --
  //
  // The third and last piece of T-0149, whose whole complaint is the sentence
  // near the top of this block: `light` carried MORE than `full` had promised
  // the day before, so the tier a weak machine boots into was not a floor
  // anybody could be promised. The trims that were supposed to earn it back
  // have all landed -- T-0150 (the derived furniture distance-culled at `light`
  // alone, 350 m), T-0146 (far chunks merged back into single draws), and
  // T-0223's timber cull, which arrived between them and gave more than either.
  //
  // MEASURED FIRST AND LOWERED SECOND, which is the entire reason this is a
  // separate ticket from the trims: a ceiling lowered in the same breath as the
  // trim that justified it is a ceiling nobody checked.
  // `tools/measure_detail_ceilings.mjs`, published mirror, T-0135's five
  // stands, BOTH release viewports, dev @ f7aca445:
  //
  //                    desktop 1280x800          mobile 390x780
  //   worst frame      703,610 at the forks      649,296 at Lake/Canal
  //   worst calls           76 at Lake+Market         69 at Lake+Market
  //
  // WHERE 785,000 COMES FROM, so it is a principle and not "enough for today".
  // It gives `light` the same PROPORTIONAL headroom over its own measured worst
  // stand that `full` carries over its: 1,400,000 against 1,252,879 is 11.7 %,
  // and 785,000 against 703,610 is 11.6 %. The ladder keeps its shape, and the
  // figure is a WORST-STAND number rather than a reference-stand one, which is
  // the rule this table has now been re-taught five times. (`full`'s figure is
  // the 1,400,000 immediately above -- T-0229 landed its restoration while this
  // was being gated, so the two numbers this compares are both live.)
  //
  // WHAT IT RESTORES, said as plainly as the thing it answers: 785,000 is
  // 21.5 % BELOW the 1,000,000 `full` promised before 2026-08-22. The bottom
  // rung is a fifth cheaper than the old top rung again, so it is a floor and
  // not merely the cheapest of three expensive settings.
  //
  // AND THE DRAW-CALL PROMISE COMES BACK AS A COUNT, in
  // `tools/smoke_renderer.mjs`, where the check that used to hold `light` inside
  // 80 calls was weakened to a ratio on 2026-08-22 and its own comment asked
  // this ticket to turn it back. 80 is the number this project chose before any
  // of the 2026-08 content landed, not one tuned to today's 76 -- four calls of
  // room, and the next chunked layer that reaches it is reaching a bar that
  // means something. It is worth naming how thin that is: this branch read 75
  // before T-0194's hitching posts merged and 76 after, so one ordinary visible
  // parcel spent a quarter of the margin. That is the bar working, and the
  // answer when it goes red is a trim or an argued re-budget -- never a
  // weakening of the assertion, which is the move T-0223 forbade by name.
  //
  // WHAT THIS DELIBERATELY DOES NOT DO. `full` and `balanced` are untouched:
  // taking T-0229's raise back out was T-0229's own change with its own
  // reading, and this one does not reach across it. Nothing in the renderer
  // moves -- no geometry, no reach, no shadow tier, no cull. This is only the
  // ceiling following a trim DOWN, which T-0149 named as the strongest evidence
  // that a trim worked.
  // T-2015, 2026-10-03: the owner explicitly authorized budget increases in
  // this session. The expanded six-stand sweep finds 887,259 at west prairie
  // after full -> light, despite every original stand being 2,720-20,480
  // triangles cheaper than before. 887,259 + the prior 21,933 margin, rounded
  // up to 5,000, gives 910,000. This changes the declared ceiling, not geometry,
  // plant density, visibility reach or the separate 90-call light cap. It is
  // an explicit owner-authorized exception to the repository's standing
  // keep-825,000 guidance; light remains the least expensive rung.
  // Final b06a063a integration reads 885,447 at desktop prairie and 790,681
  // at narrow prairie; the initial 910,000 ceiling still carries both.
  // T-2035/T-2037, 2026-10-03: the owner again authorized a measured increase
  // at 16:35 CDT. Same-root grass carries and exact distant walk tops cost
  // 1,015,035 at desktop prairie and 920,708 at mobile prairie after deleting
  // zero-area tuft-tip triangles. Retain the prior 21,933 margin, rounded up
  // to 5,000: 1,040,000. This knowingly raises the weak-device triangle budget;
  // it does not establish consumer FPS. The separate 90-call cap is unchanged.
  // T-0672, 2026-10-04: 1,040,000 -> 1,005,000, the return — the reading and
  // the rule are in the block above `full`; why not 785,000 is said there too.
  // T-2339, 2026-10-11: 1,005,000 -> 1,190,000, the THIRD owner-authorized
  // exception for this rung (after T-2015 and T-2035), answered (a) on
  // Manager's 4D Board on 2026-10-10. It is a conscious re-budget and NOT a
  // weakened assertion. The owner-requested openings kit (T-2278: windows,
  // doors and trim on every 1835 building, +104,996 trim triangles town-wide)
  // and chained signs (T-2281/T-2282/T-2287) put this rung over at desktop
  // 1280x800. At West prairie, with each group hidden in turn, structures
  // went 419,859 -> 534,635, signage 5,952 -> 39,408 and the sun's pass
  // 44,090 -> 65,362. Published dev 0a2491b51, six stands, `--stepped`, in
  // docs/measurements/t-2338-detail-ceilings.json (PR #679, T-2338):
  //   desktop worst 1,173,622 West prairie (Lake at Canal 1,030,925)
  //   390x780 worst   997,804 West prairie -- still under the OLD floor
  // 1,173,622 + 15,791 (T-0672's recorded headroom for this rung) = 1,189,413,
  // rounded up to 5,000 = 1,190,000. No trim was available: the town draws as
  // three merged batches with no level of detail, so the openings cannot drop
  // at distance without a GLB-contract change (the declined option b). The
  // 90-call cap, the reaches and the shadow tier are unchanged; nothing in
  // the scene moves. A later trim can still bring this back down, as T-0672 did.
  // T-3622, 2026-11-17: 1,190,000 -> 1,305,000, the FOURTH owner-authorized
  // exception for this rung, answered (a) on Manager's 4D Board on 2026-11-16.
  // T-3612's schooners (about 41,000 at this rung from West prairie) and
  // T-3605's Gifford street faces (about 26,000) put desktop 1280x800 over; the
  // gate read 1,287,071 there on 2026-11-17 (run 44005328098, part 5). By the
  // answer's own rule: + 15,791 = 1,302,862, rounded up to 5,000 = 1,305,000.
  // The answer's text priced it at 1,270,000 from c8649f3cd's 1,251,432; the
  // stand had climbed past that before the answer could land, and the answer's
  // aim was dev's part 5 green in one PR, so the rule is applied to the reading
  // on the day. The 390x780 phone is inside the old floor. Nothing in the scene
  // moves; the 90-call cap, reaches and shadow tier are unchanged.
  light:    { triangles: 1305000, shadowReachM: 120, furnitureCastsShadow: false,
              // T-2529: a structure piece casts only if its shadow can reach the
              // view (shadow-casters.js). Conservative, so the frame is the same
              // picture; the sun's pass stops drawing houses whose shadows fall
              // away from the screen. Full and Balanced now use the same test.
              castersTowardView: true,
              // T-3312: a far structure piece draws in the colour pass from its
              // clustered twin wherever the twin's edge moves under a pixel
              // (far-colour.js). `light` only: it is the floor that has to stay
              // inside its own ceiling, and `full`/`balanced` keep every piece exact.
              farColourLod: true,
              // T-3249: and in the sun's pass, on a phone, a structure casts from
              // one clustered texel twin of all its pieces (far-shadow.js) wherever
              // the twin's edge moves no more than one texel of this tier's map, near
              // as well as far: detail under a texel costs the pass triangles and
              // changes no texel. `full` and `balanced` keep T-3286's screen bound.
              shadowTwinsByTexel: true,
              // T-3426: and a structure piece whose whole bounding sphere lands within
              // a pixel of its centre is not drawn in the colour pass at all
              // (sub-pixel.js) — the twins' one-pixel rule taken to its limit. It is
              // what keeps this rung materially cheaper than `full` at West prairie,
              // where the town's colour pass was 2,974 draws at both tiers.
              subPixelCull: true,
              furnitureReachM: FURNITURE_REACH_LIGHT_M,
              groundDetailReachM: GROUND_DETAIL_REACH_LIGHT_M,
              // T-1959: NO WOODPILES AT `light`. They are one mesh for the whole
              // town (the call budget's choice, yard.js), so the reach cannot thin
              // them and they would cost this rung their whole colour pass at every
              // stand — about 35,000 triangles — on the rung T-1976 has just
              // trimmed back inside 825,000, which is won back, never spent. `full`
              // and `balanced` draw them, and `applyFurnitureReach` hides them here.
              woodpiles: false,
              // T-0192: NO CROSS-STREET WALKS AT `light` either. The seven
              // north-south streets' plank walks (4,765 m, 46 faces) cost this
              // rung +25,074 at the open aerial and +56,584 at Lake and Market,
              // desktop 1280x800 (the reading is in the block above `full`), on
              // a rung that is already over at the forks on dev. The floor is
              // won back, never spent: `full` and `balanced` draw them.
              crossStreetWalks: false,
              protects: 'the weak-machine floor \u2014 the tier a touch device and a '
                + 'machine without a GPU boot into, and the only rung that is a '
                + 'promise to a person rather than a budget for a parcel',
              measured: '1,305,000 set 2026-11-17 (T-3622), the fourth exception, '
                + 'authorized by the owner (answer a) on 2026-11-16 after the owner-asked '
                + 'schooners (T-3612) and Gifford street faces (T-3605): the content build '
                + 'read 1,287,071 at desktop West prairie, 1280x800 (run 44005328098, part 5); '
                + '+15,791 rounded up to 5,000; 90 calls unchanged. Previously '
                + '1,190,000 set 2026-10-11 (T-2339), the third exception, '
                + 'explicitly authorized by the owner on 2026-10-10 after the '
                + 'owner-requested openings kit (T-2278) and chained signs (T-2281): '
                + 'published dev 0a2491b51, six stands, worst 1,173,622 at desktop '
                + 'West prairie, 1280x800 (390x780 read 997,804); +15,791, T-0672’s '
                + 'recorded headroom for this rung, rounded up to 5,000; 90 calls unchanged. '
                + 'docs/measurements/t-2338-detail-ceilings.json. '
                + 'Previously 1,005,000 set 2026-10-04 (T-0672), the return: dev 7504e4fc, '
                + 'six published stands, worst 988,055 and 62 calls at west prairie, '
                + '1280x800 (390x780 read 893,194); +15,791, T-0672’s recorded '
                + 'headroom for this rung, rounded up to 5,000. '
                + 'Previously 1,040,000 set 2026-10-03 (T-2035/T-2037), explicitly authorized '
                + 'by the owner at 16:35 CDT. Published six-stand worst after dev '
                + 'a9c98af7 and zero-area tuft-tip removal: desktop 1,015,035 and '
                + 'mobile 920,708, both at west prairie; maximum calls 77/75. '
                + 'Preserves a 21,933 triangle margin rounded up to 5,000; '
                + '90 calls unchanged. Same-root carries and exact far walk tops '
                + 'remain visible; this is not a consumer frame-rate claim. '
                + 'Previously 910,000 set 2026-10-03 (T-2015), explicitly authorized by '
                + 'the owner. Published six-stand worst 887,259 at west prairie after '
                + 'full -> light; +21,933 rounded up to 5,000. Existing-view geometry '
                + 'decreases versus baseline; density, reach and 90 calls are unchanged. '
                + 'Final integration with dev b06a063a reads 885,447 at desktop prairie. '
                + 'Before this exception: 825,000 set 2026-09-03, the one raise of this rung ever '
                + 'taken and taken only on a second explicit ruling. BACK INSIDE BY A '
                + 'TRIM, T-1976, 2026-10-02: furniture reach 350 -> 250 m, detailed '
                + 'ground 600 -> 240 m, tree keep 0.225 -> 0.191, all at this rung '
                + 'only. Published mirror, desktop 1280x800: worst 803,067 at the '
                + 'forks — 21,933 clear, 2.7 % — and worst calls 73 (Lake '
                + 'and Market) against the 90-call floor. It was OVER on dev @ '
                + '652ca8ea (T-1975, 2026-10-02): worst 944,550 at the forks at '
                + '1280x800 and 845,385 at Lake Street at Canal at 390x780, 102 calls '
                + 'at Lake and Market against the 90-call floor. NOT raised \u2014 this '
                + 'rung is won back by a trim, T-1976. The reading before it, which '
                + 'held: Re-read on dev '
                + '2026-09-26, published mirror, after T-1595: worst 772,025 at the '
                + 'open aerial \u2014 52,975 clear, 6.4 % \u2014 at 1280x800, and '
                + '698,550 at the same stand at 390x780. Its DRAW-CALL floor is a '
                + 'separate promise and it was RED at 99 against 90 until T-1595 '
                + "gave the ground's apron one draw call instead of 130; it is GREEN "
                + 'at 82 (Lake and Market) on desktop and 74 on mobile, and it was '
                + 'won by a trim and not by moving the number' },
};
const DETAIL_ORDER = ['full', 'balanced', 'light'];
/**
 * THE LADDER IS SEALED HERE, AND THAT IS WHY `DETAIL` IS BUILT RATHER THAN
 * WRITTEN (T-0135, the owner's ruling of 2026-09-21).
 *
 * The table above is a DECLARATION. This is the thing that turns it into a
 * ladder, and the distinction is the whole of the ruling: "three rungs that no
 * longer ascend are not a quality ladder — they are three numbers."
 *
 * SAY PRECISELY WHAT THE RISK IS, because the loose version of it is wrong and
 * checkable. The three numbers in this table have always descended at any one
 * instant, the ruling's own set included — 1,320,377 / 1,144,787 / 992,617 is a
 * descending set, and it is a descending set against today's rungs too. What
 * has NEVER existed is anything that made them. The raise of 2026-08-22 is the
 * near miss on the record and this table says so above: `light` went to
 * 1,050,000, "MORE than `full` promised the day before". Across that raise the
 * bottom rung passed the old top rung; only the fact that `full` was raised in
 * the same commit kept the set ordered, and nothing in the code cared either
 * way. Seven re-basings are recorded above, each one hand-checked by whoever
 * took it, and the ruling that asks for this seal opens by worrying — in the
 * owner's own words — that raising `light` "puts it above what `full` carries
 * today". The check was a person reading a table, every time, and a person is
 * what this replaces.
 *
 * So the ceiling a tier actually carries is the RUNNING MINIMUM down
 * `DETAIL_ORDER`, not the number typed beside it. A rung can be typed too high;
 * it cannot BE too high. That is what "monotonic by construction" has to mean
 * to be worth anything — an assertion can be deleted by the same edit that
 * breaks the thing it asserts, and a `throw` here would turn a mistyped ceiling
 * into a white screen for a visitor, which is a worse failure than the one it
 * guards. The construction cannot be deleted without deleting the ladder.
 *
 * A clamp that nobody can see is the other failure, so it is reported rather
 * than swallowed: the clamped rung carries `declared` and `clamped: true`,
 * `console.error` says so at boot, and `tools/smoke_renderer.mjs` gates BOTH —
 * that the declared numbers descend on their own, and that no rung is running
 * clamped. Today nothing clamps: 1,845,000 > 1,615,000 > 825,000, and the
 * running minimum is the identity. The seal costs nothing until the day it is
 * the only thing standing between a typo and a ladder that lies.
 *
 * `protects` and `measured` are required of every rung for the same reason and
 * gated the same way. A ceiling with no stated purpose is a number somebody
 * will raise, because there is nothing written down for the raise to argue
 * against — which is the fault T-0135 was opened on, one level up.
 */
const sealLadder = (declared, order) => {
  const sealed = {};
  let above = Infinity;
  for (const level of order) {
    const rung = declared[level];
    if (!rung) throw new Error(`scene detail: '${level}' is in the order and not in the table`);
    const ceiling = Math.min(rung.triangles, above - 1);
    if (ceiling !== rung.triangles) {
      console.error(`scene detail: the '${level}' ceiling is declared at `
        + `${rung.triangles.toLocaleString('en-US')}, which does not sit under the rung `
        + `above it (${(above).toLocaleString('en-US')}). It is running clamped to `
        + `${ceiling.toLocaleString('en-US')}. A ladder whose rungs do not descend is `
        + 'three numbers — fix the declaration (T-0135).');
    }
    sealed[level] = { ...rung, triangles: ceiling, declared: rung.triangles,
      clamped: ceiling !== rung.triangles };
    above = ceiling;
  }
  return sealed;
};
const DETAIL = sealLadder(DETAIL_DECLARED, DETAIL_ORDER);
// T-1730, 2026-09-30: FULL allowance for explicitly selected Glessner v4 only,
// on the owner's permission to spend rendering headroom for this inspection.
// Ref04's actual 47,037,292-byte optimized GLB, desktop 1280x800, read over
// Prairie / 18th / courtyard / stable / aerial: 3,360,569 / 3,430,985 /
// 3,407,033 / 3,377,651 / 3,380,925 rendered triangles, at most 105 calls.
// The 3,800,000 ceiling leaves 10.8% over that observed maximum. These are
// rendered passes, not the master inventory of 1,070,689 triangles. Final
// all-viewport validation still checks the released bytes. The ordinary town,
// balanced 1,280,000, light 825,000 and 215 draw calls are unchanged.
// T-2219, 2026-10-13: the existing T-2470 Full asset renders 3,890,920 /
// 3,836,612 / 3,655,925 triangles at the fixed service-junction / front /
// elevated-junction stands (1280x800, 225 calls maximum). The original 3.8M
// T-1730 allowance predates the completed masonry and roof detail and already
// fails before this repair. After integrating T-2473, the same stand with summer
// street trees reads 4,274,524 triangles / 229 calls. The final 4.6M allowance
// leaves 7.6% over that integrated reading. Keep the ordinary town, Balanced,
// Light and draw-call ceilings unchanged. Before/after receipts and cameras:
// docs/RESEARCH/glessner-service-junction-T-2219/ . This is a spot measurement,
// not a frame-rate guarantee; the existing Scene detail control selects Light.
// T-3084, 2026-10-26: a conscious Full-only allowance for the catalogue
// Brougham body, keeping its original 45,338 / 23,062 geometry intact. The
// separate thin-sheet optical delivery avoids the whole-world transmission
// pass. A fresh exact-e97 published diagnostic measured 24 two-step/GPU-readback
// frames at both widths and both tiers; desktop Full carriage quarter was
// 4,654,565 against the previous 4,600,000. Price selected inspection Full at
// 4,700,000 (45,435 triangles clear), not the unmeasured 4.65M proposal.
// Ordinary Full, Balanced, every Light/draw/shadow/reach/LOD setting stay exact.
// Both Light district-air readings still exceed their unchanged 1.27M floor;
// neither that shared failure nor memory is repaired by this Full allowance.
// Actual readings and limits: docs/measurements/brougham-optical-delivery-3084.json.
const GLESSNER_V4_FULL_TRIANGLES = 4700000;
// T-3285, 2026-10-31: THE FAR-VIEW ALLOWANCE, ARGUED HERE AND NOT SPENT ON THE
// CEILING ABOVE. Looking toward Glessner from 130-240 m off — down the 16th-18th
// west alley from 1616's rear (T-1932's stand), 150 m west on 18th, 60 m east and
// 120 m south on Prairie — Full reads 5.4-7.3 M after both of T-3272's far relief
// swaps (far-roof-relief.js: the colour pass, and since T-3285 the sun's). What
// carries it is no longer Glessner's inspection detail: it is the sun's pass,
// which draws every Prairie house whole inside its 240 m box at any distance
// (3.08 M of 7.30 M at the worst stand, 1.91 M of that the neighbours'), and the
// whole row in view. No pixel-safe cut is left there; a far shadow level of
// detail for structures is the retirement, T-3286. Until it lands, this is what
// Full is declared to cost in a far view of the district, by the rule every
// re-basing above follows (the measured worst stand at either viewport plus
// T-0672's absolute Full headroom, rounded up to 5,000; draws: the worst plus
// about five per cent, rounded up to a hundred):
//   triangles  7,302,147 (desktop, Prairie 60 m E / 120 m S) + 18,059 -> 7,325,000
//   draws      8,057 (desktop, the alley; 5,069 of them street trees' sub-draws) -> 8,500
// The 4.7 M ceiling and the 7,800 draws are UNCHANGED and still what `stats()`
// holds every stand to: raising them would have lifted the guard off Glessner's
// close stands and the spawn, which read 3.7-4.7 M, to cover views it does not
// protect. The allowance is read beside them as `stats().farBudget` (Full, with
// Glessner's inspection asset only), for a harness that frames a far view
// (tools/qa_t3272_far_relief.mjs); the tier table T-3084 pins is untouched.
// Readings: docs/RESEARCH/alley-budget-3272/README.md § T-3285.
// T-3286, 2026-11-01: RE-BASED DOWN, 7,325,000 -> 6,670,000. The far shadow level
// of detail named above landed: a far structure piece casts from its clustered
// shadow twin wherever the twin's edge moves under a pixel (far-shadow.js). On the
// published 1904 app, Full, every pixel of each held frame read back off and on
// (tools/qa_t3286_far_shadow.mjs):
//   desktop  alley 5,539,477 -> 4,648,930   18th 150 m W 6,216,086 -> 5,195,660
//            Prairie 60 m E / 120 m S 7,294,865 -> 6,650,853   (0 / 2 / 0 px changed)
//   mobile   alley 5,421,138 -> 4,446,393   18th 150 m W 5,228,965 -> 4,382,751
//            Prairie 60 m E / 120 m S 6,997,527 -> 6,205,942   (0 / 9 / 108 of 304,200 px)
// By the same rule: 6,650,853 + 18,059 -> 6,670,000. Draws: the worst is still the
// alley, 8,092 (8,065 off: a swapped piece can split a coalesced sun-pass run),
// + about 5% -> 8,500, unchanged. NOT RETIRED: the far stands toward Glessner up
// Prairie and along 18th still read over 4.7 M, and what carries them now is the
// colour pass (4.2 M of the Prairie stand's 6.65 M is not structures' sun pass).
// Readings: docs/RESEARCH/far-shadow-3286/README.md.
const GLESSNER_V4_FULL_FAR_TRIANGLES = 6670000;
const GLESSNER_V4_FULL_FAR_DRAWS = 8500;
// T-2217, 2026-10-14: the previously unmeasured carriage-door close-up
// already draws 340 calls on dev, before the door change (4,443,344 tris).
// The rebuilt door draws the SAME 340 calls (4,465,836 tris); the other four
// passage stands peak at 238. Price this Full inspection at 360 calls, 5.9%
// above the observed maximum, under the owner's explicit headroom ruling.
// This is a declared Full-only re-budget, not a mesh or rendering change.
// Balanced, Light and non-inspection scenes retain BUDGET.drawCalls (330).
// Receipts: docs/RESEARCH/glessner-porte-cochere-T-2217/.
// T-2970, 2026-10-20: RETIRED. Counted at the driver, the five carriage-door
// stands read 2,650-4,609 draws at Full (south leaf the worst; three's own
// counter said 279-492 there, so north leaf already stood over this 360), and
// the town's re-based ceiling below carries them, so Glessner's Full inspection
// is held to the ceiling every other scene is. Its 4.6M triangles stand.
// T-2218: the new courtyard stair-bottom stand already renders 1,224,656
// triangles / 213 calls in Light before the geometry change, exceeding the
// older 1.19M allowance. Price this Glessner inspection at 1.27M (3.7% margin),
// below Balanced's 1.28M. Other scenes retain 1.19M and all Light scenes retain
// 330 calls. This is a measured allowance under the owner's headroom ruling;
// it is not a frame-rate claim. Before/after: glessner-courtyard-steps-T-2218.
const GLESSNER_V4_LIGHT_TRIANGLES = 1270000;
/**
 * THE DRAW-CALL BUDGET, RAISED FROM 80 TO 120 ON 2026-08-21 — a conscious
 * re-budget, written down here where the number is set, and never a silent one.
 *
 * THE OWNER'S RULING, verbatim: *"ok to raise the draw call budget, if you need
 * to make that a user friendly option in settings because it wont work on some
 * machines but will on others/most then that is ok"* — and immediately after,
 * *"or just raise the budget?"*. No new setting was built: the scene-detail
 * control below IS the user-facing option, and `light` remains the floor a weak
 * machine has to hold, inside its own unchanged 600,000-triangle ceiling.
 *
 * WHY 80 STOPPED MEANING WHAT IT MEANT. It was set when every derived layer was
 * ONE mesh — one fence mesh for the whole town, one plank-walk mesh, one yard
 * mesh — and a draw call was a thing to be hoarded. T-0115 measured what that
 * cost: a mesh spanning Chicago has a bounding sphere no frustum can cull, so
 * 33,166 triangles of fence were drawn in every frame including the fences
 * behind the camera. T-0067, T-0119 and T-0069 all took the same remedy and
 * chunked their layers, which DELIBERATELY converts triangles into draw calls —
 * and the sun's own pass draws every chunk inside its ±240 m box a second time,
 * so a chunk costs two. The triangle ceilings are the tiers a visitor chooses
 * between and they are unchanged; the call count is the price of the culling
 * that keeps those ceilings reachable, and holding it at 80 would mean giving
 * back the culling.
 *
 * MEASURED, at the release gate's own stand (`frame('sauganash_hotel', 26)`),
 * desktop, published mirror: 65 calls before T-0069's street edge and **78**
 * after it — inside the old 80, and with nothing left. That is the number this
 * raise is against: not a parcel that overran, but a budget with two calls of
 * headroom in a town that is still being built. 120 is half again the measured
 * worst, which is the same order of margin the triangle ceilings carry.
 *
 * WHAT WOULD MAKE IT SMALLER AGAIN, costed and not done here (T-0115's ledger,
 * T-0127): a plank walk lies 11 cm proud of the ground and its own shadow is
 * about 4 cm wide at noon. If the ground-hugging furniture stopped casting into
 * the shadow map while the standing furniture kept casting, the frontage layer's
 * six shadow-pass calls at this stand would go for nothing a visitor can see.
 * That needs a per-mesh opt-out in `applyShadowTier` and a smoke check that
 * counts the exempt meshes rather than assuming every furniture mesh casts.
 *
 * RECONCILED 2026-08-21, and the number stands at 120. Two parcels raised this
 * ceiling the same afternoon, each measuring only itself against dev: the street
 * edge (T-0069) read 78 calls and chose 120; the lot-line fences (T-0068) read 79
 * and chose 96. Neither had seen the other. Merged they stack — dev's 65 plus
 * roughly thirteen for the walks and fourteen for the fences — so 96 would have
 * been spent almost the moment both landed, which is how a ceiling comes to be
 * re-raised twice in a week. 120 is kept because it is the number with room in
 * it, and because the argument below is about what a ceiling is FOR, not about
 * the one parcel that happened to reach it first.
 */
// 120 -> 140 for the same reason and on the same day: the four parcels above
// read 121 calls together, one past a ceiling reconciled hours earlier from two
// parcels that had each measured only themselves. Chunking is what spends calls
// - it trades a draw call for the frustum's right to skip geometry - so the
// number climbs as layers learn to cull. 140 carries the measured 121 with room
// rather than the single call that would have to be re-argued tomorrow.
//
// T-0135, 2026-08-22 — AND 140 IS NOT MOVED EITHER, FOR THE REASON THE TABLE IN
// `DETAIL` ABOVE GIVES. Read at the release gate's new stand set rather than at
// the Sauganash alone, the worst frame is 200 calls at `full` down Lake Street
// from Canal, and 177 at `light` against a floor of 80 that has stood since
// before any layer was chunked. Every raise this ceiling has taken — 80 to 120
// to 140, all on 2026-08-21 — was argued against a camera that reads 121, so
// the honest thing to say is not "140 is too low by 60" but "nobody has ever
// budgeted this scene; they budgeted one view of it." Moving the number today
// would be the fourth raise in two days and the first one aimed at a reading
// taken specifically to show that raising to fit the reading is the bug. The
// gate is red at the worst stand on purpose. See T-0135.
// 140 -> 215 on the same ruling and the same measurement: the worst stand draws
// 200 calls at `full` where the reference stand drew 121. Chunking is what
// spends calls down a long street, and T-0149 is where that gets traded back.
//
// T-1975, 2026-10-02: 215 -> 240, in the same re-basing and on the same ask as
// `DETAIL` above (T-1215, "the budgets re-measured and set"). The town's worst
// frame is now 222 calls at `full` down Lake Street from Canal at 1280x800
// (215 at 390x780), published mirror of dev @ 652ca8ea. 215 was set against a
// measured worst of 200, so it carried 15 calls; 222 + 15 = 237, rounded up to
// 5. The same principle, no new room: the woodpiles of PR #272 add 2 calls at
// that stand and fit, and the parcel after them argues its own. `light`'s own
// 90-call floor in `tools/smoke_renderer.mjs` is a separate promise and does
// NOT move — it reads 102 and is T-1976's to win back by a trim.
//
// T-0192, 2026-10-03: 240 -> 275 for the cross streets' walks. A chunk is one
// block face and the seven add 46 of them, so the worst frame went 224 -> 259
// calls at `full` down Lake Street from Canal at 1280x800 (dev @ d8b7748d and
// this branch, same run); 259 + 15 = 274, rounded up to 5. `light` draws none
// of them and its 90-call floor does not move (72 at Lake and Market).
// T-2015: the six-stand integration sweep includes west prairie, where the
// narrow viewport reaches 277 calls (desktop 276). The defended 15-call margin,
// rounded up to five, gives 295. Light peaks at 74 and keeps its 90-call cap.
// PR #498 integration, 2026-10-07: six stands at both viewports after exact
// ground batching peak at 313 calls (mobile West prairie, full). The defended
// 15-call margin, rounded up to five, moves 295 -> 330. Light's separate 90
// remains unchanged; the complete normal-loop smoke rechecks both ceilings.
//
// T-2970, 2026-10-20: 330 -> 7,800, AND THE UNIT CHANGED, NOT THE SCENE. Every
// figure above was `renderer.info.render.calls`, which counts a BatchedMesh as ONE
// call while three submits it as a multi-draw with one driver draw per instance it
// kept; at the 1904 flight that read 339 where the GL received 27,895 (T-2927),
// so no ceiling here ever saw what a phone pays. `stats().drawCalls` is now the
// driver's count (driver-draws.js), audited draw for draw against a GL-level tally
// by tools/measure_pose_draws.mjs (3,288 = 3,288 at the 1904 flight, three: 360).
// Re-read at the gate's six stands after T-2927's coalescing, published mirror,
// tools/measure_detail_ceilings.mjs (receipts: docs/measurements/T-2970-driver-draws.json):
//
//                       full worst              light worst
//   desktop 1280x800    7,358 (the open aerial)  5,541 (West prairie)
//   mobile   390x780    5,898 (the open aerial)  4,347 (West prairie)
//
// The same principle as every raise above, in the new unit: the measured worst
// and about five per cent, rounded up to a hundred — 7,358 -> 7,800. It is a
// ratchet on what the town draws today, and NOT a claim that 7,800 draws is a
// cost a phone can carry; the tiers' triangle ceilings are unchanged.
const BUDGET = { drawCalls: 7800, triangles: DETAIL.full.triangles };

/** localStorage, or null where the page may not have it (a private window, a sandbox). */
const safeStorage = () => { try { return window.localStorage; } catch { return null; } };

/**
 * THE DERIVED FURNITURE — which layers `furnitureCastsShadow` governs, by the
 * name each one gives its own group.
 *
 * What they have in common is the thing that makes the rule defensible: every
 * one is small timber (or a small hull) built at load from a committed record
 * rather than baked, standing ON the town rather than being the town.
 * `structures`, `terrain`, `streets`, `trees` and `flora` are deliberately not
 * in this list — the first three are the reconstruction itself, and the last
 * two already give way through their own density.
 *
 * AND `signage` IS NOT IN IT EITHER, which is the one exception and was decided
 * by a measurement rather than by taste. A hanging board is the only furniture
 * in this town whose whole function is to be READ, from the street, at a few
 * metres — and the shadow it throws is what lifts it off the wall it is bolted
 * to. Dropping it from the shadow map cost exactly that: with the boards no
 * longer casting, hiding the whole signage layer moved the release gate's own
 * 12-cell signature at the Tremont's footway by mean 0.28 against its 0.30 bar,
 * where the same measurement reads 0.72 with the shadow in — so the shadow was
 * most of what the board was contributing to the frame. Keeping the boards
 * casting cost 1,380 triangles of this tier's 84,912-triangle saving: 1.6 % of
 * the saving, 0.2 % of the tier, for the only piece of furniture the visitor is
 * meant to look directly at. It costs 1,106 since T-0066 gave the signs their
 * names — a painted band is two triangles where a bracket board is sixty, and
 * the lettering itself is a texture atlas rather than geometry.
 */
const FURNITURE_LAYERS = ['enclosures', 'yard', 'frontage', 'wharves', 'boats', 'wells'];

/**
 * T-2863 — THE GROWN WOOD GHOSTS AS A DITHER TOO, which is a draw-budget ruling and
 * not a claim that the trees are furniture (they keep their own shadow and reach).
 * Its four batches (`tree-instances.js`: shade and far, wood and leaves) held only
 * Inferred stems until T-2809 stood young apple, sour cherry and peach among them
 * at Reconstructed, so with Reconstructed set to Ghost every batch carried a ghosted
 * grade AND another one and was drawn in both passes: six more calls in the ghost
 * pass (each leaf batch twice, as a double-sided transparent material is), measured
 * at Hogan's store at 1280x800 as 320 -> 326, and read by the desktop smoke's
 * T-2648 frame as 331 of 330. Named here, a ghosted stem is screen-door dithered at
 * its opacity in the opaque pass instead, and the ghost pass never draws the wood.
 */
const GROWN_TIMBER_LAYER = grownGroupName('timber');

/**
 * THE NEAR PLANE, AND WHY IT MOVES WITH ALTITUDE — ROADMAP R-BUG1.
 *
 * The owner reported the river's edge flickering when flying, and it is the
 * depth buffer running out of numbers. A perspective depth buffer spends its
 * precision near the camera: the smallest depth difference it can tell apart at
 * a distance z is about z² / (near · 2^bits). At the fixed 0.1 m near this
 * camera used to carry, two surfaces 350 m away had to be **10 cm** apart in
 * depth before the buffer could say which was in front — and the river's edge
 * is the one place in this scene where two surfaces are exactly co-planar by
 * design (`terrain.js`: the bank line IS where the ground crosses y = 0, so the
 * waterline can never drift out of step with the traced river). Inside that
 * band the winner is decided by rounding, and a camera that moves two
 * millimetres re-rolls it. That is the shimmer.
 *
 * Moving the near plane out with altitude fixes the CAUSE rather than picking a
 * winner. The alternative — a `polygonOffset` on the water — would settle the
 * tie by biasing the water toward the camera, and at 350 m one depth step is
 * ~10 cm of ground: the drawn waterline would climb the bank by up to that
 * much, which breaks the invariant the design exists to guarantee. Precision
 * costs nothing and moves no edge.
 *
 * `min` is the walking value and is unchanged: `altitude` is the eye's height
 * above the ground under it and is 0 on foot, so a walker gets exactly the
 * camera they had before. `divisor` keeps the near plane at a twenty-fifth of
 * the way to the ground — two orders inside anything the visitor could fly
 * close to — and `max` caps it so that a low pass beside a building cannot clip
 * its wall. `step` quantises the value so the projection matrix is rebuilt on a
 * change worth having rather than every frame.
 */
const NEAR = { min: 0.1, max: 8, divisor: 25, step: 0.05 };

/** T-2481: the Season setting and whether the street trees show, from the
 *  chicago4d.settings blob. T-2473 stored the season in `streetTrees` itself
 *  ('summer' | 'spring' | 'winter' | 'hidden'); such a blob still reads right. */
/** T-4398: the fair day this tab picked (kept for the reload that builds the fair for it). */
const FAIR_DAY_KEY = 'chicago4d.fairDay1893';
const FAIR_POSE_KEY = 'chicago4d.fairDayPose';
/** Set once the walker stands: build the fair again for another day (T-4398). */
let goFairDay = () => false;
function readSeasonPreference(fallback = 'summer') {
  let saved = {};
  try { saved = JSON.parse(window.localStorage.getItem('chicago4d.settings') || '{}') ?? {}; } catch { /* none */ }
  const legacy = SEASONS.includes(saved.streetTrees) ? saved.streetTrees : null;
  const season = SEASONS.includes(saved.season) ? saved.season : (legacy ?? fallback);
  return { season, treesShown: saved.streetTrees !== 'hidden' };
}
/** T-3331: the visitor's Time of day, a name or 'HH:MM'; daytime unless chosen. */
function readTimePreference() {
  try {
    const v = JSON.parse(window.localStorage.getItem('chicago4d.settings') || '{}')?.timeOfDay;
    return isTimeValue(v) ? v : 'daytime';
  } catch { return 'daytime'; }
}
/** T-2692: whether Settings shows the 1904 lot lines; hidden unless chosen. */
function readLotLinesPreference() {
  try { return JSON.parse(window.localStorage.getItem('chicago4d.settings') || '{}')?.lotLines === 'shown'; } catch { return false; }
}
/** The street elms' mode for a season, or hidden. */
function streetTreeMode(season, treesShown) {
  return treesShown ? (SEASON_TREE_MODE[season] ?? 'summer') : 'hidden';
}

/** The visitor's stored choice, read straight from the HUD's own settings blob so
 *  the two cannot disagree about which level is selected. Returns '' when they
 *  have never chosen, which is what lets the device guess stand. */
function readDetailPreference() {
  try {
    const raw = window.localStorage.getItem('chicago4d.settings');
    const level = raw ? JSON.parse(raw).detail : '';
    return DETAIL[level] ? level : '';
  } catch {
    return '';
  }
}

/** The visitor's stored Sharpness, '' when never chosen (hud.js stores '' for that). */
/** T-3736: the stored settings as they are on disk, for the choices read before the HUD. */
function readStoredSettings() {
  try { return JSON.parse(window.localStorage.getItem('chicago4d.settings') || '{}') ?? {}; } catch { return {}; }
}

function readQualityPreference() {
  try {
    return JSON.parse(window.localStorage.getItem('chicago4d.settings') || '{}')?.quality ?? '';
  } catch {
    return '';
  }
}

const params = new URLSearchParams(location.search);
// T-3857: the ground's spatial batches cull from cached bounds (batch-cull-index.js).
setSpatialBatchPrepare(installFastCull);
/**
 * The year a visitor asked for. `?year=` wins; otherwise the page's own path
 * names it — chicago.polecat.live/4d/1812/ and /4d/dev/1880/ are front doors that
 * `tools/write_entry_pages.mjs` writes for each year — and a bare /4d/ opens on
 * the target date. Other state (a structure to open, a camera) belongs in further
 * query parameters beside `year`, never in more path segments.
 */
const PATH_YEAR = (location.pathname.match(/\/(\d{4})\/?(?:index\.html)?$/) || [])[1];
const YEAR = (params.get('year') || PATH_YEAR || '1835').replace(/[^0-9a-z_-]/gi, '');
const CIVIL_YEAR = civilYearFromSceneId(YEAR);
document.getElementById('view').setAttribute('aria-label', `Chicago, ${CIVIL_YEAR ?? 1835}`);
const DEBUG = params.get('debug') === '1';
// T-2109: which glass a transmissive pane is drawn with — `?glass=` when the
// address names one, otherwise the owner's pick for the detail level (glass.js).
const GLASS_REQUEST = readGlassRequest(params);
/** T-1727: `?structure=<id>&version=<label>` — one committed alternate of one structure,
 *  for comparing competing builds side by side. Null when the address asks for none. */
const VERSION_REQUEST = readVersionRequest(location.search);

const gate = document.getElementById('gate');
const gateBtn = document.getElementById('gate-btn');
const gateSub = document.getElementById('gate-sub');
const gateBar = document.getElementById('gate-bar');

const hudRoot = document.getElementById('hud');
const popupRoot = document.getElementById('popup');

const problems = [];

/** The harness handle. Populated as boot proceeds so a failure is still legible. */
const api = {
  version: VERSION,
  three: THREE.REVISION,
  year: YEAR,
  ready: false,
  error: null,
  scene: null,
  datum: null,
  registry: new Map(),
  player: { e: 0, n: 0, y: 0, bearingDeg: 0, pitchDeg: 0, speed: 0, moving: false,
            altitude: 0, flying: false },
  problems,
  budget: BUDGET,
  // The town's two City ladders (T-0036/T-1292). Null until Evidence first opens,
  // and null forever if it could not be read — the smoke asserts the displayed
  // figures against this, so a silent failure reads as one.
  census: null,
  // T-2058: `mountLiberties`'s handle. Null until the list is first needed —
  // Evidence opened, or a building card drawn — because 0.6 MB that only those
  // two read is not a cost every first visit should pay. `loadLiberties()`
  // starts it (once) and resolves to the handle.
  liberties: null,
  loadLiberties: () => Promise.resolve(null),
  welcome: { state: 'arrival', enter: () => false },
  // T-1126: the town's roll call — indexed, expected to draw, and actually
  // standing, with every absentee named. Null until the buildings are batched.
  roll: null,
  // T-1727: {requested, active, explicitDefault, notice, available, name} for
  // `?structure=&version=`, from structure-versions.js. Null until the scene loads.
  structureVersion: null,
  // T-2598: texture residency's counters (`residency`) and its handle
  // (`textureResidency`, for a tool's override). Null with `?residency=0`.
  residency: null,
  textureResidency: null,
};
window.__chicago4d = api;
// T-2657: Researcher mode, Settings › About. Read from this device before anything paints,
// so a researcher's page opens with the research already in place.
api.researcher = createResearcherMode({ storage: safeStorage() });
// The gate is up exactly when no control backend is live, so its hint row cannot wait
// for one: it follows the device's best guess (T-2045). A phone was shown W A S D and
// Esc through the whole arrival, on a failed boot, and back on the welcome.
document.body.classList.toggle('touch-first', prefersTouch());
let bootStorage;
try { bootStorage = window.localStorage; } catch { /* private mode */ }
// T-2547: if the last session died loading (a phone out of memory), this one boots a
// detail tier lower and at Sharpness Low, and says so. Resolved here, before the
// forecast and the GLB fetch, so nothing is downloaded for the tier that died.
// T-2559: the guess it steps down from is the device profile a previous visit
// cached (boot() re-reads it); a first visit guesses the platform default.
const crashGuard = createCrashGuard({ year: YEAR, order: DETAIL_ORDER });
api.crashGuard = crashGuard.state;
// A layer's positions in metres, quantized or not (T-2687, compact-streams.js):
// what the smoke's probes read, where `getAttribute('position')` now hands
// back the -1..1 the GPU sees on a quantized mesh.
api.positionsInMetres = compactStreams(THREE).positionsInMetres;
// Its confidence per vertex, wherever the layer keeps it (T-2689): what the smoke's
// probes read on a layer that keeps no float `_confidence` stream.
api.confidenceOf = compactStreams(THREE).confidenceOf;
const bootProfile = cachedDeviceProfile(bootStorage, null);
const bootGuess = bootProfile ? deviceChoice(bootProfile.cls, { touch: prefersTouch() }) : null;
const crashBoot = crashGuard.boot({
  detail: readDetailPreference() || bootGuess?.detail || (prefersTouch() ? 'light' : 'full'),
  quality: resolveSharpness(readQualityPreference(), prefersTouch(), bootGuess?.sharpness),
});
// T-2826: the page's last moments, kept for the next load (blackbox.js). A page
// that was cut off (a lost context, or a tab killed mid-visit) says on the card
// what it was doing, with the whole record a tap away for the owner's report.
let blackboxSample = () => null;
const blackbox = createBlackbox({ year: YEAR, build: document.getElementById('gate-build')?.textContent?.trim() || VERSION, sample: () => blackboxSample() });
api.blackbox = blackbox;
// T-3743: crash reports and the Report a bug key (bug-report.js). Made this early so an
// error in the boot is caught; it sends nothing until sign-in has said who is here.
const bugs = createBugReports({ config: SIGN_IN, year: YEAR, build: blackbox.box.build });
api.bugs = bugs;
if (wasCut(blackbox.previous)) {
  // T-4132: on the 32-bit edition of Chrome the card says so, and what runs the town.
  const advice = roomAdvice(bootProfile?.signals ?? {});
  const line = [blackboxSummary(blackbox.previous), advice].filter(Boolean).join(' ');
  crashGuard.show(crashGuard.state.notice ? `${crashGuard.state.notice} ${line}` : line,
    { copyText: blackboxReport(blackbox.previous) });
  bugs.crash(blackbox.previous, line);
}
// The address's own switches too (`?warm=0`), so a log says which build of the page it was.
blackbox.log('boot', { to: `${crashBoot.detail}@${crashBoot.quality}`, ...(window.location.search.length > 1 ? { q: window.location.search.slice(0, 80) } : {}) });
window.addEventListener('pagehide', () => blackbox.end('left'));
document.addEventListener('visibilitychange', () => blackbox.log(document.hidden ? 'hidden' : 'shown'));
window.addEventListener('error', (e) => blackbox.log('error', { msg: String(e.message ?? e).slice(0, 120) }));
window.addEventListener('unhandledrejection', (e) => blackbox.log('error', { msg: String(e.reason?.message ?? e.reason).slice(0, 120) }));
const bootCell = {
  // T-3758: each year downloads a different town, so the forecast's bytes are the year's own.
  year: String(YEAR),
  device: prefersTouch() ? 'mobile' : 'desktop',
  detail: crashBoot.detail,
  build: document.getElementById('gate-build')?.textContent || VERSION,
  storage: bootStorage,
};
const bootController = createBoot({ ...bootCell, problems });
api.boot = bootController;
// T-2164: the arrival clock forecasts the downloads too — bytes over the measured link.
const bootForecast = createForecast({ ...bootCell, boot: bootController,
  meter: createNetMeter(), bytes: expectedBytes(bootCell) });
bootController.forecast = bootForecast;
// T-2613: one journey for the page — time-stream › landing › landed › exploring …
const journey = createJourney();
// T-2621: a shared screen, read once (`?nav=app[:id]&tab=`), opened after the landing.
const navLink = parseNavLink(location.search);
const sharedMoment = parseMoment(location.search);
const sharedRoute = sharedMoment ? null : parseRouteLink(location.search);
api.journey = journey;
// T-2660: the field log, kept on this device only and never sent (js/field-log.js). A landing
// is the journey reaching `landed`; Settings › About shows the counts, with Clear.
journey.on(({ to }) => { if (to === 'landed') countField('landed'); });
api.fieldLog = fieldLog;
api.fieldLogView = wireFieldLogView({ log: fieldLog });
// Back to the Observatory is the journey's recall, from wherever the link sits. T-2735: the
// way home asks first and plays the reverse ring (js/recall.js), so the journey moves to
// `recall` only as the page actually leaves; a cancelled prompt leaves it where it was.
recallHome?.onReturn(() => journey.recall());
api.recall = recallHome;
// T-2614: with no gate to tap, the first tap after landing on a Home choice, the scene or a
// Navigator control is the gesture audio needs; the page's AudioContext exists only after it.
// T-2659: the Navigator's sounds (js/sound.js), off by default since T-2941. The module is fetched with the
// first gesture, or on the way in when the jump that opened the page lets audio play
// (sound.js § mayStartEarly), so it is never part of the boot payload.
let arrivalSoundSettings = null;
const loadSound = (early = false) => (api.soundReady ??= import('./sound.js')
  .then(({ createSound }) => (api.sound = createSound({
    audio: () => gesture.audio, unlock: () => gesture.unlockAudio(), early, journey,
    settings: () => api.hud?.settings ?? arrivalSoundSettings, scene: () => YEAR,
    jaunt: () => api.jaunts?.state ?? null, // T-3710: the jaunts' score
    closingLeft: () => api.jaunts?.closingLeft?.() ?? null, // T-3923: the closing music's cue
    // T-3865: each 1871 roam's own bed: the city, the fire night by its clock, the burnt district.
    roam: () => (YEAR === '1871' ? { kind: api.postFire?.active ? 'ruins' : api.fire?.active ? 'fire' : 'city', at: api.fire?.time?.() ?? null } : null),
    environment: () => ({ camera: api.camera, terrain: api.terrain, season: api.season?.current ?? 'summer',
      snowCover: seasonUniforms.uChiSnow.value,
      flora: api.flora, faunaZones: api.fauna?.records, time: api.timeOfDay?.current,
      // T-3585: 1904's nature sounds perch in the parkway elms the scene draws.
      streetTrees: api.streetTrees?.records,
      // T-4956: the teams, 1871's horse cars and carriages, and what the wheels are on.
      transport: api.carSources ? [...(api.townTransport?.audioSources ?? []), ...api.carSources()] : api.townTransport?.audioSources ?? [],
      roadAt: api.footing ? (e, n) => api.footing.road(e, n) : null,
      sunElevation: api.world?.sun?.elevationDeg,
      // T-3865: 1871's fire, crowd and bell (city-audio.js), read only by that layer.
      groundAt: (e, n) => api.terrain?.surfaceHeight?.(e, n),
      // T-4161: the rain falling and each strike's thunder (weather-view.js heard).
      weather: api.weather?.heard ?? null,
      get city1871() { return YEAR === '1871' ? cityHeard1871() : null; },
      // T-4416: the 1893 fair's crowd, launches, Midway and band stands (fair-audio-1893.js).
      get fair1893() { return YEAR === '1893' ? fairHeard1893() : null; },
      get settlementCrowd() {
        const active = YEAR === '1835' || (YEAR === '1812' && !api.jaunts?.state?.jaunt);
        return active && api.camera?.position ? fairCrowdHeard(api.camera.position) : null;
      },
      get fair1933() { return YEAR === '1933' && api.camera?.position ? { ...fairCrowdHeard(api.camera.position), services: api.contextCity?.fairTransit?.services ?? [] } : null; },
      get fairDowntown() { return isDistrict1893(YEAR) ? fairHeard1893() : null; },
      // T-4172 (L16): the room the visitor stands in, heard by its kind (room-tone.js).
      get anchors() { return api.scene?.anchors; },
      get speechBusy() {
        const street = api.streetTalk?.state;
        // A direct link can enter the world during the landing animation.
        const roaming = api.welcome?.state === 'world' && (journey.state === 'landed' || journey.state === 'exploring');
        return !roaming || !!api.narration?.voice?.() || !!street?.speaking
          || !!street?.talk || !!street?.telling || !!api.tales?.card?.open || !!api.tales?.askCard?.open;
      },
      get trek() { return api.treks?.state ?? null; },
      get crowd() { return api.camera?.position ? fairCrowdHeard(api.camera.position).people : 0; },
      get room() { return api.interiorEntry?.room ?? null; } }),
    walls: () => api.soundWalls ?? null, // T-4037: heard through the walls between
    people: () => api.humans?.actors, // T-4956: whose steps are heard near
    workEnvironment: () => {
      const time = api.timeOfDay?.current, [h, m] = String(time?.hhmm ?? '').split(':').map(Number);
      return { scene: YEAR, date: time?.date, hour: Number.isFinite(h) ? h + (m || 0) / 60 : null,
        eye: api.camera?.position, sources: () => api.workActivity?.audioSources ?? [] };
    },
  })))
  .catch(() => { api.soundReady = null; return null; }));
// T-3865: what of the 1871 city is heard where the visitor stands: the fire's buildings alight
// (city-fire.js heard), and the people drawn about them, the near figures outdoors and the crowd
// layer's, each counted 1 - d/40 (crowd.js heard), with the metres to the front. After the fire
// (the burnt-district roam, api.postFire), the coal heaps alight and the figures staged among the
// ruins too, and the crowd talks as sightseers do, not hushed as on the fire night.
function cityHeard1871() {
  const eye = api.camera?.position;
  if (!eye) return null;
  const e = eye.x, n = -eye.z, R = 40;
  const fire = api.fire?.heard?.(e, n) ?? null;
  let people = 0, runners = 0;
  const diggers = [];
  try {
    for (const a of api.humans?.actors ?? []) {
      if (!a?.root?.visible || a.indoors) continue;
      const d = Math.hypot(a.e - e, a.n - n);
      if (d < R) people += 1 - d / R;
      // T-4171: a figure at work with a shovel is heard at it (city-audio.js salvage-shovel).
      if (d < R && /^shovel/.test(a.task ?? '') && a.atTask) diggers.push({ x: a.e, y: (api.terrain?.surfaceHeight?.(a.e, a.n) ?? 0) + 0.3, z: -a.n, d });
    }
    const far = api.crowd?.heard?.(R);
    if (far) { people += far.people; runners += far.runners; }
  } catch { /* a layer being replaced is heard on the next read */ }
  const after = api.postFire?.active ? api.postFire : null, heaps = [];
  if (after) {
    try {
      for (const h of after.coalHeaps?.() ?? []) {
        const d = Math.hypot(h.e - e, h.n - n);
        if (d < 60) heaps.push({ x: h.e, y: (api.terrain?.surfaceHeight?.(h.e, h.n) ?? 0) + 0.5, z: -h.n, glow: 1, d });
      }
      for (const who of after.people?.() ?? []) { const d = Math.hypot(who.e - e, who.n - n); if (d < R) people += 1 - d / R; }
    } catch { /* the roam being rebuilt is heard on the next read */ }
  }
  // T-4121: and the engines' beats, whistles and lifting valves (trains-1871.js heard).
  let engines = null;
  try { engines = api.trains1871?.heard?.(eye.x, eye.y, eye.z) ?? null; } catch { /* a layer being replaced is heard on the next read */ }
  // T-4175: the ball game's bat, catches, umpire's calls and cheers (main.js ballGameRunner heard).
  let ball = null;
  try { ball = api.ballGame?.heard?.(eye.x, eye.y, eye.z) ?? null; } catch { /* a stage being rebuilt is heard on the next read */ }
  // T-4171: the fire department's steamers, their pumps at work and their whistles.
  let steamers = [];
  try { steamers = api.fireEnginesHeard?.(eye) ?? []; } catch { /* a stage being rebuilt is heard on the next read */ }
  // T-4175 (round four): and the ball game's stands between the plays (ball-crowd-1871.js heard).
  let stands = null;
  try {
    const st = api.humans?.shown === false ? null : api.ballCrowd?.heard?.(e, n);
    if (st) stands = { people: st.people, d: st.d, at: { x: st.e, y: (api.terrain?.surfaceHeight?.(st.e, st.n) ?? 0) + 2, z: -st.n } };
  } catch { /* the crowd being rebuilt is heard on the next read */ }
  return { fire, heaps, ruins: !!after, engines, ball, stands, steamers, diggers: diggers.sort((u, w) => u.d - w.d),
    crowd: { people, runners, frontM: fire?.nearest ?? Infinity, minute: after ? null : fire?.minute ?? null } };
}
// Both fairs draw nearby outdoor figures and a crowd. Count each visitor
// by proximity within 40 m for voices and within 15 m for footsteps.
function fairCrowdHeard(eye) {
  const e = eye.x, n = -eye.z;
  let people = 0, near = 0;
  try {
    for (const a of api.humans?.actors ?? []) {
      if (!a?.root?.visible || a.indoors) continue;
      const d = Math.hypot(a.e - e, a.n - n);
      if (d < 40) people += 1 - d / 40;
      if (d < 15) near += 1 - d / 15;
    }
    people += api.crowd?.heard?.(40)?.people ?? 0;
    near += api.crowd?.heard?.(15)?.people ?? 0;
  } catch { /* a layer being replaced is heard on the next read */ }
  return { people, near };
}
// T-4416: in 1893 the launches, Midway and band stands have their own sounds.
const launchTrack = new Map();
function fairHeard1893() {
  const eye = api.camera?.position, ctx = api.contextCity;
  if (!eye || !ctx?.doc) return null;
  const { people, near } = fairCrowdHeard(eye);
  const now = performance.now() / 1000, launches = [];
  for (const l of ctx.fairLaunches ?? []) {
    const at = new THREE.Vector3(...l.at).applyMatrix4(l.mesh.matrixWorld);
    const last = launchTrack.get(l), dt = last ? now - last.t : 0;
    const speed = last && dt > .05 ? at.distanceTo(last.at) / dt : last?.speed ?? 0;
    if (!last || dt > .05) launchTrack.set(l, { at, t: now, speed: speed < 20 ? speed : 0 });
    launches.push({ x: at.x, y: at.y, z: at.z, speed: launchTrack.get(l).speed });
  }
  // T-4441: the fair's trains, each car where its body is and how fast it goes.
  const trains = [];
  for (const { kind, service } of ctx.fairTrains ?? []) {
    try {
      for (const c of service.cars?.() ?? []) {
        const b = c.body ?? c;
        if (Number.isFinite(b.e) && Number.isFinite(b.n)) trains.push({ kind, x: b.e, y: (b.y ?? c.y ?? 0) + 1.5, z: -b.n, speed: Math.abs(c.speed ?? 0) });
      }
    } catch { /* a service being rebuilt is heard on the next read */ }
  }
  // T-4428: the fireworks show under way, its clock and where it is fired from (fireworks-1893.js).
  return { doc: ctx.doc, people, near, launches, trains, fireworks: ctx.fireworks?.state ?? null };
}
const gesture = createGestureGate({ journey, tagEl: document.getElementById('look-tag'),
  onGesture: () => { void loadSound().then((sound) => sound?.sync()); },
  // T-3922 (the owner, 2026-11-30, iPhone: "if I move to an app and back the audio ends … I can
  // click listen and it still does not work"): every tap after the first wakes sound, and a tap
  // that finds the context stuck makes a new one. Inside that tap the buses move to it and the
  // voice under way follows, at the same moment in its clip.
  onRenew: () => { api.sound?.sync(); api.narration?.renew?.(); },
  onWake: () => { api.sound?.wake?.(); } });
api.gesture = gesture;
// T-3532: the arrival's explicit speaker control works while the scene is loading.
// T-3571: the Navigator's MUTE ALL and MUTE MUSIC keys flip the same levels (sound-keys.js).
const soundToggle = document.getElementById('arrival-sound');
const muteKeys = [['nav-mute-all', MUTE_KEYS.all, 'nav.mute.all'], ['nav-mute-music', MUTE_KEYS.music, 'nav.mute.music'],
  ['nav-mute-narration', MUTE_KEYS.narration, 'nav.mute.narration']]
  .map(([id, key, str]) => ({ el: document.getElementById(id), key, str })).filter(k => k.el);
function soundNow() {
  let saved = {};
  try { saved = JSON.parse(localStorage.getItem('chicago4d.settings') || '{}'); } catch {}
  return { saved, current: api.hud?.settings ?? arrivalSoundSettings ?? soundLevelsFrom(saved) };
}
// Kevin, 2026-12-14: "the volume on off button did not seem to work during loading". With Sound
// off and the launch page's music on, that music plays on through the trip (transit-music.js), so
// the speaker showed "off" over music, and a press only turned Sound on and off under it. Now the
// speaker reads what is heard, and a press while the launch page's music plays silences the trip.
let tripMuted = false;
function launchMusicOn() { try { return localStorage.getItem('chicago4d.launch.music'); } catch { return null; } }
const launchHeard = (current) => launchCarries({ settings: current, launchMusic: launchMusicOn(), tripMuted,
  landed: !!api.transitMusic?.state?.landed });
function paintSoundToggle() {
  const { current } = soundNow();
  const on = current.soundMaster > 0 || launchHeard(current);
  if (soundToggle) {
    soundToggle.setAttribute('aria-pressed', String(on));
    soundToggle.setAttribute('aria-label', on ? 'Mute audio' : 'Enable audio');
    soundToggle.title = on ? 'Mute audio' : 'Enable audio';
  }
  api.ring?.paint({ sound: !isMuted(current, MUTE_KEYS.all), music: !isMuted(current, MUTE_KEYS.music) && !isMuted(current, MUTE_KEYS.all) });
  for (const k of muteKeys) {
    const muted = isMuted(current, k.key);
    k.el.setAttribute('aria-pressed', String(muted));
    k.el.title = t(muted ? `${k.str}.off` : k.str);
  }
}
function flipSoundKey(key) {
  // Resume synchronously inside the trusted click, before the dynamic import.
  gesture.unlockAudio();
  const { saved, current } = soundNow();
  // Muting mutes the trip whichever music it is: with Sound on over the launch page's music, turning
  // Sound off alone handed the trip back to that music (Kevin, 2026-12-26).
  const launchPlaying = launchHeard(current);
  if (key === MUTE_KEYS.all && (launchPlaying || current.soundMaster > 0)) tripMuted = true;
  if (key === MUTE_KEYS.all && launchPlaying) {
    paintSoundToggle();
    transitLevelAt = -Infinity; api.transitMusic?.sync();
    return;
  }
  const change = flipSound({ ...saved, ...current }, key);
  arrivalSoundSettings = { ...current, ...change };
  if (api.hud?.settings) Object.assign(api.hud.settings, change);
  try { localStorage.setItem('chicago4d.settings', JSON.stringify({ ...saved, ...arrivalSoundSettings })); } catch {}
  const slider = document.getElementById(`s-sound-${key.replace(/^sound/, '').toLowerCase()}`);
  if (api.hud && slider) { slider.value = String(change[key]); slider.dispatchEvent(new Event('input', { bubbles: true })); }
  paintSoundToggle(); void loadSound().then(sound => sound?.sync());
  transitLevelAt = -Infinity; api.transitMusic?.sync();
}
soundToggle?.addEventListener('click', () => flipSoundKey(MUTE_KEYS.all));
for (const k of muteKeys) {
  // The keys sit in the Navigator's head: a press must not start a sheet drag, and a tap
  // must not reach the head's own "open when docked" tap (as the close key, T-2742).
  k.el.addEventListener('pointerdown', (e) => e.stopPropagation());
  k.el.addEventListener('click', (e) => { e.stopPropagation(); flipSoundKey(k.key); });
}
paintSoundToggle();

if (document.documentElement.dataset.transfer === 'true') void loadSound(true);
Object.defineProperty(api, 'audio', { get: () => gesture.audio, enumerable: true, configurable: true });
// T-2624: the page's static words from the string table, before anything paints over them.
applyStrings(document);
// T-2658: each researched setting's "Why?" opens its bubble of 40 words at most; Researcher
// mode, which puts the button away for the full essay, closes an open one.
// T-3889: the arrival as a time portal. The ticker's year is the one clock: it sets the portal's
// era colours and the stream's NOW row (js/time-portal.js), and each era's theme from the score
// fades in as the ticker enters it (js/transit-music.js), only when Sound is on or the launch
// page's music was playing as the visitor left it. Both let go on landing.
let transitLevelAt = -Infinity, transitLevelNow = 0;
api.transitMusic = createTransitMusic({ targetYear: CIVIL_YEAR ?? 1835,
  catalogUrl: new URL('../audio/catalog.json', import.meta.url),
  level: () => {
    const at = performance.now();
    if (at - transitLevelAt > 500) {
      transitLevelAt = at;
      let launchMusic = null, launchVolume = null;
      try { launchMusic = localStorage.getItem('chicago4d.launch.music'); launchVolume = localStorage.getItem('chicago4d.launch.musicVolume'); } catch { /* private mode */ }
      transitLevelNow = document.hidden ? 0 : transitLevel({ settings: soundNow().current, launchMusic, launchVolume, tripMuted });
    }
    return transitLevelNow;
  } });
api.portal = createTimePortal({ el: document.getElementById('time-portal'),
  nowYearEl: document.getElementById('arrival-now-year'), music: api.transitMusic });
bootController.on('ready', () => { api.portal?.land(); paintSoundToggle(); });
bootController.on('error', event => { if (event?.phase?.essential !== false) api.transitMusic?.stop(); });
const arrival = createArrival({
  boot: bootController,
  journey,
  deviceEl: gate.querySelector('.gate-card'),
  destinationEl: document.getElementById('arrival-destination'),
  announceEl: document.getElementById('arrival-announce'),
  // T-3437: the ARRIVED stamp names the Season's day (a stored winter lands on 15 February).
  targetDate: () => api.season?.date ?? seasonDate(api.season?.current ?? 'summer', api.scene?.target_date),
  targetYear: YEAR,
  titleEl: document.getElementById('gate-title'),
  contentOptions: {
    seed: new URLSearchParams(location.search).get('seed') ?? Math.random(),
    warm: (() => { try { return sessionStorage.getItem(`c4d.loading.build.${YEAR}`) === VERSION; } catch { return false; } })(),
  },
  yearEl: document.getElementById('arrival-year'),
  phaseEl: gateSub,
  cardEl: document.getElementById('arrival-card'),
  barEl: gateBar,
  buttonEl: gateBtn,
  forecast: bootForecast,
  headlineEl: document.getElementById('arrival-headline'),
  // T-2612: the log is the telemetry's (one line per boot phase, from the deck), so the
  // arrival no longer files its status cards there.
  logEl: null,
  lampsEl: document.getElementById('arrival-lamps'),
  readoutEl: document.getElementById('arrival-readout'),
  observatoryEl: document.getElementById('gate-observatory'),
  detailsEl: document.getElementById('gate-details'),
  detailEl: document.getElementById('gate-detail'),
  onYear: year => { api.portal?.year(year); api.timeStream?.passYear(year); api.telemetry?.year(year); api.sound?.ticker(year); },
  onWelcome: () => api.welcome?.show(),
});
api.arrival = arrival;
// T-4188 (Kevin, 2026-12-13): the arrival IS the Navigator: its rail down the card's left side,
// lighting as the trip fills, and a tip card while you travel (js/gate-device.js). Presentation
// only, so a failure here leaves the arrival as it was.
try {
  const card = gate.querySelector('.gate-card');
  const gateRail = mountGateRail({ card, apps: appsForScene(YEAR), year: CIVIL_YEAR ?? YEAR });
  const gateTips = mountTips({ host: card, after: card?.querySelector('.arrival-instrument'),
    touch: () => document.body.classList.contains('touch-first') });
  const lightRail = () => gateRail?.progress((Number(gateBar?.getAttribute('aria-valuenow')) || 0) / 100);
  if (gateRail && gateBar) new MutationObserver(lightRail).observe(gateBar, { attributes: true, attributeFilter: ['aria-valuenow'] });
  bootController.on('ready', () => { gateRail?.arrived(); gateTips?.stop(); });
  api.gateDevice = { rail: gateRail, tips: gateTips };
} catch (err) { problems.push(`gate device: ${err?.message ?? err}`); }
// Start alongside scene loading; optional presentation never joins the ready barrier.
if (YEAR === '1835') void arrival.content?.load(new URL('loading/statuses.json', resolveBases().dataBase));
// T-2611: the time-stream captions — this destination's deck of landmark years, shown as
// the ticker passes each (3 at most on a fast load, up to 8 on a slow one; a deck with a
// pool draws a fresh set each load and may show more on a slow one). Optional:
// the fetch never joins the ready barrier, and no deck simply shows no caption.
// T-2612: YEARS TO GO, the four named lamps and the log, over the same boot.
api.telemetry = createTelemetry({ boot: bootController, targetYear: CIVIL_YEAR ?? 1835,
  lampsEl: document.getElementById('arrival-lamps'), logEl: document.getElementById('arrival-log'),
  yearsEl: document.querySelector('#arrival-readout [data-telemetry="years"]') });
api.timeStream = createTimeStream({ boot: bootController, forecast: bootForecast,
  el: document.getElementById('arrival-timestream'), sayEl: document.getElementById('arrival-timestream-say'),
  tapeEl: document.getElementById('arrival-tape'), onShow: caption => api.portal?.caption(caption),
  onDeck: deck => api.telemetry?.setDeck(deck), target: CIVIL_YEAR });
// The three fair scenes have no caption deck (tools/check_timestream.py).
// Leave the optional ticker empty without requesting a missing file on each arrival.
if (!isFairScene(YEAR)) void api.timeStream.load(new URL(`timestream/${YEAR}.json`, resolveBases().dataBase));
bootController.on('ready', () => { try { sessionStorage.setItem(`c4d.loading.build.${YEAR}`, VERSION); } catch { /* optional */ } });
bootController.on('ready', () => crashGuard.live());
// A reset during download used to leave only graphics setup in the record.
// Sample the scene at most once per interval, never once per building.
let lastSceneStep = -Infinity;
bootController.on('phaseprogress', ({ phase, at }) => {
  if (phase.id !== 'scene' || document.hidden || at - lastSceneStep < BLACKBOX_SAMPLE_MS) return;
  lastSceneStep = at;
  blackbox.log('scene', { to: `${phase.unitsDone}/${phase.units}` });
});
bootController.on('phasestart', ({ phase }) => {
  if (phase.essential && !document.hidden) blackbox.log('phase', { to: phase.id });
});
bootController.on('ready', () => blackbox.log('ready'));
const bootCheckpoint = createCheckpoint();
// T-3867: A SEASON CHOSEN IN TOWN re-grows its trees on the Scene detail switch's
// 40 ms a frame, not the boot's 12 ms. The woods, the parkway trees and the front
// yards are rebuilt off scene while the town keeps drawing; on an integrated GPU a
// frame is ~70 ms, so 12 ms of growing per frame turned a Season from Settings, a
// jaunt or a spot link into minutes of the old leaves. The boot keeps its own.
const townCheckpoint = createCheckpoint({ budgetMs: 40 });

boot().catch((err) => {
  const active = bootController.phases.find(phase => phase.essential && phase.startedAt !== null && phase.endedAt === null);
  bootController.fail(active?.id || 'scene', err);
  api.error = String(err?.message || err);
  problems.push(`boot: ${api.error}`);
  // A year with no scene yet (a door such as /4d/1880/ that is ahead of the data)
  // is not a broken build, and should not read like one. T-2616: a year the Observatory
  // offers HAS a scene, so its scene file missing is a stalled jump, not an unbuilt year.
  const unbuilt = /^404\b/.test(api.error) && api.error.includes(`scenes/${YEAR}.json`)
    && !['1812', '1835', '1871', '1904'].includes(YEAR);
  // T-2616: the visitor reads "the jump stalled"; what failed goes under the folded details.
  arrival.fail(err, {
    message: isModuleLoadError(err) ? t('arrival.fail.module', {
      step: [active?.id ?? 'boot', err.layer].filter(Boolean).join(' / '), error: api.error,
    }) : t('arrival.fail.scene', { error: api.error }),
    headline: unbuilt ? t('arrival.fail.unbuilt', { year: YEAR }) : undefined,
  });
  console.error('[4D Chicago] boot failed', err);
});

/** T-3777: the longest the boot waits for cloud save's first sync, in ms. */
const CLOUD_WAIT_MS = 3000;

async function boot() {
  // T-3576: the sign-in gate, before a byte of the scene is asked for. Off (returns at
  // once, loads nothing) until js/sign-in-config.js names a Firebase project.
  api.signIn = await signInGate({ year: YEAR, gate });
  bugs.signedIn(api.signIn.account ?? null);
  // T-3603: "Signed in as … · Sign out" on the Settings card's You tab.
  showAccount(document, api.signIn.account);
  // T-3776: what the account keeps, and Delete my saved data (signs out after, so the next
  // entry does not write the visitor row straight back).
  showSavedData(document, api.signIn.account, { projectId: SIGN_IN.firebase?.projectId,
    after: async () => { try { await api.signIn.account.signOut(); } catch { /* already out */ } setTimeout(() => location.reload(), 2500); } });
  // T-3645: the reader's ages, kept on the account when someone is signed in; and the cards'
  // words at each age, fetched the first time a card opens.
  void syncReading({ account: api.signIn.account, projectId: SIGN_IN.firebase?.projectId });
  // T-3777: cloud save, behind T-3776's cloudFeatures switch. The first sync is waited for a
  // moment (never more than CLOUD_WAIT_MS), so the Settings and notebook another device left
  // are the ones the town reads; past that the town boots on this browser's copy.
  if (cloudSaveFor(api.signIn.account, SIGN_IN)) {
    const line = document.getElementById('s-cloud-save');
    api.cloudSave = startCloudSave({ account: api.signIn.account, projectId: SIGN_IN.firebase?.projectId,
      sources: [fieldNotebook, metFound], onStatus: (s) => { if (line) { line.hidden = false; line.textContent = cloudSaveLine(s); } } });
    await Promise.race([api.cloudSave.ready.catch(() => {}), new Promise((r) => setTimeout(r, CLOUD_WAIT_MS))]);
  }
  // T-3778: the class a student is in (Settings › About › Your class, Hand in in the notebook),
  // read once per visit, not waited for.
  void startClasses({ account: api.signIn.account, config: SIGN_IN, projectId: SIGN_IN.firebase?.projectId }).catch(() => {});
  setLevelsSource(() => loadSceneLevels(resolveBases().dataBase, YEAR));
  bootController.start('scene');
  const bases = resolveBases();
  const sceneReads = startSceneReads(YEAR, bases);
  await yieldToPaint();
  // T-4301: the timed sounds of people's recordings, one reader for the jaunts' hosts and the street.
  const lipTimings = () => (api.lipTimings ??= createLipTimings({ base: bases.dataBase }));
  const coarse = prefersTouch();
  /**
   * T-3575: a standalone VR headset (the Quest's browser, Pico's) reports a fine pointer
   * and a desktop-wide window, so it would boot as a computer; inside it is a phone. It
   * takes the phone's choices — tier, Sharpness, textures and the memory diet, people,
   * horses and carriages kept — and its controls stay the page's own until Enter VR.
   */
  const headset = isStandaloneHeadset(navigator.userAgent);
  // T-2559: read what the device offers and choose per device — see
  // device-profile.js. Before the scene is fetched, so a weak machine's tier
  // decides what is downloaded; a repeat visit reads its cached profile and pays
  // no benchmark. The touch screen still picks the controls and `lowSpec`; the
  // profile picks only the defaults below, and a stored choice beats both.
  const device = await profileDevice({ touch: coarse || headset, build: bootCell.build, storage: bootStorage,
    search: location.search });
  if (headset) device.headset = true;
  api.device = device;
  /**
   * T-3537: THE PHONE'S MEMORY DIET, ON EVERY DEVICE THAT NEEDS IT. Until this,
   * `coarse` (a touch screen) chose both the controls and how the page holds memory:
   * a phone lets go of its page arrays once the GPU has them (upload-release.js),
   * keeps decoded images as Blobs and builds its layers `lowSpec`. A desktop on
   * integrated graphics, whose GPU memory is the same system RAM the tab holds its
   * arrays in, kept both copies at Full and its tab died (the owner's Inspiron,
   * Intel UHD 630, "Aw, Snap" on 1904). So memory follows the device profile:
   * a touch screen, a computer the profile calls `weak` (integrated graphics among
   * its reasons, device-profile.js `sharesSystemMemory`), or any device that
   * already ran out of memory here (crash-guard.js's step-down, until the visitor
   * picks Scene detail or Sharpness again). The controls, the welcome and the
   * picks still follow `coarse`.
   */
  const lowMem = coarse || !!device.choice?.lowMemory || !!crashGuard.state.stepdown;
  api.lowMemory = lowMem;
  /**
   * T-4132 (Bill Tyre's PC at the Glessner House, 2026-12-10: 1904 died five times while it
   * loaded, at Light as at Balanced). A worker is a whole script engine inside the tab, and the
   * houses' textures were transcoded on four threads beside four job threads. A memory-saving
   * device runs two of each: the same work, a little slower, eight engines' room handed back.
   */
  const { bitness } = await readBitness();
  const browser32 = bitness === '32';
  const weakDesktop = isWeakDesktop(device, { coarse, headset });
  device.choice = arrivalChoice(device, YEAR, weakDesktop);
  const { singleWorker, paceGpu } = desktopBootPacing({ year: YEAR, weakDesktop, bitness, coarse });
  const lowMemWorkers = singleWorker ? 1 : lowMem ? LOW_MEMORY_WORKERS : null;
  if (lowMemWorkers) limitJobWorkers(lowMemWorkers);
  // T-4009: and lets an idle one go (`?rest=0` keeps them, the before).
  const workerRest = lowMemWorkers && params.get('rest') !== '0' ? WORKER_REST_MS : null;
  if (workerRest) restJobWorkers(workerRest);
  // T-3542: the horses' pictures are what keeping the teams on a phone costs it (six maps,
  // about 22 MB): on a memory-saving device each is redrawn at 512 px (1024 on a computer)
  // before the template is shared — blurrier up close, never gone (draft-horse-assets.js).
  if (lowMem) setDraftHorseTextureCap(coarse || headset ? 512 : 1024);
  // T-4036: a painted texture's canvas goes once the GPU holds it (canvas-release.js).
  setCanvasRelease(lowMem);
  // Resolve BEFORE the GLB fetch: a weak-machine boot must never download the
  // full inspection model simply to turn it down once Settings has mounted.
  // T-2547's step-down outranks everything; then the stored choice; then the
  // device profile (T-2559).
  let detailLevel = crashBoot.lowered.detail ? crashBoot.detail : (readDetailPreference() || device.choice.detail);
  api.bootDetail = detailLevel;
  /**
   * T-2598: texture residency — a house picture is on the GPU only within its tier's
   * reach of the eye and under its tier's budget (texture-residency.js). `?residency=0`
   * keeps every picture resident from boot, as before: the way the before is read.
   */
  const RESIDENCY_ON = params.get('residency') !== '0';
  let residency = null;
  const attachResidency = (group, eye, options) => {
    residency = null;
    api.residency = null;
    api.textureResidency = null;
    if (!RESIDENCY_ON) return;
    // `?residency-budget=<MiB>` overrides the tier's budget, for a tool reading what
    // the reach alone would hold.
    const budget = Number(params.get('residency-budget'));
    residency = createTextureResidency({ group, renderer, tier: detailLevel, closeImages: lowMem,
      releaseCompressedLevels: true,
      settings: budget > 0 ? { budgetBytes: budget * 1048576 } : null });
    residency.prime(eye, options);
    api.residency = residency.state;
    api.textureResidency = residency;
    adoptHungDoors();
  };
  // T-3557: the door leaves lifted out of the houses and hung to swing (house-doors.js, the
  // Glessner coach house) draw with the houses' own textures, outside the structures group.
  // Residency must swap them with the batches' or, drawn while the texture is away, they
  // upload its released levels and the house's painted wood comes back black.
  function adoptHungDoors() {
    if (!residency) return;
    for (const group of [api.houseDoors?.group, api.coachHouse?.group]) if (group) residency.adopt(group);
  }
  // Image sharpness for a visitor who never chose one: the profile's choice —
  // on a standard device the T-2110 default, Low on a phone and Medium on a
  // desktop (see sharpness.js).
  const qualityGuess = device.choice.sharpness;
  const bootQuality = crashBoot.lowered.quality ? crashBoot.quality
    : resolveSharpness(readQualityPreference(), coarse, qualityGuess);
  crashGuard.resolveGraphics({ detail: detailLevel, quality: bootQuality });
  blackbox.log('graphics', { to: `${detailLevel}@${bootQuality}` });
  const detailOpts = () => ({ detail: detailLevel });
  // T-3539: the loading screen's device panel — the Observatory's score, why it reads so
  // and what this boot will draw, from the settings in force (not only the profile's).
  try {
    api.arrivalDevice = paintArrivalDevice(document.getElementById('arrival-device'), {
      profile: device, detail: detailLevel, sharpness: bootQuality, lowMemory: lowMem,
      steppedDown: !!(crashBoot.lowered.detail || crashBoot.lowered.quality),
      chosen: !!(readDetailPreference() || Number(readQualityPreference()) > 0),
      keptAfter: (() => { try { const k = JSON.parse(localStorage.getItem('chicago4d.settings') || '{}')?.detailKept;
        return k?.kept === detailLevel && DETAIL[k?.wanted] ? k.wanted : null; } catch { return null; } })() });
  } catch (err) { console.warn('[arrival device]', err); }

  /**
   * MULTISAMPLING, ON EVERY DEVICE INCLUDING A PHONE (T-0157).
   *
   * This read `antialias: !coarse` from Milestone 0 — the first commit of this
   * renderer, before there was a town to look at — so every touch device drew
   * the whole reconstruction with no multisampling at all. Nobody had ever
   * measured what that costs a phone: T-0013 established that all 627
   * interior-flickering pixels at `from_above` are edges and that only sample
   * density touches them, but every one of its readings was taken at 1280×800
   * on the DESKTOP boot, where MSAA was already absorbing most of it.
   *
   * `tools/measure_phone_aa.mjs` measures the phone, at 390×780 in a context
   * with `hasTouch` — which the release gate uses and which `TIE_VIEWPORT=mobile`
   * does not, so the older instrument had been booting the desktop renderer in a
   * narrow window. Published mirror, 2 mm nudge, shadow map off, control and
   * return-to-pose both 0 px:
   *
   *              flicker px      HARD FLIPS (a pixel that moved ≥ 64 of 255)
   *   from_above   1056 → 2482        25 → 0
   *   lake_market  4843 → 7310       124 → 0
   *
   * READ THE SECOND COLUMN, AND NOTE THAT THE FIRST ONE ARGUES THE OTHER WAY.
   * The flicker COUNT — the number T-0013 and three boxes of ROADMAP quote —
   * goes UP by 135 % aerial and 51 % at eye height when MSAA is switched on,
   * because a partial resample touches more pixels than a whole flip does. A run
   * that had measured only the count would have refused this. What actually
   * happens is that the SEVERITY collapses: the worst per-pixel movement falls
   * 105 → 28 aerial and 140 → 37 at Lake and Market, the mean 15.6 → 6.8 and
   * 14.8 → 6.4, and every one of the 149 pixels that were swapping surface
   * outright stops doing it. That is precisely the difference between an edge
   * that crawls and an edge that is resolved.
   *
   * WHAT IT COSTS, AND THE HONEST LIMIT OF THAT FIGURE. Timed over the ten scene
   * anchors the release gate walks, clock held, A/B/A: **+56 % of a frame**
   * (24,457 → 43,283 ms summed, against a mean-of-A baseline), with the runner
   * itself drifting +26 % between its two A passes — so the true reading is
   * "roughly half a frame again", not a digit. It is measured through ANGLE's
   * SwiftShader, a SOFTWARE rasteriser, which resolves every sample on the CPU
   * with no tile memory: that is the harshest possible witness for this change
   * and the figure is an UPPER bound. **The cost on real phone silicon was not
   * measured and is not claimed.**
   *
   * The floor is untouched and the escape hatch already ships. A phone still
   * boots into the `light` scene-detail tier, unchanged; and Render quality in
   * Settings drops the pixel ratio to 1, which cuts the multisampled pixel count
   * by 56 % — measured at 4 stations rather than asserted, see STATUS.md.
   */
  /*
   * T-3728 (Bill's PC, 2026-11-23): a WEAK computer (the integrated-graphics class, Bill's
   * i5-10400 / UHD 630) draws without multisampling. Measured on that PC, 1904 Balanced:
   * standing 16.6 -> 20.2 fps, at jaunt stops 15.2-17.3 -> 17.2-18.4, over the closing
   * overlook 12.1-12.5 -> 13.2-14.6. Every other device keeps it, as T-0157 above set it.
   * `?msaa=1` keeps it on a weak computer too, for comparison. T-3736 makes it the Auto of
   * Settings › Graphics › Antialiasing, below.
   */
  /**
   * T-3736: Settings › Graphics › Antialiasing (graphics-settings.js). Auto is on, as above,
   * except on a weak computer, where it is off (about 3 fps standing on the owner's UHD 630
   * test PC); a visitor's On or Off beats Auto, and `?msaa=1` / `?msaa=0` beat both. The
   * context is made once, so a change takes effect on the next load and the Drawing now line
   * says so. `weakDesktop` is also what Auto's Fast pacing reads (T-3728).
   */
  device.weakDesktop = weakDesktop;
  const { status: startup, options: rendererOptions } = await prepareRenderer({
    canvas: document.getElementById('view'),
    antialias: resolveAntialias(readStoredSettings(), weakDesktop, params),
    powerPreference: 'high-performance',
    stencil: false,
  });
  const { canvas, antialias: multisample } = rendererOptions;
  if (startup === 'unavailable') throw new Error(t('arrival.fail.webgl'));
  if (startup === 'precision') throw new Error(t('arrival.fail.precision'));
  const renderer = new THREE.WebGLRenderer(rendererOptions);
  installDisposalSafeCompilation(renderer);
  if (lowMem) {
    releaseOnDeparture(window, renderer, coarse ? () => {
      retireJobWorkers();
      retireTextureWorkers();
      retireSceneBuffers(api.scene3d);
    } : null);
    recallHome?.onReturn(() => markVisitTransfer(window));
  }
  if (paceGpu) {
    // Seed three's unpack cache on the new context. Otherwise the first card or
    // sign copy asks the driver for all five defaults mid-walk (2.36 s on UHD 630).
    const gl = renderer.getContext();
    for (const key of [gl.UNPACK_ROW_LENGTH, gl.UNPACK_IMAGE_HEIGHT, gl.UNPACK_SKIP_PIXELS,
      gl.UNPACK_SKIP_ROWS, gl.UNPACK_SKIP_IMAGES]) renderer.state.pixelStorei(key, 0);
  }
  // T-4009: what an iPhone or a Mac needs so a `flat` varying costs it nothing. The black box says
  // which it got, so a phone's own log tells whether the browser could be asked.
  blackbox.log('flat', { to: useFirstVertex(renderer.getContext()) });
  // T-4009: a memory-saving device keeps no program's source once it is linked (shader-release.js).
  // `?shaders=keep` leaves them, for comparison.
  if (lowMem && params.get('shaders') !== 'keep') api.shaderRelease = releaseShadersOnDelete(renderer.getContext());
  // T-4009: on a memory-saving device the arrays a layer keeps only for a rare reader (the
  // 1871 city's, for the fire and a tap) are read back off the GPU when asked instead of kept.
  const signBytes = paceGpu && YEAR === '1871' ? 4 << 20 : 0;
  if (lowMem && params.get('readback') !== '0') setReadBackContext(renderer.getContext(), { signBytes });
  // T-4163: a desktop reads the 1871 city back too (every array, none dropped: readBackAfterUpload).
  const desktopReadBack = !lowMem && String(YEAR) === '1871' && params.get('readback') !== '0';
  if (desktopReadBack) setReadBackContext(renderer.getContext(), { signBytes });
  /**
   * T-2716. The renderer's own `render`, taken before anything can swap it: the
   * flora's near deal pass is PLACEMENT, not a frame, and harnesses that hold or
   * time the frames by replacing `renderer.render` (the smoke's `holdDraws`,
   * `measure_walk_frames.mjs`) must neither skip it nor count it as a draw.
   */
  const placementRender = renderer.render.bind(renderer);
  // T-3728 (Bill's PC, 2026-11-23): three reads every new program's three info logs back from
  // the driver to look for errors (`checkShaderErrors`), which ANGLE on D3D11 answers slowly.
  // A weak computer skips the reading; the shaders are the same ones every other device and the
  // gate check, so an error would show there. `?shadercheck=1` reads them there too.
  if (weakDesktop && params.get('shadercheck') !== '1') renderer.debug.checkShaderErrors = false;
  /**
   * T-2970. What the GL driver receives, which is what every draw budget is held
   * to: `renderer.info.render.calls` counts a BatchedMesh's multi-draw as one call
   * where the driver gets one draw per kept instance (driver-draws.js).
   */
  const driverDraws = countDriverDraws(renderer);
  api.driverDraws = driverDraws;
  /**
   * The boot-time ratio. Note that this is superseded a few hundred lines below
   * by `renderer.setPixelRatio(Math.min(dpr, quality))` once the visitor's
   * stored settings are read. Until T-2110 the shipped default of `quality` was
   * **1.5 on both platforms**; since the owner's answer there it is the device
   * guess `qualityGuess` — **1 on a phone, 1.5 on a desktop** — and this boot
   * ratio is that same guess, so a fresh visitor's first frames are drawn at the
   * ratio they keep rather than snapping down once the HUD mounts.
   * T-0157's premise held that a phone was capped at 1.5 "rather than 2"; what
   * the renderer actually reports is 1.5 on a phone at dpr 2 and 1.0 on a
   * desktop at dpr 1, which is the phone supersampling MORE than the desktop.
   */
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, bootQuality));
  /**
   * T-2555, THE FRAME GOVERNOR (frame-governor.js). The visitor's Sharpness is
   * the CEILING: `sharpnessCap` is the ratio they chose, and the ratio drawn is
   * that times the governor's scale, which is 1 at rest and under Fixed. Every
   * place that used to set the pixel ratio sets the cap through
   * `applySharpness`, and the ratio itself is only ever written when it changes
   * — `setPixelRatio` resizes the drawing buffer even to the same size.
   */
  let sharpnessCap = renderer.getPixelRatio();
  let graphicsQuality = bootQuality;
  const governorLine = document.getElementById('governor-line');
  // T-3728: a weak computer (Bill's integrated-graphics class) draws every moving
  // frame at a lower resolution and the sun's shadow every second moving frame,
  // and its still frames a little softer too (captures and photos stay full),
  // rather than losing anything; a phone or headset keeps the governor as it was.
  // T-3736: that is Settings' Fast pacing now — Auto's pick on a weak computer, and
  // anyone's to choose (graphics-settings.js resolvePacing).
  const bootPacing = resolvePacing(readStoredSettings(), weakDesktop);
  // T-3736: the Drawing now line — detail, sharpness moving and still, antialiasing.
  let drawingQuality = null;
  const paintDrawing = (state = governor.state) => {
    if (!governorLine) return;
    governorLine.textContent = describeDrawing({ detail: detailLevel, state, multisample,
      quality: drawingQuality ?? sharpnessCap, pendingAntialias: resolveAntialias(readStoredSettings(), weakDesktop, params) ? 'on' : 'off',
      weakScale: GOVERNOR.weakScale, weakStillScale: GOVERNOR.weakStillScale })
      // T-4174: and Ultra's light, when it is drawn.
      + (ultraWanted({ on: ultraOn, detail: detailLevel }) ? ` ${t('settings.graphics.now.ultra')}` : '');
  };
  // T-4327 (H42): one clock for the governor's and the crowd's optional detail, so a raise by one
  // waits while the other's change settles and a raise that fails backs off (detail-stager.js).
  const detailStager = createDetailStager();
  const governor = createFrameGovernor({ tier: detailLevel, weak: bootPacing === 'fast',
    enabled: bootPacing !== 'fixed', onChange: (state) => paintDrawing(state), stager: detailStager });
  // T-4038: a contrast-adaptive sharpen (sharpen.js) on a frame the governor draws below
  // the Sharpness above, so the stretch to the window costs less of the town's detail.
  const sharpen = createSharpen(renderer, { smoothEdges: weakDesktop && !multisample });
  let sharpenOn = resolveSharpen(readStoredSettings().sharpen, params.get('sharpen'));
  // T-4174: Ultra (ultra.js) — ambient occlusion, reflections on water and a finer sun shadow map
  // on top of Full, for a computer that is not saving memory, and only where the visitor picked it.
  device.ultraEligible = ultraEligible({ coarse, headset, lowMem, weak: weakDesktop });
  // Read by the asset factories at creation time through the existing visit handle.
  api.streetRealism = resolveStreetRealism(params, {
    eligible: device.ultraEligible, detail: detailLevel, touch: device.touch, year: YEAR,
  });
  let ultraOn = resolveUltra(readStoredSettings().ultra, params.get('ultra'), device.ultraEligible);
  // Per-visit Ultra trials. Never persist a capture treatment as a user setting.
  const streetLook = {
    cinema: device.ultraEligible && params.get('grade') === 'cinema',
    contacts: device.ultraEligible && params.get('contacts') === '1',
    indirect: device.ultraEligible && params.get('indirectAO') === '1',
  };
  // T-4292: nearby photo-face pages (photo-face-pages.js). Four at once on a computer Ultra is
  // offered to that is strong or has Ultra on; one on every other device, as before. No setting
  // of its own: it follows the profile and Ultra, and turning Ultra off lets the extra pages go.
  // T-4291 (People H05): the people's own budget, on the same Ultra (device-profile.js
  // resolvePeopleBudget): Ultra drawn on a strong computer draws the people by PEOPLE_ULTRA;
  // everywhere else, and on the way back, each tier's own people exactly. It is applied again
  // wherever Ultra, the detail or a headset session changes, and carries T-4292's face pages.
  let peopleBudget = null;
  const applyPeopleBudget = () => {
    peopleBudget = resolvePeopleBudget({ detail: detailLevel, ultraOn, ultraEligible: device.ultraEligible,
      cls: device.cls, touch: !!device.touch, coarse, headset, xr: !!renderer.xr?.isPresenting });
    setHumanPeopleBudget(peopleBudget);
    setPhotoFaceCapacity({ capable: peopleBudget.portraits.capable });
    return peopleBudget;
  };
  applyPeopleBudget();
  renderer.xr?.addEventListener?.('sessionstart', applyPeopleBudget);
  renderer.xr?.addEventListener?.('sessionend', applyPeopleBudget);
  // A lost context keeps every page; its return re-uploads them from their kept images.
  watchPhotoContext(renderer.domElement);
  api.photoFaces = () => photoFaceTextureStats();
  const lighting = streetLightingFor(YEAR, params, device.ultraEligible);
  let streetMode = lighting;
  // T-4696, T-4697. The Ultra pass alone consumes these effects.
  const { brickBounce, sunHaze } = api.streetRealism;
  const optics = brickBounce || sunHaze
    ? (await import('./street-optics.js')).createStreetOptics(THREE, { brickBounce, sunHaze }) : null;
  const ultra = createUltra(renderer, { multisample, prairieLight: lighting === 'combined', optics });
  const gaslight = YEAR === '1871' && device.ultraEligible && params.get('gaslight') === '1'
    ? (await import('./gaslight-1871.js')).createGaslight() : null;
  /** A memory-saving device's 1933, stored compactly before it is first drawn (`?compact=0`: as built). */
  async function packCity(city) {
    if (!lowMem || String(YEAR) !== '1933' || !city?.group || params.get('compact') === '0') return city;
    // (a dropped line leaves the city as it was built)
    const { compactCity1933 } = await import('./compact-city-1933.js').catch(() => ({}));
    if (compactCity1933) api.compactCity = await compactCity1933(city.group, bootCheckpoint);
    return city;
  }
  function prepareCity(city) {
    if (lighting !== 'original' && (YEAR === '1871' || fairScene || YEAR === '1933')) lightContext(city.group);
    gaslight?.prepare(city.group);
    return city;
  }
  const ultraShadow = (level) => ultraOn && level === 'full';
  let resizeSince = null;
  function applySharpness(value) {
    if (value !== undefined) {
      graphicsQuality = value;
      sharpnessCap = Math.min(window.devicePixelRatio || 1, value);
    }
    const ratio = sharpnessCap * governor.scale;
    const changed = Math.abs(ratio - renderer.getPixelRatio()) > 1e-9;
    // Resizing the canvas drains queued work on Intel. During a walk,
    // keep drawing at the current size while the previous frame finishes.
    // Use the bounded read-back wait. A capture or setting acts immediately.
    if (changed && paceGpu && value === undefined && governor.fast && governor.scale < 1
        && renderer.getPixelRatio() < sharpnessCap) {
      resizeSince ??= performance.now();
      if (deferGpuRead(renderer.getContext(), resizeSince)) return renderer.getPixelRatio() / sharpnessCap;
    }
    resizeSince = null;
    if (changed) renderer.setPixelRatio(ratio);
    return governor.scale;
  }
  // T-2572: a tap on the plank walks, fences and yard goods is answered by a
  // one-pixel id pass on this renderer, so a phone need not keep their triangles.
  setPickRenderer(renderer, paceGpu ? deferGpuRead : null);
  // T-2582: GPU-compressed library sheets. One KTX2 loader, detected once against
  // this renderer before any layer loads (ktx2.js); the `light` texture tier drops
  // each sheet's top mip. `?ktx2=0` keeps every sheet on its image path.
  initKTX2(renderer, { textures: device.choice?.textures, disabled: params.get('ktx2') === '0', workers: lowMemWorkers, browser32, restAfter: workerRest });
  api.ktx2 = ktx2State;
  // T-2599: whether procedural geometry is being built on workers, and how much.
  api.jobs = jobsState;
  // T-2547: a lost context is preventDefault'ed, said on a card, and reloads at most
  // once a session — only when the page has let go of what a restore would need.
  // T-2548: a closed building image is gone from the page as a released array is.
  const contextNeedsReload = () => {
    const released = uploadReleaseState();
    return released.attributes > 0 || released.images > 0 || released.compressed > 0;
  };
  let frameLoop = null;
  let contextPaused = false;
  // Cosmetic idles follow visible wall time; locomotion keeps its bounded steps.
  let visualClockReset = true;
  const resetVisualClock = () => { visualClockReset = true; };
  document.addEventListener('visibilitychange', resetVisualClock);
  window.addEventListener('pageshow', resetVisualClock);
  window.addEventListener('pagehide', resetVisualClock);
  // An ordinary reload is asynchronous. Never submit released arrays in the
  // old document between context restoration and that navigation, or after a
  // repeated loss which deliberately waits for the visitor's Reload choice.
  renderer.domElement.addEventListener('webglcontextlost', () => {
    visualClockReset = true;
    contextPaused = true;
    if (paceGpu) clearFrameEnd(renderer.getContext());
    renderer.setAnimationLoop(null);
  });
  renderer.domElement.addEventListener('webglcontextrestored', () => {
    visualClockReset = true;
    contextPaused = contextNeedsReload();
    if (!contextPaused && frameLoop) renderer.setAnimationLoop(frameLoop);
  });
  crashGuard.watchContext(renderer.domElement, {
    needsReload: contextNeedsReload,
    graphics: () => ({ detail: detailLevel, quality: graphicsQuality }),
    onReload: ({ detail, quality }) => blackbox.log('context-reload', { to: `${detail}@${quality}` }),
  });
  renderer.domElement.addEventListener('webglcontextlost', () => { blackbox.log('lost'); bugs.contextLost(blackbox.box); });
  renderer.domElement.addEventListener('webglcontextrestored', () => {
    useFirstVertex(renderer.getContext()); // a restored context starts from the defaults
    blackbox.log('restored');
  });
  setPickLog((kind, data) => blackbox.log(kind, data));
  api.pickResources = pickResources;
  const blackboxSize = new THREE.Vector2();
  let residentWalk = null; // T-3639: made with the scene, below
  blackboxSample = () => {
    const { render, memory } = renderer.info;
    renderer.getDrawingBufferSize(blackboxSize);
    const pose = api.walker?.state;
    // T-2828: the bytes behind those counts, as far as the page can read them (MB).
    // T-3639: from the last whole walk of the scene, which frames take a slice of at a time.
    const est = residentWalk?.last ?? null;
    return { calls: render.calls, draws: driverDraws.draws, tris: render.triangles, geo: memory.geometries, tex: memory.textures,
      progs: renderer.info.programs?.length ?? null,   // each is memory in the process iOS ends first (fire-lights.js)
      geoMB: est ? Math.round(est.geometry / 1048576) : null, texMB: est ? Math.round(est.textures / 1048576) : null,
      w: blackboxSize.x, h: blackboxSize.y, ratio: +renderer.getPixelRatio().toFixed(2),
      heap: performance.memory ? Math.round(performance.memory.usedJSHeapSize / 1048576) : null,
      at: pose ? `${Math.round(pose.e)},${Math.round(pose.n)}` : null };
  };

  const scene3d = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(62, 1, NEAR.min, YEAR === '1871' ? 28000 : 3000);
  // T-3639: the black box's byte estimate, walked half a millisecond a frame (resident-estimate.js).
  residentWalk = createResidentWalk(scene3d, renderer, { everyMs: BLACKBOX_SAMPLE_MS });
  // T-2113. While the welcome is up the walk is held, so the town under it is
  // drawn only when something it is made of has changed — see gate-frame.js.
  const gateFrame = createGateFrame({ renderer, scene: scene3d, camera });

  // T-4808: the normal frame loop starts too late to sample an interrupted
  // arrival. Read the existing counters only while the loader is visible.
  const sampleArrival = () => { if (!document.hidden) blackbox.tick(); };
  sampleArrival();
  const sampling = setInterval(sampleArrival, BLACKBOX_SAMPLE_MS);
  const stopSampling = () => clearInterval(sampling);
  bootController.on('ready', stopSampling);
  bootController.on('error', ({ phase }) => { if (phase.essential) stopSampling(); });
  window.addEventListener('pagehide', stopSampling, { once: true });

  // T-2693: on desktop the prebuilt tiles start downloading now so they
  // arrive under the scene phase; createTerrain uploads them in the ground GLB's
  // place when they are this page's, and loads the GLB otherwise. Never rejects.
  const groundPrebuilt = stageLayer(() => fetchPrebuiltGround({ dataBase: bases.dataBase, year: String(YEAR), build: pageBuild() }), coarse);
  // T-2709: and the distant base, laid over frontage's crossings and cut at publish.
  const basePrebuilt = stageLayer(() => fetchPrebuiltBase({ dataBase: bases.dataBase, year: String(YEAR), build: pageBuild() }), coarse);
  const loaded = await loadScene(YEAR, bases, {
    reads: sceneReads,
    onProgress: (done, total) => bootController.progress('scene', done, total),
    version: VERSION_REQUEST,
    detail: detailLevel,
    // Re-fetch/revalidate through the normal HTTP path on a detail switch. Every
    // device avoids retaining a complete raw GLB beside its parsed scene and GPU.
    keepAssetBytes: false,
    // A phone can release every decoded image; desktop releases compressed levels
    // only, so keep encoded recovery bytes only for the images that can need them.
    // Desktop regular images remain decoded and can be restored directly.
    keepEncodedImages: RESIDENCY_ON ? (lowMem ? true : 'compressed') : false,
    // T-3454: and a phone keeps them as Blobs, whose bytes are held outside the tab.
    encodedImagesAsBlobs: lowMem,
    pool: sceneWindow(coarse, params, bootPoolFromSearch(location.search)),
  });
  const inspectionLod = hasInspectionLod(loaded.registry.get('glessner_house'));
  const detailLevels = inspectionLod ? { ...DETAIL,
    full: { ...DETAIL.full, triangles: GLESSNER_V4_FULL_TRIANGLES,
      declared: GLESSNER_V4_FULL_TRIANGLES,
      measured: 'Selected Glessner v4 inspection and T-3084 Brougham; fresh 4,654,565 at Full, priced at 4.7M. See GLESSNER_V4_FULL_TRIANGLES.' },
    light: { ...DETAIL.light, triangles: GLESSNER_V4_LIGHT_TRIANGLES,
      declared: GLESSNER_V4_LIGHT_TRIANGLES,
      measured: 'Glessner courtyard inspection; see T-2218 at GLESSNER_V4_LIGHT_TRIANGLES.' },
  } : DETAIL;
  // T-3971: a year with its own Full/Balanced ceilings (1871) reads them here; Light never
  // moves. Kept apart from `detailLevels`, whose declaration T-3084's policy gate slices.
  const sceneDetailLevels = yearDetailLevels(detailLevels, YEAR);
  // Which structure version the address asked for and what it got — the HUD chip and
  // the smoke both read it. A fallback is carried here as `notice`, NOT pushed onto
  // `problems`: an unknown label is the visitor's typo, not a defect in the build.
  api.structureVersion = loaded.versionState;
  bootController.end('scene');
  bootController.start('terrain');
  await yieldToPaint();
  problems.push(...loaded.problems);
  // T-4398 (the owner, 2026-12-18: "default to a day with everything active ... and also let
  // visitor change day"): the 1893 fair opens on 8 July, or on the fair day the address or this
  // tab asked for. Its buildings stay checked against 1 July (checked_date); the calendar draws
  // the dated changes (fair-calendar-1893.js), and everything that reads the scene's day (the
  // sun, the chip, the Season, cards) reads the fair day.
  const fairScene = is1893(YEAR);
  let fairDayAsked = false;
  if (fairScene) {
    let stored = null;
    try { stored = window.sessionStorage.getItem(FAIR_DAY_KEY); } catch { stored = null; }
    const day = setFairDay(fairDayFrom(location.search, stored));
    fairDayAsked = day !== FAIR_1893.visit || isFairDay(params.get('day')) || isFairDay(stored);
    loaded.scene.checked_date ??= loaded.scene.target_date;
    loaded.scene.target_date = day;
  }
  api.scene = loaded.scene;
  api.datum = loaded.datum;
  /**
   * T-1739 — WHICH OF THE TOWN'S LAYERS THIS SCENE DRAWS, from the scene file's own
   * `layers` list. Every derived layer below (the streets, the fences and the ground
   * inside them, the signs, the goods, the walks, the docks, the boats, the wells,
   * the plants and trees) and the residents' directory is authored for ONE date,
   * 1 July 1835, in directories that carry no date of their own. So a second scene
   * cannot simply inherit them: the 1904 scene on Prairie Avenue would stand an 1835
   * fence and an 1835 prairie on ground graded thirty years after the fire. A layer
   * the scene does not list is handed no data base, and each module's own "nothing
   * to draw" answer — the one it already gives a failed fetch — is what mounts, with
   * the note it would have raised kept out of `problems`, because leaving out a layer
   * the scene never asked for is not a defect. Nothing is fetched for it at all.
   */
  const sceneLayers = new Set(Array.isArray(loaded.scene.layers) ? loaded.scene.layers : []);
  const draws = (layer) => sceneLayers.has(layer);
  const layerBase = (layer) => (draws(layer) ? bases.dataBase : null);
  const layerProblems = (layer) => (draws(layer) ? problems : []);
  // T-3732: a listed layer's module starts downloading now, beside the boot's other fetches, so
  // importing it on demand costs the year that draws it no round trip at its turn (an import of
  // the same module is fetched once); the year that does not list it never asks for it.
  for (const layer of Object.keys(LAYER_MODULES)) if (draws(layer)) void loadLayer(layer).catch(() => {});
  api.sceneLayers = [...sceneLayers];
  // T-2677: on desktop the prebuilt timber starts downloading now so
  // it arrives under the phases ahead of the layer instead of after them. It
  // resolves `{ why }` rather than rejecting, and the layer builds its own then.
  const frontagePrebuilt = stageLayer(() => draws('frontage')
    ? fetchPrebuiltFrontage({ dataBase: bases.dataBase,
      year: String(loaded.scene.scene_id ?? loaded.scene.id ?? loaded.scene.year), build: pageBuild() })
    : null, coarse);
  // T-2710: and the road's surfaces at this detail's layout, which createStreets
  // batches instead of laying when they are this page's. Resolves `{ why }` too.
  const streetsPrebuilt = stageLayer(() => draws('streets')
    ? fetchPrebuiltStreets({ dataBase: bases.dataBase,
      year: String(loaded.scene.scene_id ?? loaded.scene.id ?? loaded.scene.year), build: pageBuild(), ...detailOpts() })
    : null, coarse);
  // T-2711: and the yards' five surfaces, which the fenced ground uploads in place
  // of laying them (yards.js § THE YARDS, PREBUILT). Never rejects.
  const yardsPrebuilt = stageLayer(() => draws('enclosures')
    ? fetchPrebuiltYards({ dataBase: bases.dataBase,
      year: String(loaded.scene.scene_id ?? loaded.scene.id ?? loaded.scene.year), build: pageBuild() })
    : null, coarse);
  /**
   * T-1740 — AND THE DRAWER FOLLOWS THE SAME LIST. The sections and Evidence topics
   * below read the 1835 town's records just as the drawn layers do — its residents,
   * its firms, its animals and plants, its census, its research record of buildings
   * left out — so the 1904 scene was offering 1,421 households of 1835, 286 of its
   * firms and its order book under a 1904 badge. Each one is now offered only by a
   * scene that lists the layer it reads; one that does not gets no tab, no tile and
   * no fetch, rather than a panel saying it failed to load.
   */
  const DRAWER_TABS = { people: 'residents', businesses: 'businesses' };
  const DRAWER_TOPICS = {
    city: 'residents', population: 'residents', orderbook: 'residents',
    fauna: 'fauna', plants: 'flora', exclusions: 'exclusions', uncertain: 'exclusions',
  };
  const notListed = (map) => Object.keys(map).filter((id) => !draws(map[id]));
  api.drawerOmitted = { tabs: notListed(DRAWER_TABS), topics: notListed(DRAWER_TOPICS) };
  api.registry = loaded.registry;
  // The survey junctions the Go-to menu offers, from the same list the menu is
  // built from. Exposed because the smoke asserted the menu's junction count
  // against a LITERAL 4, so committing a fifth control point failed a gate that
  // was measuring nothing: the intersections are compiled into the sidecar index
  // from data/traces/street_control.json on every check, and the count is
  // therefore data, not a constant. Same shape as `scene.anchors`, which the
  // next assertion in that block already reads (T-0245).
  api.intersections = loaded.index?.intersections ?? [];

  // A phone has the Great Fire's four lights in 1871 from here, dark (fire-lights.js): one set of
  // programs is built, where building the fire's own after the welcome doubled them. Before the
  // first layer settles, which compiles. `?firelights=0` leaves them out, for comparison.
  let restingFireLights = null;
  // On 32-bit desktops changing the light count mid-walk also relinks
  // shadow programs. Use one rig and pace the uploads below.
  if (YEAR === '1871' && lowMem && params.get('firelights') !== '0') {
    restingFireLights = (await import('./fire-lights.js')).createFireLights();
    scene3d.add(restingFireLights.rig);
  }
  const world = createWorld({
    renderer, scene: scene3d, sceneJson: loaded.scene, datum: loaded.datum, lowSpec: lowMem,
    dataBase: bases.dataBase, // T-4032: the stars (data/sky/bright_stars.json)
  });

  const roughSurfaceLighting = createRoughSurfaceLighting();
  // T-4807: a phone settles layers on the GPU before the general tier pass.
  // Bind the arriving tier now so those uploads warm the same lighting as the first view.
  roughSurfaceLighting.set(detailLevel === 'light');
  const confidence = createConfidenceView({ prepareMaterial: roughSurfaceLighting.prepare });
  confidence.gradeScreen(renderer); // before the first program is built: its key reads the tone mapping
  // T-2981: public and frame statistics read the same current view/tier policy.
  const currentBudget = () => renderBudget(BUDGET, detailLevel, confidence.ghosting);
  Object.defineProperty(api, 'budget', { get: currentBudget });
  // T-2647: the furniture ghosts as a dither in the opaque pass, not in a second draw —
  // X-RAY one tap away has to fit the draw budget (confidence.js § setGhostAsDither).
  // T-2863: and so does the grown wood, since its batches hold a Reconstructed grade
  // (T-2809's fruit trees) beside the Inferred one and were drawn in both passes.
  confidence.setGhostAsDither([...FURNITURE_LAYERS, GROWN_TIMBER_LAYER]);
  // T-2647: the looks the visitor last chose (X-RAY's ghosts), before anything is drawn coloured.
  restoreLooks(confidence, safeStorage());

  // T-3553: the skin's pores (skin-light.js), half a megabyte, fetched once beside the ground.
  void loadSkinPores(bases.assetBase);

  // The ground, the river, and the heightfield the walker stands on, all from
  // the scene's terrain epoch. Awaited: everything after this asks it how high
  // the ground is, and a flat answer would place every building at the datum.
  const terrain = await createTerrain({
    dataBase: bases.dataBase,
    assetBase: bases.assetBase,
    epochId: loaded.scene.terrain_epoch,
    // The sand belt and the marsh are painted from the 1835 plant zones' extents.
    substrateBase: layerBase('flora'),
    sceneId: loaded.scene.id ?? YEAR,
    // T-2502: ground off the box, where the scene names one (1812: down the South Branch).
    apronPath: loaded.scene.terrain_apron ?? null,
    prebuilt: groundPrebuilt(),
    prebuiltBase: basePrebuilt(),
    confidence,
    problems,
  });
  if (!terrain.loaded) throw new Error('Terrain heightfield did not load');
  /** T-2693: whether the ground's tiles came prebuilt, and if not, why not. */
  api.terrainPrebuilt = terrain.prebuilt;
  /** T-2709: whether the distant base came prebuilt, and if not, why not. */
  api.terrainPrebuiltBase = terrain.prebuiltBase;
  scene3d.add(terrain.group);
  /** T-2158: on a phone, a heavy layer goes to the GPU the moment it is built
   *  and lets go of its page arrays (upload-release.js), keeping back what this
   *  tier never shows. */
  const settleOptions = (layer) => {
    const want = DETAIL[detailLevel] ?? DETAIL.full;
    // What the reach will hold back from where the visitor stands is left for
    // the walk to upload when it comes near, as it always was.
    const reach = layer.name === 'terrain' ? want.groundDetailReachM
      : FURNITURE_LAYERS.includes(layer.name) ? want.furnitureReachM : null;
    const eye = camera.position;
    const sphere = new THREE.Sphere();
    const beyond = (o) => {
      if (typeof reach !== 'number' || !o.isMesh || !o.geometry?.attributes.position) return false;
      if (!o.geometry.boundingSphere) o.geometry.computeBoundingSphere();
      sphere.copy(o.geometry.boundingSphere).applyMatrix4(o.matrixWorld);
      return eye.distanceTo(sphere.center) - sphere.radius > reach;
    };
    layer.updateWorldMatrix(true, true);
    return {
      hide: (o) => (want.crossStreetWalks === false && !!o.userData.crossStreet)
        || (want.woodpiles === false && !!o.userData.woodpiles && !o.userData.woodpilesLight) || beyond(o),
    };
  };
  const settleNow = (layer) => {
    if (!lowMem) return;
    uploadLayerNow(renderer, scene3d, camera, layer, settleOptions(layer));
  };
  /**
   * T-3728 (Bill's PC, 2026-11-23): the upload above is a real draw, so every program the
   * layer needs was linked inside it, and the boot stood still while each linked: 7.1, 2.8,
   * 2.3 and 1.6 s on the UHD 630. The layer's programs are built first with `compileAsync`,
   * whose links run on the driver's own threads where it can (KHR_parallel_shader_compile) and
   * are polled, never waited on; the draw then finds them built. The same programs, so the
   * same frames; without the extension a link is waited on either way, as before.
   * `?settlecompile=0` uploads as before, for comparison.
   */
  const settleCompiles = params.get('settlecompile') !== '0';
  // T-4107: how many programs the boot links at once (program-warm.js compileInTurn); 0 is
  // every program of a layer at once, as before. Two on the low-end PC's evidence.
  const linkWidth = params.has('linkwidth') ? Math.max(0, Number(params.get('linkwidth')) || 0) : 2;
  /**
   * T-3728 (Bill's PC, 2026-11-23, second profile): with the programs built ahead, the
   * longest boot task left was one layer's upload itself, 2.55 s: its bounds, then every
   * buffer and texture at once. `uploadLayerSliced` works the bounds out in slices and
   * hands the layer over a piece at a time, with the page painting in between (40 ms
   * slices): the same uploads, the same arrays let go. `?settleslice=0` uploads in one
   * pass, as before, for comparison.
   */
  const settleSlices = params.get('settleslice') !== '0';
  // On the UHD 630 a fast submission can still leave seconds of work queued.
  // Bound the target and give the driver time between pieces across years.
  const drainUploads = () => waitForGpu(renderer.getContext(), yieldToPaint);
  const touchUploads = touchArrivalUploads(YEAR, coarse, renderer.getContext(), yieldToPaint);
  const settlePacing = touchUploads ?? (paceGpu || (browser32 && YEAR === '1904')
    ? { maxPieceBytes: 4 << 20, afterPiece: paceGpu ? drainUploads : yieldToPaint }
    : coarse ? { maxPieceBytes: 8 << 20 } : {});
  const settlePause = createCheckpoint({ budgetMs: 40 });
  const seasonPref = readSeasonPreference(seasonForDate(loaded.scene.target_date) ?? 'summer');
  // T-4398: a fair day the visitor picked is seen in its own season, on its own day.
  if (fairScene && fairDayAsked) seasonPref.season = seasonForDate(loaded.scene.target_date) ?? 'summer';
  /**
   * T-4107 (the low-end PC, 2026-12-11): a memory-saving boot links each settled layer's
   * programs as it uploads it (below), and 1871 boots in October: the buildings' and the
   * railway's programs were linked for summer at the settle, then linked again for the fall
   * when the boot's applySeason patched them, twelve links of ~150 thrown away, each one
   * waited on. So where the boot's season is not summer, those layers take the season's patch
   * before they settle, exactly as applySeason gives it (same kinds, same first-object-wins
   * order), and applySeason leaves a material it finds already patched alone.
   */
  const bootSeasoned = lowMem && seasonPref.season !== 'summer' && params.get('preseason') !== '0';
  const preSeason = (group, kindOf) => {
    if (!bootSeasoned || !group) return;
    group.traverse((o) => {
      if (!o.isMesh) return;
      for (const m of [].concat(o.material)) {
        const kind = m ? kindOf(o, m) : undefined;
        if (kind === 'vine') patchFoliage(m, FOLIAGE.vine);
        else if (kind !== undefined) patchSeason(m, kind);
      }
    });
  };
  const linkLayer = async (layer) => {
    if (settleCompiles && RELEASE_KEEP[layer?.name] && layer.visible) {
      try { await compileInTurn(renderer, layer, camera, scene3d, { width: linkWidth }); } catch { /* the upload links what is missing */ }
    }
  };
  const settleOnGpu = async (layer, linked = null) => {
    if (!lowMem) return;
    await (linked ?? linkLayer(layer));
    if (!settleSlices) { settleNow(layer); return; }
    await uploadLayerSliced(renderer, scene3d, camera, layer, { ...settleOptions(layer), pause: settlePause, ...settlePacing });
    // uploadLayerSliced pauses between pieces. Also drain its final piece.
    if ((paceGpu || touchUploads) && RELEASE_KEEP[layer?.name] && layer.visible) await settlePacing.afterPiece();
  };
  // T-1154 — the ground's reach, set from the fog the world just made rather
  // than from a literal here, so a scene that changes its haze moves the reach
  // with it and the two can never drift apart. See terrain.js hazeReachM().
  terrain.setGroundReach(hazeReachM(scene3d.fog?.density ?? 0));
  bootController.end('terrain');
  bootController.start('buildings', loaded.registry.size);
  await yieldToPaint();
  // T-2529: one switch for every structure batch, old and rebuilt alike; the
  // detail tier sets it (applyShadowTier) and the sun is read when the shadow
  // map is drawn. See shadow-casters.js for the test and the reading behind it.
  const shadowCasters = { on: false, culled: 0, sunTexelM: 0, sun: () => world.direction,
    light: () => world.light, fresh: () => detailLevel === 'full' && governor.shadowFresh };
  // T-3312: the same kind of switch for the colour pass's far twins (far-colour.js),
  // shared by every structure batch, old and rebuilt alike; applyShadowTier sets it.
  // T-3426: `subPixel` rides on the same switch (sub-pixel.js), set by the same tier.
  const farColourTier = { on: false, subPixel: false };
  // T-3554: the doors drawn people open (house-doors.js passages) are hung from the doors
  // file, and their baked leaves must be lifted out of the batches as the houses load.
  let doorsFile1904 = null;
  const isPrairie1893 = loaded.scene.id === '1893_downtown';
  if (String(loaded.scene.id ?? YEAR) === '1904' || isPrairie1893) {
    doorsFile1904 = await fetch(new URL('humans/doors_1904.json', bases.dataBase), { cache: 'no-cache' })
      .then((r) => (r.ok ? r.json() : null)).catch(() => null);
    if (!isPrairie1893) registerDoorPlans(doorsFile1904);
  }
  // T-3553 (the owner, 2026-11-16: "people appear outside doors the doors don't open and close"):
  // 1812's built leaves are passages too (derive_doors_1812.py), swung as people go in and out.
  let doorsFile1812 = null;
  if (String(loaded.scene.id ?? YEAR) === '1812') {
    doorsFile1812 = await fetch(new URL('humans/doors_1812.json', bases.dataBase), { cache: 'no-cache' })
      .then((r) => (r.ok ? r.json() : null)).catch(() => null);
    registerDoorPlans(doorsFile1812);
  }
  // The owner, 2026-11-16 ("he is walking through stairs that block the door"): 1835's house
  // models build their own front stoops (doors_1835.json `floor`s), climbed like 1904's below.
  const doorsFile1835 = String(loaded.scene.id ?? YEAR) === '1835'
    ? await fetch(new URL('humans/doors_1835.json', bases.dataBase), { cache: 'no-cache' })
      .then((r) => (r.ok ? r.json() : null)).catch(() => null)
    : null;
  // T-4440 (Kevin 2026-12-19): and the 1904 Prairie Avenue houses, walked into at their own front doors
  // T-4579: and 1835's town (interiors/lib/early-entry.mjs; written for 1812's too, which joins with its own stream)
  // T-4585: and the 1812 fort and settlement (its own stream): the fort's quarters, barracks and blockhouses,
  // the Kinzie house and the cabins, entered through the doors the house-doors layer swings (doors_1812.json)
  const earlyInteriors = YEAR === '1835' || YEAR === '1812';
  const landmarkInteriors = (YEAR === '1871' || YEAR === '1904' || earlyInteriors) && params.get('interiors') !== '0';
  // the owner, 2026-12-25: 1871's named buildings stood new among sooted fronts (structure-wear-1871.js)
  const structureWear = YEAR === '1871' ? (await import('./structure-wear-1871.js')).wearStructure : null;
  // T-4807: the terrain's lighting and materials are ready. Let the driver
  // link them while a phone loads and batches the buildings. Join before
  // linking the structures to keep one queue within the same link budget.
  // The upload still needs the walker's position for reach and stays below.
  const terrainLinks = coarse && linkWidth > 0 && renderer.extensions.has('KHR_parallel_shader_compile')
    ? linkLayer(terrain.group) : null;
  let buildings = await createBuildings({ registry: loaded.registry, confidence, terrain, landmarkInteriors, wear: structureWear,
    shadowCasters,
    preserveMaterials: inspectionLod,
    // T-3012: every tier collects them now, Full too (refreshGlessnerOcclusion says
    // why). Balanced draws without the filter but keeps them, because a Balanced ->
    // Light switch keeps the same asset and batches and Light filters with them.
    collectViewBackings: inspectionLod,
    // Balanced and Light share the reduced asset and its batches. Keep their
    // cells identical so a same-asset Balanced -> Light switch stays culled.
    spatialCells: inspectionLod && detailLevel !== 'full' ? { cellM: 4, heightM: 2 } : null,
    lowSpec: lowMem,
    // T-4132: a memory-saving device lets go of each house's source model as it is batched.
    releaseSource: lowMem ? releaseSourceRow : null,
    // The ordinary 1871 scene keeps its authored building batches across tier
    // switches. Prepare its existing Light twins regardless of the starting tier.
    // farColourTier still selects when these representations may be drawn.
    colourTwins: YEAR === '1871' || detailLevel !== 'full', farColourTier,
    coarseTwins: YEAR === '1871',
    farColourMaxPixels: YEAR === '1871' ? 1.5 : undefined,
    glass: glassForDetail(detailLevel, GLASS_REQUEST),
    checkpoint: bootCheckpoint,
    onProgress: (done, total) => bootController.progress('buildings', done, total),
  });
  problems.push(...buildings.problems);
  // T-4935: the 1893 Prairie Avenue houses are left out of a street view 1.5 km off.
  const prairieFar = isPrairie1893 ? farHouses() : null;
  if (prairieFar) { scene3d.add(prairieFar.home); prairieFar.home.add(buildings.group); prairieFar.measure(); } else scene3d.add(buildings.group);
  // T-2598: before anything is uploaded, each house picture farther than its tier's
  // reach from where the visitor will arrive is swapped for its stand-in, so it never
  // goes up at all; the walk brings it in when it comes near (texture-residency.js).
  {
    // Where the walker will stand: the walker is made after the batches, and its
    // height is the terrain's, so this first decision reads plan distance only.
    const at = anchorFor(loaded.scene, params.get('anchor')) ?? loaded.scene.spawn ?? {};
    attachResidency(buildings.group, enuToWorld(at.local_e ?? 0, at.local_n ?? 0), { flat: true });
  }
  preSeason(buildings.group, (o, m) => (m.name !== 'merged' ? undefined : isWallVine(m) ? 'vine' : 1));
  if (terrainLinks) await terrainLinks;
  await settleOnGpu(buildings.group);
  // T-2548: once the batch holds its copy and the GPU its maps, a phone lets go
  // of the source geometry and the decoded images (upload-release.js).
  if (lowMem) {
    releaseSources(loaded.registry); // T-4132: each row already went as it was batched; any left go here
    closeUploadedImages(buildings.group, renderer);
  }
  bootController.end('buildings');
  bootController.start('ground');
  await yieldToPaint();

  /**
   * T-1126 — FURNITURE FOLLOWS ITS HOST, and the failure is SAID OUT LOUD.
   *
   * Everything a business hung on its wall or stood on its footway is derived
   * from the structure record, not from the structure's geometry, so when a GLB
   * failed to fetch the board and the crates went on drawing and the building
   * did not. The owner found exactly that on Dearborn Street: J. BATES, JR. /
   * AUCTIONEER floating at head height over a lot-line fence with two crates in
   * the grass beside it and no auction room between them. A reload had it back,
   * which is what says the record is sound and the SCENE is what misbehaved.
   *
   * Two things follow, and both are here rather than in the layers because only
   * this file knows both halves:
   *
   *   1. The layers below take `hostMissing` and take their furniture down with
   *      the building. A failed load then degrades into an ABSENCE — an empty
   *      lot, which is honest — instead of into a false scene, which is not.
   *   2. The shortfall is reported UNCONDITIONALLY, at error level, naming every
   *      structure. Everything this renderer knew about its own failures was
   *      already in `problems`, and `problems` is printed behind `?debug=1` —
   *      so a visitor, and the owner, got a finished-looking walk and silence.
   *      A load failure nobody is told about cannot be measured, and a rate
   *      nobody can measure is indistinguishable from an anomaly.
   */
  const hostMissing = (id) => (!!id && buildings.missing.has(id));
  api.roll = buildings.roll;
  if (buildings.roll.missing.length) {
    console.error(`[4D Chicago] ${buildings.roll.standing} of ${buildings.roll.expected} `
      + 'structures drew; the walk is SHORT of the town it is claiming. Missing: '
      + buildings.roll.missing.join(', '));
  }

  const prairie = isPrairie1893 ? await loadLayer('context') : null;
  const placedModels = prairie?.placedPrairieModels(loaded.registry, buildings.missing);
  // Failed GLBs leave their fallback house in the district, which
  // supplies its own collision boundary. Avoid a second invisible wall.
  const walkRegistry = placedModels
    ? new Map([...loaded.registry].filter(([id]) => placedModels.has(id)))
    : loaded.registry;
  const footprints = footprintsFrom(walkRegistry);
  if (isPrairie1893) {
    // Walk the measured exterior stairs only. All model doors stay closed.
    const rows = [...(doorsFile1904?.structures ?? []), ...(doorsFile1904?.barriers ?? [])];
    if (!rows.length) problems.push('Prairie Avenue stair grids unavailable');
    const { prairieFloors } = await import('./prairie-stairs-1893.js');
    doorsFile1904 = { structures: prairieFloors(rows, walkRegistry, footprints, footprintToWorld) };
  }
  prairie?.prairieLandings(footprints, walkRegistry, footprintToWorld);
  // The bridge decks: a walkable surface the heightfield does not carry — the
  // wall you are kept out of and the deck you stand on are the same polygon read
  // two ways, so both come off the same footprints. T-0001. They are no longer
  // the only ones: the street edge's boards and, since T-0058, the wharf decks
  // and their boarding stairs join this same array once their own layers have
  // drawn them and know how high they stood them. The walker holds it BY
  // REFERENCE and reads whatever is in it.
  const decks = decksFrom(walkRegistry);
  // T-2976 — ground a building lays below the field (Glessner's sunk carriage way):
  // the field is cut out over it and the walk steps down onto its paving.
  const passageGround = passageGroundFrom(walkRegistry);
  terrain.setPassageGround?.(passageGround);
  // T-1797 — the ground-strip proof, drawn only under `?proof=ground`. Its
  // module is not imported otherwise, so the walk without the flag is untouched.
  // Its three vantage points join the scene's anchors for this run.
  const groundProof = params.get('proof') === 'ground' ? await import('./ground-strip.js') : null;
  if (groundProof && Array.isArray(loaded.scene.anchors)) {
    loaded.scene.anchors.push(...groundProof.STRIP_ANCHORS);
  }
  const requestedAnchor = anchorFor(loaded.scene, params.get('anchor'));
  const spawn = requestedAnchor ?? groundProof?.STRIP_ANCHORS[0] ?? loaded.scene.spawn ?? {};
  const walker = createWalker({ camera, terrain, footprints, decks, spawn,
    ...(YEAR === '1871' ? { maxFlyAltitude: 4500 } : {}),
  });
  walker.apply();
  // T-4398: back where the visitor stood when they went to another fair day.
  if (fairScene) {
    try {
      const pose = JSON.parse(window.sessionStorage.getItem(FAIR_POSE_KEY) || 'null');
      window.sessionStorage.removeItem(FAIR_POSE_KEY);
      if (pose && Number.isFinite(pose.e) && Number.isFinite(pose.n) && pose.year === YEAR) {
        walker.teleport({ local_e: pose.e, local_n: pose.n, yaw_deg: Number.isFinite(pose.bearing) ? pose.bearing : null });
        walker.apply();
      }
    } catch { /* the spawn, then */ }
  }
  goFairDay = (day) => {
    if (!isFairDay(day) || day === fairDay()) return false;
    try {
      window.sessionStorage.setItem(FAIR_DAY_KEY, day);
      const { e, n } = walker.enu;
      window.sessionStorage.setItem(FAIR_POSE_KEY, JSON.stringify({ year: YEAR, e, n, bearing: walker.bearingDeg }));
    } catch { /* the address still carries it */ }
    const url = new URL(location.href);
    url.searchParams.set('day', day);
    location.assign(url.href);
    return true;
  };
  // Shared with the fort gates: one engine and one keyboard/touch Interact key.
  const interactions = createInteractions();
  api.interactions = interactions;
  // From where the visitor will stand, so the ground's reach can be read.
  await settleOnGpu(terrain.group, terrainLinks);

  // The dated street layer is a skin on the heightfield, never a replacement
  // for it.  Mount it before vegetation so the travelled strips can clear only
  // the plants that would otherwise grow through the visible wagon tracks.
  // T-2600: its surfaces are partitioned on the job pool, so the layer resolves.
  // T-2710: measured as `streets`, the wall time measure_boot_phases.mjs quotes.
  performance.mark('streets:start');
  const streets = await createStreets({
    terrain,
    records: draws('streets') ? (loaded.index?.streets ?? []) : [],
    confidence,
    ...detailOpts(),
    prebuilt: streetsPrebuilt(),
    sceneId: loaded.scene.scene_id ?? loaded.scene.id ?? loaded.scene.year,
  });
  performance.measure('streets', 'streets:start');
  /** T-2710: whether the streets came prebuilt, and if not, why not. */
  api.streetsPrebuilt = streets.prebuilt;
  scene3d.add(streets.group);
  await settleOnGpu(streets.group);
  if (groundProof) {
    api.groundStrip = await groundProof.createGroundStrip({
      terrain, assetBase: bases.assetBase, problems,
    });
    scene3d.add(api.groundStrip.group);
  }

  // T-0474 — the 1904 Prairie Avenue grid: carriageways curb to curb, each block
  // face's margin, walk, parkway and curb, the alleys and the lot lines, read off
  // the Sanborn 1911 sheets (data/street_grid/<scene>.json). Only a scene listing
  // `street_grid` is handed a data base, so the 1835 town draws none of it.
  // T-1728 paves it: data/street_surfaces/<scene>.json names each surface's
  // material and tier, and the maps come from the asset base's
  // textures/prairie_1904_pbr/ (data/textures/ on the published site).
  const streetGrid = await createStreetGrid({
    dataBase: layerBase('street_grid'), assetBase: bases.assetBase, sceneId: loaded.scene.id ?? YEAR,
    terrain, confidence, problems: layerProblems('street_grid'),
  });
  scene3d.add(streetGrid.group);
  api.streetGrid = streetGrid;
  streetGrid.setLotLines(readLotLinesPreference());

  // T-2473 — the parkway elms of the 1904 district (data/street_trees/<scene>.json),
  // built with trees.js's own tree and drawn as one instanced batch. Only a scene
  // listing `street_trees` is handed a data base. The Season and Street trees
  // settings (T-2481) are read here so the first frame already shows the visitor's pick.
  // T-2477 — the context city: faded stand-ins on every part of the 1904 map not yet
  // built (data/context/<scene>.json, read off the Sanborn sheets where they reach and
  // projected past them), so Prairie Avenue reads in full colour against a sketch of the
  // city around it. Each gives way to any placed structure whose footprint it touches.
  // Built before the parkway elms, which draw its trees as their own (T-2833).
  const buildCityContext = (level, diagnostics) => createContext({
    dataBase: layerBase('context'), sceneId: loaded.scene.id ?? YEAR, terrain, footprints,
    confidence, problems: diagnostics, detail: level, placedModels,
    // T-4026: on touch, Light keeps the kit's original tile batches at boot
    // and after a Settings switch. Finer culling adds thousands of meshes.
    splitNearTiles: !(coarse && level === 'light'),
    // T-3944: a scene that lays its railways (data/railway/<scene>.json) drops the context's own rail strips
    trackLaid: Boolean(layerBase('railway')),
  });
  let contextCity = await packCity(prepareCity(await buildCityContext(detailLevel, layerProblems('context'))));
  scene3d.add(contextCity.group);
  api.contextCity = contextCity;
  if (YEAR === '1933') {
    const { visitGlessner1933 } = await import('./glessner-1933.js');
    visitGlessner1933({ loaded, buildings, city: contextCity, confidence, lowMem, renderer, dispose: disposeLoadedAsset });
    contextCity.visitPrairie?.({ loaded, city: contextCity, lowMem, dispose: disposeLoadedAsset });
  }
  // T-4140: the parks and squares the city kept watered stay greener through a drought.
  terrain.setWatered?.(contextCity.landmarks?.watered?.() ?? []);
  // T-3654: bridge surfaces share the walker’s deck contract; nearby context
  // footprints are spatially indexed, never a full-city scan on each footstep.
  decks.push(...(contextCity.decks ?? []));
  walker.setContextFootprints(typeof contextCity.footprintsNear === 'function'
    ? (e, n) => contextCity.footprintsNear(e, n) : null);
  walker.setContextFloor(typeof contextCity.floorHeight === 'function'
    ? (e, n, fromY) => contextCity.floorHeight(e, n, fromY) : null);
  // T-3887 (the owner, 2026-11-29: the river tunnels "with open ramps cut into the streets", the
  // crib "two miles out in the lake with the Lake Tunnel", and "we should be able to walk or ride
  // the crib through the tunnel"): the Washington and LaSalle street tunnels, the Lake Tunnel and
  // the crib (tunnels-1871.js). The walk goes down their ramps and through them below the street
  // (walker.js setSubsurface), the field and the street surfaces are cut out over the approaches,
  // and the shafts' cages and the tunnel railway are things to work with Interact.
  api.tunnels1871 = null;
  // T-3553 (Kevin, 2026-12-11: "a boarding and deboarding animation not just flash jump"): a way the
  // eye walks that belongs to no ride's own module (the Lake Tunnel's cages and earth car): world nodes
  // { e, n, floor, cap } walked in order (the eye `floor` + its height, no higher than `cap` over it),
  // then `done`. False (and nothing walked) under reduced motion; the tick below carries it.
  const eyeWay = createBoardWay();
  let eyeWayDone = null;
  const walkEyeTo = (nodes, { endBearing = null, done = null } = {}) => {
    const eyeH = WALK.eyeHeight;
    const pts = (nodes ?? []).map((k) => ({ e: k.e, n: k.n, y: k.floor + Math.min(eyeH, Number.isFinite(k.cap) ? k.cap : eyeH) }));
    if (walker.state.flying || !eyeWay.begin({ dir: 'on', from: eyeOf(walker), nodes: pts, endBearing, eyeH, follow: false })) return false;
    eyeWayDone = done;
    return true;
  };
  api.eyeWay = { walk: walkEyeTo, get active() { return eyeWay.active; } };
  if (String(YEAR) === '1871') {
    try {
      const { createTunnels1871 } = await import('./tunnels-1871.js');
      const tunnels = await createTunnels1871({ dataBase: bases.dataBase, terrain, confidence, problems, detail: detailLevel,
        daylight: () => Math.max(0, Math.min(1, ((world.sun?.elevationDeg ?? 30) + 3) / 12)),
        place: ({ e, n, bearing }) => walker.teleport({ local_e: e, local_n: n, yaw_deg: bearing, pitch_deg: 0 }),
        visitor: () => (walker.state.flying ? null : walker.state),
        walkTo: walkEyeTo,
        say: (text) => hud.say(text) });
      if (tunnels.walk) {
        scene3d.add(tunnels.group);
        walker.setSubsurface(tunnels.walk);
        passageGround.push(...tunnels.cutPieces);
        terrain.setPassageGround?.(passageGround);
        tunnels.cutStreets(contextCity.group);
        tunnels.setWater(terrain.water);
        for (const thing of tunnels.things) interactions.add(thing);
        api.tunnels1871 = tunnels;
      }
    } catch (error) { problems.push(`tunnels: ${error.message}`); }
  }
  // T-4147: the Lake Park lagoon's own water (lagoon-1871.js): murk, a wind ripple and a shore
  // that wanders, chained onto the town's water sheet inside the plan's lagoon. Not awaited: the
  // plan is read after the town is up, and the sheet recompiles once when it arrives.
  api.lagoon1871 = null;
  if (String(YEAR) === '1871' && terrain.water) {
    void (async () => {
      try {
        const plan = await (await fetch(new URL('context/1871/plan.json', bases.dataBase))).json();
        const lagoon = (plan.water_polygons ?? []).find((w) => w.id === 'lake_park_lagoon');
        if (!lagoon) return;
        const { createLagoon1871 } = await import('./lagoon-1871.js');
        api.lagoon1871 = createLagoon1871({ water: terrain.water, ring: lagoon.polygon, three: THREE,
          heightAt: (e, n) => terrain.surfaceHeight(e, n), waterY: lagoon.water_level_m ?? 0,
          filledNorthOf: lagoon.filled_north_of_n_m ?? null });
      } catch (error) { problems.push(`lagoon: ${error.message}`); }
    })();
  }
  // T-4068: the door transition from street to room, on the 1871 town by default since Kevin's
  // "Yes turn interiors on by default" (2026-12-11; `?interiors=0` turns it off): a door within 40 m is prepared on a worker, its stoop is
  // walked, Interact swings its leaf, and the exposure eases from street to room as the visitor
  // crosses (interior-entry.js). The rooms are walked first, then the tunnels.
  api.interiorEntry = null;
  // T-4440: 1904's census indoors (data/humans/inside_1904.json), read once: its houses' plans give every
  // person a room to sleep in, and the town's days (below) take it from here rather than fetch it again
  let inside1904 = null;
  // T-4579 follow-up (2026-12-25): the town's rooms, libraries and surfaces are read when they are first
  // wanted. 1871 and 1904 read them at boot as before; in 1835, the first-visit town (SITE-BUDGET.md §4),
  // they wait until the visitor first moves 2 m or is put somewhere (Go to, a jaunt), since a door is
  // prepared 40 m out and nobody steps indoors from where the page drops them. api.wakeInteriors()
  // starts them at once (the shot tools).
  let interiorsWake = null;
  const startInteriors = async () => {
    // T-4440: in 1904 only the Prairie Avenue houses are entered (interiors/shells/1904.json, planned on the
    // worker by interiors/lib/mansion.mjs), never the faded context town round them
    const houses1904 = YEAR === '1904';
    // T-4579: in 1835 every building its archetype generators draw is entered, planned on the worker
    // from interiors/exteriors/1835.json by interiors/lib/early.mjs; there is no context town kit
    const ownRows = houses1904 || earlyInteriors;
    try {
      const { createInteriorEntry, loadInteriorLibs } = await import('./interior-entry.js');
      const libs = await loadInteriorLibs({ interiorsBase: new URL('../interiors/', bases.dataBase), year: Number(YEAR),
        dataBase: layerBase('context') ?? bases.dataBase,
        kitPath: ownRows ? null : contextCity.doc?.kit_definition ?? 'context/1871/kit.json',
        // T-4115: the rooms' surfaces from the materials library, through the exterior's KTX2 loader
        // (the light tier drops the top mip), else the masters as images, else flat finishes
        THREE, problems, textures: { base: new URL('textures/interiors_cc0/', bases.assetBase), loadCompressed, countSheet,
          light: ktx2State.dropTopMip } });
      // T-4070: inside, the street drawn only through the openings, and the context town's pictures
      // that nothing seen draws let go until they are wanted (street-through.js).
      const streetThrough = await import('./street-through.js');
      const street = {
        cull: streetThrough.createStreetCull({ scene: scene3d, keep: (o) => !!o.userData?.streetKeep,
          shadows: () => !!renderer.shadowMap?.enabled }),
        release: streetThrough.createExteriorRelease({ THREE, renderer, roots: () => [contextCity?.group], problems,
          uploadBytesPerFrame: (detailLevel === 'light' ? 4 : 16) * 1048576 }),
        sphere: streetThrough.worldSphere,
        residency: () => api.textureResidency,
      };
      // T-4086: the landmarks a visitor walks into (interiors/landmarks/1871.json): each placed where
      // buildings.js stands it (its sidecar's placement and footprint, the height it was set at)
      const landmarkRows = [];
      if (houses1904) try {
        const fetchJson = (url) => fetch(url, { cache: 'no-cache' }).then((r) => (r.ok ? r.json() : Promise.reject(Error(`${r.status} ${r.url}`))));
        inside1904 = fetchJson(new URL('humans/inside_1904.json', bases.dataBase)).catch(() => null);
        const [shells, P1904, roster, inside] = await Promise.all([
          fetchJson(new URL('../interiors/shells/1904.json', bases.dataBase)),
          import(new URL('../interiors/lib/prairie-1904.mjs', bases.dataBase).href),
          fetchJson(new URL('humans/prairie_1904.json', bases.dataBase)).catch(() => null), inside1904]);
        const roles = new Map((roster?.people ?? []).map((who) => [who.person, who]));
        for (const shell of shells.houses ?? []) {
          const m = buildings.matrixOf?.(shell.id);
          if (!m) continue;   // not drawn in this year's town
          const record = P1904.houseRecord(shell, m.elements);
          if (record) landmarkRows.push({ id: shell.id, record, mansion: { shell, people: P1904.censusOf(inside, roles, shell.id) } });
          else problems.push(`interiors: ${shell.id}: its house is not drawn upright, so its rooms are not placed`);
        }
      } catch (error) { problems.push(`interiors: 1904 houses: ${error.message}`); }
      if (earlyInteriors) try {
        const fetchJson = (url) => fetch(url, { cache: 'no-cache' }).then((r) => (r.ok ? r.json() : Promise.reject(Error(`${r.status} ${r.url}`))));
        const [exteriors, EE] = await Promise.all([
          fetchJson(new URL(`../interiors/exteriors/${YEAR}.json`, bases.dataBase)),
          import(new URL('../interiors/lib/early-entry.mjs', bases.dataBase).href)]);
        for (const ex of exteriors.buildings ?? []) {
          if (!EE.walkable(ex)) continue;
          const m = buildings.matrixOf?.(ex.id);
          if (!m) continue;   // not drawn in this year's town
          const record = EE.earlyRecord(ex, m.elements);
          if (record) landmarkRows.push({ id: ex.id, record, early: { ex } });
          else problems.push(`interiors: ${ex.id}: its building is not drawn upright, so its rooms are not placed`);
        }
      } catch (error) { problems.push(`interiors: ${YEAR} buildings: ${error.message}`); }
      // T-4583: the authored landmarks of 1871 and of 1904 (the Glessner House, interiors/landmarks/1904.json)
      else try {
        const lmBase = new URL('../interiors/landmarks/', bases.dataBase);
        const [res, { landmarkRecord }] = await Promise.all([
          fetch(new URL(`${YEAR}.json`, lmBase), { cache: 'no-cache' }),
          import(new URL('../interiors/lib/landmark.mjs', bases.dataBase).href),
        ]);
        if (!res.ok) throw Error(`${res.status} ${res.url}`);
        const reg = await res.json();
        for (const L of reg.landmarks) {
          const rec = loaded.registry.get(L.id), m = buildings.matrixOf?.(L.id);
          if (!rec?.sidecar || !m) continue;
          const record = landmarkRecord({ id: L.id, sidecar: rec.sidecar, baseY: m.elements[13], front: L.front, inset_m: L.wall_m, box: L.box ?? null, cut_m: L.cut_m ?? 0 });
          if (record) landmarkRows.push({ id: L.id, record, plan: new URL(L.plan, lmBase).href });
        }
      } catch (error) { problems.push(`interiors: landmarks: ${error.message}`); }
      if (workerRest) libs.job.restEntryWorker?.(workerRest);
      api.interiorEntry = createInteriorEntry({ THREE, scene: scene3d, walker, contextCity: () => contextCity,
        landmarks: landmarkRows, shellCut: buildings.setShellCut, contextRows: !ownRows,
        // T-4440: a 1904 house's front and back doors are the house-doors layer's own (made further down)
        // T-4583: and in 1904 its hung doors (the Glessner House's Prairie Avenue door), bound as passages are
        passages: () => (!api.houseDoors ? null : houses1904
          ? [...api.houseDoors.passages, ...(api.houseDoors.doors ?? []).map(houseDoorAsPassage).filter(Boolean)] : api.houseDoors.passages),
        vestibule: (id, shown) => api.houseDoors?.setVestibule?.(id, shown),
        interactions, world, prior: api.tunnels1871?.walk ?? null, libs, problems, street,
        // Kevin 2026-12-17: the phone's 60 draws inside held on a computer dropped chairs and people
        drawsInside: () => (lowMem ? libs.furniture?.DRAWS_INSIDE : libs.furniture?.drawsInsideFor?.(detailLevel)) ?? null,
        // the period-furniture collection (2026-12-18): generated pieces from their GLBs on computers
        // (not the light tier or a phone, which keep the procedural models); ?generated=0 turns them off.
        // 2026-12-20: the GLBs are fetched from the media host (models.json hosting), not the site
        generated: { hosted: true, base: new URL('../interiors/furniture/generated/', bases.dataBase).href,
          on: () => !lowMem && detailLevel !== 'light' && new URLSearchParams(location.search).get('generated') !== '0',
          load: async (url) => { const { GLTFLoader } = await import('three/addons/loaders/GLTFLoader.js'); return new GLTFLoader().loadAsync(url); } },
        // T-4581: the cloth patterns' texture array at half size on a phone or the light tier
        clothSize: params.get('cloth') === '0' ? 0 : lowMem || detailLevel === 'light' ? 128 : 256,   // `?cloth=0`: plain cloth, as before T-4581
        fire: () => api.fire,   // T-4097: set further down; read each frame
        figures: () => api.humans?.actors ?? [],   // whoever comes in off the street takes the room's light
        ground: (e, n, refY) => contextCity.floorHeight?.(e, n, refY) ?? null,
        // T-4075: the field cut out under the held buildings' ground floors, after the town's own pieces
        // and the town's buildings' stone bases over them (city-weather-1871.js setHoldCut)
        groundCut: (cuts) => {
          contextCity?.holdCut?.(cuts);
          api.yards?.holdCut?.(cuts);   // T-4579: and the fenced yards' ground drawn under a held floor
          terrain.setPassageGround?.([...passageGround, ...cuts.map((c) => ({ id: c.id, pts: c.pts,
            z: c.pts.map(([e, n]) => c.floor_y - (terrain.surfaceHeight?.(e, n) ?? c.floor_y)) }))]);
        } });
    } catch (error) { problems.push(`interiors: ${error.message}`); }
  };
  if (landmarkInteriors && !earlyInteriors) await startInteriors();
  else if (landmarkInteriors) {
    let started = null;
    api.wakeInteriors = () => (started ??= (interiorsWake = null, startInteriors()));
    interiorsWake = {};   // where the visitor stands once the page is ready (frame loop)
  }
  walker.resettle();
  // In October 1871 the date changes the crowns. Loading the undated
  // forest here built and discarded a whole sheet before applySeason
  // immediately built the dated one. Keep the shared materials available
  // for front yards and let the dated pass grow the trees once.
  const seasonAtBoot = seasonPref.season !== 'summer'
    || seasonDate(seasonPref.season, loaded.scene.target_date) !== loaded.scene.target_date;
  const waitForTreeDate = paceGpu && YEAR === '1871' && seasonAtBoot;
  const streetTrees = await createStreetTrees({
    dataBase: layerBase('street_trees'), sceneId: loaded.scene.id ?? YEAR, terrain, confidence, footprints,
    problems: layerProblems('street_trees'), lowSpec: lowMem,
    mode: waitForTreeDate ? 'hidden' : streetTreeMode(seasonPref.season, seasonPref.treesShown),
    checkpoint: bootCheckpoint, levelAt: streetGrid.offsetAt ?? null, ...detailOpts(),
    trackTreeShadows: lighting !== 'original' ? world.trackTreeShadows : null,
    contextTrees: (level) => contextCity.treeStems?.(level) ?? [],
    renderer,   // tree-cards.js: a far tree is a picture taken of its own mesh
    afterTreePicture: paceGpu && YEAR === '1904' ? drainUploads : null,
  });
  scene3d.add(streetTrees.group);
  api.streetTrees = streetTrees;
  // T-3199 — the district's street furniture (data/street_furniture/<scene>.json): the gas
  // lamps at every corner and along the parkways, instanced, standing on the parkway's fall
  // toward the curb. Only a scene listing `street_furniture` is handed a data base.
  const streetFurniture = await createStreetFurniture({
    dataBase: layerBase('street_furniture'), sceneId: loaded.scene.id ?? YEAR, terrain, confidence,
    problems: layerProblems('street_furniture'), levelAt: streetGrid.offsetAt ?? null, ...detailOpts(),
    floorAt: (e, n) => api.contextCity?.floorHeight?.(e, n) ?? null,
  });
  scene3d.add(streetFurniture.group);
  api.streetFurniture = streetFurniture;
  // T-3895 — the 1871 house lots (data/lots/1871.json): fences, gardens, privies, sheds, wood
  // piles, clothes lines, the rigs in the yards and the alleys behind, instanced and dealt
  // round the eye. Only a scene listing `lots` downloads it.
  const lots1871 = draws('lots')
    ? await import('./lots-1871.js').then((m) => m.createLots1871({
      dataBase: layerBase('lots'), terrain, problems: layerProblems('lots'), ...detailOpts(),
      season: seasonPref.season, floorAt: (e, n) => api.contextCity?.floorHeight?.(e, n) ?? null,
    })).catch((err) => { problems.push(`lots: ${err?.message ?? err}`); return null; })
    : null;
  if (lots1871) { scene3d.add(lots1871.group); api.lots1871 = lots1871; }
  // T-3553 P11 — the town's animals (data/lots/1871.animals.json, beside the lots): cows by their
  // sheds and the O'Learys' herd in its yard, pigs in their pens, hens about their coops, dogs and
  // cats in the yards and on the walks; rigged, instanced, cross-faded near to far.
  const townAnimals = lots1871
    ? await import('./town-animals-1871.js').then((m) => m.createTownAnimals1871({
      dataBase: layerBase('lots'), terrain, problems: layerProblems('lots'), ...detailOpts(),
      floorAt: (e, n) => api.contextCity?.floorHeight?.(e, n) ?? null,
    })).catch((err) => { problems.push(`town animals: ${err?.message ?? err}`); return null; })
    : null;
  if (townAnimals) { scene3d.add(townAnimals.group); api.townAnimals = townAnimals; }
  // T-3488 — the house lots' back and side yards (data/back_yards/<scene>.json): the paved
  // terraces by the rear doors, the walks to the coach houses and round to the front steps,
  // the gangways, drying yards and kitchen gardens, as textured ground decals on the
  // street library's maps (the walk and alley maps the street grid already holds are shared),
  // and the back doors' leaves and stoops, each sill over its house's own bed. Its shrubs,
  // trees, creeper and beds grow with the front yards' (below). Only a scene listing it.
  const sharedPbr = new Map();
  streetGrid.group.traverse((o) => {
    const key = o.isMesh ? o.userData?.material : null;
    const texture = key ? streetGrid.surfaces?.materials?.[key]?.texture : null;
    if (texture && o.material?.map && !sharedPbr.has(texture)) {
      sharedPbr.set(texture, { map: o.material.map, normalMap: o.material.normalMap ?? null, orm: o.material.roughnessMap ?? null });
    }
  });
  const backYards = await createBackYards({
    dataBase: layerBase('back_yards'), assetBase: bases.assetBase, sceneId: loaded.scene.id ?? YEAR, terrain,
    confidence, problems: layerProblems('back_yards'), levelAt: streetGrid.offsetAt ?? null, ...detailOpts(),
    lowSpec: lowMem, season: seasonPref.season, sharedMaps: sharedPbr, checkpoint: bootCheckpoint,
    bedOf: (id) => buildings.positionOf?.(id)?.y ?? null,
    // A phone grows the kitchen rows only once they come into view; their arrays then go.
    onGeometry: lowMem ? (group) => releaseAfterUpload(group) : null,
  });
  scene3d.add(backYards.group);
  api.backYards = backYards;
  // T-3203 — the house lots' front yards (data/front_yards/<scene>.json): a mown lawn to each
  // house, foundation shrubs along it, low beds, and ivy where a picture shows it; laid clear
  // of every stoop, walk, fence and door's way the houses' own models draw.
  const frontYards = await createFrontYards({
    dataBase: layerBase('front_yards'), sceneId: loaded.scene.id ?? YEAR, terrain, confidence,
    problems: layerProblems('front_yards'), levelAt: streetGrid.offsetAt ?? null, ...detailOpts(),
    // T-3223: grown as the parkway elms are, on their leaf and bark atlases, in the Season.
    grownMaterials: streetTrees.materials ?? null, lowSpec: lowMem, checkpoint: bootCheckpoint,
    mode: SEASON_TREE_MODE[seasonPref.season] ?? 'summer',
    initialDate: seasonDate(seasonPref.season, loaded.scene.target_date),
    // T-3488: the back yards' shrubs, trees, creeper and beds, grown here with the front yards'.
    back: backYards.doc ?? null,
  });
  scene3d.add(frontYards.group);
  api.frontYards = frontYards;
  // T-3407 — the kitchen gardens (data/gardens/<scene>.json): the 1812 commanding officer's
  // garden laid out in Whistler's beds and walks and planted for mid-August, every plant
  // grown here from a painted leaf atlas, in two draws. Only a scene listing `gardens`.
  // T-3460: planted for the visitor's Season (applySeason keeps it so).
  const gardens = await createGardens({
    dataBase: layerBase('gardens'), sceneId: loaded.scene.id ?? YEAR, terrain, confidence,
    problems: layerProblems('gardens'), lowSpec: lowMem, ...detailOpts(), season: seasonPref.season,
    // A phone lays the garden only once it comes into view; its arrays then go as railway's do.
    onGeometry: (group) => releaseAfterUpload(group),
  });
  scene3d.add(gardens.group);
  api.gardens = gardens;


  // T-2478 — the Illinois Central along the lake east of Prairie Avenue: the tracks
  // the 1911 sheets draw, on cinder ballast, with ties, rails and weedy verges
  // (data/railway/<scene>.json; maps from textures/prairie_1904_rail/). Only a scene
  // listing `railway` is handed a data base.
  const railway = await createRailway({
    dataBase: layerBase('railway'), assetBase: bases.assetBase, sceneId: loaded.scene.id ?? YEAR,
    terrain, confidence, problems: layerProblems('railway'), ...detailOpts(),
    // Newly reached rail zones are marked before their next draw. This only
    // installs upload callbacks; it does not render from inside update().
    onGeometry: (group) => releaseAfterUpload(group),
  });
  scene3d.add(railway.group);
  api.railway = railway;
  // T-4154: a trestle's ties are walked on (railway-decks.js walkDecks)
  if (railway.walkDecks?.length) decks.push(...railway.walkDecks);
  // T-2775: on a phone the yard goes to the GPU now and lets go of its page arrays,
  // with the zones near the spawn already deciding which rails they draw.
  railway.update(camera);
  preSeason(railway.group, (o, m) => (/crowns/.test(o.name) || m.transparent ? undefined : /street/.test(o.name) ? 0.3 : 1));
  await settleOnGpu(railway.group);

  let glessnerOcclusion=null;
  function refreshGlessnerOcclusion() {
    glessnerOcclusion?.dispose();glessnerOcclusion=null;
    // T-3012: Full as well as Light. From Calumet's east walk at 20th, looking north,
    // Glessner stands about 290 m off behind the Calumet houses and their elms, in the
    // frustum and hidden from it, and its full master still went to the colour pass
    // whole: 1,421,694 of the frame's 4,739,066 triangles against Full's 4,600,000. The
    // filter is the one Light has carried since T-2227, unchanged: a piece is left out
    // only when its whole box projects inside one opaque building triangle and behind
    // it, and the sun's pass is not filtered. With it, 2,921,468. Filter off against on
    // at eight stands, five of them round Glessner: seven pixel-identical, one with 3
    // pixels of 1,024,000 a few levels apart on its shaded granite. Costs about 8 MB of
    // heap for Full's backing triangles. Balanced shares Light's asset and stands inside
    // its ceiling without it. Receipts: docs/RESEARCH/calumet-walk-budget-3012/.
    if (!inspectionLod || detailLevel==='balanced') return;
    // OFF UNLESS ASKED, ON EVERY DEVICE (2026-11-29). The filter trades CPU for
    // triangles, and measured on real hardware the CPU costs more than the triangles
    // save, everywhere it was read. 1904, walking eye height, filter on / off, fps:
    //   Apple M5 Max, Full   east down 18th 7.3 / 33.7, between Prairie's east houses
    //                        29 / 44.7, Calumet's east walk at 20th 15.7 / 31
    //   Apple M5 Max, Light  8 / 39.7, 35.3 / 58.7, 18 / 39
    //   cloud L4 machine     turning, 10.7 / 17
    //   i5-10400 / UHD 630   Light 8.4 / 22.1 (2026-11-24)
    // At Calumet, the stand it was built for, it leaves out 2.7M of Full's 5.6M
    // triangles and still halves the frame rate: it tests ~50,000 pieces a frame in
    // JavaScript. The 2026-10 budget readings it was kept on were triangle counts on
    // software GL, not frame times. `?viewocclude=1` turns it on to compare.
    if (params.get('viewocclude') !== '1') return;
    const batches=[...buildings.batches];
    for(const group of [railway.group,terrain.group,streets.group])
      group.traverse(o=>{if(o.isBatchedMesh)batches.push(o);});
    glessnerOcclusion=createViewOcclusion({camera,renderer,triangles:buildings.viewOccluders,batches,
      // T-3152: Glessner's flat backings, the cells of each proven covered (planar-occluders.js).
      planes:buildings.planarCovers??[],
      // Each backing triangle checks its own actual confidence range. Tinting
      // opaque stone is safe; a hidden or dithered backing fails open.
      // The pixel proof covers the scene's July appearance. Winter's on/off
      // comparison has a repeatable raster difference; alternate seasons retain
      // the complete draw list, then summer can safely restore this filter.
      // T-3676: a held building's backing would hide what stands behind its empty lot.
      allow:()=>buildings.group.visible && api.season?.current==='summer' && !api.blockGrow?.bar});
  }

  // T-2481 — the Season setting: the ground's snow, sward and leaves (season.js
  // uniforms), the elms, the context city's crowns and the sun's date. A viewing
  // choice; the scene keeps its own date. T-2864 offers it in every year, and the
  // woods and the prairie take it too (`seasonPlants`, set once they are planted).
  // T-3748: 1871 shares the same four-season view; its own October day is fall.

  // T-3331 — Time of day (Settings › Show), and the setter a jaunt stop calls. The
  // visitor's own choice is `own` (stored); a jaunt's is `transient` (never stored)
  // and `restore()` returns to the visitor's. world.js relights; time-of-day.js has
  // the names and the grade.
  const timeState = { own: readTimePreference(), transient: null, ownDate: null };
  const timeEls = () => ({
    sel: document.getElementById('s-time-of-day'),
    range: document.getElementById('s-time'),
    out: document.getElementById('v-time'),
  });
  function paintTime() {
    const { sel, range, out } = timeEls();
    const r = world.resolveTime(timeState.own, timeState.ownDate ?? world.sunDate);
    const named = TIME_NAMES.find((n) => n.id === r.name);
    const own = sel?.querySelector('option[value="daytime"]');
    if (own) own.textContent = `Daytime — ${world.sceneTime}, the scene's own hour`;
    if (sel) sel.value = isTimeValue(timeState.own) && minutesOf(timeState.own) === null ? timeState.own : (r.name ?? 'custom');
    if (range && document.activeElement !== range) range.value = String(minutesOf(r.hhmm));
    if (out) {
      out.textContent = `${r.hhmm}${named ? ` — ${named.label.toLowerCase()}` : ''}`
        + (timeState.transient ? ' (the jaunt has set the hour)' : '');
    }
    // The chip says the same hour, also while Home's card holds the frame loop still.
    api.timeNav?.paint?.();
  }
  // T-3328: the year chip's day follows a jaunt stop's own date (17 June at the Lalime
  // gate, 6 April at Lee's Place) and goes back to the scene's when the hour is given back.
  // T-3437: and the Season's day (15 February, 15 April, 15 October), so it always
  // names the day the sun is lit for: the chip, its spoken label and the Navigator's date.
  function paintChipDay(iso) {
    const shown = iso || world.sunDate || loaded.scene.target_date || '';
    const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(shown);
    if (!m) return;
    const sub = document.querySelector('#year-badge .badge-sub');
    if (sub) sub.textContent = `${m[2]}.${m[3]}`;
    // T-3459: a jaunt stop dated in another year (20 May 1804, told in the 1812 town)
    // shows that year on the chip, not the town's; the town's comes back after.
    const year = iso ? m[1] : String(civilYearFromSceneId(loaded.scene.id) ?? m[1]);
    const yearEl = document.querySelector('#year-badge .badge-year');
    if (yearEl && yearEl.textContent !== year) {
      // The teen playtest, 2026-12-05: a jaunt's hop to another year (1812 → 1804) is flashed on
      // the arrival's odometer (year-hop.js), not changed quietly on the chip.
      const was = yearEl.textContent;
      let hopping = false; try { hopping = !!jauntRuntime?.state?.jaunt && api.ready; } catch { hopping = false; }
      if (hopping && /^\d{4}$/.test(was)) void import('./year-hop.js').then((m) => m.showYearHop(was, year)).catch(() => {});
      yearEl.textContent = year;
    }
    const badge = document.getElementById('year-badge');
    const label = badge?.getAttribute('aria-label');
    if (label) badge.setAttribute('aria-label', label.replace(/^\d{1,2} [A-Z][a-z]+( \d{4})?/, (_, y) => `${spokenDay(shown)}${y ? ` ${year}` : ''}`));
    const navDate = document.getElementById('nav-date');
    if (navDate) navDate.textContent = screenDate(shown);
  }
  function applyTime(value, { date, transient = false } = {}) {
    const v = isTimeValue(value) ? value : 'daytime';
    if (transient) {
      if (!timeState.transient) timeState.ownDate = world.sunDate;
      timeState.transient = { value: v, date: date || null };
    } else {
      timeState.own = v;
      timeState.transient = null;
    }
    // A stop with no date of its own keeps the scene's (or the Season's) day, not the
    // previous stop's: ownDate holds that day while a jaunt has the hour.
    const day = date || timeState.ownDate || world.sunDate;
    const r = world.resolveTime(v, day);
    world.setSun({ date: day, time: r.hhmm });
    if (!transient) timeState.ownDate = null;
    paintChipDay(transient ? date : null);
    paintTime();
    gateFrame.invalidate();
    return { hhmm: r.hhmm, name: r.name, date: world.sunDate, transient: !!transient };
  }
  // A direct link to the performance borrows the afternoon hour without changing the visitor's preference.
  if (requestedAnchor?.id === 'wild_west_show') applyTime('15:00', { transient: true });
  else if (timeState.own !== 'daytime') applyTime(timeState.own);
  api.timeOfDay = {
    /** { hhmm, name, date, transient, own } — the hour in force and the visitor's own. */
    get current() {
      const r = world.resolveTime(timeState.transient?.value ?? timeState.own, world.sunDate);
      return { hhmm: world.sunTime, name: r.name, date: world.sunDate, transient: !!timeState.transient, own: timeState.own };
    },
    names: TIME_NAMES.map((n) => n.id),
    /**
     * Set the hour: 'HH:MM' local solar time or a name (daybreak, morning, daytime,
     * afternoon, sunset, dusk, night). `date` ('YYYY-MM-DD') moves the sun's day as
     * well, for a stop on another day than the scene's. `transient` is a jaunt's:
     * not stored, and `restore()` undoes it. `ease` is accepted and, for now, the
     * change is one step (a relight is a sky bake, too dear to run every frame).
     * Resolves once the frame is relit.
     */
    async set(value, { date, transient = false } = {}) {
      const r = applyTime(value, { date, transient });
      if (!transient) {
        try {
          const saved = JSON.parse(window.localStorage.getItem('chicago4d.settings') || '{}') ?? {};
          saved.timeOfDay = timeState.own;
          window.localStorage.setItem('chicago4d.settings', JSON.stringify(saved));
        } catch { /* optional */ }
        if (timeState.hudSettings) timeState.hudSettings.timeOfDay = timeState.own;
      }
      return r;
    },
    /** Back to the visitor's own hour and the Season's date. */
    async restore() {
      if (!timeState.transient) return this.current;
      const day = timeState.ownDate ?? world.sunDate;
      timeState.transient = null;
      const r = world.resolveTime(timeState.own, day);
      world.setSun({ date: day, time: r.hhmm });
      timeState.ownDate = null;
      paintChipDay(null);
      paintTime();
      gateFrame.invalidate();
      return this.current;
    },
  };
  // T-3687: the Great Fire on its own clock (city-fire.js; when and where it burned is
  // data/fire/1871.json). Free walk is the city before it: nothing loads until a fire time
  // is set (a jaunt stop dated on or after 1871-10-08T21:00, or api.fire.set by hand).
  const fireState = { engine: null, loading: null, want: null, rate: 0, lit: false, listeners: new Set() };
  const fireEngine = () => fireState.loading ??= Promise.all([
    import('./city-fire.js'),
    fetch(new URL('fire/1871.json', resolveBases().dataBase)).then((r) => { if (!r.ok) throw Error(`fire 1871: ${r.status}`); return r.json(); }),
  ]).then(([{ createCityFire }, doc]) => {
    // T-4009: the fire rewrites the city's positions and colours; what it reads back stays.
    pinReadBacks();
    fireState.doc = doc;   // T-4149: its refuges and goods, for the crowd's refugees
    fireState.engine = createCityFire({ doc, parent: scene3d, context: () => contextCity, buildings: () => buildings,
      tier: () => api.humans?.tier ?? 'full', groundAt: (e, n) => terrain.surfaceHeight(e, n),
      registry: loaded.registry, resting: restingFireLights });
    if (fireState.hulls) fireState.engine.setHulls(fireState.hulls);
    fireState.engine.onFire((iso) => { for (const fn of fireState.listeners) { try { fn(iso); } catch { /* its own */ } } });
    // T-3751: a tree the fire has been through stands bare and charred; the city before it, none.
    const engine = fireState.engine, burntTree = (e, n) => engine.treeBurnt(e, n);
    engine.onFire((iso) => { try { streetTrees.setBurnt?.(iso ? burntTree : null); } catch (err) { console.warn('[fire] trees', err); } });
    // T-3895: a lot the fire has reached chars; once it has passed, its wood is gone.
    engine.onFire((iso) => { try { lots1871?.setFire(iso ? engine : null); } catch (err) { console.warn('[fire] lots', err); } });
    // T-3553 P11: the animals are gone from a lot the fire has reached.
    engine.onFire((iso) => { try { townAnimals?.setFire(iso ? engine : null); } catch (err) { console.warn('[fire] animals', err); } });
    // T-3885: the downtown name boards outside the stops go with their fronts, by the trees' clock.
    engine.onFire((iso) => { try { contextCity?.setSignsBurnt?.(iso ? burntTree : null); } catch (err) { console.warn('[fire] signs', err); } });
    // Kevin 2026-12-11: the wooden poles, wires and goods on the walks burn with the district at the
    // fire's own minute, in every roam and jaunt (street-furniture.js setFire; the ground, fire-ground.js).
    engine.onFire((iso) => { try { api.streetFurniture?.setFire?.(iso ? { minute: engine.minute, catchMinute: engine.catchMinute } : null); } catch (err) { console.warn('[fire] street furniture', err); } });
    return fireState.engine;
  }).catch((err) => { fireState.loading = null; console.warn('[fire] not drawn:', err?.message ?? err); return null; });
  api.fire = {
    /** The fire time in force ('YYYY-MM-DDTHH:MM', the accounts' Chicago clock), or null: the city before it. */
    time: () => fireState.engine?.iso ?? (fireState.want === null ? null : fireState.want),
    get active() { return fireState.want !== null; },
    /**
     * Set the fire time ('1871-10-09T01:45') or null for the city before the fire. `rate`
     * runs it on, in fire seconds to the real second (0 holds it). `light` (default true)
     * sets the sky's hour and day to match; a jaunt that sets its own hour passes false.
     * Resolves to the engine's snapshot once the city is drawn at that time.
     */
    async set(iso, { rate = 0, light = true } = {}) {
      if (YEAR !== '1871') return null;
      const at = iso === null || iso === undefined || iso === '' ? null : String(iso).slice(0, 16);
      fireState.want = at; fireState.rate = rate;
      if (at === null) {
        fireState.engine?.set(null);
        if (fireState.lit) { fireState.lit = false; await api.timeOfDay.restore(); }
        gateFrame.invalidate?.();
        return null;
      }
      if (light) { fireState.lit = true; await api.timeOfDay.set(at.slice(11, 16), { date: at.slice(0, 10), transient: true }); }
      const engine = await fireEngine();
      if (!engine || fireState.want !== at) return engine?.snapshot() ?? null;
      engine.set(at, { rate });
      gateFrame.invalidate?.();
      return engine.snapshot();
    },
    /** fn(iso | null) whenever the fire time moves a minute, or the fire is put out. Returns an unsubscribe. */
    onFire(fn) { fireState.listeners.add(fn); try { fn(api.fire.time()); } catch { /* its own */ } return () => fireState.listeners.delete(fn); },
    /** When the fire reaches a place (local east/north metres): 'YYYY-MM-DDTHH:MM', or null where it never burned. */
    async catchAt(e, n) { return (await fireEngine())?.catchTime(e, n) ?? null; },
    /** The river's burning hulls (fleet.js): fn(iso) lists them as fire records, or null. */
    setHulls(fn) { fireState.hulls = fn; fireState.engine?.setHulls(fn); },
    /** What the fire is doing at a place at the fire time: { phase: 'none'|'before'|'burning'|'burnt', heat, minutesToFront, … }. */
    stateAt: (e, n) => fireState.engine?.stateAt(e, n) ?? { phase: 'none' },
    // T-3816: how far off the nearest building alight is (the fire clock's words go by it).
    alightNear: (e, n) => fireState.engine?.nearestAlight?.(e, n) ?? Infinity,
    // T-3865: the buildings alight heard from a place (city-fire.js heard), or null before the fire.
    heard: (e, n, o) => (fireState.engine?.active ? fireState.engine.heard(e, n, o) : null),
    snapshot: () => fireState.engine?.snapshot() ?? null,
    /** T-4631: the fire's hand in the night's look: the cool key left, the lamps it has put out, its night's ruins. */
    look: () => ({ nightKey: fireState.engine?.nightKey ?? 1, worldKey: world.fireKey ?? 1,
      lampsOut: api.streetFurniture?.stats?.lampsOut ?? 0, lamps: api.streetFurniture?.stats?.lamps ?? 0,
      ruins: fireState.nightRuins?.snapshot() ?? null }),
    /** QA: run the drawn fire on (smoke and sparks fill in) without moving the fire time. */
    warm: (seconds = 8) => fireState.engine?.warm(seconds, camera),
    update(dt, cam) { fireState.engine?.update(dt, cam); },
  };
  // T-3887: the tunnels' gas lamps go out when the fire reaches the gas works.
  api.tunnels1871?.setClock({ minute: () => fireState.engine?.minute ?? null,
    catchAt: (e, n) => fireState.engine?.catchMinute?.(e, n) ?? null });
  // T-3377: `own` is the visitor's Season; `held` is a jaunt's, set for the outing and
  // given back by api.season.restore() (a choice made by hand ends the hold).
  let pickedDay = null, plantingReady = Promise.resolve();
  const seasonState = { season: 'summer', date: loaded.scene.target_date, ownDate: null, treesShown: seasonPref.treesShown, own: seasonPref.season, held: null };
  // T-3863 (the owner, 2026-12-05: "it says i am at before the fire and the date is not right"):
  // Before the fire is the town on the visitor's own Season's day (8 October in the fall,
  // 15 July in summer), so its card names that day, as the chip does, not a fixed 8 October.
  const beforeRoamDay = () => timeNavMod.dayWords((seasonState.ownDate ?? seasonDate(seasonState.own, loaded.scene.target_date)) || loaded.scene.target_date, LANG);
  function paintBeforeRoam() {
    if (String(YEAR) !== '1871') return;
    const sub = document.querySelector('.welcome-actions[data-roams="3"] #home-roam > span');
    if (sub) sub.textContent = beforeRoamDay();
  }
  let structuresSeasoned = false;
  let seasonPlants = async () => null;
  /**
   * T-3399 — the 1812/1835 fenced ground (yards.js): a dooryard's green and a garden
   * bed's crop drills brown and take the fall's leaves and the winter's snow as a
   * lawn does; its worn, trodden and road earth take snow as an alley or a roadway
   * does. Installed the first time a season other than summer is chosen.
   */
  const YARD_SEASON_KIND = { dooryard_green: 1, garden_bed: 1, worn_earth: 0.5, trodden_earth: 0.5, road_earth: 0.3 };
  const seasonYardGround = (group) => group?.traverse((o) => {
    if (!o.isMesh) return;
    for (const m of [].concat(o.material)) {
      const kind = YARD_SEASON_KIND[/^yard-(.+)$/.exec(m?.name ?? '')?.[1]];
      if (kind !== undefined) patchSeason(m, kind);
    }
  });
  /** T-3399: a GLB's wall creepers (Glessner's Boston ivy and Virginia creeper,
   *  masonry_house_v4_vines.py) are batched under their own atlas; they take the
   *  creeper's season (season.js FOLIAGE.vine), never the ground's. */
  const applySeason = async (season, date = null, { checkpoint = townCheckpoint } = {}) => {
    const s = SEASONS.includes(season) ? season : 'summer';
    // The lawns, steps and roofs inside the building GLBs take the season too.
    // Their materials learn it the first time a season other than summer is
    // chosen, so a summer visit compiles nothing for it.
    if (s !== 'summer' && !structuresSeasoned) {
      structuresSeasoned = true;
      // T-3728: each patch below changes its material's program. Every building, yard, rail and
      // road material at once was 5 s of links in the frames after a jaunt set its season on a
      // UHD 630; programWarm.rekey builds the patched programs off the frame first and patches
      // the materials once they are ready (at once where the GPU cannot link in parallel).
      const changes = new Map();
      const change = (o, m, apply) => {
        if (isSeasonPatched(m)) return;   // T-4107: patched before its layer settled (preSeason)
        let c = changes.get(m);
        if (!c) changes.set(m, c = { change: apply, objects: [] });
        c.objects.push(o);
      };
      scene3d.traverse((o) => {
        if (!o.isMesh) return;
        for (const m of [].concat(o.material)) {
          if (m?.name !== 'merged') continue;
          change(o, m, isWallVine(m) ? (x) => patchFoliage(x, FOLIAGE.vine) : (x) => patchSeason(x));
        }
      });
      api.yards?.group?.traverse((o) => {
        if (!o.isMesh) return;
        for (const m of [].concat(o.material)) {
          const kind = YARD_SEASON_KIND[/^yard-(.+)$/.exec(m?.name ?? '')?.[1]];
          if (kind !== undefined) change(o, m, (x) => patchSeason(x, kind));
        }
      });
      // The faded city's roofs and streets, and the railway's ballast, the same way.
      for (const g of [contextCity.group, railway.group]) g.traverse((o) => {
        if (!o.isMesh || /crowns/.test(o.name)) return;
        // T-3856: the 1871 city names its own by layer (trodden walks, packed roadways).
        const kind = (g === contextCity.group ? contextCity.snowKind?.(o) : null) ?? (/street/.test(o.name) ? 0.3 : 1);
        for (const m of [].concat(o.material)) if (m && !m.transparent) change(o, m, (x) => patchSeason(x, kind));
      });
      // T-2864: the earth roads of 1812 and 1835 (streets.js), as a travelled roadway.
      streets.group.traverse((o) => {
        if (o.isMesh) for (const m of [].concat(o.material)) if (m) change(o, m, (x) => patchSeason(x, 0.3));
      });
      // Not waited on: the season goes on (sky, sun, trees, people) while the programs build,
      // and the buildings and grounds take it as theirs become ready.
      if (api.programWarm) void api.programWarm.rekey(changes).catch(() => { for (const [m, c] of changes) c.change(m); });
      else for (const [m, c] of changes) c.change(m);
    }
    // T-3331: the season moves the date; a named hour (sunset, dusk) is solved again
    // on it, and a jaunt stop's own hour, while one holds, is left alone.
    const day = seasonDate(s, date || loaded.scene.target_date) || loaded.scene.target_date;
    seasonState.season = applySeasonLook(s, day);
    seasonState.date = day;
    const picker = document.getElementById('s-view-day');
    if (picker && day) picker.value = day.slice(0,10);
    if (timeState.transient) timeState.ownDate = day;
    else world.setSun({ date: day, time: world.resolveTime(timeState.own, day).hhmm });
    paintChipDay(timeState.transient?.date);
    paintTime();
    paintBeforeRoam();
    contextCity.setSeason?.(s);
    // T-3553: the people's season dress (humans.js), once they are mounted.
    api.humans?.setSeason?.(s);
    // T-3460: the kitchen garden's crops and its snow.
    gardens.setSeason?.(s);
    // T-3895: the 1871 lots' gardens, beds and bushes.
    lots1871?.setSeason(s);
    // T-3488: the back yards' kitchen rows replanted for the day (their paving's snow is a uniform).
    backYards.setSeason?.(s);
    await seasonPlants(s, checkpoint);
    await frontYards.setSeason?.(SEASON_TREE_MODE[s] ?? 'summer', { date: day, checkpoint });
    return streetTrees.setMode(streetTreeMode(s, seasonState.treesShown), { date: day, checkpoint });
  };
  if (seasonAtBoot) await applySeason(seasonPref.season, null, { checkpoint: bootCheckpoint });
  else applySeasonLook('summer', seasonState.date);
  api.season = {
    get date() { return seasonState.date; },
    get plantingReady() { return plantingReady; },
    get current() { return seasonState.season; },
    /** The visitor's own Season, under any season a jaunt holds. */
    get own() { return seasonState.own; },
    /**
     * Set the season. `transient` is a jaunt's (T-3377): not the visitor's choice, not
     * stored, and `restore()` gives the visitor's own back.
     */
    set: (s, { transient = false, date = null } = {}) => {
      if (transient) seasonState.held = s;
      else {
        seasonState.own = s;
        seasonState.ownDate = seasonForDate(date) === s ? viewingDay(date, loaded.scene.target_date) : null;
        seasonState.held = null;
      }
      plantingReady = applySeason(s, date);
      return plantingReady;
    },
    async restore() {
      if (!seasonState.held) return seasonState.season;
      seasonState.held = null;
      const own = SEASONS.includes(seasonState.own) ? seasonState.own : 'summer';
      if (seasonState.season !== own || seasonState.date !== (seasonState.ownDate ?? seasonDate(own, loaded.scene.target_date)))
        await applySeason(own, seasonState.ownDate);
      gateFrame.invalidate();
      return seasonState.season;
    },
    get sunDate() { return world.sunDate; },
  };

  // WHICH DETAIL LEVEL, resolved here rather than beside the vegetation because
  // the fence layer is the first thing that needs it: a pale is 10 triangles at
  // `full` and 4 at `light` (T-0067), so the level has to be known before the
  // first fence is built. A phone starts at `light` and a desktop at `full`; the
  // visitor's own choice, once made, outranks the guess and is what
  // `hud.settings.detail` carries.

  // The town's fence lines — yards, pens, garden pickets. An enclosure takes a
  // PERIMETER rather than a footprint and is roofless, which is why it is not a
  // structure record and carries no GLB: docs/LIBERTIES.md L10 and L60 have both
  // been waiting on exactly that shape, and this is the half of it that needs no
  // bake. Mounted after the streets so a frontage fence is drawn against the
  // travelled way it stands on, and before the vegetation because the ground
  // inside one now decides what may grow there — see the fenced ground below.
  // T-2711: hashed as they are read when the yards may come prebuilt from them.
  const enclosureHashes = yardsPrebuilt && globalThis.crypto?.subtle ? new Map() : null;
  const enclosures = await createEnclosures({
    dataBase: layerBase('enclosures'), terrain, confidence, problems: layerProblems('enclosures'), ...detailOpts(),
    hashes: enclosureHashes,
    // T-3320: a scene whose grounds are not 1835's reads its own folder (1812's
    // holds the first fort's parade ground); 1835 reads `enclosures/` as before.
    dir: loaded.scene.enclosures_dir ?? 'enclosures/',
  });
  scene3d.add(enclosures.group);
  await settleOnGpu(enclosures.group);
  api.enclosures = enclosures;

  /**
   * THE GROUND INSIDE THOSE FENCES (T-0067). The owner: *"everplace that is
   * fenced in would have a different ground, the wagon yard would probably be
   * dirty dusty ground and fences around properties inside the fence would not
   * be wild prairie but curated lawn and garden or animal pens."* Three of the
   * four enclosure records said the same thing about themselves, in their own
   * `ground` blocks, with `geometry: "absent"`.
   *
   * It is its own layer and its own scene child rather than a second mesh inside
   * `enclosures` for two reasons that are both about policy rather than tidiness:
   * a ground treatment casts no shadow and must not be swept into
   * FURNITURE_LAYERS' traverse, and hiding the FENCE (which several gates do) must
   * not take the ground with it. It takes the enclosure records straight off the
   * layer above rather than re-fetching them.
   */
  performance.mark('yards:start');
  const yards = await createFencedGround({
    records: enclosures.records, terrain, confidence, problems,
    prebuilt: yardsPrebuilt(), recordHashes: enclosureHashes,
    checkpoint: coarse ? bootCheckpoint : null,
    supportRegions: draws('standing_horses') ? (loaded.scene.static_support_regions ?? []) : [],
  });
  performance.measure('yards', 'yards:start');
  if (seasonState.season !== 'summer') seasonYardGround(yards.group);
  scene3d.add(yards.group);
  await settleOnGpu(yards.group);
  api.yards = yards;

  // The boards the businesses hung out over the footway. Like a fence, a
  // signboard is derived geometry rather than baked geometry — a plank on a
  // bracket hanging off a wall the GLBs already draw — so it needs no bake
  // either (T-0039). Mounted after the buildings it hangs on, and its height is
  // measured from the same wall base `buildings.js` anchors them at.
  const signage = await createSignage({
    dataBase: layerBase('signage'), terrain, confidence, problems: layerProblems('signage'), hostMissing,
    assetBase: bases.assetBase, lowSpec: lowMem,
  });
  scene3d.add(signage.group);
  api.signage = signage;

  // The goods a working town left standing on its own ground — barrels and
  // cases on the footway at the taverns and the stores, and one wagon in the
  // yard a source calls a wagon yard (T-0040). Derived geometry like the fences
  // and the boards, so it needs no bake either. Mounted AFTER the signage
  // because the two are derived from the same wall and deliberately share it:
  // the board hangs 1.7 m one side of the facade's centre and the goods pile
  // from the other end. Unlike a board, a barrel stands on the TERRAIN rather
  // than on the building's wall base — it is resting on the ground it is on.
  const parkedDrawingBuffer = new THREE.Vector2();
  const parkedTransport = await createParkedTransport({
    dataBase: layerBase('parked_transport'), sceneId: YEAR, terrain, confidence,
    stationaryTeams: ['1871', '1904'].includes(String(YEAR)),
    detail: detailLevel, problems: layerProblems('parked_transport'), hostMissing,
    // T-3686: an 1871 hack stands on the paved roadway the context city lays over the field.
    groundHeight: String(YEAR) === '1904' ? (e, n) => streetGrid.carriagewayHeight(e, n)
      : String(YEAR) === '1871' && typeof contextCity.floorHeight === 'function'
        ? (e, n) => contextCity.floorHeight(e, n) ?? terrain.surfaceHeight(e, n) : null,
    getDrawingBufferHeight: () => renderer.getDrawingBufferSize(parkedDrawingBuffer).y,
    // T-3300: fetch a vehicle when the eye comes within 60 m of where it is drawn,
    // not at boot — 1835's wagons were 2.0 MB of the first visit, all out of reach.
    loadWithin: 60,
  });
  scene3d.add(parkedTransport.group);
  api.parkedTransport = parkedTransport;
  const standingHorses = await createStandingHorses({
    recipeFile: 'transport/horse-coats.json',
    dataBase: layerBase('standing_horses'), sceneId: YEAR, confidence, detail: detailLevel,
    problems: layerProblems('standing_horses'), hostMissing,
    groundHeight: (e, n, recordId, regionId) => yards.drawnBaseHeightAt(e, n, recordId, regionId),
  });
  scene3d.add(standingHorses.group); await settleOnGpu(standingHorses.group);
  api.standingHorses = standingHorses;
  standingHorses.update(camera);
  const yard = await createYardGoods({
    dataBase: layerBase('yard_goods'), terrain, confidence, problems: layerProblems('yard_goods'), hostMissing,
    lowSpec: lowMem,
    replacementIds: parkedTransport.replacementIds,
    retiredIds: parkedTransport.retiredIds,
    // T-3458: 1812 reads its own folder (the settlement's wood, casks and carts).
    dir: loaded.scene.yard_dir ?? 'yard/',
  });
  scene3d.add(yard.group);
  await settleOnGpu(yard.group);
  api.yard = yard;
  parkedTransport.setFallback((id, visible) => yard.setReplacementVisible(id, visible));
  parkedTransport.update(camera);

  // The frontage works — the plank walks along a building's street walls, the
  // board crossing over the road and the named board on its post at the corner
  // (T-0082). Derived geometry like the fences, the boards and the goods, so it
  // needs no bake — but it is the first layer derived from a building AND a
  // street at once: where a walk may lie is decided by the travelled track's own
  // half-width out of data/streets/1835.json. Mounted after the yard because the
  // two divide one building's ground between them — the yard layer owns what
  // stands on its own lot and this owns what lies in the street outside it.
  performance.mark('frontage:start');
  const frontage = await createFrontage({
    dataBase: layerBase('frontage'), terrain, confidence, problems: layerProblems('frontage'), hostMissing,
    prebuilt: frontagePrebuilt(),
  });
  // Read by tools/measure_boot_phases.mjs: the layer has no boot phase of its own.
  performance.measure('frontage', 'frontage:start');
  scene3d.add(frontage.group);
  await settleOnGpu(frontage.group);
  api.frontage = frontage;
  // T-2600: the distant base's cells are cut on the job pool. T-2709: unless it
  // came prebuilt, when it is already the batch and this resolves false at once.
  performance.mark('distant-base:start');
  // T-4107 (the low-end PC, 2026-12-11): 1871's base is cut here, not prebuilt, and the cut
  // is one job of 16 s on one worker, which the boot stood waiting for with the page, the
  // other worker and the GPU all idle. The base it read draws until the batch replaces it,
  // so the boot goes on building the town meanwhile and joins the cut before its compile.
  const distantBase = terrain.batchDistantGround().catch(() => false);
  /**
   * A walk that RIDES a committed deck registers its planks as a surface the
   * walker stands on (T-0119): the river walk's crossing footway lies over the
   * State slough's water at the mouth, where the terrain answers with the
   * wading barrier and only a deck may carry a visitor. The walker holds
   * `decks` by reference, so appending here is enough — and the planting
   * composition below picks the same rectangles up with the rest of `decks`.
   */
  for (const d of frontage.walkableDecks ?? []) decks.push(d);

  // The river docks at the two forwarding warehouses whose own records state
  // one (T-0041). Derived geometry like the fences, the boards and the goods, so
  // it needs no bake — but it is the first of these layers that stands OVER THE
  // WATER, and that is where its one hard rule comes from: the deck top is the
  // terrain's own height at the landward edge and each crib bent is stepped down
  // to the bed under it, so nothing here floats and nothing is drawn on a number
  // authored beside the mesh instead of taken from it. Mounted after the yard
  // for reading order; the two never touch, because the goods stand on the
  // town's trading frontages and the docks are out on the bank.
  const wharves = await createWharves({
    dataBase: layerBase('wharves'), terrain, confidence, problems: layerProblems('wharves'),
  });
  scene3d.add(wharves.group);
  api.wharves = wharves;

  // T-1771 — the working bank: South Water's river side as trodden earth and
  // mud, a haul apron behind every landing the wharf layer just drew, sward
  // only in the unworn patches. Mounted after the wharves because the aprons
  // lead off their decks, and before the planters, which it tells where not to
  // grow (`workingBank.blocksGrowth` / `blocksTrees` below).
  const workingBank = await createWorkingBank({
    dataBase: layerBase('wharves'), terrain,
    streetRecords: draws('streets') ? (loaded.index?.streets ?? []) : [],
    wharves: wharves.wharves, confidence, problems: layerProblems('wharves'),
    ...detailOpts(),
  });
  scene3d.add(workingBank.group);
  api.workingBank = workingBank;

  // The boats on the river (T-0063) — the owner's ask, verbatim: "you can add
  // boats correct for the era! they would exist." Derived at load like the
  // docks, but AUTHORED rather than ruled: no rule can derive where a moored
  // schooner lay, so data/boats/ states each hull and docs/LIBERTIES.md L146
  // claims the invention. An afloat hull rides the water plane at its own
  // draft and a beached one sits on the terrain; the layer refuses a boat its
  // own water cannot carry. Mounted after the wharves for reading order — the
  // two share the river and deliberately never touch: the wharf record draws
  // no vessel at its decks, and the boats ride the open reaches.
  const boats = await createBoats({
    dataBase: layerBase('boats'), terrain, confidence, problems: layerProblems('boats'),
  });
  scene3d.add(boats.group);
  api.boats = boats;

  // The fort's well (T-0887) — the one well head this project can place to a
  // coordinate, drawn renderer-side for the reason its layer's header gives at
  // length: there is no well archetype, the nearest builds a roofed shed, and a
  // structure record with no buildable form does not validate, so until this
  // layer existed the measurement had nowhere to live at all. It mints no wells
  // — T-0592's refusal of a well CLASS for the town stands, and `wells.js`
  // enforces it by refusing any well a source does not PLACE. The curb is
  // invented and claimed at docs/LIBERTIES.md L232; nothing else is drawn.
  const wells = await createWells({
    dataBase: layerBase('wells'), terrain, confidence, problems: layerProblems('wells'),
  });
  scene3d.add(wells.group);
  api.wells = wells;

  // The colours on the fort's flagstaff (T-2124): hung from the staff the
  // buildings drew, at the pattern and grade the staff's own record carries
  // (`flag`, `flag_flying`). One draw call a flag, moved in the vertex shader.
  const flags = createFlags({ registry: loaded.registry, buildings, confidence, problems });
  scene3d.add(flags.group);
  api.flags = flags;

  // T-3319: the fort's gates, hung to swing, and the walls the walker meets in place of
  // the stockade's solid footprint. Every gate starts shut; the Interact key works them.
  const fortGates = createFortGates({ registry: loaded.registry, buildings, footprints, confidence, problems });
  if (lighting !== 'original') lightContext(fortGates.group);
  scene3d.add(fortGates.group);
  for (const thing of fortGates.gates) interactions.add(thing);
  api.fortGates = fortGates;
  // T-3510: the 1812 river has no bridge, so boats lie drawn up at its crossings — the
  // Kinzies' two old pirogues, the canoes at Lee's Place, a skiff at the fort's wharf and
  // more up and down the river (data/boats/crossings_1812.json). Each is an Interact thing:
  // Cross steps in, paddles or rows over and steps out, and the boat stays on that bank.
  // Built after the buildings, whose log walls' hewn-wood sheets the hulls wear.
  /** T-3627: what a boat asks before the helm is loaded: nobody at it, and taking her loads it. */
  const helmUnloaded = Object.freeze({ active: false, craft: null,
    take: (craft, o) => { api.loadPilot().then((helm) => helm.take(craft, o), () => hud.say('The helm could not be loaded just now')); return true; },
    // T-4413 boats: riding with her captain loads the helm the same way
    ride: (craft, plan) => { api.loadPilot().then((helm) => helm.ride(craft, plan), () => hud.say('The helm could not be loaded just now')); return true; },
    leave: () => false });
  const crossings = await createCrossings({
    dataBase: layerBase('crossings'), terrain, confidence, problems: layerProblems('crossings'),
    detail: detailLevel, coarse, lowSpec: lowMem, walkEye: () => WALK.eyeHeight,
    onRide: (boat, on) => {
      if (!on) return;
      api.travel?.stop?.('crossing');
      if (api.follow?.active) api.follow.stop('crossing');
    },
    pilot: () => api.pilot ?? helmUnloaded,
  });
  scene3d.add(crossings.group);
  for (const thing of crossings.things) interactions.add(thing);
  api.crossings = crossings;
  // T-3612 (owner, 2026-11-16: "the schooners boats in 1835 we're not realistic ... working crews
  // on the boats, which some may be anchored but others move ... Would be nice if I can board and
  // pilot the schooners and all boats"): data/boats/vessels_<scene>.json's schooners, Mackinaw
  // boats, rowboats and canoes, planked and rigged by vessel-model.js; two schooners sail a loop
  // out to the lake and back by day, every vessel is laid up for the winter, a crew is aboard near
  // the visitor. boat-pilot.js lets the visitor take any of them, and any 1812 crossing boat, out.
  const visitors = createPlantVisitors(scene3d, terrain, (e,n) =>
    /^z0[12]_/.test(flora.zoneAt(e,n)) && !swardBlocked(e,n));
  const sunHourNow = () => { const [h, m] = String(world.sunTime ?? '').split(':').map(Number); return Number.isFinite(h) ? h + (m || 0) / 60 : null; };
  const vessels = await createVessels({
    dataBase: layerBase('vessels'), sceneId: YEAR, terrain, confidence, problems: layerProblems('vessels'),
    lowMem, detail: detailLevel, coarse: coarse || lowMem, humans: () => api.humans ?? null,
    getPeople: () => peopleDirectory.load(), hour: sunHourNow, season: () => api.season?.current ?? 'summer',
    pilot: () => api.pilot ?? helmUnloaded, date: () => world.sunDate ?? null,
    // T-4644 (Kevin, 2026-12-25: "the boats are not burning?"): the Great Fire's clock. Left out until
    // now, so in the app no hull ever burned or was towed clear (set further down; read each frame).
    fire: () => api.fire ?? null,
    // Kevin, 2026-12-04 ("make sure we can pilot and drive boats in 1871"): the 1871 port's hulls
    // are taken out past its quays and through its swing bridges, her hands aboard with her.
    city: () => api.contextCity ?? null,
    people: () => (api.humans ? { humans: api.humans, hands: (id) => api.fleetHands?.get(id) ?? [], decks: api.fleetDecks } : null),
    // T-4117: the railways' river crossings swing for her too, and wait for their trains.
    rail: () => (api.railway?.data ? { doc: api.railway.data, group: api.railway.group, trains: api.trains1871 } : null),
    // T-4170 (L2): the horse railways' rails turn with a street span, and their cars wait while it is open.
    horse: () => api.horseRailway ?? null,
  });
  scene3d.add(vessels.group);
  for (const thing of vessels.things) interactions.add(thing);
  api.vessels = vessels;
  /** Where a visitor stepping off a boat can be put down: a deck, or dry ground outside every wall. */
  const standableAt = (e, n) => {
    if (hasLandingDeck(decks, e, n)) return true;
    if (terrain.isWater(e, n)) return false;
    if (api.router?.built) return !api.router.blockedAt(e, n);
    return !footprints.some((f) => insideDeck(e, n, f.pts));
  };
  // T-4407: a craft that carries its own water (the 1893 fair's launches, on the lagoons' level and
  // kept off the lake) answers for it; every other boat reads the scene's vessels.
  const heldCraft = () => api.pilot?.craft ?? null;
  const pilotOptions = {
    nav: () => heldCraft()?.nav?.() ?? vessels.nav,
    ground: (e, n) => (heldCraft()?.bed ?? vessels.bed)(e, n),
    hulls: () => heldCraft()?.hulls?.() ?? vessels.hulls().concat(crossings.hulls?.() ?? []),
    standable: standableAt,
    onBoard: (craft, on) => {
      if (!on) return;
      api.travel?.stop?.('boat');
      if (api.follow?.active) api.follow.stop('boat');
    },
    say: (text) => hud.say(text),
    transfer: () => renderer.domElement.animate?.([{opacity:0},{opacity:1}], {duration:420,easing:'ease-out'}), // T-4407
  };
  // T-3627: the helm (boat-pilot.js) loads the first time a visitor takes a boat; until then a
  // boat's Take her finds nobody at the helm (`helmUnloaded`, above) and taking one loads it.
  let pilotLoad = null;
  api.loadPilot = () => pilotLoad ??= import('./boat-pilot.js')
    .then(({ createBoatPilot }) => (api.pilot = createBoatPilot(pilotOptions)))
    .catch((error) => { pilotLoad = null; throw error; });
  // T-4413 boats: the 1933 lagoon launches and the Water Gate gondola at the visitor's helm, beside their Board.
  if (contextCity?.lagoonBoats1933) {
    try {
      const { createLagoonHelm } = await import('./lagoon-helm-1933.js');
      api.lagoonHelm = createLagoonHelm({ lagoon: () => contextCity?.lagoonBoats1933 ?? null, terrain, water: terrain.waterY ?? -0.589,
        decks: () => decks, pilot: () => api.pilot ?? helmUnloaded,
        busy: () => (api.transitRide?.aboard ? 'Get off first' : null) });
      interactions.add(api.lagoonHelm.thing);
    } catch (error) { problems.push(`lagoon helm: ${error.message}`); }
  }
  // T-4413 boats: the 1893 lagoon boats, at the helm or ridden with their boatman (fair-boats-helm-1893.js).
  if (contextCity?.fairBoats1893?.length) {
    try {
      const { createFairBoatsHelm1893 } = await import('./fair-boats-helm-1893.js');
      api.fairBoatsHelm = createFairBoatsHelm1893({ boats: () => contextCity?.fairBoats1893 ?? [], terrain, decks: () => decks,
        pilot: () => api.pilot ?? helmUnloaded, busy: () => (api.transitRide?.aboard ? 'Get off first' : null) });
      interactions.add(api.fairBoatsHelm.thing);
    } catch (error) { problems.push(`fair boats helm: ${error.message}`); }
  }
  // T-4445: at a 1933 exhibit hall's front, Look inside says its halls inside are not modelled yet.
  if (contextCity?.doc?.fair_landmark?.id === 'hall_of_science_1933') {
    try {
      const { fairDoors1933 } = await import('./fair-doors-1933.js');
      for (const thing of fairDoors1933(contextCity.doc, () => walker.state).things) interactions.add(thing);
    } catch (error) { problems.push(`fair doors: ${error.message}`); }
  }
  // T-3332 — the town by night: lit windows (buildings.js patches the glass) and the
  // lamps outside, from data/night_lights/<scene>.json. Hidden, and free, by day.
  const nightLights = await createNightLights({
    dataBase: layerBase('night_lights'), sceneId: loaded.scene.id ?? YEAR, terrain,
    anchor: (id) => fortGates.gates.find((g) => g.id === id) ?? null,
    problems: layerProblems('night_lights'),
  });
  scene3d.add(nightLights.group);
  api.nightLights = nightLights;
  // T-4030 — the people, horses and driven vehicles catch the lamps', the lit windows' and the
  // burning city's light at night: one small light map round the eye, read in their shaders.
  // No three.js light, +0 draws; by day nothing is baked and the frame is unchanged.
  api.figureLight = createFigureLight({ buildings: () => buildings, nightLights: () => api.nightLights,
    streetLamps: () => api.streetFurniture, tier: detailLevel });
  // T-4323 (People H38) — every person drawn stands on the ground: a contact shade at the feet (in
  // shade, at night, indoors) and, where their body casts nothing into the sun's map (past 30 m, the
  // crowd), a shadow of their own on sunlit ground. One draw; the layers add each person they draw.
  api.figureContact = createFigureContact({ fadeM: contactFade(MID[detailLevel]?.[1]) });
  setContactSink(api.figureContact);
  scene3d.add(api.figureContact.mesh);
  // T-3737 — each house's street number on its front door's transom (data/house_numbers/<scene>.json),
  // gilt figures from one canvas atlas, one draw for the district, through the buildings' own placements.
  // Imported only where the scene lists the layer (T-3732: a year that does not draw it never fetches it).
  const houseNumbers = draws('house_numbers')
    ? await import('./house-numbers.js').then((m) => m.createHouseNumbers({
      dataBase: layerBase('house_numbers'), sceneId: loaded.scene.id ?? YEAR, buildings,
      problems: layerProblems('house_numbers'),
    }))
    : { group: new THREE.Group(), census: { numbers: 0 }, doc: null, mesh: null };
  scene3d.add(houseNumbers.group);
  api.houseNumbers = houseNumbers;
  api.interactions = interactions;

  /**
   * What the PLANTERS treat as built ground: the buildings' footprints plus the
   * wharf decks. A deck is a floor, and a forb growing up through the planks
   * reads as a hole in the model. Kept as its own array rather than pushed into
   * `footprints`, which the walker holds by reference and the picker resolves by
   * structure id — a second polygon under a building's id would answer for the
   * building itself.
   */
  const planting = footprints.concat(
    wharves.keepOut, boats.keepOut, wells.keepOut, crossings.keepOut, vessels.keepOut,
    // The plank walks and crossings (T-0085/T-0124): a sidewalk is as much a
    // floor as a wharf deck, and the sward was rooting straight through it.
    frontage.keepOut,
    // And the walkable decks the registry itself carries (the bridges, the
    // slough crossing): their polygons already exist for the walker; the
    // planting layer now refuses them too, so nothing grows up between the
    // planks of a bridge deck either.
    decks,
    // The sunk carriage way (T-2976): paving under the field, which nothing grows through.
    passageGround.map((g) => ({ id: g.id, pts: g.pts })),
    // The camps' ground (T-1803), which the walker crosses and the sward does not:
    // a bush rooting between the tents, or a tree through a wall tent, was the
    // first thing the bank showed once the canvas stood on it.
    footprintsFrom(loaded.registry, { camps: true }),
    // T-3477: 1812's house gardens on open ground, which the sward does not grow through
    gardens.keepOut ?? [],
  );

  // …AND THE WHARF PLANKS BECOME FLOORS — after `planting` has been taken and
  // not before. `decks` is the array the walker holds by reference, so a push
  // here reaches it; but the planters already have these same rectangles out of
  // `wharves.keepOut` above, and pushing earlier would hand them each one twice.
  // The layer publishes them rather than a record because a wharf has no
  // structure record to carry `placement.walk_surface_m`, and the height is the
  // one that layer drew the slab at (T-0058; see the header of `wharves.js`).
  decks.push(...wharves.decks);
  // T-3442: Glessner's front door hung to swing, its two steps decks the walker climbs and
  // its doorway cut into the footprint; Interact opens and closes it (house-doors.js). After
  // `planting` is taken, like the wharf decks: its treads are paving the house already lays.
  const houseDoors = createHouseDoors({ registry: loaded.registry, buildings, footprints, decks, interactions,
    visitor: () => (walker.state.flying ? null : { e: walker.state.e, n: walker.state.n }),
    groundAt: (e, n) => profiledGroundHeight(terrain, decks, e, n), confidence, problems });
  scene3d.add(houseDoors.group);
  // T-3554: the back doors the back yards hang swing with these, and people walk through them.
  houseDoors.adopt(api.backYards?.passages);
  // T-4321 (People H36): a plain door whose leaf its model draws (1835's, most of 1812's) opens
  // its dark doorway for whoever goes in or out, staged or by their day (house-doors.js doorways).
  houseDoors.plainDoors([doorsFile1812, doorsFile1835, isPrairie1893 ? null : doorsFile1904]);
  // T-4321 (H36 leftover): and the reconstructed entrances on bare walls: 1812's, 1835's and 1904's
  // one (2126 Prairie's draft front), a front moved out of whatever barrier cells its model builds
  // there (house-doors.js bareShiftOut).
  houseDoors.bareDoors([doorsFile1812, doorsFile1835, isPrairie1893 ? null : doorsFile1904]);
  // The owner, 2026-11-14: "Anywhere there are stairs I should be able to climb". Every 1904
  // house's stoop and porch tops, and the rails and cheeks beside them, as decks the walker
  // climbs a tread at a time (house-floors.js); the stoops 1835's house models build at their
  // doors the same (doors_1835.json); and the back yards' stoops and 1835's street-front
  // stoops and mounting blocks (back-yards.js, frontage.js `stairDecks`).
  const stairDecks = [
    ...floorDecks([...(doorsFile1904?.structures ?? []), ...(doorsFile1904?.barriers ?? []),
      ...(doorsFile1835?.structures ?? []), ...(doorsFile1835?.barriers ?? [])],
      (id) => buildings.matrixOf(id)?.elements ?? null),
    ...(api.backYards?.stairDecks ?? []),
    ...(frontage.stairDecks ?? []),
  ];
  // Filed as two decks (floors, walls) so the walker and every figure's feet ask a few.
  api.stairDecks = stairDecks;
  decks.push(...stairSurface(stairDecks));
  api.houseDoors = houseDoors;
  // ---- T-3557 coach house (coach-house.js): Glessner's 18th Street carriage leaves swing, the man
  // door opens for people, a dark room behind; api.coachHouse.drivePath()/clearFor() for the ride.
  // Swung, rebound and freed with the house doors (houseDoors.attach). Null where no coach house.
  api.coachHouse = null;
  // T-3732: imported only where Glessner's record stands, which is createCoachHouse's own first
  // test (it returns null without it), so a year with no Glessner house never downloads it.
  if (loaded.registry?.get?.('glessner_house')?.sidecar) try {
    const { createCoachHouse } = await import('./coach-house.js');
    api.coachHouse = createCoachHouse({ registry: loaded.registry, buildings, footprints, decks, interactions,
      visitor: () => (walker.state.flying || api.townTransport?.ride?.actor ? null : { e: walker.state.e, n: walker.state.n }),
      carriageways: streetGrid.grid?.carriageways ?? [], drives: streetGrid.section?.carriage_drives?.drives ?? [],
      reducedMotion: () => reducedMotion(), confidence, problems });
    if (api.coachHouse) { scene3d.add(api.coachHouse.group); houseDoors.attach(api.coachHouse); }
  } catch (error) {
    problems.push(`coach house: ${error.message}`);
    // The buildings layer lifted the baked leaves for this layer; if it failed, put them back
    // shut where they were baked, so the coach house never stands with no doors.
    try {
      const pieces = buildings.doorLeaves?.get?.('glessner_house:coach') ?? [];
      const at = buildings.matrixOf?.('glessner_house');
      if (pieces.length && at) {
        const shut = new THREE.Group();
        shut.name = 'coach-house-leaves-shut';
        shut.matrixAutoUpdate = false;
        shut.matrix.copy(at);
        for (const piece of pieces) shut.add(new THREE.Mesh(piece.geometry, piece.material));
        scene3d.add(shut);
      }
    } catch (again) { problems.push(`coach house leaves: ${again.message}`); }
  }
  adoptHungDoors();
  // ---- end T-3557 coach house
  bootController.end('ground');
  bootController.start('flora');
  await yieldToPaint();

  // ---- vegetation ------------------------------------------------------- //
  // Awaited, like the terrain and for the same reason: the sward is what the
  // ground looks like from standing height, and a walkthrough that opened its
  // gate onto a bare plane and grew a prairie a second later would be showing
  // the visitor a loading state and calling it 1835. Missing records degrade to
  // NOTHING planted plus a recorded problem — never to an invented community.
  // (`detailLevel` is resolved much earlier — up beside the fences, which need
  // it to know what a pale costs.)
  /**
   * Vertical pixels per radian of field, for the horizon band — the one layer
   * whose correctness is measured in pixels, because it draws an angular
   * silhouette and a crown that subtends less than one cannot be textured, only
   * deleted. In CSS pixels, which is what the release viewports (390×780 and
   * 1280×800) are stated in; the device ratio would make the same frame answer
   * differently on a phone for no reason the eye can see.
   */
  const _size = new THREE.Vector2();
  const pixelsPerRadian = () => {
    renderer.getSize(_size);
    return _size.y / (camera.fov * Math.PI / 180);
  };
  BUDGET.triangles = sceneDetailLevels[detailLevel].triangles;

  /**
   * T-0115 — the half of a detail level that is the SUN rather than the town.
   *
   * Separate from `applyDetail` below because it is instant and reversible:
   * nothing is rebuilt, no record is re-read, and switching back restores the
   * frame exactly. It is applied here at boot as well as on every change, so a
   * phone — which starts at `light` without anybody touching the control —
   * boots into the same rig a desktop gets by choosing it.
   */
  function applyShadowTier(level) {
    const want = DETAIL[level] ?? DETAIL.full;
    // T-4174: Ultra draws Full's reach on a finer map (ultra.js ULTRA.shadowMapScale).
    const rig = world.setShadowRig(want.shadowReachM, ultraShadow(level) ? ULTRA.shadowMapScale : 1);
    // Include the second light during boot compilation, before the first
    // Ultra frame. Releasing it on a tier change also frees its attachments
    // immediately, even if no more frames are drawn.
    world.streetShadows(streetMode !== 'original' && ultraShadow(level) && !renderer.xr.isPresenting);
    const casts = want.furnitureCastsShadow !== false;
    shadowCasters.on = want.castersTowardView === true;
    // T-3249: where the tier says so, a structure piece casts from its clustered
    // twin wherever the twin's edge moves no more than one texel of this map.
    shadowCasters.sunTexelM = want.shadowTwinsByTexel === true ? rig.texelM : 0;
    farColourTier.on = want.farColourLod === true;
    farColourTier.subPixel = want.subPixelCull === true;
    for (const name of FURNITURE_LAYERS) {
      const group = scene3d.getObjectByName(name);
      // A layer that drew nothing (a record that failed to load, a fence whose
      // every post stood in water) simply has no group, and that is not an
      // error here — the problem is already recorded where it happened.
      if (!group) continue;
      // T-0127 — THE PER-MESH OPT-OUT T-0115'S LEDGER COSTED, and it is a
      // property of the MESH rather than of the layer because within one layer
      // the two halves differ: `frontage.js` marks the plank-walk and board-
      // crossing chunks `groundHugging` and leaves the street-lining fences on
      // their own meshes without it. A walk lies 0.11 m proud of the ground and
      // its own cast shadow is about 0.04 m wide at noon on 1 July, so drawing
      // 2.9 km of boards into the shadow map buys nothing a visitor can see and
      // costs their whole triangle count and one draw call per chunk, at the two
      // tiers that cast at all. The fences (1.37 m, about half a metre of real
      // shadow along the walk they stand behind) keep casting. `light` casts no
      // furniture at all, so nothing here changes it.
      group.traverse((o) => {
        if (!o.isMesh) return;
        // A merged far batch (T-0146) never casts: it is only ever drawn for a
        // cluster every part of which is beyond 340 m, which is outside the
        // sun's ±240 m box whatever the bearing, so its members were casting
        // nothing either. The shadow map reads the same with the merge on.
        o.castShadow = casts && !o.userData.groundHugging && !o.userData.farMerged;
      });
    }
    return { reachM: want.shadowReachM, furnitureCastsShadow: casts,
      castersTowardView: shadowCasters.on, farColourLod: farColourTier.on,
      shadowTwinsByTexel: shadowCasters.sunTexelM > 0,
      subPixelCull: farColourTier.subPixel };
  }
  applyShadowTier(detailLevel);

  /**
   * T-0150 — THE FURNITURE'S REACH: how far down a long street the derived
   * furniture is drawn at all.
   *
   * The second half of what a scene-detail level does to the furniture, and the
   * first half that is about DISTANCE rather than about the sun. T-0135 walked
   * five named stands instead of one and found the town far over every ceiling
   * at the two axial views — Lake Street east from Canal, and the forks from
   * Wolf Point — because a long open sightline is exactly where the 2026-08-21
   * chunking cannot help: nothing is behind the camera, so no chunk is skipped
   * and every one of them is a draw call. The owner raised the ceilings to
   * carry it and opened T-0149 to win the floor back by TRIMMING that view; this
   * is the first of its three pieces.
   *
   * WHAT IS TRIMMED, AND WHY IT IS THE FURNITURE. `FURNITURE_LAYERS` is already
   * the set this project has argued is small timber standing ON the town rather
   * than being the town — the same set whose shadows `light` gives up. A fence
   * pale is 1.2 m of silhouette, and this camera is 62 degrees over 800 CSS
   * pixels, so it subtends 739 · 1.2 / d pixels: about 9 at 100 m, 4.4 at 200 m
   * and 3.0 at 300 m. Beyond the reach set below it is drawn at a scale where
   * the geometry has nothing left to say and the draw call is the whole cost.
   *
   * WHAT IS NOT TRIMMED, and each for its own reason. `structures`, `terrain`,
   * `streets` and the woody layer are the reconstruction itself and are never
   * distance-culled here. `signage` is out for the reason it is out of the
   * shadow policy — a board exists to be read — and it is a rounding error in
   * this frame besides. `flora` already has its own falloff. And the reach is
   * `null` at `full` and `balanced`: this is the bottom rung buying its floor
   * back, not a cheapening of the tier a visitor chose deliberately.
   *
   * IT IS A RENDERING DECISION AND NOT A CLAIM, which is the test everything in
   * this block has to pass. Nothing is moved, nothing is re-graded, nothing is
   * un-built: every fence stands exactly where its record puts it, is drawn
   * exactly as it is drawn the moment you walk toward it, and the confidence
   * view, the census and the cards all read the layer whole. What changes is
   * only whether a mesh whose members are three pixels tall is submitted.
   *
   * The cull is per CHUNK, which is what makes it worth having: the layers were
   * chunked in August 2026 so the frustum could skip what is behind you, and a
   * chunk is therefore already the unit that can be dropped without splitting a
   * fence run in half. A chunk is kept while any part of its bounding sphere is
   * inside the reach, so the boundary falls beyond the far edge of what is drawn
   * rather than through it.
   */
  const furniture = { reachM: null, spheres: [], drawn: 0, culled: 0 };
  /** Re-read the furniture meshes and bank each one's WORLD bounding sphere.
   *  Called wherever a furniture layer may have been rebuilt — the fence layer
   *  rebuilds its meshes in place when the level changes (T-0067), and a stale
   *  list would cull spheres belonging to geometry that no longer exists. */
  function collectFurniture() {
    furniture.spheres.length = 0;
    for (const name of FURNITURE_LAYERS) {
      const group = scene3d.getObjectByName(name);
      if (!group) continue;
      group.updateWorldMatrix(true, true);
      group.traverse((o) => {
        if (!o.isMesh || !o.geometry) return;
        // A woodpile mesh its tier does not draw (T-1959) is neither the reach's
        // nor the far merge's to show again.
        if (o.parent?.userData.woodpiles && !o.parent.visible) return;
        // …and the same for a cross street's walk at a tier that leaves the
        // cross streets out (T-0192, `light.crossStreetWalks`).
        if (o.userData.crossStreet && !o.visible) return;
        // The merged far batches (T-0146) are drawn FROM these chunks, not
        // alongside them: banking one would have the reach culling a batch and
        // the batch drawing the chunks the reach had just culled.
        if (o.userData.farMerged || o.userData.farWalkTops) return;
        if (!o.geometry.boundingSphere) o.geometry.computeBoundingSphere();
        const sph = o.geometry.boundingSphere?.clone();
        if (!sph) return;
        sph.applyMatrix4(o.matrixWorld);
        furniture.spheres.push({ mesh: o, c: sph.center, r: sph.radius });
      });
    }
  }
  /** The reach in force, from the level — and every mesh made visible again on
   *  the way back up the ladder, so switching down and up returns the frame the
   *  visitor had rather than a permanently thinner one. */
  /**
   * T-0146 — the second half of the same idea, and the piece of T-0149 that is
   * about the two tiers with NO reach. Where the reach asks "is this too far to
   * be worth drawing", this asks "is the frustum skipping anything in return
   * for these chunk boundaries" — and where the answer is no, submits the
   * cluster as one call. `far-merge.js` states both conditions and why each one
   * makes the merge free; it is fed the spheres banked just above rather than
   * walking the layers a second time.
   */
  const farMerge = createFarMerge({
    scene: scene3d, camera, layers: FURNITURE_LAYERS,
  });
  function applyFurnitureReach(level) {
    const want = DETAIL[level] ?? DETAIL.full;
    // T-1959: the woodpiles' group is shown or hidden by the tier, BEFORE the
    // furniture is banked, so a hidden one is never banked (see `light.woodpiles`).
    scene3d.getObjectByName('yard')?.traverse((o) => {
      // T-3474: a town with few enough piles (1812's 17) draws them at `light` too.
      if (o.userData.woodpiles) o.visible = want.woodpiles !== false || !!o.userData.woodpilesLight;
    });
    // T-0192: the cross streets' plank walks, by the same mechanism and for the
    // same reason — hidden BEFORE the furniture is banked, so the reach and the
    // far merge never show one again.
    scene3d.getObjectByName('frontage')?.traverse((o) => {
      if (o.userData.crossStreet) o.visible = want.crossStreetWalks !== false;
    });
    collectFurniture();
    farMerge.rebuild(furniture.spheres);
    furniture.reachM = typeof want.furnitureReachM === 'number'
      ? want.furnitureReachM : null;
    updateFurnitureReach();
    return furniture.reachM;
  }
  /** Per frame, before the render: hide what is out of reach. Cheap by
   *  construction — one distance against a banked sphere per chunk, no matrix
   *  work and no allocation, over the couple of hundred meshes the five layers
   *  come to. */
  function updateFurnitureReach() {
    const reach = furniture.reachM;
    let drawn = 0;
    let culled = 0;
    // `eye` and `sph` rather than `p` and `s`: `tools/validate.py`'s sidecar
    // contract follows the local names a sidecar block is bound to, and a `p`
    // or an `s` here is read as `placement` and `sidecar` and reported missing.
    // The scanner says as much where it is defined; this is the one-minute
    // rename it asks for.
    const eye = camera.position;
    for (const sph of furniture.spheres) {
      let far = false;
      if (reach !== null) {
        const dx = sph.c.x - eye.x;
        const dy = sph.c.y - eye.y;
        const dz = sph.c.z - eye.z;
        far = Math.sqrt(dx * dx + dy * dy + dz * dz) - sph.r > reach;
      }
      sph.mesh.visible = !far;
      // Recorded on the mesh as well as counted, because two things now set
      // `visible` on a furniture chunk and only ONE of them is the reach: the
      // far merge (T-0146) hides a chunk it is drawing itself. The probes below
      // and the merge's own composition rule both read this flag rather than
      // `visible`, so "held back for distance" keeps meaning what T-0150's
      // gates assert it means.
      sph.mesh.userData.reachCulled = far;
      if (far) culled++; else drawn++;
    }
    furniture.drawn = drawn;
    furniture.culled = culled;
    // After the reach and never before it: a cluster with a member the reach is
    // holding back is left chunked, which is read off the flag just written.
    farMerge.update();
    // Ground-hugging walk tops survive only their source chunk's reach cull.
    // The tier exclusion is explicit: a stale cull flag must not resurrect a
    // cross-street walk after switching to light.
    frontage.updateFarWalks?.(camera,
      (DETAIL[detailLevel] ?? DETAIL.full).crossStreetWalks !== false);
  }
  applyFurnitureReach(detailLevel);
  /** T-1976 — the ground's half of the tier: how far the detailed tiles reach
   *  before the 15 m base carries the ground alone. Null is terrain.js's own. */
  function applyGroundDetailReach(level) {
    roughSurfaceLighting.set(level === 'light');
    return terrain.setDetailReach((DETAIL[level] ?? DETAIL.full).groundDetailReachM);
  }
  applyGroundDetailReach(detailLevel);

  /**
   * WHERE THE SWARD MAY NOT GROW (T-0067), composed rather than replacing the
   * street's own answer. Two things block a prairie plant now: the travelled
   * track it would grow through, and a FENCE it would grow inside — the wagon
   * yard's dust, the pound's trodden earth, a dooryard's kept green are all
   * ground somebody worked, and none of them is 1.5 m of bluestem.
   *
   * THE TREES ARE DELIBERATELY NOT BLOCKED and the difference is the whole
   * reason this is composed here rather than pushed into `planting`. The
   * dooryard plantings (T-0074) and the Sauganash's own three stems stand INSIDE
   * these fences BY RECORD; a block-list entry that reached the woody layer
   * would delete every one of them and file a problem for each, which is this
   * ticket undoing another one. The sward is the only layer that gives way.
   */
  const stripBlocks = api.groundStrip?.blocksGrowth ?? null;
  // T-2715: the two halves the near field tile asks apart (flora.js
  // `nearField.atTexel`). The streets' track — the track and 0.65 m either side,
  // always wider than a texel's diagonal — at the texel's corners; the yards,
  // the ground strip and the worked bank (which answers a texel at a time
  // already) at its centre. Fort Dearborn's fences are thinner than a texel, so
  // corners alone would miss them.
  const swardEdges = (e, n) => streets.blocksGrowth(e, n);
  const swardPatch = (e, n) => yards.suppressesSward(e, n)
    || (stripBlocks !== null && stripBlocks(e, n)) || workingBank.blocksGrowth(e, n);
  const swardBlocked = (e, n) => swardEdges(e, n) || swardPatch(e, n);
  // The trees give way to the travelled track, as before, and since T-1771 to
  // the worked river bank: no willow on a dock approach. The fences above still
  // do not reach them, for the reason given there.
  // T-3339: and to a worn trail's trodden core (1812's paths through the bank timber).
  const treesBlocked = (e, n) => streets.blocksGrowth(e, n) || workingBank.blocksTrees(e, n)
    || yards.blocksTrees(e, n);
  // T-2094. Past the cleared track the rest of an opened street's corridor is
  // trodden: flora.js crops a turf community's tall plants there to the turf's
  // own height (`streets.verge` says where; the zone record says how tall).
  // T-2086 — THE KEPT YARDS. The forb layer alone stands back inside a lot's
  // kept ring (the yard layer carries the record), and a stated share of its
  // weeds is re-seated in the strip along the lot lines; the back corners and
  // the foot of an outbuilding keep theirs where they stood.
  const kept = keptGround((yard.records ?? []).find((r) => r.id === 'town_kept_ground') ?? null);
  api.keptGround = kept;
  const forbSeat = kept.forbSeat;

  let floraUnits = 0, floraDone = 0, treeDone = 0;
  const plantingProgress = (done, total) => {
    if (done === 0) floraUnits += total;
    else floraDone++;
    bootController.progress('flora', floraDone, floraUnits);
  };
  let flora = await createFlora({
    checkpoint: bootCheckpoint,
    dataBase: layerBase('flora'), terrain, footprints: planting, sceneId: loaded.scene.id ?? YEAR,
    growthBlocked: swardBlocked, growthEdges: swardEdges, growthPatch: swardPatch,
    verge: streets.verge, forbSeat,
    confidence, problems: layerProblems('flora'), ...detailOpts(), renderer, placementRender,
  });
  scene3d.add(flora.group);
  let trees = await createTrees({
    trackTreeShadows: lighting !== 'original' ? world.trackTreeShadows : null,
    initialDate: seasonState.season === 'summer' ? seasonState.date : null,
    checkpoint: bootCheckpoint,
    onProgress: (done, total) => {
      if (done === 0 && treeDone === 0) floraUnits = total;
      floraDone += done - treeDone; treeDone = done;
      bootController.progress('flora', floraDone, floraUnits);
    },
    dataBase: layerBase('flora'), terrain, footprints: planting, sceneId: loaded.scene.id ?? YEAR,
    growthBlocked: treesBlocked,
    confidence, problems: layerProblems('flora'), pixelsPerRadian,
    streetRecords: draws('streets') ? (loaded.index?.streets ?? []) : [],
    // Which sward a point stands in, so the woody layer plants the lakeshore
    // poplars on the ground the beach is actually drawn on rather than carrying
    // a second copy of the zone extents (ROADMAP K45(b) change one). Both call
    // sites build the sward first, and a dead `flora` would answer null, which
    // plants no dune rather than planting one somewhere invented.
    zoneAt: (e, n) => flora.zoneAt(e, n),
    ...detailOpts(),
  });
  scene3d.add(trees.group);
  await settleOnGpu(trees.group);
  /**
   * T-2864 — the Season on the plants: the sward and its forbs (flora.js, one
   * Lambert family) and the woods (trees.js setSeason: the grown trees re-grown
   * with the season's crown, the thickets' and far band's leaves recoloured). The
   * colour is installed only once a season other than summer is chosen, so a
   * summer visit compiles and draws what it did. Read through `flora` and `trees`
   * as they stand, so a detail rebuild's new layers take it the same way.
   */
  /* T-3542: always a promise. 1904's grown woods are the empty layer (trees.js returns no
   * setSeason when nothing is planted), so this returned undefined, and a Scene detail
   * switch in any season but summer threw on `.then` HALFWAY through its commit, after the
   * houses and plants were swapped: "Could not load full detail" and a frozen town (the
   * owner's M5 Max, 2026-11-10, a jaunt holding winter). */
  seasonPlants = async (s, checkpoint = townCheckpoint) => {
    const on = s !== 'summer';
    if (on) {
      flora.group.traverse((o) => {
        if (!o.isMesh) return;
        for (const m of [].concat(o.material)) {
          if (m?.isMeshLambertMaterial && m.vertexColors) patchFoliage(m, FOLIAGE.grass, { xz: 'vChiPW.xz' });
        }
      });
    }
    return trees.setSeason?.(seasonCrown(s, seasonState.date || seasonDate(s, loaded.scene.target_date)),
      { foliage: on ? (m, role, opts) => patchFoliage(m, role, opts) : null, checkpoint });
  };
  if (seasonState.season !== 'summer') await seasonPlants(seasonState.season, bootCheckpoint);
  await flora.prepare?.(camera, bootCheckpoint, plantingProgress);
  bootController.end('flora');
  bootController.start('interaction');
  await yieldToPaint();

  /**
   * Rebuild the two layers that scale, in place. Both are planted from a FIXED
   * seed, so the same setting always yields the same prairie — changing detail
   * and changing back gives you the town you had, not a reshuffled one.
   */
  let detailPending = null;
  // THE SWITCH TAKES MORE OF EACH FRAME than the boot's 12 ms (weak PC,
  // 2026-11-24). The town keeps rendering while the new detail is built off
  // scene, and on an integrated GPU a frame is ~70 ms, so 12 ms of building per
  // frame stretched 13 s of work to 64-106 s. The visitor has just asked for
  // the change from Settings; 40 ms a frame, the settle pass's own budget,
  // costs a little smoothness for well under half the wait.
  const switchCheckpoint = createCheckpoint({ budgetMs: 40 });
  // Released models re-read at once during a switch: 4 on a low-memory device, 8 elsewhere.
  const rereadLanes = lowMem ? 4 : 8;
  // The one opt-in structure whose geometry changes with Settings. Everything
  // is prepared off-scene, then committed in one turn so no empty lot or mismatched
  // budget is rendered between the two. Ordinary scenes keep their existing path.
  const discardDetail = (next) => {
    next.buildings?.dispose();
    next.contextCity?.dispose?.();
    next.flora?.dispose?.();
    next.trees?.dispose?.();
    if (next.asset) disposeLoadedAsset(next.asset.gltf);
    for (const gltf of next.reread ?? []) disposeLoadedAsset(gltf);
  };
  /**
   * Re-read source rows whose geometry or compressed texture payloads were
   * released, using the normal HTTP refetch/revalidation path. A fresh candidate
   * must prepare valid texture stand-ins before its next upload release. Old
   * gltfs retire only at commit; new reads are disposed if preparation fails.
   */
  const rereadReleased = async (next, skipId) => {
    next.reread = [];
    next.retired = [];
    const rows = [...next.registry.values()].filter((row) => row.id !== skipId
      && (row.sourceReleased || hasReleasedTextureLevels(row.gltf)));
    // A FEW AT A TIME (weak PC, 2026-11-24): every released model in town was
    // fetched and decoded at once, and on an 8 GB integrated-graphics desktop
    // the switch to or from Full peaked near 2 GB of script memory with under
    // half a gigabyte of the machine left free. A short queue keeps the decode
    // buffers in flight to a handful; the reads still overlap.
    const got = new Array(rows.length);
    let nextRow = 0;
    const lane = async () => {
      while (nextRow < rows.length) {
        const i = nextRow++;
        try { got[i] = { status: 'fulfilled', value: await loaded.loadDetailAsset(rows[i], rows[i].assetDetail) }; }
        catch (reason) { got[i] = { status: 'rejected', reason }; }
      }
    };
    await Promise.all(Array.from({ length: Math.min(rereadLanes, rows.length) }, lane));
    got.forEach((r) => { if (r.status === 'fulfilled') next.reread.push(r.value.gltf); });
    const failed = got.find((r) => r.status === 'rejected');
    if (failed) throw failed.reason;
    rows.forEach((row, i) => {
      if (!hasRequiredSourceTextures(row.gltf, got[i].value.gltf)) {
        // T-3439: the usual cause is a newer build on the server: a deploy since this page
        // loaded changed the model's materials. Say what fixes it.
        throw new Error(`${row.id}: reloaded source is missing a required texture. If the site was updated since this page loaded, reload the page`);
      }
    });
    rows.forEach((row, i) => {
      next.retired.push(row.gltf);
      Object.assign(row, got[i].value, { node: null, instanceId: null, sourceReleased: false });
    });
  };
  function keepDetail(layer, error, wanted, retained) {
    const message = `Could not load ${wanted} detail; keeping ${retained}. ${error.message}`;
    problems.push(`${layer} detail: ${message}`);
    console.error(`[4D Chicago] ${message}`);
    hud.say(message, 9000);
    // The level kept is stored, so the next visit does not walk into the same failure.
    // T-3542: and it is marked as kept, not chosen (the owner, 2026-11-10: fine "as long as
    // you tell the user that you are stepping it down"): the loading screen's device line
    // says so until the visitor picks a Scene detail again (hud.js clears the mark).
    hud.settings.detail = retained;
    hud.settings.detailKept = { wanted, kept: retained };
    const select = document.getElementById('s-detail');
    if (select) select.value = retained;
    try { window.localStorage.setItem('chicago4d.settings', JSON.stringify(hud.settings)); } catch { /* optional */ }
  }
  const inspectionSwitch = inspectionLod ? createLatestDetailSwitch({
    initial: detailLevel,
    async prepare(level) {
      const next = {};
      try {
        const record = loaded.registry.get('glessner_house');
        // A LOW-MEMORY DEVICE KEEPS THE HOUSE IT BOOTED WITH (weak PC, 2026-11-24).
        // Only the Glessner house has a Full model of its own, but swapping it
        // rebuilds every building in town and re-reads each released model:
        // 51-90 s and ~1.8 GB of script memory on an 8 GB integrated-graphics
        // desktop, with a few hundred megabytes of the machine left. Everything
        // else Full changes (planting, trees, shadows, reach, tiers) still applies.
        if (!lowMem && String(detailAssetUrl(record, level, bases)) !== record.assetUrl) {
          next.asset = await loaded.loadDetailAsset(record, level);
          if (next.asset.assetIsPlaceholder) throw new Error('the requested detail asset is a placeholder');
        }
        // T-4640: the full model did not arrive and the loader gave the lighter one,
        // which is the one already standing: nothing to swap, and no town to rebuild.
        // Everything else the level changes still applies.
        if (next.asset && next.asset.assetUrl === record.assetUrl) {
          console.warn(`4D Chicago: ${record.id} keeps its lighter model (${next.asset.lighterBecause})`);
          disposeLoadedAsset(next.asset.gltf);
          next.asset = null;
        }
        if (next.asset) {
          next.registry = new Map([...loaded.registry].map(([id, row]) => [id, { ...row }]));
          Object.assign(next.registry.get(record.id), next.asset,
            { node: null, instanceId: null, sourceReleased: false });
          await rereadReleased(next, record.id);
          // Reapply the requested glass when swapping the full/light asset.
          // T-2183 defaults both to dark; an explicit comparison stays selected.
          next.buildings = await createBuildings({ registry: next.registry, confidence, terrain, landmarkInteriors, wear: structureWear,
            shadowCasters, colourTwins: level !== 'full', farColourTier,
            checkpoint: switchCheckpoint, preserveMaterials: true, lowSpec: lowMem,
            collectViewBackings: true,
            spatialCells: level !== 'full' ? { cellM: 4, heightM: 2 } : null,
            glass: glassForDetail(level, GLASS_REQUEST) });
          if (next.buildings.problems.length || next.buildings.roll.missing.length) {
            throw new Error(next.buildings.problems.join('; ') || 'the replacement did not draw every structure');
          }
          next.buildings.setWeathering(buildings.weathering);
          next.buildings.group.visible = buildings.group.visible;
        }
        // The background city selects a nearer ring at Light during creation.
        // Rebuild at that boundary too: otherwise entering Light retains the
        // larger ring from boot and can exceed the phone's frame allowance.
        if ((level === 'light') !== (detailLevel === 'light')) {
          const contextProblems = [];
          next.contextCity = await createContext({
            dataBase: layerBase('context'), sceneId: loaded.scene.id ?? YEAR,
            terrain, footprints, confidence, problems: contextProblems, detail: level, placedModels,
            trackLaid: Boolean(layerBase('railway')),
          });
          if (contextProblems.length) throw new Error(contextProblems.join('; '));
          await packCity(prepareCity(next.contextCity));
          next.contextCity.group.visible = contextCity.group.visible;
        }
        next.flora = await createFlora({
          checkpoint: switchCheckpoint,
          dataBase: layerBase('flora'), terrain, footprints: planting, sceneId: loaded.scene.id ?? YEAR,
          growthBlocked: swardBlocked, growthEdges: swardEdges, growthPatch: swardPatch,
          verge: streets.verge, forbSeat,
          confidence, problems: layerProblems('flora'), detail: level, renderer, placementRender,
        });
        next.trees = await createTrees({
          trackTreeShadows: lighting !== 'original' ? world.trackTreeShadows : null,
          initialDate: seasonState.season === 'summer' ? seasonState.date : null,
          checkpoint: switchCheckpoint,
          dataBase: layerBase('flora'), terrain, footprints: planting, sceneId: loaded.scene.id ?? YEAR,
          growthBlocked: treesBlocked,
          confidence, problems: layerProblems('flora'), pixelsPerRadian,
          streetRecords: draws('streets') ? (loaded.index?.streets ?? []) : [],
          zoneAt: (e, n) => next.flora.zoneAt(e, n), detail: level,
        });
        return next;
      } catch (error) { discardDetail(next); throw error; }
    },
    commit(next, level) {
      if (next.buildings) {
        const previous = buildings;
        const oldAsset = loaded.registry.get('glessner_house').gltf;
        // Keep the public registry and each record object stable. The new batch's
        // pick map is pointed at those same objects after the atomic replacement.
        for (const [id, row] of next.registry) {
          const original = loaded.registry.get(id);
          Object.assign(original, row);
          next.registry.set(id, original);
        }
        buildings = next.buildings;
        if (prairieFar) { prairieFar.home.add(buildings.group); prairieFar.home.remove(previous.group); prairieFar.measure(); } else { scene3d.add(buildings.group); scene3d.remove(previous.group); }
        api.buildings = buildings;
        api.roll = buildings.roll;
        // T-3442: the door's leaf is the new house's (the old one's goes with it).
        houseDoors.rebind(buildings);
        residency?.dispose();
        previous.dispose();
        disposeLoadedAsset(oldAsset);
        attachResidency(buildings.group, camera.position);
        for (const gltf of next.retired ?? []) disposeLoadedAsset(gltf);
        if (lowMem) {
          settleNow(buildings.group);
          releaseSources(loaded.registry);
          closeUploadedImages(buildings.group, renderer);
        }
      }
      if (next.contextCity) {
        const previous = contextCity;
        contextCity = next.contextCity;
        scene3d.add(contextCity.group);
        scene3d.remove(previous.group);
        api.contextCity = contextCity;
        if (previous.launches) {
          // T-4407: the launches are drawn again too; a visitor at one's wheel steps off where they stand.
          if (api.pilot?.craft?.layer === 'fair-launch') api.pilot.leave({ land: false });
          for (const service of [previous.launches, ...(previous.gondolas ?? []), ...(previous.lakeCraft ?? [])]) interactions.remove(service.thing.id);
          api.wireLaunches?.(contextCity);
        }
        if (contextCity.wildWestAudience && api.standAudience) contextCity.wildWestAudience.dedicated = true;
        contextCity.fairFigures?.attach(api.humans?.assets);
        contextCity.wildWestShow?.attach({ humans: api.humans, dataBase: bases.dataBase, problems: layerProblems('context') });
        contextCity.rideFigures?.attach(api.humans?.assets);
        contextCity.cityTraffic?.setBlockers?.(cityTrafficBlockers);
        contextCity.rollingChairs?.park(!!api.fairClosed);
        contextCity.hallVisitors?.setClock(loaded.scene.target_date, sunHour);
        if (previous.fairTransit) {
          // Switching detail replaces all the vehicles. Return any passenger
          // to a public landing before dropping the old meshes and decks.
          const stop = api.transitRide?.landingStop;
          if (stop) {
            api.transitRide.leave('travel', { land: false });
            walker.teleport({local_e:stop.e, local_n:stop.n, platformY:stop.y});
            hud.say(stop.name);
          }
        }
        previous.dispose();
      }
      if (next.buildings || next.contextCity) {
        // New materials must inherit the selected seasonal view too.
        structuresSeasoned = false;
        void applySeason(seasonState.season, seasonState.date);
      }
      loaded.registry.get('glessner_house').assetDetail = level;
      const previousFlora = flora;
      const previousTrees = trees;
      flora = next.flora;
      trees = next.trees;
      scene3d.add(flora.group, trees.group);
      scene3d.remove(previousFlora.group, previousTrees.group);
      previousFlora.dispose?.();
      previousTrees.dispose?.();
      api.flora = flora;
      api.trees = trees;
      if (seasonState.season !== 'summer') void seasonPlants(seasonState.season).then(() => gateFrame.invalidate());
      detailLevel = level;
      paintDrawing();
      blackbox.log('detail', { to: level });
      residency?.setTier(level);
      BUDGET.triangles = sceneDetailLevels[level].triangles;
      enclosures.setDetail?.(level);
      // T-2600: the road's new cells are cut on the job pool and swapped in when
      // they land, after this commit; a phone lets go of their page arrays then.
      const streetsRebuilt = streets.setDetail?.(level);
      void streetTrees.setDetail(level);
      streetFurniture.setDetail(level);
      api.figureLight?.setDetail(level);
      api.figureContact?.setFade(...contactFade(MID[level]?.[1]));
      lots1871?.setDetail(level);
      townAnimals?.setDetail(level);
      frontYards.setDetail(level);
      backYards.setDetail(level);
      gardens.setDetail(level);
      railway.setDetail(level);
      refreshGlessnerOcclusion();
      api.humans?.setTier(level);
      applyPeopleBudget();
      void api.personSettings?.photoTownTierChanged?.();
      void api.person?.preparePhotoTemplate?.(level);
      api.crowd?.setTier(level);
      api.nameCards?.setTier(level);
      void parkedTransport.setTier(level);
      void standingHorses.setTier(level);
      void api.townTransport?.setTier(level);
      api.trafficCards?.setTier(level);
      api.weather?.setTier(level);
      applyShadowTier(level);
      applyFurnitureReach(level);
      applyGroundDetailReach(level);
      // As in applyDetail: the level's programs started before the next frame draws.
      void api.programWarm?.prewarm?.();
      if (lowMem) releaseAfterUpload(scene3d);
      void Promise.resolve(streetsRebuilt).then((rebuilt) => {
        if (rebuilt && lowMem) releaseAfterUpload(scene3d);
      }, (error) => {
        problems.push(`streets: the ${level} road could not be laid: ${error?.message ?? error}`);
        console.error('[4D Chicago] streets detail', error);
      });
      confidence.set(confidence.enabled);
      hud.say(`${level[0].toUpperCase()}${level.slice(1)} detail loaded.`);
    },
    discard: discardDetail,
    onError: (error, wanted, retained) => keepDetail('Glessner v4', error, wanted, retained),
  }) : null;
  const citySwitch = YEAR === '1871' ? createLatestDetailSwitch({
    initial: detailLevel,
    async prepare(level) {
      const diagnostics = [];
      const city = await buildCityContext(level, diagnostics);
      if (diagnostics.length) { city.dispose?.(); throw Error(diagnostics.join('; ')); }
      return city;
    },
    commit(city) {
      api.tunnels1871?.cutStreets(city.group);
      prepareCity(city);
      city.group.visible = contextCity.group.visible;
      if (fireState.engine?.iso) city.setSignsBurnt?.((e,n) => fireState.engine.treeBurnt(e,n));
      afterRoam.detailAt = null;
      scene3d.add(city.group);
      scene3d.remove(contextCity.group);
      contextCity.dispose?.();
      api.contextCity = contextCity = city;
      // T-4163: the rebuilt city's arrays go to the GPU and are read back when asked, as at boot.
      if (desktopReadBack) readBackAfterUpload(scene3d);
      structuresSeasoned = false;
      void applySeason(seasonState.season, seasonState.date);
    },
    discard: city => city.dispose?.(),
    onError: (error, wanted, retained) => keepDetail('1871 city', error, wanted, retained),
  }) : null;
  async function applyDetail(level) {
    if (inspectionSwitch) {
      if (!DETAIL[level]) return false;
      if (level !== detailLevel) hud.say(`Loading ${level} detail…`, 9000);
      const changed = await inspectionSwitch.set(level);
      await Promise.all([streetTrees.setDetail(detailLevel), frontYards.setDetail(detailLevel)]);
      return changed;
    }
    if (!DETAIL[level]) return;
    if (citySwitch) {
      await citySwitch.set(level);
      if (citySwitch.current !== level) return false;
    }
    if (level === detailLevel) return;
    detailLevel = level;
    paintDrawing();
    contextCity.setDetail?.(level);
    vessels.setDetail?.(level);
    blackbox.log('detail', { to: level });
    residency?.setTier(level);
    BUDGET.triangles = sceneDetailLevels[level].triangles;
    // The fence's half of the level, first: `light` draws a pale as a plank and
    // the other two as a prism (T-0067), and the layer rebuilds its own meshes
    // in place from records it has already loaded. It is done BEFORE the shadow
    // tier because every mesh is new after a rebuild and starts out casting —
    // `applyShadowTier` below is what settles that, and settling it first would
    // settle it on meshes that are about to be thrown away.
    enclosures.setDetail?.(level);
    // T-2473: the parkway elms rebuild their dozen crowns at the new spray count.
    void streetTrees.setDetail(level);
    streetFurniture.setDetail(level);
    api.figureLight?.setDetail(level);
    api.figureContact?.setFade(...contactFade(MID[level]?.[1]));
    lots1871?.setDetail(level);
    townAnimals?.setDetail(level);
    frontYards.setDetail(level);
    backYards.setDetail(level);
    gardens.setDetail(level);
    // The road's: `light` keeps the refined grids, the two tiers above it lay
    // the panels that sag on the ground's ridge (streets.js, THE RIDGE DRAPE).
    // T-2600: cut on the job pool; awaited in the serialised run below, before
    // a phone's release, so the arrays it lets go of are the new road's.
    const streetsRebuilt = streets.setDetail?.(level);
    // The yard's weeds thin with the tier (T-2478).
    railway.setDetail(level);
    // The figures' LOD ladder follows the tier (T-1788; docs/HUMAN-ASSET-CONTRACT.md § 8).
    api.humans?.setTier(level);
    applyPeopleBudget();
    void api.personSettings?.photoTownTierChanged?.();
    void api.person?.preparePhotoTemplate?.(level);
    api.crowd?.setTier(level);
    api.nameCards?.setTier(level);
    void parkedTransport.setTier(level);
    void standingHorses.setTier(level);
    void api.townTransport?.setTier(level);
    api.trafficCards?.setTier(level);
    api.weather?.setTier(level);
    // The sun's half of the level takes effect on THIS frame rather than after
    // the replanting: it costs nothing to apply, and a visitor who turns the
    // setting down on a machine that is struggling should get the cheap half of
    // the answer immediately instead of behind two layer rebuilds.
    applyShadowTier(level);
    // And the reach, for the same reason and in the same breath: the fence layer
    // has just rebuilt its meshes, so the banked spheres are re-read here rather
    // than left pointing at geometry that has been disposed (T-0150).
    applyFurnitureReach(level);
    applyGroundDetailReach(level);
    // The programs the level now asks for, started before the next frame (program-warm.js
    // `prewarm`): the first switch to Light froze 4.2 s on Bill's PC linking them in a frame.
    const tierPrograms = api.programWarm?.prewarm?.();
    // Serialise: a visitor clicking through the options faster than the rebuild
    // would otherwise interleave two plantings into one scene.
    // PLANTED A FEW ROWS AT A TIME, AND SWAPPED WHEN READY (weak PC, 2026-11-24).
    // Without a checkpoint the replanting ran as one task: on an i5-10400 a 1812
    // switch froze the page for 20-33 s, with the old wood already taken away.
    // Now the new planting is built while the old one still stands and the page
    // keeps drawing, then each layer is swapped in one turn, as boot plants them.
    const run = (detailPending ?? Promise.resolve()).then(async () => {
      // Keep the outgoing meshes alive while the renderer polls the
      // programs it just started linking. The scene keeps drawing.
      await tierPrograms;
      const nextFlora = await createFlora({
        checkpoint: switchCheckpoint,
        dataBase: layerBase('flora'), terrain, footprints: planting, sceneId: loaded.scene.id ?? YEAR,
        growthBlocked: swardBlocked, growthEdges: swardEdges, growthPatch: swardPatch,
        verge: streets.verge, forbSeat,
        confidence, problems: layerProblems('flora'), ...detailOpts(), renderer, placementRender,
      });
      scene3d.add(nextFlora.group);
      scene3d.remove(flora.group);
      flora.dispose?.();
      flora = nextFlora;

      const nextTrees = await createTrees({
        trackTreeShadows: lighting !== 'original' ? world.trackTreeShadows : null,
        initialDate: seasonState.season === 'summer' ? seasonState.date : null,
        checkpoint: switchCheckpoint,
        dataBase: layerBase('flora'), terrain, footprints: planting, sceneId: loaded.scene.id ?? YEAR,
        growthBlocked: treesBlocked,
        confidence, problems: layerProblems('flora'), pixelsPerRadian,
        streetRecords: draws('streets') ? (loaded.index?.streets ?? []) : [],
        zoneAt: (e, n) => nextFlora.zoneAt(e, n),
        ...detailOpts(),
      });
      scene3d.add(nextTrees.group);
      scene3d.remove(trees.group);
      trees.dispose?.();
      trees = nextTrees;
      await Promise.all([streetsRebuilt, streetTrees.setDetail(detailLevel), frontYards.setDetail(detailLevel)]);
      if (lowMem) releaseAfterUpload(scene3d);
      api.flora = flora;
      api.trees = trees;
      if (seasonState.season !== 'summer') void seasonPlants(seasonState.season).then(() => gateFrame.invalidate());
      confidence.set(confidence.enabled);
    });
    detailPending = run.catch(() => {});
    return run;
  }

  // No `docBase` override: a dossier is read at one absolute address from every
  // tier, because the relative one resolved only in the source tree — the tree
  // nobody visits — and 404'd on the deployed site and its preview alike
  // (ROADMAP K26, popup.js DOSSIER_BASE).
  // …and one hook out of it: a firm named on a building card opens the firm's
  // own card in the drawer (T-1325). Late-bound on purpose — `openBusiness` is
  // declared with the business index, several hundred lines below, and only ever
  // runs on a tap.
  // T-2663: what the Field Check reads — how often a building's record opened, and (T-2954)
  // how often each Navigator app opened.
  const tourCounts = { opens: 0, acts: 0, gotos: 0, apps: {} };
  /** T-3642: the Interact key used (the smoke fires it too, where nothing may be in reach). */
  const tourInteracted = () => { tourCounts.acts++; };
  api.tourInteracted = tourInteracted;
  // All three routes to the same named place use the same scene id and
  // the same title lookup, including the fairs' context-built exhibits.
  function notePlace(kind, id) {
    try {
      const named = placeTitle(sceneTitle(loaded.registry, id, contextCity));
      if (named) logbook.note(String(loaded.scene.id ?? YEAR).slice(0, 4), kind, id, named);
    } catch { /* a convenience */ }
  }
  const popup = createPopup(popupRoot, {
    onBusiness: (id) => openBusiness(id),
    onShow: (record) => {
      tourCounts.opens++;
      countField('inspect'); // T-2660: the first since landing is the field log's
      // T-4118: the Log book's places, a named building's card opened.
      notePlace('inspected', record?.id);
      // T-2664: the first Reconstructed building's card says, once, what the word means.
      if (isReconstructed(record?.sidecar)) api.hints?.show('reconstructed');
      void ensureLiberties(); void ensureHouseholdNotes(record); void ensurePictures(); void ensureReaderText();
    },
    // T-2954 (the owner, 2026-10-20: "the focus should be on the card until i either close
    // the card or click on the main display"). An open card holds the pointer and the
    // keyboard: the mouse is let go so the card can be read and clicked, nothing walks or
    // turns behind it (pointerlock.js `holding`), and the keys land on the card, where the
    // arrows scroll it. Esc, the card's Close, or a click or tap on the scene lets go.
    onShown: (record) => {
      if (document.pointerLockElement) { cardTookPointer = true; document.exitPointerLock?.(); }
      if (!popupRoot.contains(document.activeElement)) popupRoot.focus?.({ preventScroll: true });
      // T-3645: the card's words at the reader's age. A redraw of the same card (its
      // liberties or pictures landing) keeps the tab its reader picked; a new card opens at
      // the reader's age.
      if (record?.id !== popupAgeFor) { forgetAge(popupRoot); popupAgeFor = record?.id ?? null; }
      try { readingTabs(popupRoot, { after: popupRoot.querySelector('.pop-title-row') }); } catch (err) { console.warn('[4D Chicago] reading tabs', err); }
    },
  });
  let popupAgeFor = null;
  let cardTookPointer = false;
  // T-2825. The scene's reader overlay: the edits that say each research note on a building's
  // card without a ticket number, a record id or a file path (tools/compile_reader_text.py).
  // Off the boot path, like the liberties: the first card asks for it and is redrawn when it
  // lands, and until then a note that would leak is withheld rather than shown.
  let readerPromise = null;
  const ensureReaderText = () => (readerPromise ??= loadReaderText(bases.dataBase,
    `structures_${loaded.scene.id ?? YEAR}`, problems).then((doc) => {
    if (!doc) readerPromise = null;
    popup.setReader(doc);
    return doc;
  }));
  // The pictures of each building, for the card's Images tab (T-2389). Off the boot path
  // for the liberties' reason: only the card reads it, so it is fetched the first time a
  // card is drawn. publish.sh writes it (tools/compile_pictures.py); a failure leaves the
  // tab saying the index is offline and records a problem — never the walkthrough down.
  let picturesPromise = null;
  const ensurePictures = () => {
    if (!picturesPromise) {
      const url = new URL(`pictures/${loaded.scene.id ?? YEAR}.json`, bases.dataBase);
      picturesPromise = fetch(url, { cache: 'no-cache' })
        .then((res) => {
          if (!res.ok) throw new Error(`${res.status}`);
          return res.json();
        })
        .then((doc) => { popup.setPictures(doc); return doc; })
        .catch((err) => {
          problems.push(`pictures/${loaded.scene.id ?? YEAR}.json: ${err.message} — the cards' Images tab is empty`);
          popup.setPictures(null);
          return null;
        });
    }
    return picturesPromise;
  };
  // T-2638. The building summaries Inspect's front page reads: inspect/<scene>.json, written
  // at publish by tools/compile_summaries.py (T-2635), one small file per scene. Fetched the
  // first time a building is targeted or Inspect opens, never at boot; a failure leaves every
  // building on its templated fallback and records a problem.
  let inspectPromise = null;
  const ensureInspect = () => {
    if (!inspectPromise) {
      const url = new URL(`inspect/${loaded.scene.id ?? YEAR}.json`, bases.dataBase);
      inspectPromise = fetch(url, { cache: 'no-cache' })
        .then((res) => { if (!res.ok) throw new Error(`${res.status}`); return res.json(); })
        .catch((err) => {
          problems.push(`inspect/${loaded.scene.id ?? YEAR}.json: ${err.message} — Inspect shows every building's fallback`);
          return null;
        });
    }
    return inspectPromise;
  };
  api.inspectSummaries = ensureInspect;
  api.pictures = ensurePictures;
  // The households' reasoning, per record, on first need (T-2151). publish.sh ships a
  // seated record's households slim — names, roles, grades and basis, which the title,
  // the search and the card draw at once — and the paragraphs behind each `why` toggle
  // in sidecars/<scene>/households/<id>.json: 0.87 MB a first visit no longer loads.
  // A household with no `why` is one whose notes were deferred (tools/
  // defer_household_notes.mjs --check holds that every source household has one).
  // The popup holds the full households beside the record, which stays as shipped, and
  // redraws. A failure records a problem and leaves the card as drawn, toggles absent.
  const householdNotes = new Map();
  const ensureHouseholdNotes = (record) => {
    const s = record?.sidecar;
    const households = Array.isArray(s?.residents) ? s.residents : [];
    if (!households.some((h) => !Object.hasOwn(h, 'why')) || householdNotes.has(record.id)) return;
    const url = new URL(`sidecars/${loaded.scene.id ?? YEAR}/households/${record.id}.json`, bases.dataBase);
    householdNotes.set(record.id, fetch(url, { cache: 'no-cache' })
      .then((res) => {
        if (!res.ok) throw new Error(`${res.status}`);
        return res.json();
      })
      .then((doc) => {
        if (!Array.isArray(doc?.residents) || doc.residents.length !== households.length) {
          throw new Error('does not hold this record\'s households');
        }
        popup.setHouseholds(record.id, doc.residents);
      })
      .catch((err) => {
        problems.push(`households/${record.id}.json: ${err.message} — this card shows its households without their notes`);
      }));
  };
  // The liberties the scene takes, in the Evidence panel and on the card. Not
  // on the boot path (T-2058): only those two read the list, and it was 0.6 MB
  // of a first visit's 13 MB budget (docs/SITE-BUDGET.md §4b). Fetched once, on
  // first need, and the card redraws when it lands. A failure degrades the panel
  // and records a problem; it does not stop the walkthrough.
  let libertiesPromise = null;
  const ensureLiberties = () => {
    if (!libertiesPromise) {
      libertiesPromise = mountLiberties({
        mount: document.getElementById('liberties'),
        noteMount: document.getElementById('liberties-note'),
        dataBase: bases.dataBase,
        registry: loaded.registry,
        problems,
      }).then((handle) => {
        api.liberties = handle;
        // The same list, filtered to the building being inspected, in the
        // provenance popup. One fetch feeds both views: the panel says what the
        // scene made up, the card says what THIS building made up, and neither
        // can drift from the markdown they are both quoting.
        popup.setLiberties(handle.liberties);
        return handle;
      });
    }
    return libertiesPromise;
  };
  // The harness's and the panel's load: loaded AND drawn (T-2834; a card only loads).
  api.loadLiberties = () => ensureLiberties().then((h) => { h?.render?.(); return h; });
  // T-2741: where you stand in the scene's own year — the 1835 streets, the 1904 grid and,
  // past it, the context city's named centrelines; 1812 has none — shared by the compass
  // readout and Navigator Home. Today's streets load after the scene (navigation.setModern).
  const contextStreetLines = (() => {
    if (contextCity.streetLines) return contextCity.streetLines();
    const doc = contextCity?.doc;
    const S = Object.fromEntries((doc?.fields?.streets ?? []).map((k, i) => [k, i]));
    const names = doc?.enums?.street_name ?? [];
    return (doc?.streets ?? []).map((r) => ({
      name: names[r[S.name]] ?? null, e0: r[S.e0], n0: r[S.n0], e1: r[S.e1], n1: r[S.n1],
    })).filter((l) => l.name);
  })();
  const eraWhere = createWhere({ streets, grid: streetGrid?.grid ?? null, lines: contextStreetLines,
    junctions: contextCity?.junctions?.() ?? [], fronts: contextCity?.directoryFaces?.() ?? [] });
  // T-4167: past the directory's faces, the 1871 streets' own old numbering for the THEN line.
  if (String(loaded.scene.id) === '1871') {
    fetch(new URL('context/1871/street_numbering.json', bases.dataBase))
      .then((res) => (res.ok ? res.json() : null)).then((doc) => { if (doc) eraWhere.setNumbering?.(doc); })
      .catch(() => {});
  }
  const navigation = createNavigation({
    root: hudRoot, terrain, registry: loaded.registry, streets, year: loaded.scene.id ?? YEAR, where: eraWhere,
    // A year may carry its mapped streets and footprints in its context layer.
    context: typeof contextCity?.streetRows === 'function'
      ? { streets: contextCity.streetRows(), footprints: contextCity.mapFootprints?.({
          compact: lowMem && detailLevel === 'light' && String(YEAR) === '1871',
        }) ?? [] } : null,
    // T-2626: the round instrument opens the Map app (its stub opens the whole field).
    onOpen: () => (navigatorUi ? navigatorUi.select('map', { focus: true }) : navigation.setFullVisible(true)),
    // T-4009: a memory-saving phone holds the whole-field map picture under 3 Mpx (1871's was 7.5).
    maxBackgroundPixels: lowMem && coarse ? 3_000_000 : Infinity,
  });
  if (contextCity?.transitMap) navigation.setTransit(contextCity.transitMap());
  if (contextCity.fairTransit) {
    navigation.setTransit(contextCity.fairTransit.map);
    navigation.setMovers(() => contextCity.fairTransit?.movers() ?? []);
  }
  // T-2626: the year chip opens the Jump app.
  // T-3893: the chip opens the time navigator (api.timeNav, below); its Other years opens Jump.
  document.getElementById('year-badge')?.addEventListener('click', () => { api.timeNav?.toggle(); });

  // The people directory, compiled by tools/compile_scene.py compile_people from
  // data/residents/ — one row per person, so the Go to list can offer a person
  // and the People section can filter a thousand of them without a fetch each.
  // Absent (an older mirror, a failed fetch) degrades to "no people listed";
  // it never takes the scene down.
  let momentSelectedPerson = null;
  function rememberMomentPerson(id, name = null) {
    momentSelectedPerson = id ? { id, name } : null;
  }
  let people = null;
  bootController.start('people');
  // T-1739: only a scene that lists `residents` has a directory compiled for it.
  if (draws('residents')) try {
    const res = await fetch(new URL(`sidecars/${loaded.scene.id ?? YEAR}/people.json`, bases.dataBase), { cache: 'no-cache' });
    if (res.ok) people = await res.json();
    else throw new Error(`sidecars/${loaded.scene.id ?? YEAR}/people.json ${res.status} — nobody is listed in Go to or People`);
  } catch (err) {
    bootController.fail('people', err);
  }

  // T-1788. The human figures, as scene objects: humans.js's actor, mounted only for a
  // scene that lists the `humans` layer. No scene does, and L1 stands besides
  // (data/humans/contract.json § l1), so this mounts an empty layer, fetches nothing and
  // draws nobody — the scene-year gate. A record that is drawn later is bound to a person
  // in the directory above and opens that person's own card.
  // T-3491 (the owner, of the 1812 soldiers: "their feet are sinked"): a figure stands on
  // the ground as drawn: a deck where there is one, else the heightfield plus the couple of
  // centimetres a yard's laid earth or a worn trail is draped above it (yards.js), which
  // otherwise swallow a shoe whose trousers come down over it.
  // T-3553: aboard a moored 1871 hull (or on her gangway), her deck first (below).
  let fairFooting = null;
  const figureGround = (e, n) => api.fleetDecks?.at(e, n) ?? figureGroundHeight(terrain, decks, e, n,
    yards.groundLiftAt?.(e, n) ?? 0, String(YEAR) === '1904' ? streetGrid.pedestrianHeight?.(e, n) ?? null
      // T-3690: the 1871 city's people stand on its plank walks and roadways, not under them.
      // T-3887: and down a tunnel's open approach, on its ramp.
      : String(YEAR) === '1871' ? api.tunnels1871?.figureFloor?.(e, n) ?? api.contextCity?.floorHeight?.(e, n) ?? null
      : fairFooting?.(contextCity,e,n) ?? null);
  // T-3553 (Kevin, 2026-12-01: "almost no people along the riverfront, not on boats or tending
  // boats"): the 1871 port's moored hulls are ground too, their decks and the gangways put out
  // from them to the quays (fleet-decks.js), so the river's hands stand and work aboard.
  api.fleetDecks = null;
  if (String(YEAR) === '1871' && api.vessels?.fleet?.vessels?.length) {
    try {
      const { createFleetDecks } = await import('./fleet-decks.js');
      api.fleetDecks = createFleetDecks({ vessels: api.vessels.fleet.vessels.map((v) => v.rec) }, {
        decks: api.contextCity?.decks,
        isWater: (e, n) => terrain.isWater(e, n), ground: figureGround,
        blocked: (e, n) => !!api.contextCity?.containsBuilding?.(e, n, 0) });
    } catch (err) { layerProblems('humans').push(`fleet decks: ${err?.message ?? err}`); }
  }
  const prepareFigure = paceGpu ? createFigurePrimer(renderer, {
    scene: scene3d, camera, stage: new THREE.Scene(), scissor: new THREE.Vector4(),
    drain: drainUploads, width: linkWidth,
  }) : object => renderer.compileAsync(object, camera, scene3d);
  api.humans = await mountHumans({
    dataBase: layerBase('humans'), assetBase: bases.assetBase, sceneId: loaded.scene.id ?? YEAR,
    people, terrain, tier: detailLevel, problems: layerProblems('humans'),
    // T-3423: a scene without the eager `residents` directory reads it only for the people
    // its standing figures name (1904's Martha Williamson).
    getPeople: people ? null : async () => {
      const res = await fetch(new URL(`sidecars/${loaded.scene.id ?? YEAR}/people.json`, bases.dataBase), { cache: 'no-cache' });
      if (!res.ok) throw new Error(`sidecars/${loaded.scene.id ?? YEAR}/people.json ${res.status}`);
      return res.json();
    },
    // T-3456: a figure stands on the decks the walker climbs (a front walk's paving, a door's
    // threshold), not on the heightfield under them.
    groundHeight: (e, n) => figureGround(e, n),
    // T-3439: a figure's new distance level is compiled off the frame (parallel compile)
    // before it is drawn, so walking up to someone is not a stall on her skin's programs.
    prepare: prepareFigure,
    maxTextureSize: renderer.capabilities.maxTextureSize,
  });
  // T-3553: people dress for the season the visitor chose (a summer lawn, a winter velvet).
  api.humans.setSeason?.(api.season?.current ?? 'summer');
  let nearbyMenu = null;
  let conversation = null, pendingMeeting = null, residentRoster = null;
  const engaged = actor => conversation?.actor === actor || (nearbyMenu?.active && nearbyMenu.holds(page => page.actor === actor));
  // Kevin, 2026-12-04: "you should go to the examine card when you click examine not after an
  // interaction". Greet from the Nearby menu greets and stays on the menu's row; only Examine
  // opens the card. Greeted with no menu up (a jaunt's host, a script), the card opens as before.
  const greetCard = (actor) => { if (!nearbyMenu?.active) api.humans.select(actor.id); };
  api.humans.on('open', ({ personId, approach }) => {
    if (!api.people || (approach && hud.settings.walkUpCards !== true)) return;
    // T-3521 (the owner, 2026-11-08: "when you click and select someone i think that person
    // should stay up in the navigator, it curently always changes when someone walks in your
    // field of view"): a person card already open stays until the visitor closes it or picks
    // someone else; only walking up to someone with no person card open opens theirs.
    if (approach && personCardOpen()) return;
    // T-3573: following someone, the town is what to look at (Follow put the card away), so
    // walking up behind them, or past anyone, opens no card.
    if (approach && api.follow?.active) return;
    // Kevin, 2026-11-30 (iPhone, 1812: "I was on settings someone walked in frame their card
    // came up but i can't swipe to exit"): a screen the visitor opened is theirs. Walking up
    // to someone while it is open opens no card over it (walkUpBlocked).
    if (approach && walkUpBlocked()) return;
    // Kevin, 2026-11-23 ("the card if it was auto opened should close or not prevent you from
    // moving around"): a card the visitor walked into opens beside the walk, never holding it,
    // and goes again when they walk on (`closeApproachCard`, on `leave`).
    if (!draws('residents')) { void openPersonCard(personId, { approach: !!approach }); return; }
    hud.setPanel(true); hud.selectTab('people'); api.people.open?.(personId);
  });
  api.humans.on('role_open', ({ roleCard, approach, instanceId }) => {
    if (approach && (hud.settings.walkUpCards !== true || walkUpBlocked())) return;
    // T-4172 (L20, left by PR 2571): walking up to an unnamed figure (the crib's keeper) opens
    // their card beside the walk, as a walked-into person card does: no menu raised, the
    // pointer kept, and gone again on walking away (the `leave` below). A click still reads
    // it as a page of the Nearby menu.
    if (approach) { showHumanRoleCard(roleCard, { approach: true, owner: instanceId }); return; }
    if (nearbyMenu) {
      const actor = api.humans.actors?.find?.((a) => a.id === instanceId) ?? null;
      nearbyMenu.role(roleCard, actor, () => roleActions(roleCard, actor));
    } else showHumanRoleCard(roleCard);
  });
  api.humans.on('leave', ({ instanceId }) => { if (instanceId) closeWalkUpRoleCard(instanceId); });
  // T-3887: the Man at the Crib (Colbert and Chamberlin p. 351) on the crib's deck, an
  // anonymous figure (data/humans/role_profiles/anonymous_adult_1871.json).
  if (api.tunnels1871?.walk?.keeperInstance) try {
    const keeper = api.tunnels1871.walk.keeperInstance();
    if (keeper) {
      const res = await fetch(new URL(`humans/role_profiles/${keeper.anonymous_profile_id}.json`, bases.dataBase));
      if (!res.ok) throw Error(`${res.status} ${keeper.anonymous_profile_id}`);
      api.humans.add(keeper, { profile: await res.json() });
      // T-4172 (L15): on the fire night, while brands come down on the crib, the keeper sweeps
      // them off the deck into the lake (C&C p. 351: he put them out with the lake's water);
      // otherwise he stands by his door as on any night.
      api.fire?.onFire?.(() => {
        const a = api.humans.get(keeper.id), work = !!api.tunnels1871?.keeperAtWork?.();
        if (!a) return;
        if (work && a.task !== 'sweep') { a.setState?.('working'); a.setTask?.('sweep'); }
        else if (!work && a.task) { a.setTask?.(null); a.setState?.('standing'); }
      });
    }
  } catch (error) { problems.push(`tunnels: no keeper at the crib — ${error.message}`); }
  // Kevin 2026-12-07: a click picks the person for the Interact key, whichever thing is theirs
  // (a day engine's, or the talk thing a coachman or household figure gets: talkThing below).
  api.humans.on('select', (picked) => {
    const key = api.interactKey;
    if (!key || key.select(`person:${picked?.instanceId}`)) return;
    const actor = api.humans.actors?.find?.((a) => a.id === picked?.instanceId)
      ?? namedFigures().find((m) => m.actor?.id === picked?.instanceId)?.actor ?? null;
    const thing = actor && (personThing(actor) ?? talkThing({ actor, name: actor.person?.name ?? picked?.person?.name ?? null }));
    if (thing) key.select(thing.id);
  });
  // T-3404: a figure turns to a visitor who walks up to them (human-life.js, T-3402, where
  // its rig carries the life layer), and looks a while before going back to the street.
  api.humans.on('approach', ({ instanceId }) => {
    const a = api.humans.actors.find((x) => x.id === instanceId);
    a?.life?.attend?.(camera.getWorldPosition(new THREE.Vector3()), 4);
  });
  scene3d.add(api.humans.group);
  // Kevin 2026-12-17 ("1933 people are a different blocky model, move to the main real people
  // model"): the 1933 fair's outings and posts now walk in the shared crowd below, as 1893's do.
  // T-3490: men at a shared duty — a knot talking, a sentry's beat, a rank (human-duties.js).
  // The day engine owns quarters and trips; the duty layer owns a person at their post.
  const sunHour = () => { const [h, m] = String(world.sunTime ?? '').split(':').map(Number); return Number.isFinite(h) ? h + (m || 0) / 60 : null; };
  // T-4430: the 1893 fair's crowd opens cards of its own (fair-cards-1893.js), loaded with the crowd.
  let fairCards = null;
  // T-4175 (P6): the White Stockings' game, played on a stage of its own while the visitor is within
  // reach of the grounds on a game day between the players' hours (ball-game-1871.js); let go as
  // its people go (`drain`) when the game ends or the visitor walks away. The ball in flight is
  // drawn where ballAt puts it; in a hand it is the hand's (human-fight.js `ball`).
  function ballGameRunner(doc) {
    let mods = null, loading = null, stage = null, plan = null, since = 1, ball = null;
    const batsDown = [];
    // T-4175: the day's runs hung on the grounds' scoreboard, inning by inning (ball-game-1871.js
    // boardAt), chalk-white figures in the painted board's frames, on a sheet just before its face.
    let board = null, boardKey = '';
    function showBoard(want) {
      const now = want && mods ? mods.game.boardAt(doc, { date: world.sunDate ?? null, minute: sunHour() * 60 }) : null;
      const key = now ? JSON.stringify(now) : '';
      if (key === boardKey) return;
      boardKey = key;
      if (!now) { if (board) board.visible = false; return; }
      if (!board) {
        const at = mods.game.boardPlace(doc);
        if (!at) return;
        const canvas = document.createElement('canvas');
        canvas.width = 1000; canvas.height = Math.round(1000 * at.h / at.w);
        const tex = new THREE.CanvasTexture(canvas);
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.anisotropy = 4;
        board = new THREE.Mesh(new THREE.PlaneGeometry(at.w, at.h), new THREE.MeshStandardMaterial({ map: tex, transparent: true,
          alphaTest: 0.05, roughness: 0.9, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
        board.name = 'ball_game_scoreboard_runs';
        board.position.set(at.e, terrain.surfaceHeight(at.e, at.n) + at.z0 + at.h / 2, -at.n);
        board.rotation.y = Math.PI - at.heading * Math.PI / 180;
        board.userData.canvas = canvas;
        scene3d.add(board);
      }
      // the painted board's own layout (tools/paint_landmark_sheets.py _scoreboard): a head row of
      // inning numbers, the names' column, nine frames to a row, CHICAGO over VISITORS
      const canvas = board.userData.canvas, ctx = canvas.getContext('2d');
      const W = canvas.width, H = canvas.height, ppm = W / 10;
      ctx.clearRect(0, 0, W, H);
      const cols = now.total ? 10 : 9;   // T-4175 (round four): and the runs in all, "R", last
      const head = H * 0.26, nameW = W * 0.28, cell = (W - nameW - 0.1 * ppm) / cols, rh = (H - head - 0.1 * ppm) / 2;
      ctx.fillStyle = '#efe9da';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = `bold ${Math.round(rh * 0.62)}px Georgia, 'Times New Roman', serif`;
      [now.home, now.visitors].forEach((runs, r) => runs.forEach((x, i) => {
        if (x === null || x === undefined) return;
        ctx.fillText(String(x), nameW + (i + 0.5) * cell, head + (r + 0.53) * rh);
      }));
      if (now.total) [now.total.home, now.total.visitors].forEach((x, r) => {
        if (x === null || x === undefined) return;
        ctx.font = `bold ${Math.round(rh * (x > 9 ? 0.5 : 0.62))}px Georgia, 'Times New Roman', serif`;
        ctx.fillText(String(x), nameW + 9.5 * cell, head + (r + 0.53) * rh);
      });
      board.material.map.needsUpdate = true;
      board.visible = true;
    }
    // T-4175 (Kevin 2026-12-18: "there are no game sounds", the spectators "don't react"): the
    // plan's sounds and cheers as the stage's clock passes them, stamped by the wall clock for
    // city-audio.js (`heard`) and the stands' crowd (`cheering`, ball-crowd-1871.js); and everyone
    // on the field, the benches and before the stand watching the ball while it is in the air.
    let lastClock = null, soundId = 0, lastCheer = null, watchIn = 0;
    const heardRing = [];
    const ballPos = new THREE.Vector3();
    const passed = (t, c0, c1, loop) => (c1 >= c0 ? t > c0 && t <= c1 : (t > c0 && t <= loop.to) || (t > loop.from && t <= c1));
    function hear(c1) {
      const c0 = lastClock;
      lastClock = c1;
      if (!plan || c0 === null || !Number.isFinite(c1) || c1 === c0) return;
      const now = performance.now();
      for (const snd of plan.sounds ?? []) {
        if (!passed(snd.t, c0, c1, plan.loop)) continue;
        const y = terrain.surfaceHeight(snd.at[0], snd.at[1]) + (snd.h ?? 1.2);
        heardRing.push({ id: ++soundId, kind: snd.kind, x: snd.at[0], y, z: -snd.at[1], work: 1, t: now });
      }
      while (heardRing.length && (heardRing.length > 24 || now - heardRing[0].t > 2000)) heardRing.shift();
      for (const c of plan.cheers ?? []) if (passed(c.t, c0, c1, plan.loop)) lastCheer = { at: now, s: c.s };
    }
    const home = doc.players.diamond.home;
    const off = () => { const m = fireState.engine?.minute; return (m !== null && m !== undefined) || !!api.postFire?.crowd; };
    const load = () => (loading ??= Promise.all([import('./jaunt-stage.js'), import('./human-fight.js'), import('./ball-game-1871.js')])
      .then(([js, fight, game]) => { useFightMotions(fight); mods = { js, fight, game }; }));
    const runner = {
      get plan() { return plan; },
      get named() { return stage && plan ? stage.named : []; },
      pick: (ray) => (stage && plan ? stage.pick(ray) : null),
      hasGame: (id, date) => id === doc.structure && doc.games.some(g => g.date === date),
      meet: (hit, v) => !!(stage && plan && stage.meet(hit, v)),
      /** city-audio.js's `ball`: the bat, the catches, the umpire's calls and the crowd's cheers of the last
       *  moments, each once by id ({ id, kind, x, y, z, work, d, ageMs }), as trains-1871.js `heard`. */
      heard(x, y, z) {
        if (!plan || api.humans?.shown === false || ![x, y, z].every(Number.isFinite)) return { sounds: [] };
        const now = performance.now();
        return { sounds: heardRing.map((snd) => ({ ...snd, d: Math.hypot(snd.x - x, snd.y - y, snd.z - z), ageMs: now - snd.t })) };
      },
      /** The stands' latest cheer, { at, s } (performance.now() ms, seconds), while it lasts, else null. */
      cheering: () => (plan && lastCheer && performance.now() - lastCheer.at < lastCheer.s * 1000 ? lastCheer : null),
      snapshot: () => ({ plan: plan ? { id: plan.id, visitors: plan.game.visitors, loop: plan.loop } : null, clock: stage?.clock ?? null,
        laps: stage?.laps ?? 0, ball: ball?.visible ? { e: ball.position.x, n: -ball.position.z, y: ball.position.y } : null, ...(stage?.snapshot() ?? {}) }),
      update(dt) {
        since += dt;
        if (since >= 1) {
          since = 0;
          const h = sunHour();
          const v = walker?.state;
          const want = !!api.humans && !off() && Number.isFinite(h) && v && Math.hypot(v.e - home[0], v.n - home[1]) < 650;
          showBoard(want);
          if (want && !mods) { void load(); return; }
          const next = want ? mods.game.planGame(doc, { date: world.sunDate ?? null, minute: h * 60 }) : null;
          if (next && next.id !== plan?.id) {
            stage ??= mods.js.createJauntStage({ humans: api.humans, parent: api.humans.group, tier: () => api.humans?.tier ?? 'full',
              eye: () => camera.getWorldPosition(new THREE.Vector3()), view: () => camera, fight: mods.fight });
            plan = next;
            stage.sync(plan, { arrived: true });
          } else if (!next && plan) { stage?.drain(); plan = null; lastClock = null; lastCheer = null; }
        }
        if (!stage) return;
        stage.update(dt);
        hear(plan ? stage.clock : null);
        const at = plan && mods ? mods.game.ballAt(plan, stage.clock) : null;
        watchIn -= dt;
        if (at && watchIn <= 0) {
          watchIn = 0.3;
          ballPos.set(at.e, terrain.surfaceHeight(at.e, at.n) + at.h, -at.n);
          for (const a of stage.cast) if (!a.disposed && a.root?.visible) a.life?.attend?.(ballPos, 0.8);
        }
        if (at && !ball) {
          ball = new THREE.Mesh(new THREE.SphereGeometry(mods.game.BALL_RADIUS_M, 12, 9), new THREE.MeshStandardMaterial({ color: 0xe6e0d2, roughness: 0.7 }));
          ball.name = 'ball_game_ball';
          scene3d.add(ball);
        }
        if (ball) {
          ball.visible = !!at && api.humans?.shown !== false;
          if (at) ball.position.set(at.e, terrain.surfaceHeight(at.e, at.n) + at.h, -at.n);
        }
        // T-4175: the bats on the ground: before the benches, and flung down by the plate until
        // their strikers take them up again (ball-game-1871.js batsAt), each laid along its heading.
        const down = plan && mods ? mods.game.batsAt(plan, stage.clock) : [];
        for (let i = 0; i < Math.max(down.length, batsDown.length); i++) {
          let g = batsDown[i];
          if (!g && i < down.length) {
            g = mods.fight.weaponGroup('bat');
            if (!g) break;
            g.name = 'ball_game_bat_down';
            scene3d.add(g);
            batsDown.push(g);
          }
          const bd = down[i];
          g.visible = !!bd && api.humans?.shown !== false;
          if (bd) {
            g.position.set(bd.e, terrain.surfaceHeight(bd.e, bd.n) + 0.03, -bd.n);
            g.rotation.set(-Math.PI / 2, -bd.yaw * Math.PI / 180, 0, 'YXZ');
          }
        }
      },
    };
    return runner;
  }
  api.duties = createHumanDuties({ humans: api.humans, three: THREE, hour: sunHour, groupTalk: createGroupTalk,
    // Calls, requested activities, social breaks and jaunts temporarily release a duty.
    held: (actor) => api.days?.isOccupied(actor) ?? false });
  // T-3463..T-3467 (owner, 2026-11-08: "some inside and others active and doing what they
  // would be doing as normal activities per time of day", "If they are inside I can walk to
  // door and ask for any person inside"): each person's day by the scene's date and hour,
  // and every 1812 door that has someone behind it offers Ask for them (human-days.js).
  api.days = null;
  // T-3520 (owner, 2026-11-08: "people can stand and break the wall of the mat walls"): each
  // camp lodge's walls where they meet the ground (doors_1812.json `walls`, read off the camp's
  // model), kept clear by a day's job places and by the spacing pass below.
  let lodgeWalls = [];
  let houseBarriers = null;
  // T-3516 (owner, 2026-11-08: "This is for all years starting with 1812, give all people a
  // purpose and something to do"): every year's people keep a day, by its own doors file.
  const daysScene = String(loaded.scene.id ?? YEAR);
  // T-4667. Keep the shared station record across detail changes. The
  // people layer and playable targets must refer to the same sales windows.
  const gamesSite = daysScene === '1933' && contextCity?.fairTransit
    ? contextCity.doc?.fair_districts?.flatMap(d => d.buildings).find(site => site.id === 'midway_games') : null;
  if (['1812', '1835', '1871', '1904'].includes(daysScene)) {
    const getOptional = (rel) => fetch(new URL(rel, bases.dataBase), { cache: 'no-cache' })
      .then((r) => (r.ok ? r.json() : null)).catch(() => null);
    let [doors, inside] = await Promise.all([daysScene === '1835' && doorsFile1835 ? doorsFile1835
      : daysScene === '1812' && doorsFile1812 ? doorsFile1812
      : daysScene === '1871' ? null : getOptional(`humans/doors_${daysScene}.json`),
      // T-3556: and 1835's townspeople (tools/town_people_1835.py), each in and out of their home
      // and place of business by the hour (T-4440: 1904's already read for its houses' rooms).
      (daysScene === '1904' && inside1904) ? inside1904.then((x) => x ?? getOptional('humans/inside_1904.json'))
        : getOptional(`humans/inside_${daysScene}.json`)]);
    // T-4094, T-4095: the people of the building the visitor is in or at, in its rooms by the hour,
    // and one of them to the street door at a knock (interior-entry.js usePeople).
    if (daysScene === '1871' && inside) api.interiorEntry?.usePeople?.({ humans: api.humans, inside, hour: sunHour,
      date: () => world.sunDate ?? null, tier: () => detailLevel });
    // T-3690: the 1871 city's people (tools/town_people_1871.py) are given their doors and the
    // places outside them on the context city's own walks, as the city stands today.
    if (daysScene === '1871' && inside) {
      const { placeTown1871, roadHeightOf } = await import('./town-1871.js');
      const roadHeight = roadHeightOf(api.contextCity?.doc?.walk_surfaces ?? []);
      // T-4152 (Kevin, 2026-12-11, a horse car over the Clark Street bridge): and on a river
      // bridge its deck (walk_decks 'bridge', 4 cm over the street), where no road ribbon runs:
      // the horse cars and their rails sat at the street's height under the planks there.
      const bridgeDecks1871 = (api.contextCity?.decks ?? []).filter((d) => d?.kind === 'bridge' && Array.isArray(d.pts) && Number.isFinite(d.y))
        .map((d) => { const es = d.pts.map((p) => p[0]), ns = d.pts.map((p) => p[1]);
          return { pts: d.pts, y: d.y, e0: Math.min(...es), e1: Math.max(...es), n0: Math.min(...ns), n1: Math.max(...ns) }; });
      const bridgeHeight1871 = (e, n) => {
        for (const d of bridgeDecks1871) if (e >= d.e0 && e <= d.e1 && n >= d.n0 && n <= d.n1 && insideDeck(e, n, d.pts)) return d.y;
        return null;
      };
      api.bridgeHeight1871 = bridgeHeight1871;
      // T-3869: on the State Street viaduct a team drives its deck, not the street under it.
      api.roadHeight1871 = (e, n) => api.contextCity?.viaductHeight?.(e, n) ?? bridgeHeight1871(e, n)
        ?? api.contextCity?.apronHeight?.(e, n) ?? roadHeight(e, n);
      // T-3553: and the river's hands their places aboard the hulls and on the swing bridges.
      // T-3553 (owner, 2026-12-09: a person "standing in a cart"): and the parked vehicles and the
      // river front's goods, which nobody stands in or walks through (town-1871.js standingThings1871).
      const placed = placeTown1871(inside, api.contextCity, { vesselPlaces: (id) => api.fleetDecks?.places(id) ?? null,
        parked: api.parkedTransport?.records ?? [],
        // T-3553 (Kevin 2026-12-11): a ring before the door only for the households whose children kneel at their game.
        ringed: (home) => humanTasks.householdGame(home) === 'kneel' });
      // Each moored hull's own hands, for the helm to take with her (fleet-helm.js).
      api.fleetHands = new Map();
      for (const entry of inside.people ?? []) {
        const vessel = entry.work_door ? inside.workplaces?.[entry.work]?.vessel : null;
        if (!vessel) continue;
        if (!api.fleetHands.has(vessel)) api.fleetHands.set(vessel, []);
        api.fleetHands.get(vessel).push(entry.person);
      }
      doors = placed.doors;
      api.town1871 = placed.census;
      if (lowMem && !uploadReleaseState().keptForHarness) api.contextCity?.packWalks?.();   // T-4009: the last reader of the walk records themselves
      if (placed.census.dropped) layerProblems('humans').push(`town-1871: ${placed.census.dropped} of ${placed.census.households} households have no walk near their place and are not drawn`);
    }
    lodgeWalls = (doors?.structures ?? []).flatMap((row) => (row.walls ?? []).map((ring, i) => ({ id: `${row.structure}:walls${i + 1}`, pts: ring })));
    // T-3554: a 1904 house's stoop, area walls, railings and bays, which a day's walk keeps a
    // skirt's width off and nobody is stepped aside into (house-barriers.js).
    // T-3554 (owner, 2026-11-13: "she cannot stand where there are stairs like that, no one
    // should be able to"): a stoop from its bottom tread, the back yards' stoops, and 1835's
    // street-front stoops and mounting blocks (doors_1835.json `barriers`) too.
    const barrierRows = [...(doors?.structures ?? []), ...(doors?.barriers ?? [])].filter((row) => row?.barrier);
    houseBarriers = barrierRows.length ? createHouseBarriers(barrierRows) : null;
    api.houseBarriers = houseBarriers;
    // The gathering's people who are carded and not drawn (inside_1812.json): a figure is
    // built for a small nearby rotation or a door call, from the dress their entry
    // names, and taken away once they are back in. Their logical days need no meshes.
    const byPerson = new Map((people?.people ?? []).map((row) => [row.id, row]));
    const spawn = (entry, door) => {
      if (!entry.asset_id || !api.humans?.add) return null;
      const rec = {
        id: `hi_inside_${entry.person}`, contract_version: 1, scene: daysScene, person_id: entry.person,
        appearance: { asset_id: entry.asset_id },
        placement: { local_e: door.leaf.local_e, local_n: door.leaf.local_n, heading_deg: door.outward_deg, anchor: 'terrain' },
        animation: { clip: 'idle', loop: true, phase: 0 }, behaviour: { state: 'standing' },
        interaction: { selectable: true, radius_m: 3, opens: 'resident_card' }, lod: { policy: 'auto' },
        display: 'shown', review_required: true, provenance: entry.provenance ?? null,
      };
      return api.humans.add(rec, { person: byPerson.get(entry.person) ?? { id: entry.person, name: entry.name } });
    };
    // T-3553: a gathering's inside-only resident cast in a jaunt's stage is built from the
    // same record a door call builds (their dress, their card).
    const insideBy = new Map((inside?.people ?? []).map((row) => [row.person, row]));
    residentRoster = insideBy;
    api.stagePerson = (id) => {
      const entry = insideBy.get(id);
      if (!entry?.asset_id) return null;
      return { person: byPerson.get(id) ?? { id, name: entry.name },
        instance: { id: `hi_inside_${id}`, contract_version: 1, scene: daysScene, person_id: id, appearance: { asset_id: entry.asset_id },
          placement: { local_e: 0, local_n: 0, heading_deg: 0, anchor: 'terrain' }, provenance: entry.provenance ?? null } };
    };
    // T-4141 (the owner's walkthrough, 2026-12-11: a walker "keeps walking in the track clearance"):
    // in 1871 no day's place or job stands anyone in a railway's clearance (RAIL_CLEAR_M of a running
    // track, trains-1871.js trackNear), and no job's leg runs along one; a way across it at a
    // street is the router's, and the people wait there for a train going by (humans.js keepOff).
    const onRail = (q) => !!api.trains1871?.trackNear?.(q.e, q.n, RAIL_CLEAR_M);
    // T-4325: 1835 chooses lanes against the same fixed building outlines.
    // createFortGates has already supplied the palisade's wall list, which
    // clearWayOf checks live even when the polygon candidates are cached.
    const fixedPolygons = daysScene === '1871' || daysScene === '1835';
    const wallClear = clearWayOf(footprints.concat(lodgeWalls), { barriers: houseBarriers, fixedPolygons });
    const dayClear = (a, b) => wallClear(a, b) && !onRail(b) && !onRail({ e: (a.e + b.e) / 2, n: (a.n + b.n) / 2 });
    // T-3553: a place a day or the crowd stands someone is never inside a building (a ring about a
    // door or a muster point laid half through the wall): moved out to the nearest clear place.
    const outOfWalls = standOutOf(footprints.concat(lodgeWalls), { margin_m: BODY_R_M, fixedPolygons,
      ok: (q) => !houseBarriers?.near(q.e, q.n, BARRIER_STAND_M) });
    const standWalls = (q) => (houseBarriers ? houseBarriers.clearOf(q.e, q.n, BARRIER_STAND_M, (r) => wallClear(r, r)) : null) ?? outOfWalls(q);
    // T-4141: a place in a railway's clearance is moved off it, to the nearest place clear of it and of the walls.
    // T-4176 (the owner, 2026-12-12, of the 1904 night film: "someone half in the bushes"): no
    // place a day or a talk stands someone is inside a yard shrub or a young yard tree's low crown
    // (tools/prairie_people.py plant_rings is the same rule for the days written ahead).
    const plantDiscs = (api.frontYards?.records ?? []).flatMap((lot) => [
      ...(lot.shrubs ?? []).map((r) => [r[0], r[1], Math.max(0.35, (r[4] ?? 0) / 2)]),
      ...(lot.trees ?? []).map((r) => [r[0], r[1], r[3] > 8 ? 0.35 : Math.max(0.35, (r[4] ?? 0) / 2)]),
    ]).filter((d) => Number.isFinite(d[0]) && Number.isFinite(d[1]));
    const inPlant = (q) => plantDiscs.some(([e, n, r]) => Math.abs(q.e - e) < r + BODY_R_M
      && Math.abs(q.n - n) < r + BODY_R_M && Math.hypot(q.e - e, q.n - n) < r + BODY_R_M);
    const offPlants = (q) => {
      for (let d = 0.5; d <= 3; d += 0.5) for (let k = 0; k < 16; k++) {
        const b = (k / 16) * 2 * Math.PI, p = { e: q.e + Math.sin(b) * d, n: q.n + Math.cos(b) * d };
        if (!inPlant(p) && !standWalls(p) && !onRail(p)) return p;
      }
      return null;
    };
    const standPlace = (q) => {
      const r = standWalls(q), at = r ?? q;
      if (plantDiscs.length && inPlant(at)) return offPlants(at) ?? r;
      if (!onRail(at)) return r;
      for (let d = 1; d <= RAIL_SHIFT_M; d += 0.5) for (let k = 0; k < 16; k++) {
        const b = (k / 16) * 2 * Math.PI, p = { e: at.e + Math.sin(b) * d, n: at.n + Math.cos(b) * d };
        if (!onRail(p) && !standWalls(p)) return p;
      }
      return r;
    };
    standPlace.clear = (q) => outOfWalls.clear(q) && !inPlant(q);
    api.standPlace = standPlace;
    const workActors = new Set();   // T-3553: drawn at their work by work-activity.js, not human-tasks.js
    // T-4149 (the owner's 1871 walk, 2026-12-11: "during the Great Fire people idle and walk calmly"):
    // while the fire burns, a townsperson whose home or work it has reached, or will within
    // FIRE_AWAY_LEAD_MIN, is not at their everyday round: they are among the fleeing (fire-crowd.js
    // draws the streets' crowd by the same map). Their catch minute is read once from the fire map.
    const FIRE_AWAY_LEAD_MIN = 120;
    const fireAway = String(YEAR) === '1871' ? (() => {
      const caught = new Map();
      let byPerson = null;
      return (person) => {
        const engine = fireState.engine;
        if (!engine?.active || !Number.isFinite(engine.minute)) return false;
        let m = caught.get(person);
        if (m === undefined) {
          byPerson ??= new Map((inside?.people ?? []).map((x) => [x.person, x]));
          const x = byPerson.get(person);
          m = Infinity;
          if (x) {
            const places = [x.near, ...Object.values(x.points ?? {})].filter((q) => Array.isArray(q) && Number.isFinite(q[0]) && Number.isFinite(q[1]));
            for (const q of places) { const c = engine.catchAt(q[0], q[1]); if (Number.isFinite(c) && c < m) m = c; }
          }
          caught.set(person, m);
        }
        return engine.minute >= m - FIRE_AWAY_LEAD_MIN;
      };
    })() : null;
    api.days = createHumanDays({ humans: api.humans, three: THREE, hour: sunHour, date: () => world.sunDate ?? null,
      doors, interactions, inside, spawn, away: fireAway,
      // T-4322 (H37): a talk's turns, addressees, pauses, cut-ins, glances and nods; two walking
      // together at one pace; and, in 1835's and 1871's town, neighbours out talking at their
      // doors at one hour standing together in knots.
      groupTalk: createGroupTalk, groupPace, streetKnots,
      walkViews: createWalkViews({ scene: daysScene, signs: signage.signs, plants: plantDiscs,
        isWater: (e, n) => terrain.isWater(e, n), clear: dayClear,
        engaged }),
      // T-3553: a 1904 household takes turns out of its door, three at a time (prairie_people.py
      // OUT_AT_ONCE); a talk at its hour calls no fourth out of it.
      householdOut: String(YEAR) === '1904' ? 3 : Infinity,
      // T-3553: the kinds of work a span's words name, so people at work do it (human-tasks.js);
      // not the one whose work work-activity.js draws with its own kit and hands.
      tasks: { ...humanTasks, skip: (id) => workActors.has(id),
        // T-3553 (owner, 2026-12-07, of Frances Glessner weeding the open lawn of her court): weeding and
        // hoeing go to the nearest bed of the scene's gardens and yards; with none near, a walk about the
        // grounds looking the house over (lookAt: the nearest wall's bearing).
        bedNear: humanTasks.bedFinder(humanTasks.gardenBeds({ gardens: api.gardens?.records ?? [],
          // The front yards' records hold the back yards' lots too (their beds and kitchen-garden surfaces).
          lots: api.frontYards?.records?.length ? api.frontYards.records : (api.backYards?.doc?.lots ?? []) })),
        lookAt: humanTasks.wallFacer(footprints.concat(lodgeWalls)) },
      openCard: greetCard,
      openResident: (id) => openPersonCard(id),
      held: (actor) => !!api.houseErrands?.get(actor.id)?.running,
      despawn: (actor) => api.humans?.remove?.(actor.id),
      visitor: () => (walker.state.flying ? null : { e: walker.state.e, n: walker.state.n }),
      eye: () => camera.getWorldPosition(new THREE.Vector3()),
      // Routine chores on clear ground do not warm the large route grid. A 1904
      // trip around the house does use it when the direct line crosses a wall.
      router: createDayRouter({ router: () => api.router, clear: dayClear, buildWhenBlocked: String(YEAR) === '1904' }),
      // A visible jaunt host must take a real route, including the return to their day.
      // Hidden handoffs do not build the grid; this lazily warms it only for a visible leg.
      hostRouter: { plan: (...args) => api.router?.plan(...args) ?? null,
        planLater: (...args) => api.router?.planLater?.(...args) ?? Promise.resolve(null) },
      clear: dayClear,
      // T-3524: Glessner's court and side doors open as people pass, up and down their stairs.
      passages: api.houseDoors ?? null,
      // T-3573: someone who stepped out for Find or Follow walks on while the visitor follows.
      followed: (actor) => !!api.follow?.personId && api.follow.personId === (actor.personId ?? actor.id),
      // T-3554: every place a day stands someone, clear of every stair (and of a building).
      standClear: standPlace,
      // T-3556: 1835's town is thousands under its roofs, so more of them are out about the
      // visitor at once; fewer on a lighter detail (a phone), never none (people are core).
      residentsNear: ['1835', '1871'].includes(daysScene) ? ({ full: 8, balanced: 6 }[detailLevel] ?? 4) : 3,
      // T-3555: of those who may step out near the visitor, one the crowd draws out here first.
      prefer: (id) => api.crowd?.draws?.(id) ?? false,
      // T-3553: where the crowd draws someone now ({ e, n, heading_deg }), so a figure built for
      // them stands there, already out, and is never a second of them come out of their door.
      drawnAt: (id) => api.crowd?.placeOf?.(id) ?? null,
      // T-3555: how many people the crowd may hand over as whole figures at once, as the visitor
      // walks up to them (human-days.js `materialize`); fewer on a lighter detail, never none.
      crowdNear: ({ full: 12, balanced: 10 }[detailLevel] ?? 8),
      problems: layerProblems('humans') });
    // T-3555 (owner, 2026-11-12: "a living town at a phone's cost"): the town's people beyond
    // the built figures, the middle distance as instanced shared bodies and the far as cards
    // from one atlas (crowd.js). It reads who is out from the day above and draws nobody built.
    api.crowd = createCrowd({ humans: api.humans, days: api.days, renderer, tier: detailLevel, scene: daysScene, compact: lowMem, stager: detailStager,
      engaged,
      heightAt: (e, n) => figureGround(e, n), problems: layerProblems('humans'), run: daysScene === '1871',
      standable: api.standPlace ? (e, n) => api.standPlace.clear({ e, n }) : null,
      assetIds: [...new Set([...(inside?.people ?? []).map((x) => x.asset_id),
        ...(api.humans.records ?? []).map((r) => r.appearance?.asset_id)].filter(Boolean))] });
    scene3d.add(api.crowd.group);
    // T-3816 (the owner, 2026-11-27: crowds "running around ... carrying things", drawn without
    // blowing the budgets): at a fire time, the night's crowd in the streets round the front,
    // fleeing laden, running near it and sightseers going the other way (fire-crowd.js), drawn
    // by the same layer within its tier's caps. The city before the fire has none.
    if (daysScene === '1871' && typeof contextCity?.streetRows === 'function') {
      let fireCrowd = null;
      // T-3553 (Kevin, 2026-12-25: "people in my view generate spawn in front of my eyes"): the street
      // crowds' people come out of and go in at the buildings' own doors (street-doors-1871.js).
      const streetDoors = typeof contextCity.footprintsNear === 'function'
        ? createStreetDoors({ near: (e, n) => contextCity.footprintsNear(e, n), placed: footprints, along: alongChain }) : null;
      api.crowd.addSource({
        outdoors: (v, within, limit) => {
          const engine = fireState.engine;
          if (!engine || engine.minute === null || engine.minute === undefined) return [];
          fireCrowd ??= createFireCrowd({ streets: contextCity.streetRows(), catchAt: (e, n) => engine.catchMinute(e, n),
            minute: () => fireState.engine?.minute ?? null, people: inside?.people ?? [], tier: () => api.crowd?.tier ?? detailLevel, doors: streetDoors,
            // T-3863: in the days after, the burnt streets' sightseers and errands (after-fire.js).
            after: () => api.postFire?.crowd ?? null });
          return fireCrowd.outdoors(v, within, limit);
        },
      });
      api.fireCrowd = { get stats() { return fireCrowd?.stats ?? null; } };
      // T-4149: the town's people, whose dresses the fire roam's staged figures wear (startFireScenes).
      fireState.people = inside?.people ?? null;
      // T-4149 (the owner's 1871 walk, 2026-12-11: "nobody reaches the Sands"): the grounds by the
      // lake the people fled to, the Sands, the beach and Lincoln Park, filling from three on Monday
      // morning (fire-refuges.js; data/fire/1871.json `refuges`), drawn by the same layer within its caps.
      let refuges = null;
      api.crowd.addSource({
        outdoors: (v, within, limit) => {
          const engine = fireState.engine, doc = fireState.doc;
          if (!engine?.active || !Array.isArray(doc?.refuges) || !doc.refuges.length) return [];
          refuges ??= createFireRefuges({ refuges: doc.refuges, minute: () => fireState.engine?.minute ?? null, people: inside?.people ?? [],
            tier: () => api.crowd?.tier ?? detailLevel, isWater: (e, n) => terrain.isWater(e, n),
            standable: (e, n) => !contextCity?.footprintsNear || clearOfRefugeWalls(contextCity.footprintsNear, e, n),
            clear: (doc.goods ?? []).flatMap((g) => (g.local_heaps ?? []).map((h) => [h[0], h[1], 1.8])),
            after: () => api.postFire?.crowd ?? null });
          return refuges.outdoors(v, within, limit);
        },
      });
      api.fireRefuges = { get stats() { return refuges?.stats ?? null; } };
      // T-4141 (the owner's walkthrough, 2026-12-11: "downtown still had churchgoers, strollers,
      // hacks and horse cars"): the city before the fire, its streets' passers-by by the hour and the
      // day, most of them down town, each out of a door and in at another (town-crowd-1871.js). The
      // street is the fire night's crowd's while a fire time is set, and the days after's after it.
      let townCrowd = null, townCrowdFurniture = false;
      let townDresses = null;   // T-4740: the person table's dresses, so no two near on a walk are dealt one look
      api.humans?.assets?.variation?.().then((v) => { townDresses = v?.persons ?? null; }, () => {});
      // Kevin, 2026-12-14 (the trailer's man walking through McVicker's colonnade): what stands on
      // the walks, the landmarks' porch columns and the street furniture, for the lanes to step round.
      const walkPosts = () => {
        const recs = api.streetFurniture?.records;
        const sidecars = [...(api.registry?.values?.() ?? [])].map((r) => r?.sidecar).filter((sc) => sc?.archetype === 'landmark_1871');
        return [...porchPosts(sidecars), ...furniturePosts(Array.isArray(recs) ? recs : Object.values(recs ?? {}))];
      };
      api.crowd.addSource({
        outdoors: (v, within, limit) => {
          // Made again once the railway is here, so its stretches stop short of the tracks, and once
          // the street furniture is, so they step round it.
          const furniture = !!api.streetFurniture?.records;
          if (!townCrowd || (!townCrowd.rail && api.trains1871) || (furniture && !townCrowdFurniture)) {
            townCrowdFurniture = furniture;
            townCrowd = createTownCrowd({ streets: contextCity.streetRows(), hour: sunHour, date: () => world.sunDate ?? null,
              people: inside?.people ?? [], tier: () => api.crowd?.tier ?? detailLevel,
              off: () => { const m = fireState.engine?.minute; return (m !== null && m !== undefined) || !!api.postFire?.crowd; },
              rail: api.trains1871 ? (e, n, pad = 0) => api.trains1871.trackNear(e, n, RAIL_CLEAR_M + pad) : null,
              posts: walkPosts(), windows: contextCity.shopWindows, doors: streetDoors, dresses: () => townDresses });
          }
          return townCrowd.outdoors(v, within, limit);
        },
      });
      api.townCrowd = { get stats() { return townCrowd?.stats ?? null; }, get posts() { return townCrowd?.posts ?? 0; } };
      // T-4157 (the owner, 2026-12-11: trains "should be coming in and out of that station regularly"):
      // the passengers on the depots' platforms, going aboard a train made up to leave and coming off
      // one in, out of and into the depot's building (depot-crowd-1871.js). Off with the town's crowd.
      const depotCrowd = createDepotCrowd({ trains: () => api.trains1871 ?? null, people: inside?.people ?? [], hour: sunHour,
        tier: () => api.crowd?.tier ?? detailLevel,
        off: () => { const m = fireState.engine?.minute; return (m !== null && m !== undefined) || !!api.postFire?.crowd; },
        // the walk planner's own answer, so a shed you may walk into (a footprint passage) is not "inside"
        inside: (e, n) => (api.router?.built ? api.router.blockedAt(e, n) : null) });
      api.crowd.addSource({ outdoors: (v, within, limit) => depotCrowd.outdoors(v, within, limit) });
      api.depotCrowd = depotCrowd;
      // T-4172 (W12, the leftovers list: "the ball grounds have no game-day crowd"): on the White
      // Stockings' home dates of 1871 the Lake Park grounds fill through the afternoon, the stands
      // first, and empty after the game (ball-crowd-1871.js; data/humans/ball_games_1871.json).
      // The stands' rows are ground (decks), so the crowd stands on them and climbs them row by row.
      const ballDoc = await getOptional('humans/ball_games_1871.json');
      if (ballDoc?.games?.length) {
        decks.push(...ballTierDecks(ballDoc, (e, n) => terrain.surfaceHeight(e, n)));
        const ballCrowd = createBallCrowd({ doc: ballDoc, date: () => world.sunDate ?? null, hour: sunHour, people: inside?.people ?? [],
          tier: () => api.crowd?.tier ?? detailLevel, cheer: () => api.ballGame?.cheering?.() ?? null,
          off: () => { const m = fireState.engine?.minute; return (m !== null && m !== undefined) || !!api.postFire?.crowd; } });
        api.crowd.addSource({ outdoors: (v, within, limit) => ballCrowd.outdoors(v, within, limit, !!api.standAudience) });
        api.ballCrowd = ballCrowd;
        // T-4175 (P6, Kevin 2026-12-18: "We should add the ball players"): and the two nines at
        // play on the field, an umpire and the cheering before the stand, staged on the people rigs
        // (ball-game-1871.js, played by jaunt-stage.js) while the visitor is near the grounds.
        if (ballDoc.players) api.ballGame = ballGameRunner(ballDoc);
      }
      // T-4625 (the owner's walkthrough audit, 2026-12-25: "the blocks west of the river near
      // Jackson and Canal Streets are flat grey slabs"): the four blocks the Saturday night fire of
      // 7 October burned, as the accounts leave them from that night: ash, chimneys, the works'
      // broken walls, coal and lumber alight through the Sunday, and the Sunday's sightseers along
      // the lots (saturday-fire-view.js; data/fire/1871_saturday.json). On the town's other days
      // the ground is bare earth.
      const saturdayDoc = await getOptional('fire/1871_saturday.json');
      if (saturdayDoc?.zone?.local?.length >= 3) {
        const engineMinute = () => { const m = fireState.engine?.minute; return m === null || m === undefined ? null : m; };
        let saturday = null, saturdayLoading = null, saturdayClock = null;
        let saturdayMod = null;
        // the fire's own minute while a fire time is set; else the scene's day and hour
        const sceneNow = () => engineMinute() ?? saturdayMod?.sceneMinute(world.sunDate ?? null, world.sunTime ?? null) ?? null;
        const loadSaturday = () => saturdayLoading ??= import('./saturday-fire-view.js').then((mod) => {
          saturdayMod = mod;
          saturday = mod.createSaturdayFire({ doc: saturdayDoc, parent: scene3d, groundAt: (e, n) => terrain.surfaceHeight(e, n),
            isWater: (e, n) => terrain.isWater(e, n), minute: sceneNow, engineOn: () => engineMinute() !== null,
            tier: () => api.crowd?.tier ?? detailLevel, landmarks: () => contextCity?.landmarks ?? null, buildings: () => buildings,
            trees: () => streetTrees, furniture: () => api.streetFurniture ?? null, people: inside?.people ?? [] });
          saturdayClock = saturday.clock;
          gateFrame.invalidate?.();
          return saturday;
        }).catch((err) => { console.warn('[saturday fire] not drawn:', err?.message ?? err); return null; });
        api.crowd.addSource({ outdoors: (v, within, limit) => saturday?.outdoors(v, within, limit) ?? [] });
        api.saturdayFire = {
          get stats() { return saturday?.snapshot() ?? null; },
          get clock() { return saturdayClock; },
          ready: () => loadSaturday(),
          warm: (seconds = 10) => saturday?.warm(seconds, camera),
          update(dt, cam) { if (saturday) saturday.update(dt, cam); else void loadSaturday(); },
        };
      }
      // T-3887: and the night's crowd through the river tunnels, under the river.
      if (api.tunnels1871) api.crowd.addSource({ outdoors: (v, within) => api.tunnels1871.crowd(v, within, inside?.people ?? []) });
    }
    // The kit is generated from its dated work record; only 1812 loads this
    // controller. The small GLB is deferred until its actual worker is nearby.
    if (daysScene === '1812') {
      const [{ createWorkActivity }, workConfig] = await Promise.all([
        import('./work-activity.js'), getOptional('humans/work_1812.json'),
      ]);
      if (workConfig) {
        for (const t of workConfig.tasks ?? []) workActors.add(t.actor_id);
        api.workActivity = createWorkActivity({ humans: api.humans, days: api.days, config: workConfig,
          assetBase: bases.assetBase, sceneRoot: scene3d, confidence,
          onError: message => problems.push({ layer: 'humans', error: message }) });
        scene3d.add(api.workActivity.group);
      }
    }
  }
  // T-3812 (the owner, 2026-11-27: "street talk"; 2026-11-28: "I want to overhear their
  // conversations"): two people chatting near the visitor talk it over aloud, placed and faded
  // with distance as the street's other sounds, and anyone greeted answers, in the stock voice
  // for their kind (street-talk.js). T-3553 (the owner, 2026-11-30, 1871: "when i walk up to just
  // a couple people i hear crowd noises not a discussion"): 1871 too, from 1904's recorded words.
  // The downtown car riders use the same voice queue as people on foot.
  const residentStories = ['1812', '1835', '1871', '1904'].includes(daysScene);
  if (residentStories || ['1893', '1933', '1893_downtown'].includes(daysScene) || isCity1893(daysScene)) {
    const speakers = daysScene === '1893_downtown'
      ? { get actors() { return contextCity?.fairFigures?.passengers ?? []; } } : api.humans;
    api.streetTalkReady = import('./street-talk.js').then(({ createStreetTalk }) => {
      // publish.sh copies data/narration/street/ to data/street/ for the hosted walk.
      const streetPath = bases.dev && !params.has('data') ? 'narration/street/' : 'street/';
      const local = location.hostname === '127.0.0.1' && params.get('voices') === 'local';
      api.streetTalk = createStreetTalk({ scene: daysScene, base: new URL(streetPath, bases.dataBase),
        library: residentStories || daysScene === '1893_downtown', interactive: true,
        voicePack: new URL('../encounter-voices/index.json', import.meta.url),
        synthesize: local ? async (request) => (await import('./encounter-reader.js')).readLocally(request) : null,
        humans: speakers, days: api.days, hour: sunHour, season: () => api.humans?.season ?? null,
        visitor: () => (walker.state.flying ? null : { e: walker.state.e, n: walker.state.n }),
        ear: () => camera.position,
        speech: () => api.sound?.speech ?? null,
        walls: () => api.sound?.walls ?? null, // T-4037: heard through the walls between
        lips: lipTimings(), // T-4301: their lips by the sounds of their own recordings
        // Nobody speaks over a jaunt's voice, nor while a story or question card is open; and in
        // 1871 nobody chats on the fire night or in the ruins after it (city-audio.js has the
        // night's shouting and hush; the recorded words are an ordinary day's).
        // A story or an answer told aloud ('tell') is told while its card is open, and only then.
        // Kevin 2026-12-07: a greeting the visitor asked for is answered beside an open card.
        busy: (kind) => !!api.narration?.voice?.() || (kind !== 'tell' && kind !== 'greet' && (!!conversation || !!api.tales?.card?.open || !!api.tales?.askCard?.open))
          || (daysScene === '1812' && api.jaunts?.state?.jaunt?.id?.startsWith('battle-of-fort-dearborn'))
          || (daysScene === '1871' && !((conversation || api.tales?.card?.open) && kind === 'tell') && (Number.isFinite(fireState.engine?.minute) || !!api.postFire?.active)),
        host: (id) => !!api.jauntHosts?.active?.includes?.(id),
        onCaption: ({ actor, text }) => hud.say(`${actor?.person?.name ?? 'Someone'}: “${text}”`, 4200) });
    }).catch(() => { api.streetTalk = null; });
  }
  if ((daysScene === '1893' || (daysScene === '1933' && contextCity?.fairTransit)) && draws('context')) {
    const fair = await import('./fair-people-1893.js');
    fairFooting = fair.fairFooting;
    const fairPeople = daysScene === '1933'
      ? (await import('./fair-people-1933.js')).createFairPeople1933(sunHour, undefined, (e, n) => terrain.surfaceHeight(e, n), {games:gamesSite}) : fair.createFairPeople(sunHour);
    // T-4415 (the owner, 2026-12-18: "Almost nobody is there ... The fair drew more than 100,000
    // visits a day"): the 1893 day's own crowd, sized from the paid admissions of the fair day
    // and the hour, densest at the Court of Honor, the Midway and Wooded Island, with the
    // Columbian Guard at posts and on rounds (fair-throng-1893.js, fair-attendance-1893.js).
    const fairThrong = daysScene === '1893' && contextCity?.doc?.fair_walks
      ? (await import('./fair-throng-1893.js')).createFairThrong({ doc: contextCity.doc, day: loaded.scene.target_date, hour: sunHour,
        // the bridges' carriageways, people on their decks too (T-4430)
        crossings: (await import('./fair-crossings-1893.js')).fairBridgeWays(),
        // On the paving itself, never on a gallery, deck or awning roof drawn over it.
        standable: (e, n) => figureGround(e, n) - (fairFooting?.(contextCity, e, n) ?? terrain.surfaceHeight(e, n)) < 0.5 })
      : null;
    api.fairThrong = fairThrong;
    // T-4430: and the halls' visitors seen through their doors, by the same day and hour.
    contextCity?.hallVisitors?.setClock(loaded.scene.target_date, sunHour);
    fairCards = await import('./fair-role-cards.js').then(m => m.createFairRoleCards(daysScene, fairPeople.people)).catch(() => null);
    // T-4404: the South Side's own people on the walks, at the shop doors, corners and houses.
    const cityPeople = daysScene === '1933' && contextCity?.cityTraffic
      ? (await import('./city-people-1933.js')).createCityPeople1933(sunHour, contextCity.cityTraffic) : null;
    // T-4415: on a day the fair was shut the rolling chairs stand at their stations.
    if (daysScene === '1893' && contextCity?.rollingChairs) {
      api.fairClosed = (await import('./fair-attendance-1893.js')).crowdAt(loaded.scene.target_date, 12).closed;
      contextCity.rollingChairs.park(api.fairClosed);
    }
    api.crowd = createCrowd({ humans: api.humans, renderer, tier: detailLevel, scene: daysScene, compact: lowMem, stager: detailStager,
      heightAt: figureGround, assetIds: [...new Set([...fairPeople.assetIds, ...(fairThrong?.assetIds ?? []), ...(cityPeople?.assetIds ?? [])])],
      problems: layerProblems('context'),
      engaged });
    api.crowd.addSource(fairPeople);
    if (fairThrong) api.crowd.addSource(fairThrong);
    // T-4430 (Kevin, 2026-12-19: "a thin-looking crowd from the air"): the rest of the day's
    // crowd past where the crowd draws anyone, small figures on the far paving (fair-specks-1893.js).
    if (fairThrong) {
      try {
        const [{ createFairSpecks }, { WALK_LIFT }] = await Promise.all([import('./fair-specks-1893.js'), import('./fair-walks.js')]);
        api.fairSpecks = createFairSpecks({ throng: fairThrong, ground: figureGround, lift: WALK_LIFT, tier: detailLevel });
        scene3d.add(api.fairSpecks.object);
      } catch (error) { layerProblems('context').push(`fair specks: ${error.message}`); }
    }
    if (cityPeople) { api.crowd.addSource(cityPeople); api.cityPeople = cityPeople; }
    scene3d.add(api.crowd.group);
  }
  if (daysScene === '1893_downtown' && draws('context') && api.humans?.createActor) {
    const { createDowntownEncounters } = await import('./downtown-encounters.js');
    const waiting = createDowntownEncounters(sunHour);
    api.crowd = createCrowd({ humans: api.humans, renderer, tier: detailLevel, scene: daysScene, compact: lowMem,
      stager: detailStager, heightAt: figureGround, assetIds: waiting.assetIds, problems: layerProblems('context'), engaged });
    api.crowd.addSource(waiting);
    scene3d.add(api.crowd.group);
  }
  // T-4935: people on the walks of Englewood, Ashland Boulevard and the stock yards.
  if (isCity1893(daysScene) && contextCity?.doc?.district && draws('context') && api.humans?.createActor) {
    const { createCityPeople1893 } = await import('./city-people-1893.js');
    const about = createCityPeople1893(sunHour, contextCity.doc.district);
    api.crowd = createCrowd({ humans: api.humans, renderer, tier: detailLevel, scene: daysScene, compact: lowMem,
      stager: detailStager, heightAt: figureGround, assetIds: about.assetIds, problems: layerProblems('context'), engaged });
    api.crowd.addSource(about);
    scene3d.add(api.crowd.group);
  }
  // T-4420: a pilot or boatman at the helm of each 1933 lagoon boat and 1893 fair boat (boat-crew.js).
  if (api.humans?.createActor && (api.lagoonHelm || api.fairBoatsHelm)) {
    try {
      const crew = await import('./boat-crew.js');
      const group = new THREE.Group(); group.name = 'boat crews';
      api.boatCrew = crew.createBoatCrew({ humans: api.humans, scene: daysScene, tier: detailLevel, group, problems: layerProblems('context'),
        stations: api.lagoonHelm ? crew.lagoonStations1933(api.lagoonHelm) : crew.fairStations1893(api.fairBoatsHelm, () => api.pilot,
          () => (contextCity?.lakeCraft ?? []).flatMap((service) => service.captains?.() ?? [])) }); // T-4407: and the Columbus's captain
      scene3d.add(group);
    } catch (error) { layerProblems('context').push(`boat crew: ${error.message}`); }
  }
  if (daysScene === '1933' && api.humans?.createActor) {
    const service = contextCity?.fairTransit?.services.find(candidate => candidate.showTime != null);
    if (service) try {
      const { createFloridaShow } = await import('./florida-handler-1933.js');
      api.floridaShow = createFloridaShow({ humans: api.humans, service, tier: detailLevel });
    } catch (error) { layerProblems('context').push(`Florida Show: ${error.message}`); }
  }
  // T-4419: visitors resting on the 1933 lawns' tables, benches and chairs and the Cactus Pergola's benches.
  if (daysScene === '1933' && api.humans?.createActor && contextCity?.doc?.fair_furnishings?.length) {
    try {
      const sitters = await import('./fair-sitters-1933.js');
      const group = new THREE.Group(); group.name = 'fair sitters';
      const records = (contextCity.doc.fair_districts ?? []).flatMap((d) => d.buildings).filter((r) => r.id === 'leif_eriksen_concession');
      api.fairSitters = sitters.createFairSitters({ humans: api.humans, tier: detailLevel, rows: contextCity.doc.fair_furnishings,
        records, ground: figureGround, group, problems: layerProblems('context'), changed: () => api.crowd?.refresh?.() });
      // T-4425: the seats beyond the whole figures' ring are sat on by the crowd's bodies and cards.
      api.crowd?.addSource?.(api.fairSitters);
      scene3d.add(group);
    } catch (error) { layerProblems('context').push(`fair sitters: ${error.message}`); }
  }
  // T-4390: the Sky Ride's passengers and the Greyhound drivers, people seated in the vehicles as they go.
  if (daysScene === '1933' && api.humans?.createActor && contextCity?.fairTransit) {
    try {
      const { createFairRiders } = await import('./fair-riders-1933.js');
      const group = new THREE.Group(); group.name = 'fair riders';
      api.fairRiders = createFairRiders({ humans: api.humans, tier: () => detailLevel, group, problems: layerProblems('context'),
        seats: () => (contextCity?.fairTransit?.services ?? []).flatMap((service) => service.seated?.() ?? []) });
      scene3d.add(group);
    } catch (error) { layerProblems('context').push(`fair riders: ${error.message}`); }
  }
  // T-4568. Load once, before the first walk. Detail swaps replace the
  // city and its fallbacks but preserve the seating plan and party clock.
  if (api.humans && (api.ballCrowd || contextCity?.wildWestAudience || daysScene === '1933')) {
    try {
      const { createStandAudience } = await import('./stand-figures.js');
      api.standAudience = await createStandAudience({ city: contextCity, ball: api.ballCrowd,
        ground: (e, n) => terrain.surfaceHeight(e, n), scene: scene3d });
      api.crowd?.refresh?.();
    } catch (error) { layerProblems('humans').push(`Grandstands: ${error.message}`); }
  }
  // T-4414: the 1893 trains' riders and crews are the fair visitors' own figures, posed once.
  contextCity?.fairFigures?.attach(api.humans?.assets);
  contextCity?.wildWestShow?.attach({ humans: api.humans, dataBase: bases.dataBase, problems: layerProblems('context') });
  // At the direct arrival, let the riders dress and mount alongside the
  // other preparations. They share the city's small per-frame build queue.
  const arrivalShow = requestedAnchor?.id === 'wild_west_show' && contextCity?.wildWestShow;
  if (arrivalShow) arrivalShow.update(0, world.sunTime, api.timeOfDay.current.date, arrivalShow.group.position, true);
  // T-4411, T-4412: the fair rides' crews (and 1933's riders) likewise.
  contextCity?.rideFigures?.attach(api.humans?.assets);
  // T-3504 (owner, 2026-11-08: "two people occupying the same space? Prevent that"): every year's
  // figures kept a body's width apart, standing or walking, after the layers above move them;
  // never into a building, by the router's grid once something has built it.
  // T-4109 (the owner, 2026-12-08: "a person walks through a horse ... fix people walking through
  // horses overall"): every year's horse teams, horse cars, omnibuses, hacks and riders, once a
  // frame (team-bodies.js). People on foot wait for one going by (humans.js keepOff, crowd.js
  // solid, as for a train), step out of its way, and walk round one standing (human-spacing.js).
  // T-4404: who 1933's cars and streetcars stop for: the visitor on foot and the people near them.
  function cityTrafficBlockers() {
    const st = walker?.state, out = [];
    if (!st) return out;
    if (!st.flying && !api.transitRide?.aboard) out.push({ e: st.e, n: st.n }); // T-4413 land: aboard, the vehicle itself is in the way
    for (const p of api.crowd?.near?.(st.e, st.n, 160) ?? []) out.push(p);
    return out;
  }
  api.teamBodies = createTeamBodies({ sources: () => [...(api.townTransport?.bodies?.() ?? []),
    ...(api.horseRailway?.bodies?.() ?? []), ...(api.riding?.bodies?.() ?? []),
    ...(api.contextCity?.cityTraffic?.bodies?.() ?? []),   // T-4404: 1933's cars and streetcars
    // T-4415: and the 1893 rolling chairs with their attendants
    ...(api.contextCity?.rollingChairs?.bodies?.() ?? [])] });
  // T-4957: dust off the dry earth streets behind the teams and riders, and spray where anything
  // that rolls or trots meets a drawn puddle, in every year (street-traces.js).
  api.streetTraces = null;
  if (streetGrid.grid || !YEAR.startsWith('1893')) import('./street-traces.js').then(({ createStreetTraces, streetMovers }) => {
    const ground = (e, n) => streetGrid.carriagewayHeight?.(e, n) ?? profiledGroundHeight(terrain, decks, e, n);
    const boards = (api.frontage?.walks ?? []).filter((w) => w.kind === 'board_crossing').map((w) => ({ a: w.centreline_local_enu_m[0], b: w.centreline_local_enu_m[1], width_m: w.width_m }));
    api.streetTraces = createStreetTraces({ year: YEAR, scene: scene3d, world, tier: detailLevel, coarse: lowMem || detailLevel === 'light',
      heightAt: (e, n) => api.roadHeight1871?.(e, n) ?? ground(e, n),
      ground: { streets: loaded.index?.streets ?? [], yards: api.yards, grid: streetGrid.grid, surfaces: streetGrid.surfaces,
        cityRows: YEAR === '1871' ? () => api.contextCity?.streetRows?.() : null,
        boards: YEAR === '1871' ? (i, j) => api.contextCity?.crossingsIn?.(i, j) ?? null : () => boards,
        // Off the earth: a bridge's planks, the river tunnels' floor.
        decked: (e, n) => (YEAR === '1871' ? api.contextCity?.viaductHeight?.(e, n) != null || api.bridgeHeight1871?.(e, n) != null
          : decks.length > 0 && ground(e, n) > terrain.surfaceHeight(e, n) + .12) },
      buildings: (e, n) => api.contextCity?.footprintsNear?.(e, n) ?? [],
      movers: streetMovers({ teams: () => api.townTransport?.actors, hauled: () => api.horseRailway, riding: () => api.riding,
        cars: () => api.contextCity?.cityTraffic?.vehicles }) });
  }).catch((error) => { problems.push(`street traces: ${error.message}`); });
  // T-4404: and the cars and streetcars stop for the people (and the visitor) in their way.
  api.contextCity?.cityTraffic?.setBlockers?.(cityTrafficBlockers);
  const keepOffWay = (e, n) => !!api.trains1871?.trainAt?.(e, n, TRAIN_KEEP_OFF_M) || api.teamBodies.at(e, n);
  keepOffWay.step = (e, n, fe, fn) => {
    const train = (x, y) => !!api.trains1871?.trainAt?.(x, y, TRAIN_KEEP_OFF_M);
    return (train(e, n) && !train(fe, fn)) || api.teamBodies.stepInto(e, n, fe, fn);
  };
  // For the crowd's people, who step out of a team's way themselves (crowd.js asideOfTeams).
  keepOffWay.clearOf = (e, n, r) => api.teamBodies.clearOf(e, n, r);
  keepOffWay.blocks = (e, n, r) => api.teamBodies.blocks(e, n, r) || api.teamBodies.at(e, n);
  api.humans?.setKeepOff?.(keepOffWay);
  api.crowd?.setSolid?.(keepOffWay);
  // T-4109: one who could step nowhere out of a team's way is waited for (town-transport.js obstacles).
  api.stuckInWay = () => (api.spacing?.inTeamsWay?.() ?? []).map(({ id: who, e: pe, n: pn }) => ({ id: `person:${who}`, word: 'someone in the way',
    print: { corners: [[pe - BODY_R_M, pn - BODY_R_M], [pe + BODY_R_M, pn - BODY_R_M], [pe + BODY_R_M, pn + BODY_R_M], [pe - BODY_R_M, pn + BODY_R_M]],
      w: pe - BODY_R_M, e: pe + BODY_R_M, s: pn - BODY_R_M, n: pn + BODY_R_M } }));
  const tryReciprocal = api.streetRealism.reciprocal;
  api.spacing = createHumanSpacing({ humans: api.humans, teams: api.teamBodies,
    reciprocal: tryReciprocal ? () => detailLevel === 'full' && !renderer.xr.isPresenting && !confidence.enabled : null,
    crowd: () => api.crowd?.spacingActors?.(),
    goods: (api.streetFurniture?.walkGoods ?? []).map((item) => ({ ...item, r: POST_R[item.kind] })),
    visitor: () => ({ e: walker.state.e, n: walker.state.n }),
    // T-3553: and nobody walks into the visitor on foot; they go round.
    // A stander steps aside only when the visitor keeps walking into them.
    body: () => (walker.state.flying ? null : { e: walker.state.e, n: walker.state.n,
      pressing: walker.state.bumped && walker.state.speed > 0, bearing: walker.bearingDeg }),
    blockedAt: (e, n) => !!houseBarriers?.near(e, n, BODY_R_M) || (api.router?.built ? api.router.blockedAt(e, n) : false),
    // T-3554: anyone standing in a stair steps out of it (never into a building).
    clearOf: houseBarriers ? (e, n) => houseBarriers.clearOf(e, n, BODY_R_M,
      (q) => !(api.router?.built && api.router.blockedAt(q.e, q.n))) : null,
    // T-4109: the fire night's and the burnt district's staged people too (kept off the engines).
    keepOut: lodgeWalls, more: () => {
      const all = [...(api.jauntStage?.cast ?? []), ...(api.fireScenes?.cast ?? []), ...(api.afterCast?.() ?? [])];
      return all.length ? all : null;
    } });
  // T-3553 (owner, 2026-11-14: "you should not see inside people's heads and bodies"): every
  // drawn figure is solid to the visitor on foot, who slides round them (walker.js).
  // T-3945: and the 1871 trains, standing and running, are solid too (discs along each car).
  walker.setBodies((e, n, y0, y1) => {
    const people = api.humans?.bodiesNear?.(e, n, 2.5, y0, y1) ?? null;
    const trains = api.trains1871?.bodiesNear?.(e, n, 2.5, y0, y1);
    return trains?.length ? [...(people ?? []), ...trains] : people;
  });
  const eyeAtDraw = new THREE.Vector3();
  /**
   * T-3439 (owner, 2026-11-07): Settings › Show › People and › Carriages and horses. A
   * viewing choice, like Street trees: hidden, a layer is neither drawn nor advanced nor
   * fetched nor picked. People covers the figures on foot and the drivers on their seats;
   * Carriages and horses covers the driven teams, the parked vehicles (and the yard's old
   * stand-ins for them) and the standing horses.
   */
  const shownLayers = { people: true, vehicles: true };
  function setShownLayer(key, on) {
    shownLayers[key] = on;
    if (key === 'people') { api.humans?.setShown?.(on); api.crowd?.setShown?.(on); }
    else {
      parkedTransport.setShown(on);
      standingHorses.group.visible = on;
      if (on) standingHorses.update(camera);
      if (api.townTransport?.group) api.townTransport.group.visible = on;
    }
    gateFrame.invalidate();
  }
  // T-3443: a person whose house has a working front door (John J. Glessner, by 1800
  // Prairie's) is an Interact thing too: Greet him, or send him home up his steps and in;
  // and (T-3444) his door offers Ask for him while he is in.
  api.houseErrands = createHouseErrands({ days: api.days, humans: api.humans, houseDoors, interactions,
    visitor: () => (walker.state.flying ? null : { e: walker.state.e, n: walker.state.n }),
    eye: () => camera.getWorldPosition(new THREE.Vector3()),
    openCard: greetCard,
    // T-3444: asked for at his door, he can walk the visitor round the house or into the
    // court — by the router's ways (made below), to the Meet the Glessner House stands —
    // the visitor walking with him (follow.js, made later still).
    router: { plan: (...args) => api.router?.plan(...args) ?? null },
    anchorAt: (id) => (Array.isArray(loaded.scene.anchors) ? loaded.scene.anchors.find((a) => a.id === id) : null) ?? null,
    walkWith: (actor, on) => {
      if (on) api.follow?.start(actor.personId, { name: actor.person?.name ?? null });
      else if (api.follow?.personId === actor.personId) api.follow.stop('arrived');
    },
    groundAt: (e, n) => figureGround(e, n), problems: layerProblems('humans') });

  // T-3978 (Kevin, 2026-12-03: "impossible to board trains in 1871 because they are moving and you
  // click or you try to hit interact and you never get a board oppy", and "the omnibus ... could not
  // board that"): Board follows the nearest train, horse car or omnibus as it moves (transit-ride.js);
  // it is in the Nearby menu first, on the Interact key, and a click on the car offers it.
  const transitRide = createTransitRide({
    // The steam trains are boarded, ridden and driven by train-ride-1871.js (T-3945) once it is up;
    // this one boards them only until then, and the horse cars and omnibuses always.
    sources: () => [api.trainRide ? null : api.trains1871, api.horseRailway, contextCity.fairTransit,
      contextCity.cityTraffic?.ride].filter((x) => typeof x?.boardable === 'function'), // T-4413 land: 1933's streetcars and cars
    say: (text) => hud.say(text),
    standable: standableAt, // Kevin, 2026-12-25: off anywhere, onto dry ground clear of every wall
    groundAt: (e, n) => terrain.surfaceHeight(e, n), // T-4118: the views from behind and above stay over the street
    // The walk ends at the lift or ticket gate. Cut across the unmodelled
    // transfer instead of flying the visitor through the tower or track.
    transfer: () => renderer.domElement.animate?.([{opacity:0},{opacity:1}], {duration:420,easing:'ease-out'}),
    onBoard: (on, ride) => {
      if (!on) return;
      api.travel?.stop?.('board');
      if (api.follow?.active) api.follow.stop('board');
      if (nearbyMenu?.active) nearbyMenu.close();
      // T-4170 (L6): the Pack's five cents go to the conductor of a horse car (the 1858 ordinance's
      // fare; an omnibus fare is in no record read, so it is not taken from the Pack)
      if (ride?.kind === 'horsecar' && packItems.has('fare-1871') && packItems.drop('fare-1871')) {
        setTimeout(() => hud.say(t('pack.spent')), 2200);
      }
      // T-4407: and five go for the 1893 Moving Sidewalk, once a boarding: crossing between its slow
      // and fast platforms is the same ride (transit-ride.js calls this only on stepping aboard)
      if (String(loaded.scene.id ?? YEAR) === '1893' && ride?.word === 'moving sidewalk' && packItems.has('fare-1893') && packItems.drop('fare-1893')) {
        setTimeout(() => hud.say(t('pack.spent.sidewalk')), 2200);
      }
    },
  });
  interactions.add(transitRide.thing);
  api.transitRide = transitRide;
  // T-4407: the 1893 electric launches: Take the wheel at any of them, from a float, a bank or a seat
  // (launch-circuit-1893.js); a landing's Board is the fair stop above.
  api.wireLaunches = (city) => {
    if (!city?.launches) return;
    // T-4407: the gondolas are the same service with an oar (gondolas-1893.js)
    for (const service of [city.launches, ...(city.gondolas ?? []), ...(city.lakeCraft ?? [])]) {
      service.connect({ pilot: () => api.pilot ?? helmUnloaded, ride: () => api.transitRide, say: (text) => hud.say(text),
        source: () => api.contextCity?.fairTransit ?? null });
      interactions.add(service.thing);
    }
  };
  api.wireLaunches(contextCity);
  api.transitUnderAim = (point = null) => transitUnderAim(point, hitUnderAim(point));

  // Read only the small route table at boot. Actual occupied assets and full
  // rendered-ground/collision readings begin after the visitor approaches a circuit.
  api.townTransport = null;
  if (supportsTownTransport(YEAR)) {
    try {
      const { mountTownTransport } = await import('./town-transport-scene.js');
      // T-3497: 1812's natural ground is read smoothed for wheels and hooves (transport-ground.js);
      // T-3558: and 1835's earth streets, on the same 2.5 m lattice.
      const smoothGround = ['1812', '1835'].includes(String(YEAR))
        ? (await import('./transport-ground.js')).createSmoothedGround({
          sample: (e, n) => profiledGroundHeight(terrain, decks, e, n), grid: terrain.grid })
        : null;
      const roadHeight1871 = (e, n) => api.roadHeight1871?.(e, n) ?? profiledGroundHeight(terrain, decks, e, n);
      const tunnelGround = {};
      api.townTransport = await mountTownTransport({
        sceneId: YEAR, dataBase: bases.dataBase, people, getPeople: () => peopleDirectory.load(),
        preparePersonCard: !draws('residents') ? prepareSceneDirectoryPerson : null,
        humans: api.humans, confidence, prepareFigure: paceGpu ? prepareFigure : null,
        heightAt: String(YEAR) === '1904'
          ? (e, n) => streetGrid.carriagewayHeight(e, n)
          // T-3690: 1871's teams ride the context city's roadway ribbons where it lays them.
          : String(YEAR) === '1871' ? roadHeight1871
          : smoothGround ?? ((e, n) => profiledGroundHeight(terrain, decks, e, n)),
        // T-3887: a team through the river tunnels reads their ramps and the covered way's floor.
        rowHeightAt: (row) => {
          const walk = row.tunnel_floor ? api.tunnels1871?.walk : null;
          if (!walk) return null;
          return (tunnelGround[row.id] ??= (e, n) => walk.roadFloor(e, n) ?? roadHeight1871(e, n));
        },
        footprints: () => footprints, visitor: () => walker.state,
        // Kevin, 2026-11-17: a team waits for a horse in its way (riding.js obstacles).
        obstacles: () => [...(api.riding?.obstacles?.() ?? []), ...(api.horseRailway?.obstacles?.() ?? []), ...(api.stuckInWay?.() ?? [])],
        interactions, detail: detailLevel, problems,
        // T-3542: every memory-saving device (a phone, an integrated-GPU computer, Light) takes
        // a row's lighter horse, vehicle and driver; it no longer means no team at all.
        coarse: lowMem || detailLevel === 'light',
        // T-3475: Step back to let it pass walks the visitor to a clear stand, looking where they looked.
        blockedAt: (e, n) => api.router?.blockedAt(e, n) ?? false,
        placeVisitor: (e, n) => { if (!walker.state.flying) walker.teleport({ local_e: e, local_n: n,
          yaw_deg: walker.bearingDeg, pitch_deg: walker.state.pitch / DEG }); },
        // T-3557: Climb up / Take the reins / Get down. The ride holds the eye on the seat
        // (ride.hold in the frame); getting down lands on the ground a visitor stands on.
        visitorEye: () => ({ e: walker.state.e, n: walker.state.n, y: walker.state.eyeY, bearing: walker.bearingDeg, pitch: walker.state.pitch }),
        groundAt: (e, n) => figureGround(e, n),
        // T-3644: the climb into a seat shows the visitor's own person (Settings, You).
        visitorFigure: (y) => api.person?.asset?.(y) ?? null,
        walkEye: () => WALK.eyeHeight,
        reducedMotion: () => reducedMotion(), say: (text) => hud.say(text),
        reinsHint: () => (backends.name === 'touch' || (backends.name === 'none' && coarse)
          ? t('hud.ride.reins.touch') : t('hud.ride.reins.keys')),
        // T-3557: the Glessner brougham waits as the parked carriage at its stand until asked
        // for; its coachman drives it home to the coach house (api.coachHouse, wired above) and
        // out again. Off the carriageway (the drive, the doorway, the room) the ground is the
        // coach house's floor, else the walk's.
        parked: api.parkedTransport ?? null,
        coachHouse: () => api.coachHouse,
        pathHeightAt: (e, n) => api.coachHouse?.floorAt?.(e, n) ?? figureGround(e, n),
        onBoard: (actor, on) => {
          if (!on) return;
          // Boarding ends a Go to or a walk with someone, as stepping into a boat does.
          api.travel?.stop?.('boarding');
          if (api.follow?.active) api.follow.stop('boarding');
        },
      });
      if (api.townTransport) scene3d.add(api.townTransport.group);
    } catch (error) { problems.push(`town transport: ${error.message}`); }
  }

  // T-3806 (owner, 2026-11-27: "1871 horse railways: tracks and running horse cars"): the
  // horse-railway tracks on the 1871 streets, and the cars on the double lines near the eye
  // (horse-railway-1871.js). Read without holding up the boot.
  api.horseRailway = null;
  if (String(YEAR) === '1871') {
    import('./horse-railway-1871.js').then(({ mountHorseRailway1871, transitMap }) => mountHorseRailway1871({
      dataBase: bases.dataBase, confidence, problems, coarse: lowMem, renderer,
      detail: () => detailLevel,
      height: (e, n) => api.roadHeight1871?.(e, n) ?? api.contextCity?.floorHeight?.(e, n) ?? NaN,
      humans: () => api.humans ?? null,
      hour: () => { const [h, m] = String(world.sunTime ?? '').split(':').map(Number); return Number.isFinite(h) ? h + (m || 0) / 60 : null; },
      date: () => world.sunDate ?? null,
      hidden: () => confidence.hidden.reconstructed || !shownLayers.vehicles,
      visitor: () => (walker.state.flying || api.transitRide?.aboard ? null : walker.state),
      blockers: () => [...(api.townTransport?.footprintsAhead?.([0, 1.5], .2) ?? []), ...(api.riding?.obstacles?.() ?? [])],
    }).then((rail) => {
      // T-3898: the lines, the omnibus runs and the departure points on the minimap and the Map
      try { navigation.setTransit?.(transitMap(rail?.doc)); } catch (error) { problems.push(`transit map: ${error.message}`); }
      return rail;
    })).then((rail) => { if (rail) { api.horseRailway = rail; scene3d.add(rail.group); } })
      .catch((error) => { problems.push(`horse railways: ${error.message}`); });
  }
  // T-3945 (owner, 2026-12-01: "the train lines seem not great and there are not trains"): the
  // steam railways' trains, standing in the yards and running in and out of the depots
  // (trains-1871.js). Read without holding up the boot.
  api.trains1871 = null;
  api.trainRide = null;
  // T-4935: the wagons, street cars and trains of Englewood, Ashland Boulevard and the stock yards
  // (district-traffic-1893.js), on the 1871 city's own horses, drivers and rolling stock.
  if (isCity1893(daysScene) && contextCity?.doc?.district?.traffic && draws('context')) {
    import('./district-traffic-1893.js').then(({ mountDistrictTraffic }) => mountDistrictTraffic({
      district: contextCity.doc.district, batches: contextCity.doc.batches, ground: (e, n) => terrain.surfaceHeight(e, n),
      dataBase: bases.dataBase, confidence, problems, coarse: lowMem, renderer, detail: () => detailLevel, humans: () => api.humans ?? null,
      hour: sunHour, hidden: () => confidence.hidden.reconstructed || !shownLayers.vehicles,
      visitor: () => (walker.state.flying ? null : walker.state),
    })).then((traffic) => {
      api.districtTraffic = traffic; api.horseRailway = traffic.road; api.trains1871 = traffic.rails; scene3d.add(traffic.group);
      api.humans?.setKeepOff?.(keepOffWay); api.crowd?.setSolid?.(keepOffWay);
    }).catch((error) => { problems.push(`district traffic: ${error.message}`); });
  }
  // T-4629 (the owner's audit, 2026-12-24: the works were "plain two-storey brick sheds with one or
  // two stacks"): the smoke standing over the works' stacks, where the scene's structures mark one
  // as smoking (data/landmarks/1871.json smoke_stacks). Not during the fire or after it.
  api.stackSmoke1871 = null;
  if (String(YEAR) === '1871') {
    import('./stack-smoke-1871.js').then(({ createStackSmoke1871 }) => {
      const smoke = createStackSmoke1871({
        stacks: () => api.contextCity?.landmarks?.smokeStacks ?? [],
        groundAt: (e, n) => terrain.surfaceHeight(e, n),
        detail: () => detailLevel,
        hidden: () => confidence.hidden.reconstructed || Boolean(api.fire?.active) || Boolean(api.postFire?.active),
      });
      api.stackSmoke1871 = smoke; scene3d.add(smoke.group);
    }).catch((error) => { problems.push(`stack smoke: ${error.message}`); });
  }
  if (String(YEAR) === '1871') {
    import('./trains-1871.js').then(({ mountTrains1871 }) => mountTrains1871({
      dataBase: bases.dataBase, confidence, problems, coarse: lowMem,
      detail: () => detailLevel,
      hour: () => { const [h, m] = String(world.sunTime ?? '').split(':').map(Number); return Number.isFinite(h) ? h + (m || 0) / 60 : null; },
      hidden: () => confidence.hidden.reconstructed || !shownLayers.vehicles,
      trackLaid: Boolean(layerBase('railway')),
    })).then((trains) => {
      if (!trains) return null;
      api.trains1871 = trains; scene3d.add(trains.group);
      // T-4157 (the owner, 2026-12-11: "we should add that to the map also the main lines"): the steam
      // roads' lines, depots and key on the minimap and the Map, and the trains on them where they are.
      try {
        navigation.setTransit?.(trains.railMap(), 'rail');
        navigation.setMovers?.(() => trains.onMap().map((t) => ({ e: t.e, n: t.n, heading: t.heading, colour: t.colour, label: t.words })));
      } catch (error) { problems.push(`rail map: ${error.message}`); }
      // T-4141 (the owner's walkthrough, 2026-12-11: "the moving freight car passes through him"):
      // the people keep off a train going by, the whole figures (humans.js keepOff) and the
      // crowd's bodies (crowd.js solid): about to step into it, they wait for it to pass.
      // T-4109: the same test as the horse teams' (keepOffWay), which reads api.trains1871.
      api.humans?.setKeepOff?.(keepOffWay);
      api.crowd?.setSolid?.(keepOffWay);
      // T-3945 ride (owner, 2026-12-01: "I need to be able to board and ride or drive any of the
      // trains"): Interact by a coach boards it, by an engine climbs into the cab, by a train on the
      // move waves it down; in the cab the movement keys are the throttle and brake (train-ride-1871.js).
      return import('./train-ride-1871.js').then(({ createTrainRide }) => {
        const ride = createTrainRide({
          trains, confidence,
          // on a horse car or an omnibus (transit-ride.js) the visitor is offered no train, as in the air
          visitor: () => ({ e: walker.state.e, n: walker.state.n, y: walker.state.eyeY, bearing: walker.bearingDeg, flying: walker.state.flying || !!api.transitRide?.aboard }),
          standable: standableAt,
          groundAt: (e, n) => walker.surfaceAt?.(e, n) ?? terrain.surfaceHeight(e, n),
          walkEye: () => WALK.eyeHeight,
          transfer: () => renderer.domElement.animate?.([{ opacity: 0 }, { opacity: 1 }], { duration: 420, easing: 'ease-out' }),
          say: (text) => hud.say(text),
          onBoard: (on) => {
            if (!on) return;
            api.travel?.stop?.('train');
            if (api.follow?.active) api.follow.stop('train');
          },
        });
        for (const thing of ride.things) interactions.add(thing);
        api.trainRide = ride;
      });
    }).catch((error) => { problems.push(`trains: ${error.message}`); });
  }


  // T-3560 (owner, 2026-11-17: "definite prioritize the horse riding"): a saddle horse near
  // where the walk begins in each year, mounted with Interact and ridden with the movement keys
  // (riding.js). Read without holding up the boot; the horse loads only when the visitor nears it.
  api.riding = null;
  if (supportsTownTransport(YEAR)) {
    import('./riding.js').then(({ mountRiding, saddleGround }) => mountRiding({
      sceneId: YEAR, dataBase: bases.dataBase, interactions,
      standable: (e, n) => standableAt(e, n),
      ground: saddleGround(YEAR, streetGrid, figureGround),
      visitor: () => (walker.state.flying ? null : walker.state),
      humans: () => api.humans ?? null,
      say: (text) => hud.say(text),
      reducedMotion: () => reducedMotion(),
      coarse: lowMem || detailLevel === 'light', problems,
      // The town's riders keep the sun clock's hour and the Season setting, give way to the
      // teams, and go away with the vehicles (Kevin, 2026-11-17).
      hour: () => { const [h, m] = String(world.sunTime ?? '').split(':').map(Number); return Number.isFinite(h) ? h + (m || 0) / 60 : null; },
      season: () => api.season?.current ?? 'summer',
      // A camp's horses stand only on the camp's days, the date the Season or a jaunt sets.
      date: () => world.sunDate ?? null,
      detail: () => detailLevel,
      hidden: () => confidence.hidden.reconstructed || !shownLayers.vehicles,
      teams: () => api.townTransport?.footprintsAhead?.([0, 1.5, 3], .3) ?? [],
      // T-3644: the visitor rides as their own person.
      self: () => api.person ?? null,
      onMount: (horse, on) => {
        if (!on) return;
        api.travel?.stop?.('riding');
        if (api.follow?.active) api.follow.stop('riding');
      },
    })).then((ride) => { if (ride) { api.riding = ride; scene3d.add(ride.group); } })
      .catch((error) => { problems.push(`riding: ${error.message}`); });
  }

  // T-3644 (Kevin, 2026-11-17: "provide options for users in settings to change the gender
  // appearance dress, etc."): the visitor's own person, chosen on the Settings card's You tab and
  // worn in the saddle (visitor-person.js, person-settings.js). Off the boot's path.
  api.person = null;
  void (async () => {
    const [{ loadVisitorPerson }, { wirePersonSettings, personHost }, { createPersonPortrait }, { COMPLEXION_TINT, EYE_COLOUR }] = await Promise.all([
      import('./visitor-person.js'), import('./person-settings.js'), import('./person-portrait.js'), import('./human-looks.js')]);
    personHost(document);   // the You tab's group, with its "loads with the town" line until then
    const person = await loadVisitorPerson({ dataBase: bases.dataBase, assetBase: bases.assetBase, storage: safeStorage(),
      account: api.signIn?.account ?? null, tier: () => api.humans?.tier ?? detailLevel });
    api.person = person;
    const portrait = createPersonPortrait({ renderer, humans: () => api.humans ?? null, person,
      // The near level (Kevin, 2026-12-07: whiskers and cuts as photographed, up close on the
      // creator's stage): its full head of strands and whiskers. The Light tier keeps the lighter one.
      lod: () => ((api.humans?.tier ?? detailLevel) === 'light' ? 1 : 0) });
    api.personPortrait = portrait;   // its stats() for the QA run: builds and renders, and their time
    api.personSettings = wirePersonSettings({ doc: document, person, year: String(CIVIL_YEAR ?? YEAR), portrait, tints: COMPLEXION_TINT, eyes: EYE_COLOUR,
      photoTown: { humans: () => api.humans, position: () => walker.state, year: YEAR, storage: safeStorage() } });
    person.onChange(() => { void api.riding?.reseat?.(); });
    // The teen playtest (2026-12-05): "the character creator, which kids would love, is buried in
    // Settings › You". A visitor with no person of their own yet is offered it once on Home; Make
    // or Not now (or any change to the person) puts the offer away for good. It never blocks play.
    const maker = document.getElementById('nav-maker');
    const OFFERED = 'chicago4d.person.offered';
    const store = safeStorage();
    const kept = (k) => { try { return store?.getItem(k) ?? null; } catch { return null; } };
    if (maker && api.personSettings && kept(person.catalog?.storage_key ?? 'chicago4d.person') === null && kept(OFFERED) === null) {
      const putAway = () => { maker.hidden = true; try { store?.setItem(OFFERED, '1'); } catch { /* shown again next visit */ } };
      document.getElementById('nav-maker-go')?.addEventListener('click', () => { putAway(); void api.personSettings?.openCreator?.(); });
      document.getElementById('nav-maker-later')?.addEventListener('click', putAway);
      person.onChange(() => { if (!maker.hidden) putAway(); });
      maker.hidden = false;
    }
  })().catch((error) => { problems.push(`person: ${error.message}`); });

  /** A structure's ground position in local ENU metres — footprint centroid where
   *  one is drawn, the placement otherwise. Go to measures distance from it;
   *  travel plans a route to it. */
  function structurePosition(id) {
    const fp = footprints.find((f) => f.id === id);
    if (fp && fp.pts.length) {
      return {
        e: fp.pts.reduce((a, p) => a + p[0], 0) / fp.pts.length,
        n: fp.pts.reduce((a, p) => a + p[1], 0) / fp.pts.length,
      };
    }
    const pl = loaded.registry.get(id)?.sidecar?.placement;
    if (!Number.isFinite(pl?.local_e) || !Number.isFinite(pl?.local_n)) return null;
    return { e: pl.local_e, n: pl.local_n };
  }

  // T-3555: every team out on its round beyond its built reach, as a card from one atlas
  // baked from its own vehicle and horses (traffic-cards.js), read off town transport. Off
  // the boot's path: the cards come in when they are ready.
  if (api.townTransport) void (async () => {
    const [{ createTrafficCards }, loops] = await Promise.all([import('./traffic-cards.js'),
      fetch(new URL('transport/driven/loops.json', bases.dataBase)).then((r) => (r.ok ? r.json() : null))]);
    api.trafficCards = createTrafficCards({ renderer, transport: () => api.townTransport, config: loops, sceneId: YEAR,
      tier: detailLevel,
      heightAt: String(YEAR) === '1904' ? (e, n) => streetGrid.carriagewayHeight(e, n) : (e, n) => profiledGroundHeight(terrain, decks, e, n),
      problems });
    scene3d.add(api.trafficCards.group);
  })().catch((error) => { problems.push(`traffic cards: ${error.message}`); });

  /** T-3263 — what a jaunt stop or a Go to must not stand behind, as { e, n, r }. The
   *  list is rebuilt only when the timber is re-grown; the router drops its stands then. */
  const STAND_POST_R = { gas_lamp: 0.12, utility_pole: 0.15 };
  let standOccludersFor = null, standOccluderList = [];
  function standOccluders() {
    if (standOccludersFor === trees) return standOccluderList;
    standOccludersFor = trees;
    standOccluderList = [
      ...(streetTrees.records ?? []).map((t) => ({ e: t.e, n: t.n, r: 0.29 * (t.scale ?? 1) })),
      ...(streetFurniture.records ?? []).filter((f) => STAND_POST_R[f.kind])
        .map((f) => ({ e: f.e, n: f.n, r: STAND_POST_R[f.kind] })),
      ...(trees?.trunks?.() ?? []),
    ];
    return standOccluderList;
  }

  // The route planner and the travel controller. `travel` is assigned after the
  // HUD exists (it paints through it); the HUD's callbacks below reach it through
  // the binding, which is settled long before the first frame.
  const router = createRouter({
    // The stoops' floors are the walker's to climb (house-floors.js); the routes keep to the
    // ground and the planks they always planned over.
    terrain, streets, footprints, decks: decks.filter((d) => !d.heightAt), surfaceAt: (e, n) => walker.surfaceAt?.(e, n) ?? terrain.surfaceHeight(e, n),
    streetGrid: streetGrid.grid, walks: frontage.walks,
    // T-3263: the trunks and posts a stand must see past — the parkway elms, the lamps
    // and poles, and the grown timber's trunks (re-read when a detail change re-grows it).
    occluders: standOccluders,
    // T-3691: and never on a stoop, area wall or railing (house-barriers.js, read with the people).
    standClear: (e, n) => !api.houseBarriers?.near(e, n, BARRIER_STAND_M),
    // The walker's own capsule and step rule, so a route that plans is a route that walks.
    radius: WALK.radius, stepUp: WALK.stepUp, cell: 1, inflate: 0.1,
    passageNeed: WALK.eyeHeight + HEADROOM_MARGIN_M,
    // T-3691: a world too big for one grid (1871) keeps a window round the visitor, held
    // still while they fly, and half the size on a phone or at the Light detail.
    focus: () => (walker.state.flying ? null : walker.state),
    windowCells: () => (lowMem ? ROUTE_CELLS_LOW_MEMORY : prefersTouch() || detailLevel === 'light' ? WINDOW_CELLS / 2 : WINDOW_CELLS),
    // A memory-saving device keeps a window in every year (Bill's PC, 2026-12-07): 1812's whole
    // grid is 18.4 million cells at about 25 bytes each, 460 MB built by the first jaunt and kept,
    // against the year's 550 MB for everything; 1835's 335 MB. A window of 4 million cells is
    // about 100 MB, two kilometres a side round the visitor; past it travel flies, as in 1871.
    ...(lowMem ? { maxCells: ROUTE_CELLS_LOW_MEMORY, scratchRestMs: 4000 } : {}),
    // T-3691: the 1871 context city's buildings, streets and plank walks (city-context.js).
    extra: (box) => {
      const got = contextCity?.routeFeatures?.(box) ?? null;
      // T-4170 (L8): and the 1871 river tunnels' open cuts, railed off from the street.
      const cuts = (api.tunnels1871?.walk?.cutFootprints?.() ?? []).filter((f) =>
        f.pts.some(([e]) => e >= box.e0) && f.pts.some(([e]) => e <= box.e1)
        && f.pts.some(([, n]) => n >= box.n0) && f.pts.some(([, n]) => n <= box.n1));
      if (!cuts.length) return got;
      return { ...(got ?? {}), footprints: [...(got?.footprints ?? []), ...cuts] };
    },
  });
  let travel = null;
  api.router = router;
  // T-4170 (L7): a ride's view from behind or above stays out of the town's walls (drive-view.js):
  // the planner's footprints, read only once it is built and never over water (a bridge's river is
  // not a wall).
  setDriveWall((e, n) => router.built && !terrain.isWater(e, n) && router.blockedAt(e, n));
  api.standOccluders = standOccluders;
  const buildingBounds = buildings.instanceBounds();

  /**
   * Where the last arrival stood (T-0824). While its card is up the building is
   * framed into the free part of the screen; when the card closes and the
   * visitor has not moved, the look swings back to centre the building, so the
   * crosshair is on it and the view is the plain one.
   */
  let lastArrival = null;
  function reaimAfterCard() {
    if (!lastArrival) return;
    const st = walker.state;
    const moved = Math.hypot(st.e - lastArrival.e, st.n - lastArrival.n) > 0.5;
    const id = lastArrival.id;
    lastArrival = null;
    if (moved || st.flying) return;
    const aim = framing(id, { card: false })?.aim ?? focusPoint(id);
    if (!aim) return;
    const de = aim.x - st.e, dn = -aim.z - st.n;
    walker.teleport({
      local_e: st.e, local_n: st.n,
      yaw_deg: ((Math.atan2(de, dn) / DEG) + 360) % 360,
      pitch_deg: Math.atan2(aim.y - st.eyeY, Math.max(Math.hypot(de, dn), 0.1)) / DEG,
    });
  }
  new MutationObserver(() => {
    if (document.getElementById('popup')?.hasAttribute('hidden')) reaimAfterCard();
  }).observe(document.getElementById('popup'), { attributes: true, attributeFilter: ['hidden'] });

  // The town's FIRMS, read BEFORE the two directories that now cross-reference
  // them (T-1325). The index is one file and the crosswalk is one fold of it; a
  // person's card and a building's card both ask it the same two questions, so
  // neither is allowed to fold 196 rows for itself.
  api.businessIndex = !draws('businesses') ? null : await (async () => {
    try {
      const res = await fetch(new URL('businesses/index.json', bases.dataBase), { cache: 'no-cache' });
      if (res.ok) return res.json();
      problems.push(`businesses: businesses/index.json ${res.status} — no firm is listed in Businesses`);
    } catch (err) {
      problems.push(`businesses: ${err.message} — no firm is listed in Businesses`);
    }
    return null;
  })();
  // T-3993: the places the town draws as layers (tunnel entrances, depots, docks, bridges, parks),
  // each with its stand (tools/build_goto_places.mjs). Go to works without them.
  const gotoPlaces = await (async () => {
    try {
      const res = await fetch(new URL(`goto/${loaded.scene.id}.json`, bases.dataBase), { cache: 'no-cache' });
      return res.ok ? res.json() : null;
    } catch { return null; }
  })();
  const readDirectoryFile = async path => {
    try {
      const res = await fetch(new URL(path, bases.dataBase));
      return res.ok ? await res.json() : null;
    } catch { return null; }
  };
  const directoryRows = String(loaded.scene.id) === '1871' ? await (async () => {
    const [directory, catalog, directoryPeople, placements] = await Promise.all([
      contextCity?.businessDirectory ?? readDirectoryFile('context/1871/directory_fronts.json'),
      contextCity?.businessCatalog ?? readDirectoryFile('context/1871/business_catalog.json'),
      readDirectoryFile('sidecars/1871/business_people.json'),
      contextCity?.businessPlacements ?? readDirectoryFile('context/1871/business_placements.json')
    ]);
    return directoryBusinesses(directory, catalog, directoryPeople, contextCity?.businessFronts, placements);
  })() : [];
  const destinations = createDestinations({
    directoryRows,
    scene: loaded.scene, index: loaded.index, registry: loaded.registry, people,
    businesses: api.businessIndex, positionOf: structurePosition,
    standFor: framing, router, terrain, places: contextCity.fairTransit
      ? {places:[...(gotoPlaces?.places ?? []), ...contextCity.fairTransit.places]} : gotoPlaces,
    exhibitRecord: id => contextCity?.exhibitRecord?.(id),
  });
  api.destinations = destinations;
  const cameraAvailable = allowsWalkCamera(loaded.scene, location);
  let cycleCamera = null;
  const hud = createHud({
    cameraAvailable,
    // T-2661: Settings' "Show the controls" opens Guide's controls sheet in the Navigator.
    onShowGuide: () => navigatorUi?.select('guide'),
    destinations,
    root: hudRoot,
    scene: loaded.scene,
    registry: loaded.registry,
    intersections: loaded.index?.intersections ?? [],
    people,
    positionOf: structurePosition,
    visitor: () => ({ e: walker.state.e, n: walker.state.n, bearingDeg: walker.bearingDeg }),
    // T-3557: aboard a team, the bar's key is Get down (api.getDown, below).
    onTravelStop: () => { if (api.getDown?.()) return; api.townTransport?.cancelDriverApproaches(); travel?.stop('button'); },
    isTouch: prefersTouch(),
    resolvedDetail: detailLevel,
    resolvedSeason: seasonPref.season,
    resolvedQuality: crashBoot.lowered.quality ? crashBoot.quality : qualityGuess,
    lowered: crashBoot.lowered,
    device,
    structureVersion: loaded.versionState,
    onConfidence: (on) => { confidence.set(on); },
    // T-2647: C toggles the BY GRADE preset (confidence-presets.js).
    // T-3897: an Expert mode key; in the simple Navigator C does nothing.
    onConfidenceKey: () => { if (api.researcher?.on) toggleByGrade({ hud, view: confidence, storage: safeStorage() }); },
    onFly: (on) => { intent.flying = !!on; },
    onGoTo: (target) => goToTarget(target),
    // Hiding a level removes it from the view outright — see confidence.setHidden.
    onHideLevel: (level, hide) => {
      if (level === 'reconstructed' && confidence.hidden.reconstructed !== !!hide) resetVisualClock();
      confidence.setHidden(level, hide); gateFrame.invalidate(); api.welcome?.refresh?.(); },
    onSetting: (key, value) => {
      api.sound?.setting(key); paintSoundToggle(); // T-3532: Settings › Sound's levels, live
      // A setting can write a value no material owns (a patched shader's
      // uniform), which the gate's signature cannot see: draw once regardless.
      gateFrame.invalidate();
      if (key === 'speed' || key === 'runSpeed' || key === 'wagonSpeed' || key === 'horseSpeed' || key === 'eyeHeight' || key === 'pace') {
        // The slider values and the pace compose into WALK in one place —
        // travel.applyPace() — so a wagon seat and a raised eye-height slider
        // add rather than overwrite each other. Applied to the standing eye
        // immediately, not on the next step: a slider you have to walk away
        // from before it does anything reads as broken.
        travel?.applyPace();
      } else if (key === 'travelMode') {
        travel?.setMode(hud.travelModeNow ?? value); // T-4118: Fly over waits for Expert mode
      } else if (key === 'headBob') {
        travel?.setHeadBob(!!value);
      } else if (key === 'fov') {
        camera.fov = value;
        camera.updateProjectionMatrix();
      } else if (key === 'roadAid') {
        // R-A1. A uniform on the shared street materials — no recompile, and
        // the next frame carries it.
        streets.setLegibilityAid(value);
      } else if (key === 'brightness') {
        // K24 / T-3428. The exposure, the sky fill and the sky's hold — uniforms
        // only, no recompile and no rebake, and the next frame carries it.
        world.setBrightness(value);
      } else if (key === 'quality') {
        crashGuard.chosen('quality');
        applySharpness(value);
        drawingQuality = Number(value) || drawingQuality;
        paintDrawing();
      } else if (key === 'pacing') {
        applyPacing(resolvePacing(hud.settings, weakDesktop));
      } else if (key === 'antialias') {
        paintDrawing();
      } else if (key === 'sharpen') {
        sharpenOn = resolveSharpen(value, params.get('sharpen'));
      } else if (key === 'ultra') {
        // T-4174: Ultra on or off, live: the frame's passes and the sun's finer map.
        ultraOn = resolveUltra(value === true, params.get('ultra'), device.ultraEligible);
        if (!ultraOn) ultra.release();
        applyPeopleBudget();
        applyShadowTier(detailLevel);
        paintDrawing();
      } else if (key === 'detail') {
        crashGuard.chosen('detail');
        applyDetail(value);
      } else if (key === 'compass') {
        navigation.setCompassVisible(value);
      } else if (key === 'bugKey') {
        api.bugKey?.setShown(value);
        api.ring?.apply(hud.settings.ring, value);
      } else if (key === 'ring') {
        api.ring?.apply(value, hud.settings.bugKey);
      } else if (key === 'clouds') {
        if (world.clouds) world.clouds.enabled = value !== false;
      } else if (CLOUD_SETTING_KEYS.includes(key)) {
        // T-4162: Settings › Weather's Expert cloud cover, wisps and their share in the water.
        applyCloudExpert(world.clouds, hud.settings);
        hud.cloudStatus?.(world.clouds);
        gateFrame.invalidate();
      } else if (isWeatherSetting(key)) {
        // T-4035: Settings › Show › Weather, decided again and shown on the next frame.
        api.weather?.refresh();
      } else if (key === 'overviewMap') {
        navigation.setMapVisible(value);
      } else if (key === 'streetNames') {
        navigation.setStreetVisible(value);
      } else if (key === 'todayView') {
        api.todayView?.setShown(value, { quiet: true });
      } else if (key === 'lookTag') {
        api.targetTag?.setTagShown(value);
      } else if (key === 'lookTagPlace') {
        api.targetTag?.setPlace(value);
      } else if (key === 'lookTagHold') {
        api.targetTag?.setHold(value);
      } else if (key === 'season') {
        // T-3377: a Season picked by hand is the visitor's own and ends a jaunt's hold.
        void api.season.set(value, { date: pickedDay }).then(() => gateFrame.invalidate());
      } else if (key === 'timeOfDay') {
        // T-3331. A choice made by hand ends a jaunt's hold on the hour.
        // T-3893: and holds the town clock, if it was running.
        holdTownClock({ keep: false });
        applyTime(value);
      } else if (key === 'streetTrees') {
        seasonState.treesShown = value !== 'hidden';
        // T-3867: shown again, the parkway trees re-grow on the in-town budget too.
        void streetTrees.setMode(streetTreeMode(seasonState.season, seasonState.treesShown), { checkpoint: townCheckpoint })
          .then(() => gateFrame.invalidate());
      } else if (key === 'lotLines') {
        streetGrid.setLotLines(value === 'shown');
        gateFrame.invalidate();
      } else if (key === 'people' || key === 'vehicles') {
        // T-3439: the people, and the carriages and horses, shown or hidden.
        setShownLayer(key, value !== 'hidden');
      } else if (key === 'nameCards') {
        // T-3614: the name cards over people, on or off.
        api.nameCards?.setShown(value !== false);
        gateFrame.invalidate();
      } else if (key === 'nameCardsAttested' || key === 'nameCardsInferred' || key === 'nameCardsReconstructed') {
        // The owner, 2026-11-17: which name cards show, by grade, any mix.
        api.nameCards?.setGrades(nameCardGrades(hud.settings));
        gateFrame.invalidate();
      } else if (key === 'units') {
        navigation.setUnits(value);
      }
    },
  });
  // T-3900: Settings › Expert research › Clouds in the sky, remembered off.
  if (hud.settings.clouds === false && world.clouds) world.clouds.enabled = false;
  // T-4162: the Expert cloud settings, remembered, and Auto's readout bound to the live sky.
  applyCloudExpert(world.clouds, hud.settings);
  hud.cloudStatus?.(world.clouds);
  // T-4035: the weather (weather-view.js): rain and snow round the eye, the clouds' cover,
  // and the wind in the plants, the flags and the wind you hear. A jaunt (or the fire roam)
  // that holds the hour or the season holds the weather to its words (weather.js).
  api.weather = createWeatherView({ scene: scene3d, renderer, world, flags, settings: hud.settings,
    held: () => !!timeState.transient || !!seasonState.held, tier: detailLevel,
    // T-4161: the splashes land on the ground under the visitor; lightning is dimmed for reduced motion.
    ground: () => (walker.state.flying ? null : walker.state.groundY), reducedMotion: () => reducedMotion() });
  hud.weatherStatus?.(api.weather);
  // The gust uniform used by plants has a nonzero sway floor. Keep the
  // actual speed for the fair flags, including manual calm.
  let fairWindMps;
  if (YEAR === '1893') {
    fairWindMps = api.weather.current.windMps;
    api.weather.onChange(w => { fairWindMps = w.windMps; });
  }
  bindFairArrival(YEAR, { walker, world, renderer, terrain, streetTrees,
    onArrival: () => { if (contextCity.fairTransit) transitRide.leave('travel', { land: false }); },
    // Read the current context and wind, including after a detail switch.
    updateContext: camera => contextCity.update?.(0, camera, fairWindMps),
  });
  // T-4180: the 1871 coal smoke round the eye (coal-smoke-1871.js), from the soot field T-4179
  // lays (city-weather-1871.js, already loaded by the city): a haze that thickens with distance,
  // a paler sky, a dimmer sun and weaker shadows. None during the fire roam; none in other years.
  const coalSmoke = { mod: null, soot: null, asked: false };
  const updateCoalSmoke = () => {
    if (YEAR !== '1871') return;
    if (!coalSmoke.asked) {
      coalSmoke.asked = true;
      Promise.all([import('./coal-smoke-1871.js'), import('./city-weather-1871.js')])
        .then(([m, w]) => { coalSmoke.mod = m; coalSmoke.soot = w.sootState; })
        .catch((error) => problems.push(`coal smoke: ${error.message}`));
    }
    const m = coalSmoke.mod;
    if (!m) return;
    const k = api.fire?.active ? 0 : m.smokeAt(coalSmoke.soot, walker.state.e, walker.state.n);
    if (k === null) return;   // the city has not laid its soot field yet
    const altitude = walker.state.flying ? Math.round((walker.state.altitude || 0) / 25) * 25 : 0;
    world.setCoalSmoke?.(m.smokeLook({ k, cover: world.clouds?.look?.cover ?? 0, altitude }));
  };
  // T-4957: and 1904's own thin haze over Prairie Avenue, written only when the eye's height changes.
  let avenueAir = null, avenueAt = null;
  if (YEAR === '1904') import('./coal-smoke-1871.js').then((m) => { avenueAir = m.avenueLook; }, (error) => problems.push(`avenue haze: ${error.message}`));
  const updateAvenueAir = () => {
    const altitude = walker.state.flying ? Math.round((walker.state.altitude || 0) / 25) * 25 : 0;
    if (!avenueAir || altitude === avenueAt) return;
    avenueAt = altitude;
    world.setCoalSmoke?.(avenueAir({ altitude }));
  };

  // Carry an arrival choice even when browser storage is unavailable.
  if (arrivalSoundSettings) {
    Object.assign(hud.settings, arrivalSoundSettings);
    const slider = document.getElementById('s-sound-master');
    if (slider) { slider.value = String(hud.settings.soundMaster); slider.dispatchEvent(new Event('input', { bubbles: true })); }
  }

  // The Evidence panel as a hub of topics rather than one scroll; it reorganises
  // the section's own static markup, so the mounts below keep their ids.
  let sourcesPromise = null;
  const openSources = () => {
    if (!sourcesPromise) sourcesPromise = import('./sources.js').then(({attachSources}) => attachSources({
      api, registry: loaded.registry, hud, popup, dataBase: bases.dataBase, root: document.getElementById('sources'),
      scene: loaded.scene.id ?? YEAR,
    })).then(view => { api.sources=view; return view; }).catch(() => {
      sourcesPromise=null;
      document.getElementById('sources').textContent='Sources could not load. Reopen this topic to retry.';
    });
    void sourcesPromise.then(view => { if (api.evidenceHub.topic === 'sources') view?.show(); });
  };
  hud.omitTabs(api.drawerOmitted.tabs);
  // T-3439: the stored Show choices for people and vehicles, before the first frame.
  if (hud.settings.people === 'hidden') setShownLayer('people', false);
  if (hud.settings.vehicles === 'hidden') setShownLayer('vehicles', false);
  // T-3614 (owner, 2026-11-16): "a small 3d hovering card floating over each person of what
  // their name is, clicking on the card brings up their detail" — in every year, for the town's
  // people, the drivers on their boxes and a jaunt's hosts and castmates, at any hour. One
  // instanced draw over one atlas (name-cards.js); Settings › Show › Name cards over people.
  // T-3731: the canvas's CSS height, read when it changes. Read every frame, `clientHeight`
  // forced a synchronous layout whenever the HUD had written to the page that frame:
  // about 2 ms a frame on the owner's weak test PC class, walking 1904. The same number.
  let canvasCssHeight = null;
  try {
    new ResizeObserver(() => { canvasCssHeight = renderer.domElement.clientHeight; }).observe(renderer.domElement);
  } catch { /* no ResizeObserver: read it each time, as before */ }
  api.nameCards = createNameCards({
    THREE, renderer, camera, tier: detailLevel, shown: hud.settings.nameCards !== false, grades: nameCardGrades(hud.settings),
    viewHeight: () => canvasCssHeight ?? renderer.domElement.clientHeight,
    // The card's edge and light: the person's grade in the Confidence view's colour for it.
    gradeColors: () => Object.fromEntries(['attested', 'inferred', 'reconstructed'].map((l) => [l, confidence.grade(l)?.color ?? null])),
    theme: () => {
      const css = getComputedStyle(document.documentElement);
      return cardTheme((k) => css.getPropertyValue(k), document.documentElement.dataset.skin ?? '');
    },
    list: () => namedFigures(),
  });
  /** Every named figure drawn about the visitor: the town's, the stages', the classmates'. */
  function namedFigures() {
    const out = [];
    for (const a of api.humans?.actors ?? []) {
      if (a.identity?.kind !== 'person' || !a.instance?.interaction?.selectable) continue;
      const name = a.person?.name ?? null;
      if (name) out.push({ key: a.id, actor: a, name, personId: a.personId, grade: gradeOf(a.person) });
    }
    for (const m of api.jauntStage?.named ?? []) if (m.name) out.push(m);
    // T-3816: and the fire night's scenes about the visitor in free roam.
    for (const m of api.fireScenes?.named ?? []) if (m.name) out.push(m);
    // T-3863: and the burnt district's people in the days after.
    for (const m of api.afterScenes?.named ?? []) if (m.name) out.push(m);
    // T-4175: and the ball players.
    for (const m of api.ballGame?.named ?? []) if (m.name) out.push(m);
    // T-3780: and classmates walking the town with the visitor, by first name.
    for (const m of api.classmates?.named ?? []) if (m.name) out.push(m);
    return out;
  }
  scene3d.add(api.nameCards.group);
  // A new appearance (Settings › Machine, or the dial) draws every card again in its colours.
  new MutationObserver(() => api.nameCards?.refresh()).observe(document.documentElement,
    { attributes: true, attributeFilter: ['data-skin', 'data-theme'] });
  // T-3331: Settings' own copy, so a later save keeps an hour set from code; then paint.
  timeState.hudSettings = hud.settings;
  paintTime();
  // T-3437: the HUD writes the scene's own day into the chip; a Season chosen before it
  // existed (the stored one, applied at boot) puts its own day back.
  paintChipDay(timeState.transient?.date);
  // The Trees setting is offered only where there are parkway trees to set (T-2473).
  document.getElementById('row-street-trees')?.toggleAttribute('hidden', !streetTrees.records.length);
  document.getElementById('row-season')?.removeAttribute('hidden');
  // T-2864: every year has its own day, so the choice says which one it is.
  const seasonDay = String(loaded.scene.target_date ?? '').match(/^(\d{4})-(\d{2})-(\d{2})/);
  const viewingDate = document.getElementById('s-view-day');
  if (seasonDay) {
    const picker = viewingDate;
    const select = document.getElementById('s-season');
    if (picker && select) {
      const row = document.getElementById('row-view-day');
      row.hidden = false;
      if (LANG === 'es') row.querySelector('span').textContent = 'Fecha de visita';
      picker.min = seasonDay[1] + '-01-01';
      picker.max = seasonDay[1] + '-12-31';
      picker.value = seasonState.date.slice(0,10);
      picker.title = LANG === 'es' ? 'Simulación estacional de la vegetación' : 'Seasonal simulation of the landscape';
      picker.addEventListener('change', () => {
        const day = viewingDay(picker.value, loaded.scene.target_date);
        // T-4398: at the fair a day of its season builds the fair for that day.
        if (fairScene && isFairDay(day) && timeNavMode() === 'town' && goFairDay(day)) return;
        if (!day || timeNavMode() !== 'town') {
          picker.value = seasonState.date.slice(0,10);
          return;
        }
        // Keep only the season preference between years. The exact day
        // belongs to this visit and survives temporary tour dates.
        pickedDay = day;
        select.value = seasonForDate(day);
        try { select.dispatchEvent(new Event('change', { bubbles: true })); }
        finally { pickedDay = null; }
      });
    }
    const day = new Date(Date.UTC(+seasonDay[1], +seasonDay[2] - 1, +seasonDay[3]))
      .toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
    document.getElementById('s-season')?.setAttribute('title', `A viewing choice: the scene is dated ${day}`);
    const summer = document.querySelector('#s-season option[value="summer"]');
    if (summer) summer.textContent = `Summer — ${spokenDay(seasonDate('summer', loaded.scene.target_date))}, full leaf`;
    // T-3437: and each other season names the day it shows (season.js SEASON_DAY).
    for (const [season, name, look] of [['spring', 'Spring', 'first leaf'], ['fall', 'Fall', 'turned leaves'], ['winter', 'Winter', 'snow, bare limbs']]) {
      const opt = document.querySelector(`#s-season option[value="${season}"]`);
      if (opt) opt.textContent = `${name} — ${spokenDay(seasonDate(season, loaded.scene.target_date))}, ${look}`;
    }
  }
  document.getElementById('row-lot-lines')?.toggleAttribute('hidden', !streetGrid.lotLines);
  api.evidenceHub = createEvidenceHub({
    root: hudRoot.querySelector('[data-panel="evidence"]'),
    omit: api.drawerOmitted.topics,
    onTopic: id => {
      if (id === 'sources') openSources();
      if (id === 'liberties') {
        // Drawn now if loaded (a card may have loaded it), else once it arrives (T-2834).
        if (api.liberties?.render) api.liberties.render();
        else void ensureLiberties().then((h) => h?.render?.());
      }
    },
    onTitle: (text, onBack) => hud.setTitle(text, onBack),
  });
  // The town summary used to be part of the loader. It now costs nothing on a
  // cold boot: the first visit to Evidence starts it, once, and the hub's
  // MutationObserver replaces the City tile's ellipsis when both files paint.
  let cityCensusPromise = null;
  const ensureCityCensus = () => {
    if (!cityCensusPromise && draws('residents')) {
      cityCensusPromise = mountCityCensus({
        dataBase: bases.dataBase,
        root: document.getElementById('city'),
        buildStamp: document.getElementById('gate-build')?.textContent.trim() || `build ${VERSION}`,
        onError: err => problems.push(`city census: ${err?.message || err}`),
      }).then((c) => { api.census = c; return c; });
    }
    return cityCensusPromise;
  };
  // T-2629: Settings › About — the build stamp, and the DEV mark on a dev build. The
  // preview's chrome is in the page's HTML before boot, so a paint now is the page's; the
  // section repaints whenever it is shown, and api.about.paint lets a test repaint it.
  api.about = { paint: () => paintAbout({ version: VERSION }) };
  api.about.paint();
  hud.onTabChange((tab) => {
    if (tab === 'settings') paintAbout({ version: VERSION });
    if (tab === 'evidence') {
      void ensureCityCensus();
      void ensureLiberties().then((h) => h?.render?.()); // the hub's tile counts the drawn list
      api.evidenceHub?.showHub?.({ keep: true });
    }
    if (tab === 'goto') hud.goTo?.refreshDistances?.();
  });

  // And the town's own law, which belongs to no attribute either. The 5 August 1835
  // ordinance fenced the ground the Trustees thought was built up closely enough to
  // burn — the only documented statement this project holds about where the built
  // town ended — and nothing is drawn in the scene for it, because a legal limit is
  // not a fence. The card carries it: pick a building and it says which side of the
  // line it stood on. A failed fetch leaves the row off rather than guessing a side.
  // It is 1835's law, so it rides 1835's cards and no other scene's (T-2609).
  api.ordinances = await loadOrdinanceLimits({ dataBase: bases.dataBase,
    sceneDate: loaded.scene.target_date ?? YEAR, problems });
  popup.setOrdinanceLimits(api.ordinances);

  // And a relation, which belongs to no attribute at all. A house or a man could hold
  // an agency for a company that never stood in this town — Hubbard & Co. insured
  // property against loss by fire for the Howard of New-York, and three weeks before
  // the scene date the agency left the house for one man. The register has held that
  // since T-0410 and no surface read it; the card carries it now (T-1041). A failed
  // fetch leaves the block off rather than claiming the house held nothing.
  api.agencies = await loadAgencies({ dataBase: bases.dataBase, problems });
  popup.setAgencies(api.agencies);

  // And what the GROUND claims, which no building can carry either: the surface
  // every one of them stands on is graded as carefully as they are, and said so
  // nowhere a visitor could read it.
  api.ground = await mountGround({
    mount: document.getElementById('ground'),
    dataBase: bases.dataBase,
    sceneId: loaded.scene.id ?? YEAR,
    problems,
  });

  // And WHO was living here. This layer had a reader already — a household
  // travels in its building's sidecar and the building card names it — which
  // is exactly why nobody noticed that a household with no attested residence
  // and no attested workplace attaches to no building and so reached no card
  // anywhere: ROADMAP K52. Nothing of it is drawn; this is the record, on a card.
  api.residents = !draws('residents') ? null : await mountResidents({
    mount: document.getElementById('residents'),
    noteMount: document.getElementById('residents-note'),
    dataBase: bases.dataBase,
    sceneId: loaded.scene.id ?? YEAR,
    problems,
  });
  const firms = firmCrosswalk(api.businessIndex);
  // A firm chip on a building card opens the firm in the drawer. Declared once
  // here, used by the popup and by both directories, so every route into a
  // business card lands the same way.
  const openBusiness = (businessId) => {
    hud.setPanel(true);
    hud.selectTab('businesses');
    api.businesses?.open?.(businessId);
  };
  popup.setBusinesses(firms.byStructure);

  // …and the same people as a DIRECTORY: one row a person, searchable and
  // filterable, with the way to the building they lived or worked at.
  if (draws('residents')) try { api.people = await mountPeople({
    mount: document.getElementById('people-directory'),
    people,
    registry: loaded.registry,
    dataBase: bases.dataBase,
    sceneId: loaded.scene.id ?? YEAR,
    onPersonSelected: rememberMomentPerson,
    onGoTo: (target) => { hud.setPanel(false); goToTarget(target); },
    // T-3404: a person placed in town now (Otis Bardwell on his wagon) is found there and
    // can be followed. Read when the card paints; the round is known before the model.
    inTown: (id) => placedInTown(id),
    // T-3573: at home now: Find and Follow bring them out (the card says so).
    atHome: (id) => !!atHome(id),
    onFollow: (id) => followPerson(id),
    // The drawer's head shows the person's name with a back control while a card is open.
    onTitle: (text, onBack) => hud.setTitle(text, onBack),
    // …and the firms the register puts them in, which the business layer knew
    // about them and their own card never said (T-1325).
    firmsByPerson: firms.byPerson,
    onBusiness: openBusiness,
    problems,
  });
  bootController.end('people');
  } catch (err) { bootController.fail('people', err); }
  else {
    bootController.end('people');
    // 1904 uses its existing scene-aware Navigator household card, never the
    // 1835 drawer/research joins. This does not populate a human scene layer.
    // T-3468 (owner, 2026-11-07: "all of the years should be consistent with the inspect
    // card"): 1812 too, whose people directory names its own residents_root as 1904's does.
    api.people = { open: openSceneDirectoryPerson };
  }

  // …and the town's FIRMS, which until now reached a visitor only through the
  // roof they stood in. 166 of the 196 the register knows have no roof here — 26
  // reach a landmark, 61 a street and no further, 79 could be placed nowhere at
  // all — and the one
  // thing this project will not do to make them visible is invent a building for
  // them. So they get a directory and a card: every firm findable by trade,
  // street, grade and how far the record could place it, and every limit printed.
  api.businesses = !draws('businesses') ? null : await mountBusinesses({
    mount: document.getElementById('businesses-directory'),
    index: api.businessIndex,
    registry: loaded.registry,
    dataBase: bases.dataBase,
    // The scene id the resident join is cached under: the business card reads the
    // SAME address book the person card does (T-1493), so it must ask for it by
    // the same key or fetch a megabyte twice.
    sceneId: loaded.scene.id ?? YEAR,
    onGoTo: (target) => { hud.setPanel(false); goToTarget(target); },
    // A proprietor the town holds a card for is one tap from their firm: the
    // People view already knows how to open them, so this only has to ask.
    onPerson: (personId) => {
      if (!draws('residents')) { void openPersonCard(personId); return; }
      hud.selectTab('people');
      api.people?.open?.(personId);
    },
    onTitle: (text, onBack) => hud.setTitle(text, onBack),
    problems,
  });

  // And what was LIVING here, which no building carries at all. The animal
  // records were researched to the scene date, graded, cited — and read by
  // nothing: ROADMAP K42 measured that no renderer source opened the directory
  // and the publish step did not copy it, so the layer stopped at the
  // repository. Nothing of it is drawn; this is the record, on a card.
  api.fauna = !draws('fauna') ? null : await mountFauna({
    mount: document.getElementById('fauna'),
    noteMount: document.getElementById('fauna-note'),
    dataBase: bases.dataBase,
    sceneId: loaded.scene.id ?? YEAR,
    problems,
  });

  // And what GROWS here, which flora.js has planted from the beginning and no
  // card has ever shown. The third time this project found a researched layer
  // reaching no reader, and the one that carries a finding of its own: nine of
  // the ten communities ask for more small plants than the sward lattice can
  // hold, and until this section the share a visitor actually stands in was
  // declared in docs/STATUS.md and nowhere a visitor reads.
  api.plants = !draws('flora') ? null : await mountPlants({
    mount: document.getElementById('plants'),
    noteMount: document.getElementById('plants-note'),
    dataBase: bases.dataBase,
    sceneId: loaded.scene.id ?? YEAR,
    problems,
  });

  // And what was researched and left out, which no building can carry because
  // the buildings that would carry it are the ones not standing here.
  // …and the third category, which neither of those can hold: researched, and
  // still open. One of the four is standing in the scene, so it cannot go on the
  // not-here list without that list becoming false.
  api.exclusions = !draws('exclusions') ? null : await mountExclusions({
    mount: document.getElementById('exclusions'),
    uncertainMount: document.getElementById('uncertain'),
    // …and what each of the two lists says it is, in the compiled document's own
    // words rather than a paraphrase typed into the markup beside it.
    standardMount: document.getElementById('exclusions-note'),
    uncertainStandardMount: document.getElementById('uncertain-note'),
    dataBase: bases.dataBase,
    sceneId: loaded.scene.id ?? YEAR,
    problems,
  });
  // And the open questions again, filtered to the building being inspected —
  // exactly as the liberties are, and for the same reason. One of the four is
  // standing in the scene, and the panel's entry for it promises that the
  // provenance card shows the claim carrying the doubt; the card is where a
  // visitor who walked up to that building would think to ask.
  if (api.exclusions) popup.setOpenQuestions(api.exclusions.uncertain);

  // …and the shape of what is known about the people themselves (T-1160). The
  // walkthrough can stand a visitor next to a named resident; only this says how
  // few of them there are, how thin each attribute is, and what the reconstruction
  // bands below still have to supply. Rendered from the generated profile, so a
  // resident pass that moves the layer moves this panel too.
  api.population = !draws('residents') ? null : await mountPopulation({
    mount: document.getElementById('population'),
    noteMount: document.getElementById('population-note'),
    dataBase: bases.dataBase,
    problems,
  });

  // …and the other half of the same question (T-1166). The profile says who the
  // sources name; the order book says how many people, households, businesses and
  // roofs the models say were here and the sources cannot, which ticket owes each
  // bucket, and how much of it has been built. It is the progress view of the three
  // reconstruction bands, filled by their own builds rather than by hand.
  api.orderBook = !draws('residents') ? null : await mountOrderBook({
    mount: document.getElementById('order-book'),
    noteMount: document.getElementById('order-book-note'),
    dataBase: bases.dataBase,
    problems,
  });

  // Apply the visitor's stored settings before the first frame, so nothing
  // visibly snaps a moment after load.
  // The visitor's stored level choices, before the first frame — otherwise a
  // returning visitor who had hidden the reconstructed town sees it flash in.
  hud.applyHidden();
  // T-2649 (§09, §10): the Confidence view's legend chip under the year chip, shown while the
  // view is not Normal; a tap opens the app. It paints from the HUD and the renderer's view
  // each time either says the view moved, so after the colouring is restored on the way in
  // it is already right.
  api.confidenceLegend = createConfidenceLegend({ el: document.getElementById('conf-legend'), hud, view: confidence,
    open: () => { void navigatorUi?.select('confidence', { focus: true }); } });

  camera.fov = hud.settings.fov;
  camera.updateProjectionMatrix();
  applySharpness(crashGuard.state.stepdown?.quality || resolveSharpness(hud.settings.quality, coarse, qualityGuess));
  drawingQuality = crashGuard.state.stepdown?.quality || resolveSharpness(hud.settings.quality, coarse, qualityGuess);
  applyPacing(resolvePacing(hud.settings, weakDesktop));
  streets.setLegibilityAid(hud.settings.roadAid);
  world.setBrightness(hud.settings.brightness);
  navigation.setCompassVisible(hud.settings.compass);
  navigation.setMapVisible(hud.settings.overviewMap);
  navigation.setStreetVisible(hud.settings.streetNames);
  navigation.setUnits(hud.settings.units);
  // T-2741: the compass's own street button is the Settings toggle, from the HUD.
  document.getElementById('street-toggle')?.addEventListener('click', () => {
    hud.setToggle('streetNames', !hud.settings.streetNames);
  });
  // Today's streets (data/modern/streets.json, the City's centrelines), in every year.
  // Off the boot path: until they land the readout says no street, and a failed fetch
  // leaves it saying so rather than holding the scene.
  // Both today's streets and the Today window go through the year's registration
  // (today-register.js): the scene's ground and today's map lined up on surviving street
  // crossings and the fort's site, so "today" names the place the scene shows.
  const todayRegister = createRegistration(loaded.scene.id ?? YEAR);
  void loadModernStreets(bases.dataBase, { toScene: todayRegister.toScene }).then((m) => {
    if (!m) { problems.push('modern streets: data/modern/streets.json did not load — today\'s names are not shown'); return; }
    navigation.setModern(m);
    api.modernStreets = m;
  });
  // T-3601: the Today window — Google Street View, today, from where you stand. Its keys
  // (the TODAY tag, its own close and expand) store the choice as Settings › Show does.
  const todayView = createTodayView({
    register: todayRegister,
    onShownChange: (on) => hud.setToggle('todayView', on),
    onExpandedChange: (big) => { hud.settings.todayViewBig = big; hud.setToggle('todayView', hud.settings.todayView); },
  });
  todayView.setExpanded(hud.settings.todayViewBig === true, { quiet: true });
  todayView.setShown(hud.settings.todayView === true, { quiet: true });
  api.todayView = todayView;

  // ---- input ------------------------------------------------------------ //

  const intent = createIntent();
  const backends = createBackendSwitch(intent);
  // T-2614: CLICK TO ENGAGE LOOK belongs to the desktop backend only.
  backends.onChange(name => gesture.setLook({ backend: name }));

  // The travel controller: instantly, on foot, by wagon, on horseback, or flying.
  // It writes the shared intent the way a backend does, so the walker keeps its
  // collision and terrain honesty whoever is steering — see travel.js.
  /**
   * T-3531 (the owner, 2026-11-09: "instead of flying if someone is across the river could we
   * by default take the nearest boat? ... if taking a boat is not possible or would take more
   * than say 30 seconds", fly instead): of the boats drawn up on the visitor's side, the one
   * whose walk to it, crossing and walk on from the far landing is quickest, taken only when
   * the walk to it is no more than BOAT_WALK_S at the ride's pace (a boat a short walk away is
   * taken, one far up the river is not, and the ride flies).
   */
  const BOAT_WALK_S = 30;
  function boatway(from, to, { speed = 1.8, plan } = {}) {
    if (!crossings?.boats?.length || crossings.riding || typeof plan !== 'function') return null;
    const len = (a, pts) => { let d = 0, pe = a.e, pn = a.n; for (const [e, n] of pts) { d += Math.hypot(e - pe, n - pn); pe = e; pn = n; } return d; };
    const near = crossings.boats
      .map((entry) => ({ entry, side: entry.boat.banks[entry.bank], far: entry.boat.banks[entry.bank === 'a' ? 'b' : 'a'] }))
      .filter((c) => c.side?.stand && c.far?.stand)
      .map((c) => ({ ...c, d: Math.hypot(c.side.stand[0] - from.e, c.side.stand[1] - from.n) }))
      .filter((c) => c.d / speed <= BOAT_WALK_S * 1.6)
      .sort((x, y) => x.d - y.d).slice(0, 4);
    let best = null;
    for (const c of near) {
      const stand = { e: c.side.stand[0], n: c.side.stand[1] };
      const a = plan(from, stand);
      if (!a?.points?.length) continue;
      const walkA = len(from, a.points) / speed;
      if (walkA > BOAT_WALK_S) continue;
      const b = plan({ e: c.far.stand[0], n: c.far.stand[1] }, to);
      if (!b?.points?.length) continue;
      const total = walkA + crossings.crossingSeconds(c.entry) + len({ e: c.far.stand[0], n: c.far.stand[1] }, b.points) / speed;
      if (!best || total < best.total) best = { ...c, total };
    }
    if (!best) return null;
    const thing = crossings.thingOf(best.entry);
    return {
      name: best.side.name,
      stand: best.side.stand,
      seconds: best.total,
      cross(done) {
        const started = interactions.act(thing, 'cross');
        if (!started?.ok) { hud.say(started?.why ?? 'The boat cannot cross now'); done(false); return; }
        const off = interactions.on((t, event) => {
          if (t !== thing || (event !== 'done' && event !== 'refused')) return;
          off();
          // The landing is put down on the next frame (crossings.holdVisitor); go on after it.
          setTimeout(() => done(event === 'done'), 120);
        });
      },
    };
  }
  // T-3734 (the owner, 2026-11-23: "when you fly ... you will often clip fly though a building
  // or chimney ... you should fly over or around"): what a flight must clear. Every drawn
  // structure's whole box (chimneys, towers, cresting) over its footprint, and the context
  // city's stand-ins, indexed once and again only when the drawn set changes.
  // Each drawn structure's box in the world: its top, its foot and its plan rectangle (T-3734; T-4037
  // reads the tops too, for the walls the town's sounds are heard through).
  function drawnBoxes() {
    const corner = new THREE.Vector3(), out = new Map();
    for (const [id, box] of Object.entries(buildings.instanceBounds())) {
      const matrix = buildings.matrixOf(id);
      if (!matrix) continue;
      let top = -Infinity, bottom = Infinity;
      const rect = [];
      for (const [x, z] of [[box.min[0], box.min[2]], [box.max[0], box.min[2]], [box.max[0], box.max[2]], [box.min[0], box.max[2]]]) {
        corner.set(x, box.max[1], z).applyMatrix4(matrix); top = Math.max(top, corner.y); rect.push([corner.x, -corner.z]);
        corner.set(x, box.min[1], z).applyMatrix4(matrix); bottom = Math.min(bottom, corner.y);
      }
      out.set(id, { top, bottom, rect });
    }
    return out;
  }
  const drawnStamp = () => `${Object.keys(buildings.instanceBounds()).length}|${contextCity?.census?.buildings ?? 0}|${contextCity?.group?.uuid ?? ''}|${crownsEpoch()}`;
  const skyline = createSkyline({
    ground: (e, n) => walker.surfaceAt?.(e, n) ?? terrain.surfaceHeight(e, n),
    stamp: drawnStamp,
    sources: () => {
      const outlines = new Map();
      for (const f of footprints) { if (!outlines.has(f.id)) outlines.set(f.id, []); outlines.get(f.id).push(f.pts); }
      const list = [];
      for (const [id, { top, bottom, rect }] of drawnBoxes()) {
        const own = outlines.get(id);
        // A structure with no walls of its own (a bridge, a pen) counts only where it stands tall.
        if (own) for (const pts of own) list.push({ pts, top });
        else if (top - bottom > 4) list.push({ pts: rect, top });
      }
      for (const o of contextCity?.skyline?.() ?? []) list.push(o);
      // T-4165 (A4): and the trees: flights cleared roofs and passed through crowns.
      for (const c of liveCrowns()) if (c.top - (terrain.surfaceHeight(c.e, c.n) ?? 0) > 3) list.push(c);
      return list;
    },
  });
  api.skyline = skyline;
  // T-4037 (the owner, 2026-12-06, from The Dark Mod's sound through areas and portals): the walls
  // the town's sounds are heard through (sound-walls.js). The buildings' outlines and tops, the
  // stockades as enclosures, each structure's doors and gates from Interact, a covered tunnel and a
  // closed cab as places of their own; the 1871 city's own index for its thousands of rows.
  void import('./sound-walls.js').then(({ createSoundWalls, openness }) => {
    const pointOf = (at) => (Array.isArray(at) ? { e: at[0], n: at[1] } : at && Number.isFinite(at.e) ? { e: at.e, n: at.n } : null);
    api.soundWalls = createSoundWalls({
      // The scene's own structures, again as their models load (their tops are the drawn boxes').
      stamp: () => `${footprints.length}|${footprints.wallsVersion ?? 0}|${Object.keys(buildings.instanceBounds()).length}`,
      obstacles: () => {
        const boxes = drawnBoxes(), list = [];
        for (const f of footprints) {
          if (f.ground) continue;
          list.push({ id: f.id, pts: f.pts, top: boxes.get(f.id)?.top, kind: Array.isArray(f.walls) ? 'enclosure' : 'building' });
        }
        return list;
      },
      // The context rows, apart: thousands, indexed once per context build.
      contextStamp: () => (typeof contextCity?.footprintsNear === 'function' ? 'near' : contextCity?.group?.uuid ?? ''),
      context: () => (typeof contextCity?.footprintsNear === 'function' ? [] : contextCity?.skyline?.() ?? []),
      near: (e, n) => (typeof contextCity?.footprintsNear === 'function' ? contextCity.footprintsNear(e, n) : null),
      openings: (id) => {
        const out = [];
        for (const t of interactions.list) {
          if (t.structureId !== id || (t.kind !== 'door' && t.kind !== 'gate')) continue;
          const p = pointOf(t.at);
          if (p) out.push({ ...p, open: openness(t) });
        }
        return out;
      },
      special: (eye) => {
        const ride = api.townTransport?.ride;
        if (ride?.inCab) {
          const door = ride.actor?.assembly?.door;
          return { kind: 'cab', id: `cab:${ride.actor?.id ?? ''}`, openings: door ? [{ e: eye.e, n: eye.n, open: Number.isFinite(door.fraction) ? door.fraction : door.state === 'open' ? 1 : 0 }] : [] };
        }
        return api.tunnels1871?.soundPlace?.(eye) ?? null;
      },
      groundAt: (e, n) => terrain.surfaceHeight(e, n),
    });
  }).catch(() => { api.soundWalls = null; });
  travel = createTravel({
    walker, intent, hud, settings: hud.settings, router, terrain, footprints,
    focusPoint, structurePosition, clearance: skyline,
    // Where a ride or a flight ends: the framed stand-off, the same one Go to uses.
    // T-3022: the arrival opens the building in Inspect where it can, so frame for that.
    // (A ride says `card: false` when it opens nothing; any other ride opens the building.)
    standFor: (id, options) => framing(id, { ...options, card: options?.card === false ? false : arrivalPanel(id) }),
    registry: loaded.registry,
    frame: (id, options) => frame(id, { ...options, card: options?.card === false ? false : arrivalPanel(id) }),
    teleport: (where) => walker.teleport(where),
    goToAnchor: (id) => api.goTo(id),
    setFly: (on) => hud.setFly(on, { announce: false }),
    // T-3405: a walk through the fort opens its gates as it reaches them.
    gates: { along: (points) => gatesOnRoute(fortGates.gates, points).map((g) => ({
      at: g.at,
      blocks: () => !(g.state === 'open' && !g.running),
      open: () => { if (g.state !== 'open' && !g.running) interactions.act(g, 'open'); },
    })) },
    tickWorld: (dt) => interactions.update(dt),
    // T-3531: across water no street crosses (1812's river), the nearest boat this side.
    boatway: (from, to, opts) => boatway(from, to, opts),
    // Arriving is what opens the card: the menu closes, the building's card opens.
    onArrive: (id) => {
      hud.setPanel(false); openBuilding(id); lastArrival = { id, e: walker.state.e, n: walker.state.n };
      // T-4118: the Log book's places, a Go to that arrived.
      notePlace('arrived', id);
    },
    // T-4031: Guide me draws the way to the place's walking stand; the visitor walks it.
    guideTo: (target, to, callbacks) => guideMe.start({ ...to, label: guideLabel(target) }, callbacks),
  });
  api.travel = travel;
  // T-4031 — Guide me (js/guide-me.js): the way planned by the router a walking ride uses, drawn
  // on the round map and the Navigator's Map, a chip over the hint with the turn and the distance
  // left, planned again when the visitor strays, cleared on arrival, by its key or by Esc.
  const guideLabel = (target) => target?.label
    ?? (target?.kind === 'structure' ? sceneTitle(loaded.registry, target.id) : null) ?? target?.name ?? null;
  const guideChip = mountGuideChip({ parent: document.getElementById('hud-bottom'), onCancel: () => guideMe.cancel('button') });
  const guideMe = createGuide({
    plan: (from, to) => { router.prepare?.(from, to); return router.plan(from, to, { mode: 'walk' }); },
    where: () => ({ e: walker.state.e, n: walker.state.n, bearingDeg: walker.bearingDeg }),
    say: (text) => hud.say(text),
    units: () => hud.settings.units,
    flying: () => !!walker.state.flying,
    onChange: (view) => { guideChip.paint(view); navigation.setGuide(view ? guideMe.routeAhead() : null); },
  });
  api.guide = guideMe;
  // Esc (B on a controller) clears it when nothing else is open to take the key: taken in the
  // capture phase, before a card or the drawer closes on the same press and leaves it free.
  window.addEventListener('keydown', (e) => {
    if (!guideMe.active || e.defaultPrevented || e.key !== 'Escape' || isTyping(e.target) || e.target?.closest?.('dialog.encounter')) return;
    if (gateOpen || document.querySelector('dialog[open], .pic-viewer:not([hidden])')
      || popup.openId || hud.panelOpen() || navigation.fullOpen || (navigatorUi?.level ?? 0) > 0
      || nearbyMenu?.active || e.target?.closest?.('#jaunt-panel, .nearby-menu, .tale-card, #navigator')) return;
    e.preventDefault();
    guideMe.cancel('escape');
  }, { capture: true });
  // T-4188: the tracker at the top left (js/tracker.js) holds a trek's banner and the travel
  // bar, beside the Navigator's rail; made before the treks so their banner is born in it.
  try { api.tracker = mountTracker(); } catch (error) { problems.push(`tracker: ${error.message}`); }
  // T-4123 — Treks (js/treks-host.js; Kevin, 2026-12-09): short walks with goals, read from
  // data/treks/<year>.json. The visitor walks; the trek gives street-name directions, keeps the
  // time and the stars, and asks "End trek?" on Esc. Loaded after the town, in a year with treks.
  api.treks = null;
  if (TREK_YEARS.has(String(YEAR))) {
    Promise.all([import('./treks-host.js'), import('./trek-chime.js')]).then(([{ mountTreks }, { createTrekChime }]) => mountTreks({
      dataBase: bases.dataBase, year: String(YEAR), walker, router, scene: scene3d,
      // Reuse Photo Hunt's ownership, rights, credit and thumbnail checks. Only read
      // the catalogue when a goal actually asks the visitor to compare a picture.
      pictureFor: async (id) => {
        const doc = await ensurePictures();
        if (!doc) { picturesPromise = null; return null; }
        destinations.addPhotos(doc);
        return huntRounds(doc, destinations, huntDay(), YEAR).find(round => round.id === id);
      },
      say: (text) => hud.say(text), units: () => hud.settings.units, streetLines: contextStreetLines,
      groundAt: (e, n) => walker.surfaceAt?.(e, n) ?? terrain.surfaceHeight(e, n),
      // The switching engine on North Water Street (trains_1871.json locals): aboard it, and where it is.
      // T-4409: the fairs' rides, read off the ride the visitor is aboard (transit-ride.js `aboard`):
      // the Sky Ride's rocket cars, the island's Greyhound auto-liner, the Flying Turns, and 1893's
      // Ferris Wheel (ferris-ride-1893.js). A fair board goal's light stands at its stop (`at`).
      vehicles: () => {
        const seat = api.transitRide?.aboard ?? null;
        return {
          switching_engine: !!api.trainRide?.active && api.trainRide.car?.tripId === 'cnw_north_water',
          sky_ride: seat?.word === 'Sky Ride car',
          island_bus: seat?.word === 'bus' && /island/i.test(seat.name ?? ''),
          mainland_bus: seat?.word === 'bus' && /mainland/i.test(seat.name ?? ''),
          flying_turns: seat?.word === 'bobsled',
          ferris_wheel: !!api.ferrisRide?.active,
          chrysler_test_car: seat?.word === 'test car',
          ice_railway: seat?.word === 'ice sled',
          captive_balloon: seat?.word === 'balloon',
          intramural: seat?.word === 'Intramural train',
        };
      },
      vehicleAt: (kind) => kind === 'ferris_wheel' ? api.ferrisRide?.waypoint() : (kind === 'switching_engine'
        ? api.trains1871?.snapshot?.().shown?.find((x) => x.id === 'cnw_north_water')?.at ?? null : null),
      busy: () => gateOpen || travel.state.phase !== 'idle',
      othersOpen: (e) => !!(gateOpen || document.querySelector('dialog[open], .pic-viewer:not([hidden]), .trek-modal')
        || popup.openId || hud.panelOpen() || navigation.fullOpen || (navigatorUi?.level ?? 0) > 0
        || nearbyMenu?.active || e.target?.closest?.('#jaunt-panel, .nearby-menu, .tale-card, #navigator')),
      // A trek takes the town as it stands before the fire: a ride, Guide me, a jaunt and a roam give way.
      beforeStart: () => {
        travel.stop('replaced'); guideMe.cancel('replaced'); navigatorUi?.dock();
        if (jauntRuntime?.state?.jaunt && jauntRuntime.state.phase !== 'outcome') jauntRuntime.explore();
        fireRoam.bar?.close(); afterRoam.bar?.close();
      },
      // The keepsake goes in the year's Daybook, beside the jaunts' (Wayfinding).
      award: (jaunt) => api.jaunts.daybook().then((book) => book?.award?.(jaunt, { completion_eligible: true })),
      setRoute: (points) => navigation.setGuide(points ?? (guideMe.active ? guideMe.routeAhead() : null)),
      // T-4153: a soft bell at each goal, on the Effects level (silent while sound is off).
      chime: createTrekChime({ sound: () => api.sound ?? null }),
    })).then((treks) => {
      api.treks = treks;
      // T-4409: Home offers them beside Free roam (index.html #welcome-treks).
      const homeBtn = document.getElementById('welcome-treks');
      if (homeBtn && treks?.list?.length) { homeBtn.hidden = false; homeBtn.closest('.welcome-actions')?.setAttribute('data-treks', ''); }
      const id = new URLSearchParams(location.search).get('trek');
      if (treks && id) void treks.start(id, { jump: true });
    }).catch((error) => { problems.push(`treks: ${error.message}`); });
  }
  // The stored pace and travel mode, through the one function that writes WALK
  // (the slider values used to be copied into WALK by hand a few lines up).
  travel.setMode(hud.travelModeNow ?? hud.settings.travelMode); // T-4118: Fly over is Expert's
  travel.setHeadBob(hud.settings.headBob !== false);
  travel.applyPace();

  const pointerlock = createPointerLockBackend({
    intent,
    domElement: canvas,
    onLockChange: (locked) => {
      hud.setLocked(locked);
      gesture.setLook({ locked });
      // A card opening lets the pointer go on purpose (T-2954): the card is the message.
      // T-3749: a controller taking over lets the pointer go too; it has its own look.
      if (!locked && !cardTookPointer && backends.active !== gamepad) hud.say('Pointer released — click the view to look around again');
      cardTookPointer = false;
    },
    holding: () => !!popup.openId && !gateOpen,
    inspecting: () => !gateOpen && inspectingByHand(),
    // T-3563: Settings › Display › Mouse sensitivity, read each frame.
    lookSpeed: () => hud.settings.lookSpeed,
    // Cloud play (tools/stream): the stream cannot pass the pointer lock to the player's
    // browser, so the look is a drag. The machine opens the year with ?look=drag.
    dragLook: params.get('look') === 'drag',
    // The first drag is the look engaged: the tag goes, as it does on the first lock.
    onDragLook: () => { gesture.setLook({ locked: true }); gesture.setLook({ locked: false }); },
  });
  if (pointerlock.dragLook) {
    const tag = document.getElementById('look-tag');
    if (tag) tag.textContent = 'Drag to look around';
  }

  const touch = createTouchBackend({
    intent,
    domElement: canvas,
    ui: {
      layer: document.getElementById('touch-layer'),
      stick: document.getElementById('stick'),
      knob: document.getElementById('stick-knob'),
      risePad: document.getElementById('rise-pad'),
      riseUp: document.getElementById('rise-up'),
      riseDown: document.getElementById('rise-down'),
    },
    onViewport: () => resize(),
    // T-2653: Move › Comfort's snap-turn, read on each drag so a change takes at once.
    snapTurn: () => !!hud.settings.snapTurn,
    // T-3563: Settings › Display › Look sensitivity, read on each drag.
    lookSpeed: () => hud.settings.lookSpeed,
  });

  let gateOpen = true;
  let enteredWorld = false;

  /**
   * T-3749: a game controller (js/controls/gamepad.js). It is polled each frame before the live
   * backend's turn: in the town it takes over as the backend the way a touch or a key does; on
   * the arrival screen, a card, Settings or a key it put focus on, it drives the page instead.
   */
  const gamepad = createGamepadBackend({
    onCamera: cameraAvailable ? () => cycleCamera?.() : null,
    intent, backends,
    lookSpeed: () => hud.settings.lookSpeed,
    gateOpen: () => gateOpen,
    menuOpen: () => !!popup.openId || hud.panelOpen() || !!nearbyMenu?.active || inspectingByHand(),
    paused: () => !!(xrMode?.presenting || windowMode?.on),
    signature: () => {
      try {
        return `${popup.openId ?? ''}|${hud.panelOpen()}|${navigatorUi?.level ?? ''}|${inspectingByHand()}|`
          + `${document.getElementById('gate')?.dataset.region ?? ''}|${gateOpen}`;
      } catch { return ''; }
    },
    say: (line) => hud.say(line),
    driving: () => !!rideViewNow(), // T-4118: driving or riding anything, Y steps the view
  });
  api.gamepad = gamepad;
  mountControllerHud(document);
  mountControllerSetup(document.querySelector('[data-controller-setup]'));
  window.addEventListener('keydown', (event) => {
    if (event.code !== 'KeyK' || event.repeat || event.metaKey || event.ctrlKey || event.altKey || isTyping(event.target) || gateOpen) return;
    event.preventDefault(); controller.set('help', !controller.prefs.help);
  });

  // Exactly one backend is live. Whichever device the visitor actually uses
  // wins, switched by the first real event of that kind — a laptop with a
  // touchscreen must not end up driving both.
  // The arrival and welcome are menus, so neither movement backend is live.
  window.addEventListener('pointerdown', (e) => {
    if (gateOpen || xrMode?.presenting || windowMode?.on || e.target.closest?.('#jaunt-panel, .pic-viewer')) return;
    if (e.pointerType === 'touch') backends.activate(touch);
    else if (e.pointerType === 'mouse') backends.activate(pointerlock);
  }, { capture: true });
  // The owner, 2026-12-07 ("no control and could not get it back"): a walking key lets go of
  // a held card, as Esc or a click on the town does (T-2954), and is the first step. Ahead of
  // the capture below, which then sees the town's key (controls/keyboard.js createWalkRelease).
  window.addEventListener('keydown', createWalkRelease({
    enabled: () => !gateOpen && !xrMode?.presenting && !windowMode?.on,
    held: () => { try { return !!popup.openId || inspectingByHand(); } catch { return false; } }, // still booting
    release: () => {
      if (popup.openId) { popup.close(); return true; }
      return dismissWalkUpCard(); // back to where the Navigator was, without taking focus
    },
  }), { capture: true });
  // T-3658: rail arrows and native button keys belong to the focused UI, before
  // its own bubbling handler runs. An open Navigator does not stop world keys.
  window.addEventListener('keydown', createDesktopKeyCapture({
    enabled: () => !gateOpen && !xrMode?.presenting && !windowMode?.on,
    holding: () => !!popup.openId,
    inspecting: () => !gateOpen && inspectingByHand(),
    activate: () => backends.activate(pointerlock),
    lock: () => pointerlock.lock(),
  }), { capture: true });

  /**
   * T-3575: Enter VR (js/controls/xr.js). The key shows only where the browser offers a
   * headset; the session is the input backend while it runs and hands back to the
   * page's own controls when it ends.
   */
  const vrKey = document.getElementById('btn-vr');
  const xrOptions = {
    THREE, renderer, walker, intent, backends,
    fallback: () => (gateOpen ? null : (coarse ? touch : pointerlock)),
    setFly: (on) => hud.flyByHand(on), // T-4118: a take-off by hand waits for Expert mode
    scale: vrScale({ headset, search: location.search }),
    onChange: (on) => {
      vrKey?.setAttribute('aria-pressed', String(on));
      if (vrKey) { vrKey.textContent = on ? 'Exit VR' : 'VR'; vrKey.setAttribute('aria-label', on ? 'Exit VR' : 'Enter VR'); }
      blackbox.log(on ? 'vr' : 'vr-end');
      if (!on) { visualClockReset = true; resize(); hud.say('Back from the headset'); }
    },
  };
  // T-3627: the session half (controls/xr.js) loads only where the browser offers a headset, and
  // before the key is shown, so Enter VR still starts the session from the click itself.
  let xrSession = null, xrLoad = null;
  const loadXR = () => xrLoad ??= import('./controls/xr.js')
    .then(({ createXRMode }) => (xrSession = createXRMode(xrOptions)))
    .catch((error) => { xrLoad = null; throw error; });
  const xrMode = {
    get presenting() { return !!xrSession?.presenting; },
    get session() { return xrSession; },
    /** Whether this browser offers a headset at all (and then the session half is loaded). Never rejects. */
    async supported() {
      let ok = false;
      try { ok = !!(navigator.xr && await navigator.xr.isSessionSupported('immersive-vr')); } catch { ok = false; }
      return ok && loadXR().then(() => true, () => false);
    },
    enter: () => (xrSession ? xrSession.enter() : loadXR().then((mode) => mode.enter(), () => false)),
    exit: () => xrSession?.exit(),
    sync: () => xrSession?.sync(),
  };
  api.xr = xrMode;
  xrMode.supported().then((ok) => { if (vrKey) vrKey.hidden = !ok; });
  vrKey?.addEventListener('click', () => {
    if (xrMode.presenting) { xrMode.exit(); return; }
    windowMode.stop();
    hud.say('In the headset: left stick walks where you look, right stick turns, A or X flies; no controller, tap to walk');
    xrMode.enter().then((ok) => { if (!ok) hud.say('The headset could not start VR here'); });
  });

  /**
   * T-3577: Window mode (js/controls/window.js) — the device's location sets the visitor
   * down where they stand, its compass and motion sensors turn the view. Offered on a
   * touch device (a phone or tablet, the owner's iPad) or where `?window-at=` names a
   * spot; a computer sees nothing new.
   */
  const windowKey = document.getElementById('btn-window');
  // Recenter, beside it while the window is open: the compass and the GPS taken afresh.
  const recenterKey = document.getElementById('btn-window-recenter');
  const windowMode = createWindowMode({
    THREE, walker, intent, backends, datum: loaded.datum, surface: canvas,
    fallback: () => (gateOpen ? null : (coarse ? touch : pointerlock)),
    inBounds: (e, n) => terrain.inBounds(e, n),
    say: (line) => hud.say(line),
    search: location.search,
    // The GPS glide walks at a person's pace whatever the Walk pace slider says (window.js).
    walkSpeed: () => WALK.speed,
    onChange: (on) => {
      windowKey?.setAttribute('aria-pressed', String(on));
      if (recenterKey) recenterKey.hidden = !on;
      blackbox.log(on ? 'window' : 'window-end');
      if (on) { travel.stop('input'); hud.setFly(false, { announce: false }); offerOnsite(); }
      else { onsite?.end(); hud.say('Window closed'); }
    },
  });
  api.window = windowMode;

  /**
   * T-3674: the on-site tour (js/onsite.js, its card js/onsite-view.js) — in 1904, Window mode
   * offers a walk on today's Prairie Avenue to the Glessner House: each stop's distance and
   * direction from the fix, arrival inside a radius scaled to the fix's accuracy, and a fix off
   * the tour's ground held where the visitor stands. The card and its data load the first time
   * Window mode starts in that year, never at boot.
   */
  // The tour's year is onsite.js's ONSITE_YEAR, said here so the boot imports nothing of it
  // (tools/check_onsite_tour.mjs holds the two equal).
  const ONSITE_YEAR = '1904';
  let onsite = null, onsiteLoad = null, onsiteData = null, onsiteUnwatch = null;
  const loadOnsite = () => onsiteLoad ??= import('./onsite-view.js')
    .then(({ mountOnsite }) => (onsite = mountOnsite(document.body, {
      load: () => onsiteData ??= fetch(new URL('onsite/prairie_1904.json', bases.dataBase), { cache: 'no-cache' })
        .then((res) => { if (!res.ok) throw new Error(`${res.status}`); return res.json(); })
        .catch((err) => { onsiteData = null; problems.push(`onsite/prairie_1904.json: ${err.message} — the on-site tour is not offered`); throw err; }),
      toLocal: (lat, lon) => toLocalLL(lat, lon, loaded.datum),
      heading: () => walker.bearingDeg,
      where: () => ({ e: walker.state.e, n: walker.state.n }),
      lastFix: () => windowMode.lastFix,
      pinned: windowMode.pinned,
      openHouse: (id) => pick(id),
      say: (line) => hud.say(line),
      onRun: (running) => {
        blackbox.log(running ? 'onsite' : 'onsite-end');
        onsiteUnwatch?.(); onsiteUnwatch = null;
        if (running) onsiteUnwatch = windowMode.watchFix((fix, at) => onsite.fix(fix, at));
      },
    })))
    .catch((error) => { onsiteLoad = null; problems.push(`on-site tour: ${error.message}`); return null; });
  function offerOnsite() {
    if (String(loaded.scene.id ?? YEAR) !== ONSITE_YEAR) return;
    void loadOnsite().then((o) => { if (o && windowMode.on && !o.running) o.offer(); });
  }
  api.onsite = { get state() { return onsite?.state ?? null; }, get running() { return !!onsite?.running; },
    offer: offerOnsite, end: () => onsite?.end() };
  if (windowKey) windowKey.hidden = !((coarse || windowAt(location.search)) && windowMode.supported());
  windowKey?.addEventListener('click', () => {
    if (windowMode.on) { windowMode.stop(); return; }
    if (xrMode.presenting) return;
    windowMode.start();
  });
  recenterKey?.addEventListener('click', () => windowMode.recenter());

  canvas.addEventListener('click', (ev) => {
    if (backends.active !== pointerlock || gateOpen) return;
    // Drag look (cloud play): the end of a drag is not a click; a plain click picks what is
    // under it, as a tap does, since there is no crosshair to inspect down.
    if (pointerlock.dragLook) {
      if (pointerlock.dragged) return;
      const r = canvas.getBoundingClientRect();
      const at = new THREE.Vector2(((ev.clientX - r.left) / r.width) * 2 - 1, -((ev.clientY - r.top) / r.height) * 2 + 1);
      if (clickClosesNearby(at)) return; // Kevin 2026-12-11: the same click closes what it opened
      if ((popup.openId || inspectingByHand()) && switchPersonCard(at)) return;
      if (popup.openId) { popup.close(); return; }
      if (inspectingByHand()) { releaseInspect(); return; }
      if (api.readables?.card?.open) { api.readables.close(); return; }
      if (clickClosesPersonCard(at)) return;
      inspect(at, { by: 'hand' });
      return;
    }
    // Kevin 2026-12-11 ("click on them again and close dismiss that"): with the mouse free, a
    // click on the person (or thing) whose menu is up, or whose card a click opened, puts it
    // away, and the same click takes the look back, as a click with a building's card open does.
    if (!pointerlock.isLocked) {
      const r = canvas.getBoundingClientRect();
      const ndc = new THREE.Vector2(((ev.clientX - r.left) / r.width) * 2 - 1, -((ev.clientY - r.top) / r.height) * 2 + 1);
      if (clickClosesNearby(ndc) || clickClosesPersonCard(ndc)) { pointerlock.lock(); return; }
    }
    // T-3614: with the mouse free, a click on a person's name card opens their card, where a
    // click anywhere else takes the look (a touch tap reaches the same card through Interact).
    if (!pointerlock.isLocked && api.nameCards?.shown) {
      const r = canvas.getBoundingClientRect();
      const ndc = new THREE.Vector2(((ev.clientX - r.left) / r.width) * 2 - 1, -((ev.clientY - r.top) / r.height) * 2 + 1);
      if (api.nameCards.pickAt(ndc)) { inspect(ndc, { by: 'hand' }); return; }
    }
    // The teen playtest (2026-12-05): a click on another person with a card open opens
    // theirs at once, rather than only putting the first card away.
    if (!pointerlock.isLocked && (popup.openId || inspectingByHand() || personCardOpen())) {
      const r = canvas.getBoundingClientRect();
      if (switchPersonCard(new THREE.Vector2(((ev.clientX - r.left) / r.width) * 2 - 1, -((ev.clientY - r.top) / r.height) * 2 + 1))) return;
    }
    // A click on the scene with a card open is the release (T-2954): the card goes and
    // the same click takes the look back.
    if (popup.openId) popup.close();
    else if (inspectingByHand()) releaseInspect(); // T-3022: Inspect, the same
    else if (api.readables?.card?.open) api.readables.close(); // T-4033: a document's card, the same
    if (!pointerlock.isLocked) pointerlock.lock();
  });

  // A card Examine opened from the Nearby menu (People, Inspect or the floating card):
  // Esc puts it away and goes back to the menu on the right (T-3978), before the older
  // drawer handlers close the device. A story or question card keeps its own Esc.
  window.addEventListener('keydown', (event) => {
    if (!nearbyMenu?.reading || event.defaultPrevented || event.key !== 'Escape' || isTyping(event.target)
        || event.target?.closest?.('#nearby-panel, .tale-card')
        || document.querySelector('dialog[open], .pic-viewer:not([hidden])')) return;
    event.preventDefault(); event.stopPropagation(); nearbyMenu.back();
  }, { capture: true });

  // Escape closes an open inspection card (T-0108). Escape is ALSO the
  // browser's own pointer-lock release, which no page may intercept — so this
  // cooperates rather than fights: while the pointer is locked the browser
  // eats the keystroke and unlocks, and the press that reaches us is the one
  // with nothing else to do. Acting only when a card is open leaves Escape's
  // meaning everywhere else untouched.
  window.addEventListener('keydown', (e) => {
    if (e.defaultPrevented || e.code !== 'Escape' || isTyping(e.target) || document.querySelector('dialog[open], .pic-viewer:not([hidden])')) return;
    if (popup.openId) popup.close();
    // T-3022: Inspect opened on a building is let go to where the Navigator was, rather than
    // the Navigator closing whole (its own Escape, which this press is kept from).
    else if (inspectingByHand()) { e.preventDefault(); releaseInspect(); }
  });

  // ---- picking ---------------------------------------------------------- //

  // Resolve the same frontmost object for a direct pick or a deliberate Nearby request.
  function hitUnderAim(ndc = null, { names = true, pad = true, box = false } = {}) {
    // `box`: the buildings answered from their boxes alone (gpu-pick.js boxPick), no draw.
    let hit = box ? buildings.pickAtBox(ndc, camera) : buildings.pickAt(ndc, camera);
    // T-3978: which layer answered, for the Nearby menu's kinds (a building, a tree, a street …).
    let layer = 'building';
    /**
     * A fence can be the thing you are aiming at. The estray pen's geometry
     * lives on the enclosure layer now (T-0051), and it is still a structure
     * record with a card behind it — so a pick that misses every roof, or lands
     * on one standing further away than the fence in front of it, resolves
     * against the enclosures too. An enclosure with no structure behind it (the
     * wagon yard) answers null and the aim falls through to the roof, which is
     * the same behaviour as before this layer existed.
     */
    const fence = enclosures.pickAt(ndc, camera);
    if (fence && (!hit || fence.distance < hit.distance)) {
      const record = loaded.registry.get(fence.id);
      if (record) { hit = { ...fence, record }; layer = 'building'; }
    }
    /**
     * And so can a signboard, which is the whole function of one: it hangs a
     * metre out from the wall, so at a shop door it is the nearest thing to the
     * crosshair, and the board a visitor aims at should open the business
     * behind it rather than whatever the ray finds past it (T-0039).
     */
    const board = signage.pickAt(ndc, camera);
    if (board && (!hit || board.distance < hit.distance)) {
      const record = loaded.registry.get(board.id);
      // `fromSign` rides along so the card can lead with the firm the board
      // advertises rather than the roof behind it (T-1325). A later layer that
      // wins the ray — the goods at the door, the walk underfoot — replaces the
      // hit and the flag with it, which is right: that aim was not at the board.
      if (record) { hit = { ...board, record, fromSign: true }; layer = 'building'; }
    }
    /**
     * And so can a barrel at a shop door, which is where a visitor's crosshair
     * actually lands when they walk up to a frontage: the goods stand half a
     * metre out from the wall, so they are nearer than it. A barrel opens the
     * business whose door it stands at, and the wagon opens the hotel whose
     * yard it stands in (T-0040).
     */
    const goods = yard.pickAt(ndc, camera);
    if (goods && (!hit || goods.distance < hit.distance)) {
      const record = loaded.registry.get(goods.id);
      if (record) { hit = { ...goods, record }; layer = 'building'; }
    }
    /**
     * And so can the walk under a visitor's feet, or the board on its post at
     * the corner — which is the whole function of a sign: it stands out at the
     * street edge, so from the road it is nearer to the crosshair than the inn
     * behind it. Both open the building whose frontage they are (T-0082).
     */
    const frontageHit = frontage.pickAt(ndc, camera);
    if (frontageHit && (!hit || frontageHit.distance < hit.distance)) {
      // The registry answers for a building's frontage; a record that is its
      // own subject — the river plank walk (T-0119) — carries its card on the
      // layer, the same arrangement the boats keep.
      const record = loaded.registry.get(frontageHit.id) ?? frontageHit.record;
      if (record) { hit = { ...frontageHit, record }; layer = loaded.registry.get(frontageHit.id) ? 'building' : 'street'; }
    }
    /**
     * And so can a wharf, which is the largest thing on any of these derived
     * layers: it reaches out over the water in front of the warehouse, so from
     * the bank it is nearer to the crosshair than the shed it belongs to. A dock
     * opens the warehouse it serves (T-0041).
     */
    const dock = wharves.pickAt(ndc, camera);
    if (dock && (!hit || dock.distance < hit.distance)) {
      const record = loaded.registry.get(dock.id);
      if (record) { hit = { ...dock, record }; layer = 'building'; }
    }
    /**
     * And so can a boat, which is the one pickable thing here that belongs to
     * no structure at all: a hull answers with its OWN card record, built by
     * the boat layer from data/boats/ — type, size, state and what bounded the
     * invention — rather than through the registry (T-0063).
     */
    const boat = boats.pickAt(ndc, camera);
    if (boat && boat.record && (!hit || boat.distance < hit.distance)) {
      hit = { ...boat }; layer = 'boat';
    }
    // T-3510: and so can a crossing boat, with its own card the same way.
    const crossingBoat = crossings.pickAt(ndc, camera);
    if (crossingBoat?.record && (!hit || crossingBoat.distance < hit.distance)) { hit = { ...crossingBoat }; layer = 'boat'; }
    const vessel = vessels.pickAt(ndc, camera);
    if (vessel?.record && (!hit || vessel.distance < hit.distance)) { hit = { ...vessel }; layer = 'boat'; }
    const vehicle = parkedTransport.pickAt(ndc, camera);
    if (vehicle?.record && (!hit || vehicle.distance < hit.distance)) { hit = vehicle; layer = 'vehicle'; }
    const horse = standingHorses.pickAt(ndc, camera);
    if (horse?.record && (!hit || horse.distance < hit.distance)) { hit = horse; layer = 'vehicle'; }
    /**
     * And so can the fort's well, which is the second thing here belonging to no
     * structure at all: a curb answers with its OWN card record, built by the
     * well layer from data/wells/ — where it is, what two witnesses say about
     * the place, and what was invented to draw it (T-0887).
     */
    // T-3887: and the 1871 tunnels and the crib, with their own cards.
    const tunnelHit = api.tunnels1871?.pickAt(ndc, camera);
    if (tunnelHit?.record && (!hit || tunnelHit.distance < hit.distance)) { hit = { ...tunnelHit }; layer = 'tunnel'; }
    const well = wells.pickAt(ndc, camera);
    if (well && well.record && (!hit || well.distance < hit.distance)) {
      hit = { ...well }; layer = 'well';
    }
    /**
     * And so can the 1904 street grid (T-0474), whose cards belong to no structure
     * either: a band of the sidewalk space, a roadway or an alley answers with its
     * width and tier, and the ground between them with the lot it lies in — its
     * frontage, the 1911 addresses printed on it and the sheet it was read from.
     */
    const gridHit = streetGrid.pickAt(ndc, camera);
    if (gridHit && gridHit.record && (!hit || gridHit.distance < hit.distance)) {
      hit = { ...gridHit }; layer = 'street';
    }
    // And a parkway elm's trunk (T-2473), with its own card.
    const treeHit = streetTrees.pickAt(ndc, camera);
    if (treeHit && treeHit.record && (!hit || treeHit.distance < hit.distance)) {
      hit = { ...treeHit }; layer = 'tree';
    }
    // And a street lamp's post (T-3199), a fire hydrant (T-3201) or a wooden pole (T-3202), with its
    // own card: what it is, its grade, its pictures.
    const furnitureHit = streetFurniture.pickAt(ndc, camera);
    if (furnitureHit && furnitureHit.record && (!hit || furnitureHit.distance < hit.distance)) {
      hit = { ...furnitureHit }; layer = 'furniture';
    }
    // T-4096: inside, a piece of furniture or a fitting of a room in view, with its own card.
    const roomHit = api.interiorEntry?.pickAt?.(ndc, camera);
    if (roomHit && roomHit.record && (!hit || roomHit.distance < hit.distance)) {
      hit = { ...roomHit }; layer = 'furniture';
    }
    // And a front yard's shrub, ivy or bed (T-3203): what it is and whether a picture shows it.
    const yardHit = frontYards.pickAt(ndc, camera);
    if (yardHit && yardHit.record && (!hit || yardHit.distance < hit.distance)) {
      hit = { ...yardHit }; layer = 'yard';
    }
    // And a back yard's paving, back door and steps, clothes post or crop row (T-3488).
    const backHit = backYards.pickAt(ndc, camera);
    if (backHit && backHit.record && (!hit || backHit.distance < hit.distance)) {
      hit = { ...backHit }; layer = 'yard';
    }
    // And a kitchen garden's bed (T-3407): what grows in it and what that rests on.
    const gardenHit = gardens.pickAt(ndc, camera);
    if (gardenHit && gardenHit.record && (!hit || gardenHit.distance < hit.distance)) {
      hit = { ...gardenHit }; layer = 'yard';
    }
    // ...and a stand-in of the context city (T-2477) answers with what it is and what it
    // rests on: a sheet's outline or a projection, and the rule its height came from.
    const contextHit = contextCity.pickAt(ndc, camera);
    if (contextHit && contextHit.record && (!hit || contextHit.distance < hit.distance)) {
      hit = { ...contextHit }; layer = 'building';
    }
    // And the lakefront railway (T-2478): its ground answers with the track nearest
    // the point, or the right-of-way's own card.
    const railHit = railway.pickAt(ndc, camera);
    if (railHit && railHit.record && (!hit || railHit.distance < hit.distance)) {
      hit = { ...railHit }; layer = 'street';
    }
    // T-3614: a person's name card opens their card, as the person does.
    const nameCard = names ? api.nameCards?.pickAt(ndc) : null;
    if (nameCard && (!hit || nameCard.depth < hit.distance)) return { kind: 'name', hit: nameCard };
    // A figure answers with its PERSON, not a card of its own (T-1788): the layer's
    // `open` event takes the visitor to the resident card the directory already draws.
    let figure = api.humans?.pickAt(ndc, camera);
    const driver = api.townTransport?.pickDriverAt(ndc, camera);
    if (driver && (!figure || driver.distance < figure.distance)) figure = driver;
    // T-3553: one of a jaunt stop's staged people turns to the visitor, greets and opens their card.
    const staged = pickStaged(ndc);
    if (staged && (!figure || staged.distance < figure.distance) && (!hit || staged.distance < hit.distance)) {
      return { kind: 'staged', hit: staged };
    }
    // T-4033: a document in the town (a paper on its office wall, a notice on its board) opens its
    // reader card, where it is nearer than whatever stands behind it.
    const readHit = api.readables?.pickAt(ndc, camera);
    if (readHit && (!hit || readHit.distance < hit.distance) && (!figure || readHit.distance < figure.distance)) return { kind: 'readable', hit: readHit };
    if (figure && (!hit || figure.distance < hit.distance)) return { kind: 'figure', hit: figure };
    // The teen playtest (2026-12-05): a click or tap NEAR a person, a moving one above all,
    // picks them before the building behind (figure-pick.js; on a click only, never a frame).
    const near = pad ? figureNear(ndc, hit) : null;
    if (near) return near;
    return hit ? { kind: 'record', hit, layer } : null;
  }

  /** Every drawn figure's pick box: the town's, the stages' (both in the humans group) and the
   *  crowd's whole walkers. A click's worth of work: a walk over the groups' children. */
  function figureBoxes() {
    const out = [];
    const walkers = api.crowd?.group?.getObjectByName?.('crowd-walkers') ?? null;
    for (const group of [api.humans?.group, walkers]) {
      for (const root of group?.children ?? []) {
        if (!root.visible) continue;
        for (const box of root.children) {
          const a = box.userData?.actor;
          if (!a || a.proxy !== box || !a.body || a.indoors || a.disposed) continue;
          out.push({ box, actor: a, moving: !!(a.path && !a.path.arrived && a.state === 'walking') || a.state === 'running' });
        }
      }
    }
    // T-4430: the 1893 rolling chairs' attendants and riders, unnamed people of the fair's crowd
    // (their card, fair-cards-1893.js), found by an upright box as a figure is.
    const chairs = api.contextCity?.rollingChairs ?? null;
    if (chairs?.pickables) {
      for (const one of chairs.pickables({ e: walker.state.e, n: walker.state.n }, 70)) {
        let a = chairPicks.get(one.key);
        if (!a) chairPicks.set(one.key, a = { identity: { kind: 'extra' }, extraId: `extra:m:${one.key}`, body: true, chairPick: true, box: { matrixWorld: new THREE.Matrix4() } });
        a.box.matrixWorld.copy(one.m);
        out.push({ box: a.box, actor: a, moving: one.kind === 'attendant' });
      }
    }
    return out;
  }
  const chairPicks = new Map();
  const figureRay = new THREE.Raycaster(), figureAt = new THREE.Vector3();
  /** The person nearest a click that missed every pick box, asked again through their own
   *  layer at a point on them; an unnamed walker of the crowd answers as `extra`. */
  function figureNear(ndc, hit) {
    const r = renderer.domElement.getBoundingClientRect?.();
    const near = nearestFigure(figureBoxes(), ndc, camera, { width: r?.width || innerWidth, height: r?.height || innerHeight, touch: coarse });
    if (!near) return null;
    let hitY = null;
    if (hit && Number.isFinite(hit.distance)) {
      figureRay.setFromCamera(ndc ?? new THREE.Vector2(0, 0), camera);
      hitY = figureRay.ray.at(hit.distance, figureAt).y;
    }
    if (!personWins(near, hit?.distance ?? null, hitY)) return null;
    const at = new THREE.Vector2(near.ndc.x, near.ndc.y);
    const staged = pickStaged(at);
    if (staged?.actor === near.figure.actor) return { kind: 'staged', hit: staged };
    const figure = api.humans?.pickAt(at, camera);
    if (figure?.actor === near.figure.actor) return { kind: 'figure', hit: figure };
    if (near.figure.actor.identity?.kind === 'extra') {
      const actor = near.figure.actor;
      return { kind: 'extra', hit: { actor, distance: near.distance, personId: actor.extraId ?? null, label: extraLabel(actor.extraId) } };
    }
    return null;
  }

  function inspect(ndc = null, { by = 'code' } = {}) {
    blackbox.log('tap', { to: ndc ? 'point' : 'crosshair' });
    // Drag-look, tap and the centre reticle resolve the same foreground hit.
    const found = hitUnderAim(ndc);
    if (by === 'hand' && transitUnderAim(ndc, found)) {
      tourInteracted();
      return nearbyMenu.open();
    }
    return inspectHit(found, by);
  }

  /** The person whose card is on screen now (Inspect's person card or the People card), or null. */
  function shownPersonId() {
    const shown = (n) => !!n && (n.checkVisibility?.() ?? n.offsetParent !== null);
    const card = [...document.querySelectorAll('.insp-person-card[data-person-id]')].find(shown);
    if (card) return card.dataset.personId || null;
    return shown(document.querySelector('.people-card-name')) ? api.people?.state?.open ?? null : null;
  }
  /**
   * The teen playtest (2026-12-05: "clicking a person while a card is open only closes the
   * card, so it takes two clicks"): with a card open, a click on ANOTHER person opens theirs at
   * once. A click on the same person, a building or nothing still puts the card away (T-2954).
   * True when it opened one.
   */
  function switchPersonCard(ndc) {
    const found = hitUnderAim(ndc);
    if (!['figure', 'staged', 'name'].includes(found?.kind)) return false;
    const id = found.hit.personId ?? null;
    if (id && id === shownPersonId()) return false;
    inspectHit(found, 'hand');
    return true;
  }
  /**
   * Kevin 2026-12-11 ("when you go up to a person and click to interact and you get their menu
   * ... you could click on them again and close dismiss that, probably the same with
   * everything"): what a click or tap opened, the same click on the same thing closes, as one on
   * a building already let its card go (T-2954). A click on the person, building or thing whose
   * page the Nearby menu shows puts the menu away, and so does one on the car a click offered
   * Board for (the list, Board first). True when it closed the menu.
   */
  function clickClosesNearby(ndc) {
    if (!nearbyMenu?.active) return false;
    const found = hitUnderAim(ndc);
    if (nearbyMenu.depth === 1 && !nearbyMenu.reading && transitUnderAim(ndc, found)) { nearbyMenu.close(); return true; }
    const hit = found?.hit;
    if (!hit || !nearbyMenu.holds((page) => nearbyPageIsFor(page, hit))) return false;
    nearbyMenu.close();
    return true;
  }
  /** Is this Nearby page (a person's `actor`, a building's `b:<id>`, a thing's `t:<id>`) the
   *  page of what the click hit? */
  function nearbyPageIsFor(page, hit) {
    if (page.actor && hit.actor) return page.actor === hit.actor;
    if (page.actor) return false;
    const id = hit.record?.id ?? null;
    if (!id || typeof page.id !== 'string') return false;
    if (page.id === `b:${id}`) return true;
    const thing = page.id.startsWith('t:') ? interactions.get(page.id.slice(2)) : null;
    return !!thing && (thing.structureId === id || (!!hit.actor && thing.actor === hit.actor));
  }
  /**
   * Kevin 2026-12-11: a person's card a click opened, put away by a click on the same person
   * again (their body or their name card): in Inspect (a person shown in their house) let go
   * as a building is, on the People screen (a townsperson with no house to show them in, the
   * 1871 city's) back to where the Navigator was, in the drawer the drawer closed. A card the
   * visitor walked into is not one a click opened: a click on them makes it theirs, as before.
   * True when it put one away.
   */
  function clickClosesPersonCard(ndc) {
    if (!personCardOpen() || popup.openId || (handInspect?.approach && !inspectingByHand())) return false;
    const found = hitUnderAim(ndc);
    if (!['figure', 'staged', 'name'].includes(found?.kind)) return false;
    const id = found.hit.personId ?? null;
    if (!id || id !== shownPersonId()) return false;
    if (inspectingByHand()) { releaseInspect(); return true; }
    const card = [...document.querySelectorAll('.insp-person-card[data-person-id], .people-card-name')]
      .find((n) => n.checkVisibility?.() ?? n.offsetParent !== null);
    if (card?.closest?.('#navigator')) {
      const was = peopleByClick; peopleByClick = null;
      if (was?.id === id && was.wasLevel > 0 && was.wasApp && was.wasApp !== navigatorUi.app) void navigatorUi.select(was.wasApp);
      else navigatorUi.closeApp();
    } else if (hud.panelOpen()) hud.setPanel(false);
    else return false;
    return true;
  }

  function inspectHit(found, by) {
    const hit = found?.hit;
    if (found?.kind === 'name') {
      const nameCard = hit;
      popup.close();
      const classmate = api.classmates?.nameOf(nameCard.actor);
      if (classmate) { hud.say(classmate); return nameCard; }
      if (nameCard.staged) {
        meetStaged({ actor: nameCard.actor }, { e: walker.state.e, n: walker.state.n });
        if (nameCard.personId) void openPersonCard(nameCard.personId);
        else hud.say(nameCard.name);
      } else api.humans.select({ actor: nameCard.actor });
      return nameCard;
    }
    if (found?.kind === 'staged') {
      const staged = hit;
      popup.close();
      meetStaged(staged, { e: walker.state.e, n: walker.state.n });
      if (staged.personId) void openPersonCard(staged.personId);
      // An unnamed figure given a name of ours (T-3553) says it with what they stand for.
      else hud.say(staged.about ? `${staged.name}: ${staged.about}` : staged.name);
      return staged;
    }
    if (found?.kind === 'figure') {
      popup.close(); api.humans.select(hit);
      // A coachman's figure is no humans-layer actor: the key is told who was picked here.
      if (hit.actor && api.interactKey && api.interactKey.selected?.actor !== hit.actor) {
        const thing = personThing(hit.actor) ?? talkThing({ actor: hit.actor, name: hit.person?.name ?? null, found });
        if (thing) api.interactKey.select(thing.id);
      }
      return hit;
    }
    // A walker of the crowd no record names (crowd-walkers.js): said so, plainly; Interact still
    // greets them, hears their story and asks them (Kevin 2026-12-09, stand-ins.js).
    if (found?.kind === 'extra') {
      // T-4430: one of the 1893 fair's crowd, a Guard, or a rolling chair's attendant or rider:
      // a card of their own, worded for the fair and the picked day (fair-cards-1893.js).
      const card = fairCards?.fairCard(hit.personId, { day: api.fairThrong?.stats?.day ?? loaded.scene.target_date, hour: sunHour() });
      if (card) {
        popup.close();
        if (nearbyMenu) nearbyMenu.role(card, hit.actor ?? null, () => roleActions(card, hit.actor));
        else showHumanRoleCard(card);
        return hit;
      }
      popup.close(); hud.say(`${hit.label ?? 'Someone in the crowd'}. No record names them: greet them, or ask for a story.`); return hit;
    }
    if (found?.kind === 'readable') {
      popup.close(); void api.readables?.open(hit.readable); return hit;
    }
    // Kevin 2026-12-07: a building, a tree, nothing: a person picked before lets go of the key.
    if (!nearbyMenu?.active) api.interactKey?.dismiss?.();
    if (!hit) {
      popup.close();
      hud.say('Nothing there. Try a person or a building.');
      return null;
    }
    // T-4007: an 1871 context building's occupancy loads on the first pick; a card drawn
    // before it landed is filled in place and drawn again where it is still open.
    const refill = contextCity?.occupancyFor?.(hit.record);
    if (refill) void refill.then((changed) => {
      if (!changed) return;
      if (handInspect?.id === hit.record.id) openBuilding(hit.record.id, { record: hit.record });
      else if (popup.openId === hit.record.id) popup.show(hit.record, { fromSign: !!hit.fromSign });
    }).catch(() => {});
    // Layer-owned records (streets, lamps, tunnels, boats) use the same Inspect reader.
    if (by === 'hand' && openBuilding(hit.record.id, { record: hit.record })) return hit;
    popup.show(hit.record, { fromSign: !!hit.fromSign });
    return hit;
  }

  // ---- T-3022: a building the visitor opens opens in the Navigator's Inspect ----------
  // The owner, 2026-10-22: "the detailed research card needs to be folded into" the
  // Navigator, behind a setting for expert research. So a click or tap on a building, an
  // arrival, a row in People and Home's Inspect key open it in Inspect, whose Research tab
  // (Settings › Expert research) carries the card's evidence, liberties and record. The
  // floating card stays for what Inspect does not show (a street, a tree, a stand-in, the
  // railway) and behind `pick`, the harness's reading of a record. Inspect opened this way
  // holds as the card did (T-2954): Esc, its Back key, or a click or tap on the town lets
  // it go, back to where the Navigator was (docked, if it was docked).
  let handInspect = null; // { id, wasLevel, opening, approach } while Inspect shows a building the visitor opened
  let peopleByClick = null; // { id, wasLevel, wasApp }: the People screen a click on a person opened (clickClosesPersonCard)
  let letting = null;     // one let go while still opening: Inspect closes as soon as it is up
  // `approach`: the person card opened because the visitor walked up to someone (humans.js
  // `open` with approach). It is shown, not held: the pointer stays locked, focus stays on
  // the town so WASD still walks, E and a click aim at the town as usual, and walking out of
  // the person's reach puts it away. Clicking or tabbing into it makes it the visitor's own.
  // A destination can name a fair building that belongs to the context
  // mesh. An arrival and a deep link need the same card as a direct pick.
  function buildingRecord(id) {
    return loaded.registry.get(id) ?? contextCity?.fairRecord?.(id);
  }
  function inspectRecord(id) {
    const record = (handInspect?.id === id && handInspect.record) || buildingRecord(id);
    if (record || !id?.startsWith('business_1871_')) return record;
    const row = destinations.byId('business', id.slice('business_1871_'.length));
    return row?.directory ? directoryRecord(row) : null;
  }
  function inspectBusiness(id) {
    const row = destinations.byId('business', id);
    if (!row?.directory) return false;
    const record = directoryRecord(row);
    return !!openBuilding(record.id, { record });
  }
  function openBuilding(id, { person = null, photo = null, approach = false, record = buildingRecord(id) } = {}) {
    if (!record?.sidecar || !navigatorUi?.has?.('inspect')) return pick(id);
    if (popup.openId) popup.close();
    void ensureReaderText(); // T-2825: Inspect reads the record as the card says it
    if (isReconstructed(record.sidecar)) hints.show('reconstructed'); // T-2664
    const inspecting = !!handInspect && navigatorUi.app === 'inspect';
    // `opening` until Inspect is on screen: the device passes through other states on its way
    // there (a first open loads Inspect), and those must not let the building go.
    const quiet = !!(approach && person);
    const hand = { id, record, wasLevel: inspecting ? handInspect.wasLevel : navigatorUi.level, opening: true, approach: quiet ? person : null };
    handInspect = hand;
    inspectHold = id;
    // T-3265: a person's own card, on the People tab of the house they lived in.
    // T-3436: a photo view gone to from Go to › Photos: its Photos tab, that picture large.
    const link = person ? { app: 'inspect', id, tab: 'people', person, ...(quiet ? { quiet: true } : {}) }
      : photo ? { app: 'inspect', id, tab: 'photos', photo } : { app: 'inspect', id };
    void Promise.resolve(navigatorUi.openLink(link)).finally(() => {
      hand.opening = false;
      // Navigator Inspect bypasses the popup's onShow callback.
      if (!hand.released && handInspect === hand && navigatorUi.level > 0 && navigatorUi.app === 'inspect') {
        notePlace('inspected', id);
      }
      if (!quiet && !hand.released && handInspect === hand && navigatorUi.level > 0 && navigatorUi.app === 'inspect'
          && !document.activeElement?.closest?.('#nav-app-inspect')) {
        document.getElementById('nav-app-inspect')?.focus?.({ preventScroll: true });
      }
      if (hand.released) { letGo(hand); if (letting === hand) letting = null; } // let go before it was on screen
    });
    // The panel is read and clicked, as the card was: the mouse is let go. Not for a card
    // the visitor walked into: they are still walking (Kevin, 2026-11-23).
    if (!quiet && document.pointerLockElement) { cardTookPointer = true; document.exitPointerLock?.(); }
    return { id, record };
  }
  /** The person a walked-into card shows is still within their reach of the visitor. */
  function approachNear(personId) {
    const a = api.humans?.get?.(personId);
    const r = a?.instance?.interaction?.radius_m;
    return !!(a && r && Math.hypot(a.e - walker.state.e, a.n - walker.state.n) <= r);
  }
  /** Put away a card that opened because the visitor walked up to `personId`. */
  function closeApproachCard(personId) {
    if (!handInspect?.approach || handInspect.approach !== personId) return false;
    return releaseInspect();
  }
  /** Clicking or tabbing into a walked-into card makes it the visitor's own: it holds as one they opened. */
  function claimApproachCard(e) {
    if (handInspect?.approach && e.target?.closest?.('#navigator')) handInspect.approach = null;
  }
  /** Put away the walked-into card the visitor swiped down or closed (Inspect's walk-up close
   * key, Kevin 2026-11-30), whether or not their touch already made it their own: back to
   * what the Navigator showed before it, docked if it was docked. */
  function dismissWalkUpCard() {
    if (!handInspect) return false;
    handInspect.approach ??= handInspect.id; // back without focus, as walking away does
    return releaseInspect();
  }
  /** Kevin, 2026-11-30: a card the visitor walks into never covers a screen they opened.
   * On a phone that is the sheet raised at all (a walked-into card opens only on a docked
   * Navigator); on a desktop, whose panel stays open on Home, any app but Home or a card
   * walked into, and a building held open in Inspect. The drawer, a building's floating
   * card and an open dialog count on both. */
  function walkUpBlocked() {
    if (hud.panelOpen?.() || popup.openId || document.querySelector('dialog[open]:not(.walk-up)')) return true;
    if (!navigatorUi || navigatorUi.level === 0) return false;
    if (inspectingByHand()) return true;
    if (handInspect?.approach && navigatorUi.app === 'inspect') return false;
    if (globalThis.matchMedia?.(`(max-width: ${PHONE_MAX_PX}px)`)?.matches) return true;
    return navigatorUi.app !== 'home';
  }
  window.addEventListener('pointerdown', claimApproachCard, { capture: true });
  window.addEventListener('focusin', claimApproachCard);
  api.humans?.on?.('leave', ({ personId }) => { if (personId) closeApproachCard(personId); });
  /** What an arrival at `id` opens, for the framing: Inspect (as openBuilding does), else the card. */
  const arrivalPanel = (id) => (loaded.registry.get(id)?.sidecar && navigatorUi?.has?.('inspect') ? 'inspect' : true);
  // Held from the moment it is asked for, so Esc or the key a moment later lets it go even
  // while Inspect is still on its way (a slow frame, or its first load).
  // A card the visitor walked into is not held (openBuilding `approach`).
  const inspectingByHand = () => !!handInspect && !handInspect.approach && (handInspect.opening || (navigatorUi?.app === 'inspect' && navigatorUi.level > 0));
  function letGo(was) {
    if (navigatorUi?.app !== 'inspect') return false;
    if (was.wasLevel === 0) navigatorUi.closeApp();
    // Back by hand puts focus in the screen it goes to; one walked away from must not.
    else if (was.approach) void navigatorUi.select(navigatorUi.backTo().id);
    else void navigatorUi.back();
    return true;
  }
  function releaseInspect() {
    if (nearbyMenu?.reading) return nearbyMenu.back();
    const was = handInspect;
    handInspect = null;
    if (!was) return false;
    if (was.opening) { was.released = true; letting = was; return true; }
    return letGo(was);
  }

  /** Programmatic pick: by structure_id, by NDC point, or down the crosshair. */
  function pick(target) {
    if (typeof target === 'string') {
      const record = loaded.registry.get(target);
      if (!record) return null;
      return popup.show(record) ? { id: target, record } : null;
    }
    if (target && typeof target.x === 'number' && typeof target.y === 'number') {
      return inspect(new THREE.Vector2(target.x, target.y));
    }
    return inspect(null);
  }

  /** Water-anchored meshes are walkable decks, deliberately absent from the
   *  obstruction footprints. Frame their rendered bounds, not the placement
   *  corner or the river bed; the placement matrix includes their water datum. */
  function waterStructureFrame(id) {
    if (loaded.registry.get(id)?.sidecar?.placement?.vertical_anchor !== 'water') return null;
    const box = buildingBounds[id];
    const matrix = buildings.matrixOf(id);
    if (!box || !matrix) return null;
    const centre = new THREE.Vector3(
      (box.min[0] + box.max[0]) / 2,
      (box.min[1] + box.max[1]) / 2,
      (box.min[2] + box.max[2]) / 2,
    ).applyMatrix4(matrix);
    return { centre, radius: Math.max(2, Math.hypot(box.size[0], box.size[2]) / 2) };
  }

  /** Stand back and look at a structure — used by anchors and by the harness. */
  /**
   * THE ONE FRAMING RULE (T-0824). Where you stand when you arrive at a building
   * — by an instant Go to, at the end of a ride, or at the end of a flight — so
   * that the whole of it is in view: from its front, at the distance that fits
   * its width across the horizontal field of view and its height within the
   * vertical one, aimed at its middle. Derived from the footprint and the wall
   * height the record carries and from the camera's live field of view, never
   * from a fixed number, so a privy and a long store are each framed to fit.
   */
  function framing(id, { card = popup.openId !== null || (handInspect ? 'inspect' : false), mode = travel?.mode ?? 'walk' } = {}) {
    const visual = waterStructureFrame(id);
    const centre = visual ? { e: visual.centre.x, n: -visual.centre.z } : structurePosition(id);
    const aim = focusPoint(id);
    if (!centre || !aim) return null;
    const fp = footprints.find((f) => f.id === id);
    let r = visual?.radius ?? 6;
    if (fp?.pts?.length) {
      let e0 = Infinity, n0 = Infinity, e1 = -Infinity, n1 = -Infinity;
      for (const [e, n] of fp.pts) { e0 = Math.min(e0, e); e1 = Math.max(e1, e); n0 = Math.min(n0, n); n1 = Math.max(n1, n); }
      r = Math.max(2, Math.hypot(e1 - e0, n1 - n0) / 2);
      // Compound models aim at their actual visual centre. Keep the core's
      // address/front unchanged, but fit every roof/ell in the selected asset.
      // A radius about the old core centre needlessly spends the 90m stand cap.
      if (footprints.some(part => part.id === id && part !== fp) && buildingBounds[id]) {
        const box = buildingBounds[id], matrix = buildings.matrixOf(id);
        if (matrix) {
          r = 2;
          for (const x of [box.min[0], box.max[0]]) for (const z of [box.min[2], box.max[2]]) {
            const point = new THREE.Vector3(x, 0, z).applyMatrix4(matrix);
            r = Math.max(r, Math.hypot(point.x-aim.x, point.z-aim.z));
          }
        }
      }
    }
    const record = loaded.registry.get(id);
    const wallH = record?.sidecar?.attributes?.wall_height_m?.value ?? 5;
    // A gabled roof adds roughly half a wall above the eaves.
    const h = buildingBounds[id]?.size[1]
      ?? (record?.sidecar?.drawn_by ? (aim.y - terrain.surfaceHeight(centre.e, centre.n)) / 0.55 : wallH * 1.55);
    // The sphere that holds the whole building — centred at half its height,
    // reaching its furthest footprint corner — has to fit inside the NARROWER of
    // the two fields of view, with a margin of air around it. `sin`, not `tan`:
    // the near side of the sphere is closer than its centre, and a footprint
    // corner turned toward the eye is what a tangent rule cuts off (measured on
    // Hogan's store: corners at ±1.11 of the frame under the first draft).
    const R = Math.hypot(r, h / 2);
    // THE CARD IS PART OF THE FRAME. Arriving opens the building's card — 440 px
    // down the right of a desktop, a sheet over the lower 62 % of a phone — so
    // "centred in view" means centred in what the card leaves free: the sphere
    // fits inside THAT region's half-angles, and the look is turned so the
    // building sits at the free region's centre rather than the screen's.
    const free = freeRegion(card);
    // In ANGLE space, not screen space: a perspective frame is linear in the
    // tangent, so a strip at the edge of the screen is angularly narrow, and a
    // fit done on screen fractions leaves a corner out (measured: −1.05 on the
    // Sauganash under the first draft). Each axis: the free strip's angular
    // bounds, its middle as the look offset, its half-width as the largest
    // half-angle the building's sphere may subtend.
    const axis = (tanHalf, lo, hi) => {
      const aLo = Math.atan(lo * tanHalf);
      const aHi = Math.atan(hi * tanHalf);
      return { centre: (aLo + aHi) / 2, half: Math.max((aHi - aLo) / 2, 2 * DEG) };
    };
    const ax = axis(Math.tan(camera.fov * DEG / 2) * camera.aspect, free.x[0], free.x[1]);
    const ay = axis(Math.tan(camera.fov * DEG / 2), free.y[0], free.y[1]);
    const fit = (a) => (R * 1.25) / Math.sin(Math.min(a.half, 89 * DEG));
    const distance = THREE.MathUtils.clamp(Math.max(fit(ax), fit(ay), 10), 10, 90);
    // Turning RIGHT (a larger compass bearing) moves the building LEFT in frame;
    // pitching DOWN (a smaller pitch) moves it UP.
    const yawOffsetDeg = -ax.centre / DEG;
    const pitchOffsetDeg = -ay.centre / DEG;
    const stand = router.standOff(id, centre, r, { distance, mode });
    if (!stand) return null;
    // Aim at the street facade rather than the footprint centroid, which can
    // be deep in a courtyard. The parcel supplies the front on corner lots.
    if (stand.front && !visual) { aim.x = stand.front.e; aim.z = -stand.front.n; }
    const bearingDeg = ((Math.atan2(stand.e - centre.e, stand.n - centre.n) / DEG) + 360) % 360;
    return { e: stand.e, n: stand.n, distance: Math.hypot(stand.e - centre.e, stand.n - centre.n), bearingDeg, aim, radius: r, height: h,
      yawOffsetDeg, pitchOffsetDeg, free, front: stand.front ?? null };
  }

  /**
   * The part of the screen the open card leaves free, as NDC ranges per axis. Mirrors card.css — 440 px on the right above 620 px wide, else
   * a sheet of min(62vh, vh − 120px) from the bottom. Read live, so a resized
   * window frames for the window it is.
   */
  function freeRegion(card = true) {
    if (!card) return { x: [-1, 1], y: [-1, 1] };
    const w = Math.max(1, window.innerWidth);
    const hgt = Math.max(1, window.innerHeight);
    // T-3022: a building opens in the Navigator's Inspect now (`card` is 'inspect'), which
    // mirrors css/navigator.css instead: a 400 px panel 10 px in from the LEFT above 620 px
    // wide, else the half sheet over the lower 48 % of a phone.
    if (card === 'inspect') {
      if (w > 620) return { x: [-1 + 2 * Math.min(0.9, (Math.min(400, w - 20) + 10) / w), 1], y: [-1, 1] };
      return { x: [-1, 1], y: [-1 + 2 * 0.48, 1] };
    }
    if (w > 620) {
      const cardFrac = Math.min(0.9, Math.min(440, w - 24) / w);
      return { x: [-1, 1 - 2 * cardFrac], y: [-1, 1] };
    }
    const sheetFrac = Math.min(0.62, Math.max(0.3, (hgt - 120) / hgt));
    return { x: [-1, 1], y: [-1 + 2 * sheetFrac, 1] };
  }

  /** Stand back and look at a structure, framed whole — used by Go to, the rides and the harness. */
  function frame(id, { card = false, mode = travel?.mode ?? 'walk' } = {}) {
    return applyFraming(framing(id, { card, mode }));
  }

  function applyFraming(f) {
    if (!f) return false;
    // Use the router's actual safe point, including nearest-cell fallback.
    // Rebuilding it from the requested distance can put the walker inside a roof.
    walker.teleport({ local_e: f.e, local_n: f.n });
    const st = walker.state;
    const de = f.aim.x - st.e, dn = -f.aim.z - st.n;
    walker.teleport({
      local_e: st.e, local_n: st.n,
      yaw_deg: ((Math.atan2(de, dn) / DEG) + 360) % 360 + f.yawOffsetDeg,
      pitch_deg: Math.atan2(f.aim.y - st.eyeY, Math.max(Math.hypot(de, dn), 0.1)) / DEG + f.pitchOffsetDeg,
    });
    return true;
  }

  function focusPoint(id) {
    const visual = waterStructureFrame(id);
    if (visual) return visual.centre;
    const fp = footprints.find((f) => f.id === id);
    const record = loaded.registry.get(id);
    // A structure drawn by the enclosure layer has neither an obstruction
    // polygon nor a wall height any more, and both of the defaults below are
    // wrong for it: the placement is the pen's south-west CORNER, and 5 m of
    // assumed wall aims the crosshair nearly two metres over a fence that is
    // 1.83 m tall. So take the perimeter's own centre and its own height — the
    // Go-to menu still lists the pen, and it has to stand you in front of it.
    const fence = record?.sidecar?.drawn_by
      ? (enclosures.records ?? []).find((r) => r.structure_id === id)
      : null;
    let e; let n;
    if (fence) {
      const pts = (fence.runs ?? []).flatMap((r) => r.path_local_enu_m ?? []);
      if (!pts.length) return null;
      e = pts.reduce((a, p) => a + p[0], 0) / pts.length;
      n = pts.reduce((a, p) => a + p[1], 0) / pts.length;
      const h = fence.form?.height_m?.value ?? 1.5;
      return enuToWorld(e, n, terrain.surfaceHeight(e, n) + h * 0.55);
    }
    if (fp) {
      e = fp.pts.reduce((a, p) => a + p[0], 0) / fp.pts.length;
      n = fp.pts.reduce((a, p) => a + p[1], 0) / fp.pts.length;
    } else {
      const p = record?.sidecar?.placement;
      if (!p) return null;
      e = p.local_e ?? 0;
      n = p.local_n ?? 0;
    }
    const wallH = record?.sidecar?.attributes?.wall_height_m?.value ?? 5;
    const drawn = buildingBounds[id];
    if (drawn && footprints.some(part => part.id === id && part !== fp)) {
      const matrix = buildings.matrixOf(id);
      if (matrix) return new THREE.Vector3(
        (drawn.min[0]+drawn.max[0])/2,
        (drawn.min[1]+drawn.max[1])/2,
        (drawn.min[2]+drawn.max[2])/2,
      ).applyMatrix4(matrix);
    }
    const aimH = drawn ? (drawn.min[1] + drawn.max[1]) / 2 : wallH * 0.55;
    return enuToWorld(e, n, terrain.surfaceHeight(e, n) + aimH);
  }

  /** One route for the complete search: frame a structure, stand at a verified
   * intersection, or use one of the authored scene viewpoints. */
  /**
   * T-3573: the walk round a house's block (block-walk.js) for someone stepping out of it by
   * `door`; a walk about the place where the scene has no blocks (1812). The router's surface
   * classes say what a sidewalk is; its own test which stands and straight lines are clear.
   */
  function outingLoop(structure, door) {
    const step = door?.step ? { e: door.step.local_e ?? door.step.e, n: door.step.local_n ?? door.step.n } : null;
    const centre = footprintCentre(footprints.filter((f) => f.id === structure)) ?? step;
    const shape = blockLoop({ centre, frontDeg: door?.outward_deg ?? 0,
      classAt: (e, n) => router.classAt(e, n), ways: BLOCK_WAYS[String(loaded.scene.id ?? YEAR)] ?? null,
      blockedAt: (e, n) => router.blockedAt(e, n),
      clearSegment: (ae, an, be, bn) => router.clearSegment(ae, an, be, bn) });
    return shape ? { ...shape, doing: walkDoing(shape.kind, sunHour()) } : null;
  }
  /**
   * T-3573: Find or Follow on someone at home. The visitor is taken to the door they will come
   * out by (a few metres out from its step, facing it, on a stand the router calls clear), and
   * on arriving they come out of it on a walk (human-days.js `outing`): their own day's walk,
   * else round their block. Then `target.then` (Follow's start).
   */
  function meetAtDoor(target) {
    const plan = api.days?.outing?.(target.id, { loop: outingLoop });
    const label = target.label ?? plan?.name ?? 'They';
    if (!plan?.ok) { hud.say(`${label}: ${plan?.why ?? 'not out in town now'}`); return false; }
    // The teen playtest: said plainly before the walk to their door, not only on arrival.
    hud.say(`${label} ${label === 'They' ? 'are' : 'is'} inside right now`);
    const come = () => {
      const r = plan.start();
      if (!r.ok) { hud.say(`${label}: ${r.why}`); return; }
      if (!r.already) hud.say(`${label} steps out for ${plan.doing}`);
      target.then?.();
    };
    api.townTransport?.cancelDriverApproaches();
    const stand = doorStand(plan.door, plan.structure);
    if (stand) return travel.go({ kind: 'intersection', ...stand, label }, { onArrive: come });
    // No clear stand before the door: to the house, and out they come all the same.
    return travel.go({ kind: 'structure', id: plan.structure, label }, { onArrive: come });
  }
  /**
   * T-3553 (the owner, 2026-11-13, Find on Mrs. Grey at 2010 Prairie: "its a inside 3d space
   * that you cant see what is going on so when you find someone or start to follow them you
   * should wait until they get outside for us to land"). Where the visitor waits for someone to
   * come out of `door` ({ step: {e, n}, outward_deg }) of `structure`: a few metres out from its
   * step, facing it, on a stand the router calls clear, off whatever the house builds outside
   * its walls (house-barriers.js: stoops, railings, bays, porches) and outside the house's drawn
   * shape where any such stand is (a court door's stands are all inside its house's box, so
   * that is a preference, not a rule). { local_e, local_n, yaw_deg } or null.
   */
  function doorStand(door, structure) {
    const step = door?.step;
    if (!step || !Number.isFinite(step.e) || !Number.isFinite(step.n)) return null;
    const b = (Number.isFinite(door.outward_deg) ? door.outward_deg : 0) * Math.PI / 180;
    const stands = [];
    for (const back of [5, 7, 9, 12, 3.5]) for (const side of [0, 2, -2]) {
      const e = step.e + Math.sin(b) * back + Math.cos(b) * side;
      const n = step.n + Math.cos(b) * back - Math.sin(b) * side;
      if (router.blockedAt(e, n) || api.houseBarriers?.near(e, n, BODY_R_M)) continue;
      stands.push({ e, n, drawn: insideDrawn(structure, e, n) });
    }
    const at = stands.find((q) => !q.drawn) ?? stands[0];
    if (!at) return null;
    return { local_e: at.e, local_n: at.n, yaw_deg: (Math.atan2(step.e - at.e, step.n - at.n) * 180 / Math.PI + 360) % 360 };
  }
  /** Whether (e, n) is within `id`'s drawn box (its model's own frame, `margin` metres in). */
  function insideDrawn(id, e, n, margin = 0.2) {
    const box = id ? buildingBounds[id] : null, matrix = box ? buildings.matrixOf(id) : null;
    if (!matrix) return false;
    const q = new THREE.Vector3(e, 0, -n).applyMatrix4(matrix.clone().invert());
    return q.x > box.min[0] + margin && q.x < box.max[0] - margin && q.z > box.min[2] + margin && q.z < box.max[2] - margin;
  }
  // T-3754 (the owner, 2026-11-26: "attempting to follow someone during the jaunt causes the
  // user to exit the experience"): Find and Follow on a person keep the jaunt (`keepJaunt`). A
  // ride under way is stopped as any other ride stops it, so the jaunt waits paused, and Next
  // stop takes the visitor on from wherever they followed them to. Every other Go to is the
  // visitor leaving the jaunt to explore, as before.
  function goToTarget(target, { keepJaunt = false } = {}) {
    if (jauntRuntime?.state.jaunt && !keepJaunt && !destinations.byId(target?.kind, target?.id)?.directory) jauntRuntime.explore();
    // Explicit coordinate viewpoints predate the shared picker and are used by
    // the scene measurement harness. Named picker rows still resolve strictly.
    if (!target?.id && target?.kind === 'intersection'
        && Number.isFinite(target.local_e) && Number.isFinite(target.local_n)) {
      api.townTransport?.cancelDriverApproaches();
      return travel.go(target);
    }
    // T-3404: a person asked for by name (Find this person) is found where they are in town;
    // a card's "Go to where they lived/worked" names that place and goes there instead.
    // The teen playtest (2026-12-05: Go to "Alanson Hogan" landed by a log house with no
    // Alanson in sight): a person's row in Go to (group `people`) goes to the PERSON, as Find
    // does; the house they lived or worked at is where they are looked for when not out.
    const goToRow = target?.kind === 'person' && target.group === 'people';
    if (goToRow) target = { ...target, home: target.home ?? target.lives_at ?? target.works_at ?? null, lives_at: null, works_at: null };
    const findInTown = target?.kind === 'person' && target.lives_at == null && target.works_at == null;
    const anchor = findInTown ? api.townTransport?.driverAnchorForPerson(target.id) : null;
    if (anchor) {
      const driver = api.humans?.external(target.id);
      const at = anchor.at, yaw = anchor.yaw_rad;
      // Approach beside the actual seat, outside the body, on a router-checked
      // stand. The historical person/household record is not relocated.
      for (const side of [1, -1]) {
        const e = at[0] + Math.cos(yaw) * side * 4;
        const n = at[1] + Math.sin(yaw) * side * 4;
        if (router.blockedAt(e, n)) continue;
        const approach = api.townTransport.requestDriverApproach(target.id);
        if (!approach) return false;
        try {
          // Arrive facing the seat (T-3404: travel turns to yaw_deg), then whatever the asker
          // wanted next (Follow).
          const face = (Math.atan2(at[0] - e, at[1] - n) * 180 / Math.PI + 360) % 360;
          const started = travel.go({ kind: 'intersection', local_e: e, local_n: n, yaw_deg: face,
            label: target.label ?? driver?.person?.name ?? 'Driver' }, { onStop: () => approach.cancel(),
            onArrive: () => target.then?.() });
          if (!started) approach.cancel();
          return started;
        } catch (error) {
          approach.cancel();
          throw error;
        }
      }
      hud.say('No clear place beside this driver'); return false;
    }
    // T-3573: someone at home: to the door they will come out by, and out they come on a walk
    // round their block as the visitor arrives (then whatever the asker wanted next: Follow).
    if (findInTown && api.atHome?.(target.id)) return meetAtDoor(target);
    // T-3553 (2026-11-13): someone in their doorway, coming out or going in, is waited for
    // outside that door, facing it, never landed beside in the doorway (inside the house).
    const doorway = findInTown ? api.days?.doorway?.(target.id) : null;
    if (doorway) {
      const stand = doorStand(doorway, doorway.structure);
      if (stand) {
        api.townTransport?.cancelDriverApproaches();
        return travel.go({ kind: 'intersection', ...stand, label: target.label ?? 'Person' }, { onArrive: () => target.then?.() });
      }
    }
    // T-3404: a standing or walking figure in town: set down a couple of metres in front of
    // them, else beside or behind, on a stand the router calls clear, facing them.
    const figure = findInTown ? api.humans?.get?.(target.id) : null;
    if (figure && !figure.disposed && figure.root?.parent && !figure.indoors && !api.humans.external?.(target.id)) {
      const { e: fe, n: fn } = figure.position;
      const b = (figure.heading ?? 0) * Math.PI / 180;
      // T-3521: in front first, then round them, then further out: someone in a lodge's
      // doorway or between a cart and a wall had no clear stand at 2.5 m on four sides.
      const stands = [[2.5, 0], [0, 2.5], [0, -2.5], [-2.5, 0]];
      for (const r of [2.5, 4, 6, 9]) for (let k = 0; k < 12; k++) stands.push([Math.cos(k * Math.PI / 6) * r, Math.sin(k * Math.PI / 6) * r]);
      for (const [ahead, side] of stands) {
        const e = fe + Math.sin(b) * ahead + Math.cos(b) * side;
        const n = fn + Math.cos(b) * ahead - Math.sin(b) * side;
        if (router.blockedAt(e, n)) continue;
        const face = (Math.atan2(fe - e, fn - n) * 180 / Math.PI + 360) % 360;
        return travel.go({ kind: 'intersection', local_e: e, local_n: n, yaw_deg: face,
          label: target.label ?? figure.person?.name ?? 'Person' },
        { onArrive: () => target.then?.() });
      }
      if (!target.home) { hud.say('No clear place beside this person'); return false; }
    }
    // The teen playtest: out in town but not yet a whole figure (the crowd draws them down the
    // street): set down a few metres from where they are, facing them; the crowd hands them over
    // as a whole figure as the visitor arrives (crowd.js, human-days.js `materialize`).
    // T-1407: a ship's hand is looked at from the nearest ground to his vessel, a pier's man from beside him.
    const hand = findInTown && !figure ? api.vessels?.placeOf?.(target.id) : null;
    const drawn = findInTown && !figure ? hand ?? api.crowd?.placeOf?.(target.id) : null;
    if (drawn && Number.isFinite(drawn.e) && Number.isFinite(drawn.n)) {
      for (const r of hand?.aboard ? [12, 18, 24, 32, 40, 50, 60, 75] : [3, 4.5, 6, 9]) for (let k = 0; k < 8; k++) {
        const e = drawn.e + Math.sin(k * Math.PI / 4) * r, n = drawn.n + Math.cos(k * Math.PI / 4) * r;
        if (router.blockedAt(e, n) || api.houseBarriers?.near?.(e, n, BODY_R_M)) continue;
        const face = (Math.atan2(drawn.e - e, drawn.n - n) * 180 / Math.PI + 360) % 360;
        api.townTransport?.cancelDriverApproaches();
        return travel.go({ kind: 'intersection', local_e: e, local_n: n, yaw_deg: face, label: target.label ?? 'Person' },
          { onArrive: () => target.then?.() });
      }
      if (hand?.aboard) { hud.say(`Aboard ${hand.aboard}, out of reach of the shore`); return false; }
    }
    // T-3521: someone not out in town now (indoors, or not drawn at this detail) is found at
    // their door: the card's Find goes to the house they are in, and says so plainly, set down
    // outside the door facing it (never inside the house) where a door of it is known.
    if (findInTown && target.home && loaded.registry.has(target.home)) {
      hud.say(`${target.label ?? 'They'} ${target.label ? 'is' : 'are'} not out in town right now`);
      const knock = interactions.list.find((t) => t.kind === 'door' && t.structure === target.home && t.door?.step && !/:back$/.test(t.door.id ?? ''));
      const stand = knock ? doorStand({ step: { e: knock.door.step.local_e, n: knock.door.step.local_n }, outward_deg: knock.door.outward_deg }, target.home) : null;
      if (stand) {
        api.townTransport?.cancelDriverApproaches();
        return travel.go({ kind: 'intersection', ...stand, label: target.label ?? 'Person' }, { onArrive: () => target.then?.() });
      }
      return goToTarget({ kind: 'structure', id: target.home }, { keepJaunt });
    }
    const resolved = destinations.resolve(target);
    if (!resolved) {
      const row = target && destinations.byId(target.kind, target.id);
      if (row?.kind === 'person') {
        if (!draws('residents')) { void openPersonCard(row.id); return true; }
        hud.setPanel(true); hud.selectTab('people'); api.people?.open?.(row.id); return true;
      }
      if (row?.directory) return inspectBusiness(row.id);
      if (row?.kind === 'business' && !row.derived_from) { openBusiness(row.id); return true; }
      if (row?.kind === 'business' && row.derived_from === 'structure') {
        // A fallback firm owns no separate register card; its source building does.
        hud.setPanel(false); openBuilding(row.at); hud.say(row.limit || 'No safe arrival point'); return true;
      }
      return false;
    }
    api.townTransport?.cancelDriverApproaches();
    if (resolved.directory) return travel.go({ ...resolved, kind: 'place' }, { onArrive: () => inspectBusiness(resolved.id) });
    if (resolved.kind === 'place' && resolved.from?.startsWith('fair:')) {
      return travel.go(resolved, { onArrive: () => {
        // T-4815: this callback replaces the usual structure arrival.
        // Record the trip even if Inspect never finishes opening.
        notePlace('arrived', resolved.id);
        hud.setPanel(false);
        // Instant travel arrives before the Go to picker docks. Open
        // Inspect once that click has finished, so it stays visible.
        queueMicrotask(() => openBuilding(resolved.id));
      } });
    }
    // T-3436: a photo view is walked, ridden or flown to like any place, and its last turn is
    // the Photos tab's From this spot: the camera's own spot and facing, the building outlined.
    // The building's card then opens on its Photos tab with that picture large (the owner,
    // 2026-11-07: "pop open the photo in the card ... see the larger version and be able to
    // open in new window").
    if (resolved.kind === 'photo') {
      return travel.go(resolved, { onArrive: () => {
        void api.fromSpot?.(resolved.of, resolved.picture);
        hud.setPanel(false);
        const open = () => openBuilding(resolved.of, { photo: resolved.picture?.id ?? resolved.id });
        // The fair cards must open after Go to docks, including the
        // 1893 cameras whose coordinates are relative to an exhibit.
        if (resolved.picture?.spot?.frame === 'scene' || contextCity?.exhibitRecord?.(resolved.of)) queueMicrotask(open);
        else open();
      } });
    }
    if (/^transit:(1893|1933)$/.test(resolved.from ?? '')) {
      return travel.go(resolved, { onArrive: () => {
        // The street router finds a nearby approach. A platform may lie
        // above it, with a public street on the level below.
        if (Number.isFinite(resolved.platformY)) walker.teleport(resolved);
        hud.say(resolved.label + ' · Interact to board');
      } });
    }
    return travel.go(resolved.structureId
      ? { kind: 'structure', id: resolved.structureId, label: resolved.label, person: resolved.kind === 'person' ? resolved.id : null }
      : resolved);
  }

  /**
   * THE NEAREST OPEN STAND TO A BLOCKED ONE (Bill's PC, 2026-11-29). 1871's Sherman House and
   * Crosby's viewpoints stand on cells the router calls blocked, so a jaunt starting at one was
   * refused every time ("A Message for the Opera House" never began). Rings of 1 m out to
   * SPAWN_SEARCH_M, sixteen bearings each, the nearest open point first; null if none.
   */
  const SPAWN_SEARCH_M = 12;
  function openStandNear(e, n) {
    if (!router.blockedAt(e, n)) return { e, n };
    for (let r = 1; r <= SPAWN_SEARCH_M; r += 1) {
      for (let k = 0; k < 16; k += 1) {
        const a = (k / 16) * Math.PI * 2;
        const q = { e: e + Math.sin(a) * r, n: n + Math.cos(a) * r };
        if (!router.blockedAt(q.e, q.n)) return q;
      }
    }
    return null;
  }
  /** The future welcome picker shares resolution, but starts exploration without a ride. */
  function spawnAtDestination(target) {
    const resolved = destinations.resolve(target, { card: false });
    if (!resolved) return false;
    // Home enters directly, bypassing travel.go. Use the same mode as
    // Go to for aerial viewpoints and keep their measured camera position.
    const aerial = resolved.kind === 'anchor' && Number.isFinite(resolved.altitude_m);
    const stand = aerial ? resolved.standOff : openStandNear(resolved.standOff.e, resolved.standOff.n);
    if (!stand) return false;
    api.townTransport?.cancelDriverApproaches();
    travel.stop('spawn'); lastArrival = null; popup.close(); hud.setPanel(false);
    hud.setFly(aerial, { announce: false });
    const moved = stand.e !== resolved.standOff.e || stand.n !== resolved.standOff.n;
    if (resolved.structureId && !moved) applyFraming(resolved.standOff);
    else {
      // Stepped off a blocked stand: still facing what the viewpoint looks at.
      const yaw = moved && resolved.structureId && Number.isFinite(resolved.e) && Number.isFinite(resolved.n)
        ? (Math.atan2(resolved.e - stand.e, resolved.n - stand.n) * 180 / Math.PI + 360) % 360
        : resolved.yaw_deg ?? 0;
      walker.teleport({ local_e: stand.e, local_n: stand.n, yaw_deg: yaw, pitch_deg: resolved.pitch_deg ?? 0,
        altitude_m: aerial ? resolved.altitude_m : null });
    }
    return true;
  }
  /**
   * The teen playtest, 2026-12-05 (jaunt-start.js): a jaunt is set down at a stop the way Go to
   * would, and then, if that stand is far off, in the reeds or behind another building, moved to
   * one near the stop's building, on dry ground and in clear view of it, and turned to face it.
   */
  const WET_GROUND = /marsh|wet_prairie|sedge/;
  const DRY_WAYS = new Set(['sidewalk', 'track', 'deck', 'crossing']);
  function placeJauntStop(target) {
    if (!spawnAtDestination(target)) return false;
    const id = target?.kind === 'structure' ? target.id : null, centre = id ? structurePosition(id) : null;
    if (!centre) return true;
    try {
      const fp = footprints.find((f) => f.id === id);
      const r = fp?.pts?.length ? Math.max(...fp.pts.map(([e, n]) => Math.hypot(e - centre.e, n - centre.n))) : 6;
      const front = router.frontage?.(id, centre);
      const subject = { e: centre.e, n: centre.n, r, front_deg: Number.isFinite(front?.bearing) ? ((front.bearing / DEG) + 360) % 360 : null };
      const wet = (e, n) => WET_GROUND.test(String(api.flora?.zoneAt?.(e, n) ?? '')) && !DRY_WAYS.has(router.classAt?.(e, n));
      const clear = (a, b) => router.clearView?.(a.e, a.n, b.e, b.n, id) ?? true;
      const w = walker.state;
      let stand = { e: w.e, n: w.n };
      if (!standOk(stand, subject, { clear, wet })) {
        const better = pickStand(subject, { blocked: (e, n) => router.blockedAt(e, n), clear, wet });
        if (better) stand = better;
      }
      const aim = focusPoint(id);
      const to = aim ? { e: aim.x, n: -aim.z } : centre;
      const yaw = ((Math.atan2(to.e - stand.e, to.n - stand.n) / DEG) + 360) % 360;
      walker.teleport({ local_e: stand.e, local_n: stand.n });
      const eye = walker.state, flat = Math.max(Math.hypot(to.e - eye.e, to.n - eye.n), 0.1);
      const pitch = aim ? THREE.MathUtils.clamp(Math.atan2(aim.y - eye.eyeY, flat) / DEG, -10, 18) : 0;
      walker.teleport({ local_e: eye.e, local_n: eye.n, yaw_deg: yaw, pitch_deg: pitch });
    } catch (err) { console.warn('[jaunt] stand', err?.message ?? err); }
    return true;
  }

  // ---- gate ------------------------------------------------------------- //

  // T-2617: the Navigator and the probe it reads, made once the welcome is (below).
  let navigatorUi = null, target = null, targetTag = null, townReader = null;
  // T-3676: Watch a block grow. Its scene half (block-grow-scene.js) holds the block's
  // unbuilt buildings out of the town and ghosts the undated; its bar (block-grow-view.js)
  // steps the years. Both load on first use; Leave puts the town back exactly.
  const blockGrow = { scene: null, bar: null, opening: false, buildings: null };
  async function openBlockGrow(id) {
    if (String(YEAR) !== '1904' || blockGrow.opening) return false;
    blockGrow.opening = true;
    try {
      const [{ offeredBlocks }, { createBlockGrowScene }, { mountBlockGrowBar }] = await Promise.all([
        import('./block-grow.js'), import('./block-grow-scene.js'), import('./block-grow-view.js')]);
      const block = offeredBlocks(loaded.registry).find((b) => b.id === id);
      if (!block) return false;
      api.townTransport?.cancelDriverApproaches?.();
      blockGrow.scene ??= createBlockGrowScene({ scene3d, buildings: () => buildings, walker, hud, camera,
        registry: loaded.registry, doorGroups: () => [api.houseDoors?.group, api.coachHouse?.group] });
      blockGrow.bar?.close();
      navigatorUi?.dock();
      blockGrow.buildings = buildings;
      blockGrow.bar = mountBlockGrowBar(document.body, { block, scene: blockGrow.scene,
        onLeave: () => { blockGrow.bar = null; } });
      return true;
    } finally { blockGrow.opening = false; }
  }
  api.blockGrow = blockGrow;
  // T-3816 (the owner, 2026-11-28: free roam "starting at the O'Leary barn at the start of the
  // fire", watching it spread "in real time", speeding it up, jumping to an hour or to "an area
  // in the city just outside the burning area"): the Great Fire on a clock the visitor runs, over
  // the town in free roam. Its bar (fire-clock-view.js) and arithmetic (fire-clock.js) load on
  // first use; Leave puts the fire out and gives back the scene's own hour.
  const fireRoam = { bar: null, opening: false, edges: null, sky: { m: null, at: 0 }, scenes: null };
  async function openFireRoam({ at = null, place = null, rate = null, keepJaunt = false } = {}) {
    if (String(YEAR) !== '1871' || fireRoam.opening) return false;
    fireRoam.opening = true;
    try {
      const [fireView, clockMod, { isoOf: fireIso, minutesOf: fireMinutes }] = await Promise.all([
        import('./fire-clock-view.js'), import('./fire-clock.js'), import('./fire-map.js')]);
      const { mountFireClockBar } = fireView;
      fireRoam.view = fireView; // T-3893: the time window borrows the bar's burn-through words
      fireClockMod = clockMod; // T-3893: the time navigator reads the night's span and moments
      // A jaunt runs its own fire hours: the clock is free roam's. (One just finished, its
      // last card still up, keeps the card: `keepJaunt`, from jauntHandoff.)
      if (jauntRuntime?.state.jaunt && !keepJaunt) jauntRuntime.explore();
      // T-3863: the days after give way to the night itself.
      afterRoam.bar?.close();
      const anchorAt = (id) => (Array.isArray(loaded.scene.anchors) ? loaded.scene.anchors.find((a) => a.id === id) : null) ?? null;
      const stand = (where) => {
        if (!where) return false;
        hud.setFly(false, { announce: false });
        walker.teleport({ local_e: where.local_e ?? where.e, local_n: where.local_n ?? where.n, yaw_deg: where.yaw_deg ?? 0, pitch_deg: 0 });
        return true;
      };
      const minute = () => fireState.engine?.minute ?? null;
      const setMinute = (m, { rate: r = fireState.engine?.rate ?? 0 } = {}) => {
        fireRoam.sky.m = m; fireRoam.sky.at = performance.now();
        return api.fire.set(fireIso(Math.floor(clockMod.clampMinute(m))), { rate: r, light: true });
      };
      stand(place ? anchorAt(place) : null);
      const startMin = at ? fireMinutes(at) : (minute() ?? fireMinutes(clockMod.FIRE_START));
      // The playtest of 2026-12-05: at real time the fire takes 26 hours; it opens fast (fire-clock.js DEFAULT_RATE).
      await setMinute(startMin, { rate: rate ?? clockMod.DEFAULT_RATE });
      fireRoam.bar?.close();
      navigatorUi?.dock();
      // T-3893: inside the time window, which is the roam's one window.
      fireRoam.bar = mountFireClockBar(await timeNavHost(), {
        // T-3893: the same clock the time navigator drives (one clock, two places to set it).
        clock: fireRoam.control = {
          minute, rate: () => fireState.engine?.rate ?? 0,
          set: (m, o) => { void setMinute(m, o); },
          setRate: (r) => { fireState.rate = r; fireState.engine?.setRate(r); },
        },
        go: fireRoam.go = {
          barn: () => stand(anchorAt(clockMod.BARN.anchor)),
          moment: (id) => {
            const mo = clockMod.MOMENTS.find((x) => x.id === id);
            if (!mo) return;
            stand(anchorAt(mo.anchor));
            void setMinute(fireMinutes(mo.at));
          },
          edge: () => {
            const m = minute();
            if (m === null || !fireState.engine || typeof contextCity?.streetRows !== 'function') return null;
            const engine = fireState.engine;
            fireRoam.edges ??= clockMod.createEdgeFinder({ rows: contextCity.streetRows(), catchAt: (e, n) => engine.catchMinute(e, n) });
            const where = fireRoam.edges.edge({ e: walker.state.e, n: walker.state.n }, m, clockMod.edgeAhead(engine.rate),
              { fireAt: (e, n) => engine.nearestAlightAt?.(e, n) ?? null });
            if (where) stand(where);
            return where;
          },
        },
        standingNow: () => clockMod.standing(api.fire.stateAt(walker.state.e, walker.state.n), minute(),
          { alightM: fireState.engine?.nearestAlight?.(walker.state.e, walker.state.n) ?? null }),
        onLeave: () => { fireRoam.bar = null; fireRoam.scenes?.release(); if (!afterRoam.opening) { void api.fire.set(null); giveBackSeason(); } },
        // The owner, 2026-11-28: distances as Settings has them (Imperial or Metric).
        units: () => hud.settings.units,
      });
      void startFireScenes();
      return true;
    } finally { fireRoam.opening = false; }
  }
  // The sky follows the running clock: relit every ten fire minutes at most every two seconds
  // (a relight is a sky bake, too dear for every frame or every fire minute at speed).
  api.fire.onFire((iso) => {
    if (!fireRoam.bar || !iso || !(fireState.engine?.rate > 0)) return;
    const m = fireState.engine.minute, now = performance.now();
    if (fireRoam.sky.m !== null && Math.abs(m - fireRoam.sky.m) < 10) return;
    if (now - fireRoam.sky.at < 2000) return;
    fireRoam.sky.m = m; fireRoam.sky.at = now;
    void api.timeOfDay.set(iso.slice(11, 16), { date: iso.slice(0, 10), transient: true });
  });
  // T-3816, third part (the owner, 2026-11-28: "you can do things like this on a loop through the
  // blocks, and duplicate those scenes as appropriate in the city ... So you could stand and see
  // them pass"): about the visitor in free roam, the fire night's people pass on the street they
  // stand in, on a loop (fire-scenes.js plans them by the fire's minutes to that street), played
  // as a jaunt stop's scene is (jaunt-stage.js), in a stage of their own. Planned again when the
  // visitor walks off the block, the fire changes the street, or the loop runs out.
  // What a stage takes from the town: its own horse teams (the 1812 column's wagons; T-3814: a
  // streamed team a stage takes is built for it at any hour, wherever the visitor is), saddle
  // horses for the castmates who ride (T-3560: Wells, the surgeon's mate, 1812; T-3816: the fire
  // night's riders), and a team's load alight (T-3815), drawn by the Great Fire once it is up.
  // T-3830: the fire department's engines, hose and streams (fire-engines.js), loaded with the
  // first stage that dresses a team as one; until it is up a stage asks again each frame.
  let fireKit = null, fireKitLoading = null;
  const fireEngines = {
    get PIPE_M() { return fireKit?.PIPE_M ?? 1.05; },
    want() {
      fireKitLoading ??= import('./fire-engines.js').then(({ createFireEngines }) => {
        fireKit = createFireEngines({ parent: api.humans?.group ?? scene3d, groundAt: (e, n) => terrain.surfaceHeight(e, n), tier: () => api.humans?.tier ?? 'full' });
      }).catch(() => { fireKitLoading = null; });
      return fireKit;
    },
    dress: (actor, kind) => fireEngines.want()?.dress(actor, kind) ?? null,
    hose: (spec) => fireEngines.want()?.hose(spec) ?? null,
    stream: () => fireEngines.want()?.stream() ?? null,
    pipe: () => fireEngines.want()?.pipe() ?? null,
  };
  // T-4171: the steamers drawn, heard (city-audio.js): none until a stage has dressed one.
  api.fireEnginesHeard = (eye) => fireKit?.heard?.(eye) ?? [];
  function stageTown() {
    return {
      engines: fireEngines,
      teams: { get: (id) => api.townTransport?.actorById?.(id) ?? null,
        load: (ids = []) => { for (const id of ids) void api.townTransport?.stageWant?.(id)?.catch?.(() => {}); void api.townTransport?.ready?.()?.catch?.(() => {}); },
        release: (id) => api.townTransport?.stageRelease?.(id) },
      horses: { create: (spec) => api.riding?.stageHorse?.(spec) ?? null },
      burning: { add: (fn) => fireState.engine?.alight?.(fn) ?? null,
        // T-3917: a stage's powder going off at its second (city-fire.js blastNow).
        blast: (id) => fireState.engine?.blastNow?.(id) ?? false },
    };
  }
  async function startFireScenes() {
    if (fireRoam.scenes || !api.humans) return;
    const [{ createJauntStage }, { createBier, createGoods, createCord, createMattress, GOODS }, scenesMod] = await Promise.all([
      import('./jaunt-stage.js'), import('./stage-props.js'), import('./fire-scenes.js')]);
    if (fireRoam.scenes || !api.humans) return;
    const makeStage = () => createJauntStage({ humans: api.humans, parent: api.humans.group, tier: () => api.humans?.tier ?? 'full',
      eye: () => camera.getWorldPosition(new THREE.Vector3()), view: () => camera, bier: createBier,
      goods: { create: createGoods, cord: createCord, mattress: createMattress, spec: (kind) => GOODS[kind] ?? null },
      // T-3816, the last part: the street's traffic, the town's teams and a rider (fire-scenes.js MOVERS).
      ...stageTown() });
    // T-3553 (the owner, 2026-11-29, at the fire's edge: people "materialize and fade in and out in
    // front of me"): a plan made again lets the last one's stage go as its people go (`drain`:
    // those out walk on in at a front, the rest stay until out of sight), beside the new one's;
    // only a jump, or leaving the roam, takes them away at once.
    // T-3830 (restoring T-3816's, lost in a merge on 2026-11-29; the owner, 2026-11-29: "add anything
    // you may have had there that is not already in free roam"): the Great Fire jaunt's own scene at a
    // stop's place in its hour, in a stage of its own (fire-scenes.js stopAt): the student telling's, read once.
    const stopStage = makeStage();
    const jauntDoc = fetch(new URL('sidecars/1871/jaunts/the-great-fire.json', resolveBases().dataBase))
      .then((r) => (r.ok ? r.json() : null)).catch(() => null);
    // T-3830: free roam's own fire scenes beside the stops' (fire-scenes.js roamScenes).
    const roamDoc = fetch(new URL('fire/1871_scenes.json', resolveBases().dataBase))
      .then((r) => (r.ok ? r.json() : null)).catch(() => null);
    const anchorOf = (id) => (Array.isArray(loaded.scene.anchors) ? loaded.scene.anchors.find((a) => a.id === id) : null) ?? null;
    // T-4149 (the owner's 1871 walk, 2026-12-11: "one woman with an orange blob head"): an unnamed
    // figure of the night's scenes stands in a body the 1904 or 1835 cast lent (a cook's, a maid's),
    // which draws its own year's headwear (the 1904 cook's head cloth) unless it wears an 1871
    // townsperson's dress: so each wears the dress of one of the town's own people in that body
    // (`dress_of`, seeded by the figure), whose 1871 record leaves such pieces off
    // (tools/town_people_1871.py). One given a coat of its own (`wear`), or a named person, keeps theirs.
    const wearersOf = new Map();
    for (const x of fireState.people ?? []) if (x?.asset_id && x.person) { if (!wearersOf.has(x.asset_id)) wearersOf.set(x.asset_id, []); wearersOf.get(x.asset_id).push(x.person); }
    const dressed = (stage) => {
      if (!stage?.cast || !wearersOf.size) return stage;
      const cast = stage.cast.map((c) => {
        const ws = c.dress && !c.dress_of && !c.person && c.wear === undefined ? wearersOf.get(c.dress) : null;
        return ws?.length ? { ...c, dress_of: ws[Math.floor(scenesMod.hash01(`dress:${c.extra ?? c.name}`) * ws.length)] } : c;
      });
      return { ...stage, cast };
    };
    const fs = { stage: makeStage(), stopStage, plan: null, seq: 0, since: 0, finder: null, draining: [], from: null, stops: null, stop: null,
      release() { fs.stage.release(); stopStage.release(); for (const d of fs.draining) d.release(); fs.draining = []; fs.plan = null; fs.stop = null; },
      update(dt) {
        const engine = fireState.engine;
        if (!fireRoam.bar || !engine || jauntRuntime?.state.jaunt) { if (fs.plan || fs.stop || fs.draining.length) fs.release(); return; }
        fs.since += dt;
        if (fs.since >= 1) {
          fs.since = 0;
          fs.finder ??= typeof contextCity?.streetRows === 'function' ? scenesMod.createStreetFinder(contextCity.streetRows()) : null;
          // T-3830: the bridges' ends where the engines draft from the river after the Water Works burns.
          fs.banks ??= typeof contextCity?.bridgeDecks === 'function' && typeof terrain.isWater === 'function'
            ? scenesMod.riverBanks(contextCity.bridgeDecks(), (e, n) => terrain.isWater(e, n),
              typeof contextCity.containsBuilding === 'function' ? (e, n) => !contextCity.containsBuilding(e, n, 0.6) : null) : null;
          const at = { visitor: { e: walker.state.e, n: walker.state.n }, minute: engine.minute, catchAt: (e, n) => engine.catchMinute(e, n), finder: fs.finder, banks: fs.banks };
          const jumped = !fs.from || Math.hypot(at.visitor.e - fs.from.e, at.visitor.n - fs.from.n) > 40;
          fs.from = at.visitor;
          if (jumped) { for (const d of fs.draining) d.release(); fs.draining = []; }
          if (!fs.stops) void Promise.all([jauntDoc, roamDoc]).then(([doc, roam]) => { fs.stops ??= [...scenesMod.stopScenes(doc, anchorOf), ...scenesMod.roamScenes(roam)]; });
          const stop = scenesMod.stopAt(fs.stops, { visitor: at.visitor, minute: at.minute, current: fs.stop?.id ?? null });
          if ((stop?.id ?? null) !== (fs.stop?.id ?? null)) {
            // T-4149: where the fire is on the scene's own place, its people go from it (fire-scenes.js roamStop).
            fs.stop = stop ? scenesMod.roamStop(stop, at) : null; fs.plan = null;
            if (stop) {
              stopStage.sync({ id: `fire-stop:${stop.id}:${++fs.seq}`, stage: dressed(fs.stop.stage) }, { arrived: true });
              if (stop.caption) hud.say(stop.caption, 6000);
            } else stopStage.release();
          }
          // T-4149: a scene whose people go from the fire leaves the street to the night's own groups too.
          const only = fs.stop ? (fs.stop.teams ? 'none' : fs.stop.leaves ? null : 'traffic') : null;
          if (!scenesMod.planHolds(fs.plan, { ...at, clock: fs.stage.clock }) || (fs.plan.only ?? null) !== only) {
            fs.plan = scenesMod.planScenes({ ...at, seq: ++fs.seq, only });
            if (fs.stage.active && !jumped) { fs.stage.drain(); fs.draining.push(fs.stage); fs.stage = makeStage(); }
            if (fs.plan.stage) fs.stage.sync({ ...fs.plan, stage: dressed(fs.plan.stage) }, { arrived: true }); else fs.stage.release();
          }
        }
        fs.stage.update(dt);
        stopStage.update(dt);
        for (const d of fs.draining) d.update(dt);
        if (fs.draining.length) fs.draining = fs.draining.filter((d) => d.active);
      },
    };
    fireRoam.scenes = fs;
    api.fireScenes = {
      pick: (ray) => { const a = fs.stage.pick(ray), b = stopStage.pick(ray); return a && b ? (a.distance <= b.distance ? a : b) : a ?? b; },
      meet: (hit, v) => fs.stage.meet(hit, v) || stopStage.meet(hit, v),
      get named() { return [...fs.stage.named, ...stopStage.named]; }, get plan() { return fs.plan; },
      // T-4109: the night's staged people, for the spacing pass (kept off the teams and each other).
      get cast() { return [...fs.stage.cast, ...stopStage.cast, ...fs.draining.flatMap((d) => d.cast)]; },
      snapshot: () => ({ plan: fs.plan ? { id: fs.plan.id, kind: fs.plan.kind, why: fs.plan.why ?? null, dm: fs.plan.dm ?? null, street: fs.plan.street ?? null,
        only: fs.plan.only ?? null, draft: fs.plan.draft ?? null, movers: (fs.plan.stage?.teams ?? []).map((t) => t.mover) } : null, ...fs.stage.snapshot(), draining: fs.draining.length,
        stop: fs.stop ? { id: fs.stop.id, ...stopStage.snapshot() } : null }),
      update: (dt) => fs.update(dt),
    };
  }
  api.fireRoam = {
    open: (o) => openFireRoam(o),
    get bar() { return fireRoam.bar; },
    get scenes() { return api.fireScenes?.snapshot() ?? null; },
  };
  // T-3863 (the owner, 2026-11-29: "a post fire version of the roam also, allowing a wander
  // though the burnt district"): the city in the days after the Great Fire, Tuesday 10 to Friday
  // 13 October 1871, on a day clock the visitor runs (after-fire.js, after-fire-view.js). The
  // same fire engine draws the ruins at that time (weathered, a share of cellars still smoking),
  // fire-ruins.js adds the rubble, the safes, the coal heaps alight along the river and Kerfoot's
  // shanty (data/fire/1871_after.json), and the burnt streets' people pass about the visitor (a
  // stage of their own, as the fire night's) with the crowd layer's sightseers beyond. The
  // everyday Sunday townspeople are held out while it runs. Leave gives back the city before the fire.
  const afterRoam = { bar: null, opening: false, docLoading: null, doc: null, mod: null, clock: null, ruins: null, scenes: null, places: [], sky: { m: null, at: 0 } };
  api.afterCast = () => afterRoam.scenes?.stage?.cast ?? [];
  const afterDoc = () => afterRoam.docLoading ??= fetch(new URL('fire/1871_after.json', resolveBases().dataBase))
    .then((r) => { if (!r.ok) throw Error(`after the fire: ${r.status}`); return r.json(); })
    .catch((err) => { afterRoam.docLoading = null; console.warn('[after fire] not drawn:', err?.message ?? err); return null; });
  async function openAfterFire({ at = null, place = 'court-house', keepJaunt = false } = {}) {
    if (String(YEAR) !== '1871' || afterRoam.opening) return false;
    afterRoam.opening = true;
    try {
      const [{ mountAfterFireBar }, mod, { isoOf: fireIso, minutesOf: fireMinutes }, { createFireRuins }, doc] = await Promise.all([
        import('./after-fire-view.js'), import('./after-fire.js'), import('./fire-map.js'), import('./fire-ruins.js'), afterDoc()]);
      if (!doc) return false;
      if (jauntRuntime?.state.jaunt && !keepJaunt) jauntRuntime.explore();
      // The night's clock gives way to the days after (its Leave does not put the fire out here),
      // and a bar already up is closed before the time is set (its Leave neither).
      fireRoam.bar?.close();
      afterRoam.bar?.close();
      afterRoam.doc = doc; afterRoam.mod = mod;
      const clock = afterRoam.clock = mod.afterClock(doc);
      const anchorAt = (id) => (Array.isArray(loaded.scene.anchors) ? loaded.scene.anchors.find((a) => a.id === id) : null) ?? null;
      afterRoam.places = mod.afterPlaces(doc, anchorAt);
      const stand = (id) => {
        const spot = afterRoam.places.find((x) => x.id === id);
        if (!spot) return false;
        hud.setFly(false, { announce: false });
        walker.teleport({ local_e: spot.e, local_n: spot.n, yaw_deg: spot.yaw, pitch_deg: 0 });
        afterRoam.ruins?.invalidate();
        return true;
      };
      const minute = () => fireState.engine?.minute ?? null;
      const setMinute = (m, { rate: r = fireState.engine?.rate ?? 0 } = {}) => {
        afterRoam.sky.m = m; afterRoam.sky.at = performance.now();
        afterRoam.ruins?.invalidate();
        return api.fire.set(fireIso(Math.floor(mod.clampAfter(m, clock))), { rate: r, light: true });
      };
      if (place) stand(place);
      await setMinute(at ? fireMinutes(at) : clock.start, { rate: 0 });
      const engine = fireState.engine;
      if (!engine) return false;
      engine.setCellars?.(doc.cellars ?? null);
      // T-4150: the ruins as the photographs of the days after show them (roofless broken shells, more walls down).
      engine.setAfter?.(doc.ruins ?? {});
      afterRoam.ruins ??= createFireRuins({ parent: scene3d, engine, doc, rows: () => (typeof contextCity?.streetRows === 'function' ? contextCity.streetRows() : []),
        groundAt: (e, n) => terrain.surfaceHeight(e, n), tier: () => api.humans?.tier ?? 'full' });
      afterRoam.ruins.setOn(true);
      // The telegraph poles of the burnt district burned with it, and its wires came down: the fire's
      // own listener does it now (street-furniture.js setFire), as in the fire roam and the jaunts.
      api.humans?.holdCrowd?.([]);
      navigatorUi?.dock();
      afterRoam.bar = mountAfterFireBar(await timeNavHost(), {
        // T-3893: the same clock the time navigator drives.
        clock: afterRoam.control = {
          minute, rate: () => fireState.engine?.rate ?? 0,
          set: (m, o) => { void setMinute(m, o); },
          setRate: (r) => { fireState.rate = r; fireState.engine?.setRate(r); },
        },
        span: clock,
        places: afterRoam.places.map((spot) => spot.id),
        go: (id) => stand(id),
        standingNow: () => mod.standingAfter({ e: walker.state.e, n: walker.state.n }, minute() ?? clock.start, (e, n) => fireState.engine?.catchMinute(e, n) ?? null),
        onLeave: () => leaveAfterFire(),
      });
      void startAfterScenes();
      gateFrame.invalidate?.();
      return true;
    } finally { afterRoam.opening = false; }
  }
  function leaveAfterFire() {
    afterRoam.bar = null;
    afterRoam.detailAt = null;
    contextCity?.hideDetail?.(null);
    afterRoam.scenes?.release();
    afterRoam.ruins?.setOn(false);
    fireState.engine?.setCellars?.(null);
    fireState.engine?.setAfter?.(null);
    if (!jauntRuntime?.state.jaunt) api.humans?.releaseCrowd?.();
    if (!fireRoam.opening && !afterRoam.opening) { void api.fire.set(null); giveBackSeason(); }
  }
  // T-3863 (the owner, 2026-12-05: "i left the great fire and then it says i am at before the fire
  // and the date is not right"): a jaunt left while the city burns (End, its last card, Look
  // around) stays on the fire night, in The Great Fire roam at the fire's minute where the visitor
  // stands (a fire time past the roam's clock, in After the fire). The jaunt's October season
  // goes on with it; leaving the roam for Before the fire gives the visitor's own season back,
  // so the chip's day and the roam marked Now always agree. Any other jaunt gives its light back.
  function jauntHandoff() {
    if (String(YEAR) !== '1871' || fireRoam.opening || afterRoam.opening || fireRoam.bar || afterRoam.bar) return false;
    const iso = api.fire.time();
    if (!iso || iso < FIRE_ROAM_FROM) return false;
    const opened = iso < FIRE_ROAM_TO ? openFireRoam({ rate: 1, keepJaunt: true }) : openAfterFire({ at: iso, place: null, keepJaunt: true });
    // A roam that could not open gives the jaunt's hour and season back, as the jaunt would have.
    void opened.then((ok) => { if (!ok && !fireRoam.bar && !afterRoam.bar) { void api.fire.set(null, { light: false }).then(() => api.timeOfDay.restore()); giveBackSeason(); } },
      () => { void api.fire.set(null, { light: false }).then(() => api.timeOfDay.restore()); giveBackSeason(); });
    return true;
  }
  /** Out of a roam into the town: a season a jaunt left held goes back to the visitor's, unless a jaunt is taking over. */
  function giveBackSeason() {
    if (roamsYield) return;
    const outing = jauntRuntime?.state;
    if (outing?.jaunt && !['menu', 'outcome'].includes(outing.phase)) return;
    void api.season.restore().then(() => paintBeforeRoam());
  }
  // A jaunt starting (or resumed) takes the clock: any roam open closes first, its season left to the jaunt.
  let roamsYield = false;
  function roamsYieldToJaunt() {
    void api.treks?.end({ quiet: true }); // T-4123: and a trek under way ends
    if (!fireRoam.bar && !afterRoam.bar) return;
    roamsYield = true;
    try { fireRoam.bar?.close(); afterRoam.bar?.close(); } finally { roamsYield = false; }
  }
  // The sky follows the day clock when it runs: relit every half hour of fire time, at most every two seconds.
  api.fire.onFire((iso) => {
    if (!afterRoam.bar || !iso || !(fireState.engine?.rate > 0)) return;
    const m = fireState.engine.minute, now = performance.now();
    if (afterRoam.sky.m !== null && Math.abs(m - afterRoam.sky.m) < 30) return;
    if (now - afterRoam.sky.at < 2000) return;
    afterRoam.sky.m = m; afterRoam.sky.at = now;
    void api.timeOfDay.set(iso.slice(11, 16), { date: iso.slice(0, 10), transient: true });
  });
  async function startAfterScenes() {
    if (afterRoam.scenes || !api.humans) return;
    const [{ createJauntStage }, { createBier, createGoods, createCord, createMattress, GOODS }, scenesMod] = await Promise.all([
      import('./jaunt-stage.js'), import('./stage-props.js'), import('./fire-scenes.js')]);
    if (afterRoam.scenes || !api.humans) return;
    const stage = createJauntStage({ humans: api.humans, parent: api.humans.group, tier: () => api.humans?.tier ?? 'full',
      eye: () => camera.getWorldPosition(new THREE.Vector3()), view: () => camera, bier: createBier,
      goods: { create: createGoods, cord: createCord, mattress: createMattress, spec: (kind) => GOODS[kind] ?? null },
      engines: stageTown().engines });
    const as = { stage, plan: null, seq: 0, since: 0, finder: null,
      release() { stage.release(); as.plan = null; },
      update(dt) {
        const engine = fireState.engine, mod = afterRoam.mod;
        if (!afterRoam.bar || !engine || !mod || jauntRuntime?.state.jaunt) { if (as.plan) as.release(); return; }
        as.since += dt;
        if (as.since >= 1) {
          as.since = 0;
          as.finder ??= typeof contextCity?.streetRows === 'function' ? scenesMod.createStreetFinder(contextCity.streetRows()) : null;
          const at = { visitor: { e: walker.state.e, n: walker.state.n }, minute: engine.minute, catchAt: (e, n) => engine.catchMinute(e, n),
            finder: as.finder, kerfoot: afterRoam.doc?.kerfoot ?? null };
          if (!mod.afterHolds(as.plan, { ...at, clock: stage.clock })) {
            as.plan = mod.planAfter({ ...at, seq: ++as.seq, clock: afterRoam.clock ?? mod.afterClock() });
            if (as.plan.stage) stage.sync(as.plan, { arrived: true }); else stage.release();
          }
        }
        stage.update(dt);
      },
    };
    afterRoam.scenes = as;
    api.afterScenes = {
      pick: (ray) => (afterRoam.bar ? stage.pick(ray) : null), meet: (hit, v) => stage.meet(hit, v),
      get named() { return afterRoam.bar ? stage.named : []; }, get plan() { return as.plan; },
      snapshot: () => ({ plan: as.plan ? { id: as.plan.id, kind: as.plan.kind, why: as.plan.why ?? null, street: as.plan.street ?? null } : null, ...stage.snapshot() }),
    };
  }
  // The roam's state for the rest of the page: the sound (T-3865 reads `active`), the crowd, QA.
  api.postFire = {
    open: (o) => openAfterFire(o),
    get active() { return !!afterRoam.bar; },
    get bar() { return afterRoam.bar; },
    get minute() { return afterRoam.bar ? (fireState.engine?.minute ?? null) : null; },
    /** The crowd layer's after mode (fire-crowd.js `after`): null unless the roam is up. */
    get crowd() {
      const mod = afterRoam.mod, clock = afterRoam.clock;
      if (!afterRoam.bar || !mod) return null;
      return { density: (burnt, m) => mod.afterDensity(burnt, m, clock), kinds: mod.AFTER_CROWD.kinds };
    },
    /** The coal heaps still alight, local metres: [{ e, n }]. */
    coalHeaps() {
      const m = fireState.engine?.minute, c = afterRoam.doc?.coal_heaps;
      if (!afterRoam.bar || !c || !Number.isFinite(m)) return [];
      const until = typeof c.burn_until === 'string' ? Date.parse(`${c.burn_until}:00Z`) : NaN;
      const now = Date.parse(`${fireState.engine.iso}:00Z`);
      if (Number.isFinite(until) && Number.isFinite(now) && now >= until) return [];
      return (c.at ?? []).map(([e, n]) => ({ e, n }));
    },
    /** The near staged people about the visitor: [{ e, n, kind }] (kind: what the group is doing). */
    people() {
      if (!afterRoam.bar || !api.afterScenes) return [];
      const snap = api.afterScenes.snapshot();
      return (snap.cast ?? []).filter((c) => c.drawn && !c.hidden).map((c) => ({ e: c.e, n: c.n, kind: String(c.extra ?? '').replace(/^after_roam_/, '').replace(/_\d+$/, '') }));
    },
    update(dt) {
      if (!afterRoam.bar) return;
      afterRoam.scenes?.update(dt);
      afterRoam.ruins?.update({ e: walker.state.e, n: walker.state.n });
      // The detailed street fronts round the stops stand only outside the burnt district: inside
      // it the stand-ins below them are the fire's ruins (city-context.js hideDetail).
      const m = fireState.engine?.minute;
      if (Number.isFinite(m) && afterRoam.detailAt !== Math.floor(m / 30)) {
        afterRoam.detailAt = Math.floor(m / 30);
        const engine = fireState.engine;
        contextCity?.hideDetail?.((cell) => {
          let burnt = 0;
          for (const [de, dn] of [[0, 0], [35, 35], [-35, 35], [35, -35], [-35, -35]]) {
            const t = engine.catchMinute(cell.e + de, cell.n + dn);
            if (t !== null && Number.isFinite(t) && t <= m) burnt++;
          }
          return burnt >= 3;
        });
      }
    },
    snapshot: () => ({ active: !!afterRoam.bar, time: fireState.engine?.iso ?? null, ruins: afterRoam.ruins?.snapshot() ?? null,
      scenes: api.afterScenes?.snapshot() ?? null, crowd: api.fireCrowd?.stats ?? null }),
  };
  // T-4046: the Great Fire's and After the fire's starting places, chosen on Home and kept on
  // this device (roam-starts.js startChoice), each read when its card is pressed.
  const roamChoices = api.roamChoices = { fire: null, after: null };
  let FIRE_MOMENTS = [];
  const fireStartAt = (id) => {
    const mo = FIRE_MOMENTS.find((m) => m.id === id);
    return !mo || mo.id === 'oleary-barn' ? { at: FIRE_ROAM_FROM, place: 'fire_oleary_barn' } : { at: mo.at, place: mo.anchor };
  };
  const addRoamStartPicks = (parent) => {
    if (!parent) return;
    const row = startRow(parent, t('arrival.welcome.startAt', null, 'Starting at'));
    const line = (key) => splitPlaceLine(t(key));
    roamChoices.fire ??= startChoice({ key: `chicago4d.roamStart.${YEAR}.fire`, store: localStorage, defaults: ['oleary-barn'],
      list: FIRE_MOMENTS.map((m) => ({ id: m.id, label: t(`fireclock.m.${m.id}`) })) });
    addStartPick(row, roamChoices.fire, { slot: 'fire', id: 'roam-start-fire', aria: t('afterfire.fireStartAt'),
      face: (s) => line(`fireclock.m.${s.id}`) });
    void afterDoc().then((doc) => {
      const ids = (doc?.places ?? []).map((spot) => spot.id).filter(Boolean);
      const placeWords = (id) => t(['afterfire', 'p', id].join('.'), {});
      if (!ids.length) return;
      roamChoices.after ??= startChoice({ key: `chicago4d.roamStart.${YEAR}.after`, store: localStorage, defaults: ['court-house'],
        list: ids.map((id) => ({ id, label: placeWords(id) || id })) });
      addStartPick(row, roamChoices.after, { slot: 'after', id: 'roam-start-after', aria: t('afterfire.afterStartAt'),
        face: (s) => ({ name: splitPlaceLine(placeWords(s.id)).name }) });
    }).catch(() => {});
  };
  // Home's fourth choice in 1871: free roam from the O'Leary barn, the fire about to catch.
  // T-3863 (the owner, 2026-11-29: "the three roams are organized together alongside the other
  // two options of [Jaunt] and go to"): in 1871 Free roam is a group of three, before the fire
  // (the Sunday city, #home-roam as ever), the Great Fire and after it, under Jaunt and Go to.
  {
    const fireBtn = document.getElementById('welcome-fire'), afterBtn = document.getElementById('welcome-after-fire');
    if (fireBtn && String(YEAR) === '1871') {
      fireBtn.hidden = false;
      // T-4046 (the owner, 2026-12-07: "could it be also for during and after the fire? … There
      // would be a default start like the barn for the fire"): each roam starts where Home's
      // "Starting at" row says. The Great Fire's places are its moments (fire-clock.js, a place
      // at its hour); the barn opens just before it catches, as it always has.
      fireBtn.addEventListener('click', () => {
        if (!api.welcome?.enter('spawn')) return;
        void openFireRoam(fireStartAt(roamChoices.fire?.current()));
      });
      const actions = fireBtn.closest('.welcome-actions'), head = document.getElementById('welcome-roams-head');
      const roamBtn = document.getElementById('home-roam');
      if (actions && afterBtn) {
        actions.dataset.roams = '3';
        if (head) head.hidden = false;
        actions.querySelector('.welcome-roams')?.setAttribute('role', 'group');
        actions.querySelector('.welcome-roams')?.setAttribute('aria-labelledby', 'welcome-roams-head');
        const words = (btn, strong, span) => {
          const title = btn?.querySelector('strong'), sub = btn?.querySelector(':scope > span');
          if (title) title.textContent = strong;
          if (sub) sub.textContent = span;
        };
        void Promise.all([import('./strings/after-fire.js'), import('./menu-icons.js'), import('./strings/fire-clock.js'), import('./fire-clock.js')]).then(([, { iconSvg }, , clock]) => {
          FIRE_MOMENTS = clock.MOMENTS;
          // Before the fire is Free roam itself: as a tab (inside a choice) it says so.
          const strong = roamBtn?.querySelector('strong');
          if (strong) {
            const full = document.createElement('span'), tab = document.createElement('span');
            full.className = 'welcome-roam-full'; full.textContent = t('afterfire.before');
            tab.className = 'welcome-roam-tab'; tab.textContent = t('afterfire.roamTab');
            strong.replaceChildren(full, tab);
          }
          paintBeforeRoam();
          // T-4046: a starting place under each of the three cards.
          addRoamStartPicks(roamBtn?.parentElement);
          words(fireBtn, t('afterfire.fire'), t('afterfire.fireNight'));
          if (!fireBtn.querySelector('.menu-icon')) fireBtn.insertAdjacentHTML('afterbegin', iconSvg('night', 22));
          if (!afterBtn.querySelector('.menu-icon')) afterBtn.insertAdjacentHTML('afterbegin', iconSvg('day', 22));
          words(afterBtn, t('afterfire.welcome'), t('afterfire.welcomeSub'));
          // T-4118 (the owner, 2026-12-09: "can you call them chapter 1 2 3 also to give people some
          // structure to the narrative"): each roam card carries its chapter above its name.
          [roamBtn, fireBtn, afterBtn].forEach((btn, i) => {
            const title = btn?.querySelector('strong');
            if (!title || btn.querySelector('.roam-chapter')) return;
            const ch = document.createElement('small');
            ch.className = 'roam-chapter'; ch.textContent = t('afterfire.chapter', { n: i + 1 });
            title.before(ch);
          });
          if (head) head.textContent = t('afterfire.roams');
        }).catch(() => {});
        // T-3863: Before the fire from Home is that roam: a fire or after-fire roam still open closes.
        roamBtn?.addEventListener('click', () => { if (api.welcome?.state === 'world') { fireRoam.bar?.close(); afterRoam.bar?.close(); } });
        afterBtn.hidden = false;
        afterBtn.addEventListener('click', () => {
          if (!api.welcome?.enter('spawn')) return;
          void openAfterFire({ place: roamChoices.after?.current() ?? 'court-house' });
        });
      }
    }
  }
  // T-3893 (the owner, 2026-11-29: the top-left chip should "show the date and time in a clean and
  // compact way and make that clear as a time navigator menu", to set the hour, "play real time"
  // and "accelerate time" as the fire clock does; "it would be the same time, right? if you
  // changed it on one or the other? ... constrained within the constraints of the jaunt or time
  // sequence you are in"). ONE clock, held by whoever has it (time-nav.js navMode): free roam's
  // own hour (the same state as Settings › Time of day, run on here at the fire clock's speeds,
  // the sky relit as the fire roam relights it), a jaunt's stops, or a fire roam's clock (the
  // same control its bar drives). The panel (time-nav-view.js) loads on the first tap.
  const townClock = { rate: 0, m: null, litM: null, litAt: -Infinity };
  let timeNavView = null, timeNavLoading = null, fireClockMod = null;
  const chipEl = () => document.getElementById('year-badge');
  const sunMinute = () => timeNavMod.minutesOf(world.sunTime) ?? 0;
  // (The jaunt runtime is declared further down this boot: read before it is, nobody holds the hour.)
  // A jaunt parked at Home (menu) or finished (outcome) holds nothing: the teen playtest,
  // 2026-12-05, found the chip still reading JAUNT after Finish, and a tap on it did nothing.
  const jauntHolds = () => { try { const rs = jauntRuntime?.state; return !!rs?.jaunt && !['menu', 'outcome'].includes(rs.phase) && !fireRoam.bar && !afterRoam.bar; } catch { return false; } };
  const timeNavMode = () => timeNavMod.navMode({ jaunt: jauntHolds(),
    fire: !!fireRoam.bar && !!fireState.engine, after: !!afterRoam.bar && !!fireState.engine });
  /** Hold the town clock where it stands and keep that minute as the visitor's hour. */
  function holdTownClock({ keep = true } = {}) {
    if (!(townClock.rate > 0)) return;
    const m = townClock.m;
    townClock.rate = 0; townClock.m = null;
    if (keep && !timeState.transient && Number.isFinite(m)) void api.timeOfDay.set(timeNavMod.hhmm(m)).then(() => gateFrame.invalidate());
  }
  const town = {
    minute: () => (townClock.rate > 0 && Number.isFinite(townClock.m) ? townClock.m : sunMinute()),
    rate: () => townClock.rate,
    setRate(r) {
      if (!(r > 0)) { holdTownClock(); return; }
      if (timeState.transient || jauntHolds()) return;
      if (!(townClock.rate > 0)) { townClock.m = sunMinute(); townClock.litM = townClock.m; townClock.litAt = performance.now(); }
      townClock.rate = r;
    },
    set(m) {
      if (timeState.transient) return;
      if (townClock.rate > 0) { townClock.m = m; townClock.litM = m; townClock.litAt = performance.now(); applyTime(timeNavMod.hhmm(m)); gateFrame.invalidate(); return; }
      void api.timeOfDay.set(timeNavMod.hhmm(m)).then(() => gateFrame.invalidate());
    },
    names: TIME_NAMES.map((n) => ({ id: n.id, label: n.label })),
    named(id) { holdTownClock({ keep: false }); void api.timeOfDay.set(id).then(() => gateFrame.invalidate()); },
    namedNow: () => (TIME_NAMES.some((n) => n.id === timeState.own) ? timeState.own : null),
    text: (m) => timeNavMod.clockText(m),
  };
  const fireText = (m) => {
    const iso = fireMapIsoOf(Math.floor(m));
    return { ...timeNavMod.clockText(timeNavMod.minutesOf(iso.slice(11, 16)) ?? 0), date: timeNavMod.dayLine(iso, LANG) };
  };
  function sequence() {
    const mode = timeNavMode();
    if (mode === 'fire' && fireRoam.control && fireClockMod) {
      const from = fireMapMinutesOf(fireClockMod.CLOCK_FROM), to = fireMapMinutesOf(fireClockMod.CLOCK_TO);
      return { id: 'fire', ...fireRoam.control, from, to, rates: fireClockMod.RATES, text: fireText,
        ticks: timeNavMod.spanTicks(from, to, fireMapIsoOf, LANG),
        moments: fireClockMod.MOMENTS.map((mo) => ({ id: mo.id, label: t(`fireclock.m.${mo.id}`, mo.id), minute: fireMapMinutesOf(mo.at) })),
        moment: (id) => fireRoam.go?.moment?.(id), step: 15, leave: () => fireRoam.bar?.close(),
        note: (m, r) => fireRoam.view?.burnThroughText?.(m, r) ?? '' };
    }
    if (mode === 'after' && afterRoam.control && afterRoam.mod) {
      const span = afterRoam.clock ?? afterRoam.mod.afterClock();
      return { id: 'after', ...afterRoam.control, from: span.from, to: span.to, rates: afterRoam.mod.AFTER_RATES, text: fireText,
        ticks: timeNavMod.spanTicks(span.from, span.to, fireMapIsoOf, LANG), moments: [], step: 60, leave: () => afterRoam.bar?.close() };
    }
    return null;
  }
  const timeNavCtx = {
    onClockKey: (id, rate) => blackbox.log('clock', { id, to: rate }),
    mode: () => { const m = timeNavMode(); return (m === 'fire' || m === 'after') && !sequence() ? 'town' : m; },
    chip: chipEl,
    dateLine: () => {
      const m = timeNavMode(), seq = (m === 'fire' || m === 'after') ? sequence() : null;
      if (seq) { const x = seq.minute(); if (Number.isFinite(x)) return fireText(x).date; }
      return timeNavMod.dayLine(world.sunDate, LANG);
    },
    town,
    get seq() { return sequence(); },
    jaunt: {
      current() {
        const st = jauntRuntime?.state;
        if (!st?.jaunt || !jauntsModule) return { stops: [], minute: sunMinute() };
        const hourOf = (value, date) => world.resolveTime(value, date || world.sunDate).hhmm;
        return { stops: timeNavMod.jauntTimeline(jauntsModule.routeStops(st), st.jaunt, hourOf), minute: sunMinute() };
      },
      jump: (id) => (jauntActions ?? jauntRuntime)?.jump?.(id),
      // The window sits inside the jaunt's own panel, between its story and its keys.
      host: () => {
        const panel = document.getElementById('jaunt-panel');
        return panel && !panel.hidden ? { panel, before: panel.querySelector(':scope > .jaunt-controls') } : null;
      },
      toggle: () => { try { jauntPanel?.collapse(!jauntPanel.collapsed); } catch { /* no jaunt panel yet */ } },
      end: () => { (jauntActions ?? jauntRuntime)?.end?.(); },
      own: () => ({ time: (({ time, ampm }) => `${time} ${ampm}`)(timeNavMod.clockText(timeNavMod.minutesOf(world.resolveTime(timeState.own, timeState.ownDate ?? world.sunDate).hhmm) ?? 0)),
        season: seasonState.own }),
    },
    season: {
      current: () => seasonState.season,
      day: (sn) => timeNavMod.shortDay(sn === seasonState.season ? seasonState.date : seasonDate(sn, loaded.scene.target_date), LANG),
      locked: () => timeNavMode() !== 'town',
      set(sn) {
        // Through Settings' own control, so the stored choice and Settings agree.
        const sel = document.getElementById('s-season');
        if (sel) { sel.value = sn; sel.dispatchEvent(new Event('change', { bubbles: true })); }
        else void api.season.set(sn).then(() => gateFrame.invalidate());
      },
    },
    year: { label: String(CIVIL_YEAR ?? YEAR), open: () => { void navigatorUi?.select('jump', { focus: true }); } },
    // Free roam and Settings share the same date change, including seasonal planting.
    viewingDate: !fairScene && seasonDay && viewingDate ? {
      min: viewingDate.min, max: viewingDate.max,
      current: () => seasonState.date.slice(0, 10),
      set(day) {
        if (timeNavMode() !== 'town') return;
        viewingDate.value = day;
        viewingDate.dispatchEvent(new Event('change', { bubbles: true }));
      },
    } : null,
    // T-4398: the 1893 fair's day, any day it was open; going to another builds the fair for it.
    fairDay: fairScene ? {
      current: () => fairDay(), min: FAIR_1893.opens, max: FAIR_1893.closes,
      presets: FAIR_PRESETS.map((preset) => ({ day: preset.day, label: LANG === 'es' ? preset.es : preset.en })),
      words: (day) => timeNavMod.dayWords(day, LANG), notes: (day) => dayNotes(day, LANG),
      step: (day, n) => stepFairDay(day, n),
      locked: () => timeNavMode() !== 'town',
      go: (day) => goFairDay(day),
    } : null,
    roams: String(YEAR) === '1871' ? {
      // The roam check's words: the day and hour being left, and where and when each roam opens.
      here() {
        const m = timeNavMode();
        const at = m === 'fire' ? fireRoam.control?.minute?.() : m === 'after' ? afterRoam.control?.minute?.() : null;
        const iso = Number.isFinite(at) ? fireMapIsoOf(Math.floor(at)) : `${world.sunDate ?? loaded.scene.target_date}T${timeNavMod.hhmm(town.minute())}`;
        return { when: timeNavMod.whenWords(iso, LANG) };
      },
      where(id) {
        if (id === 'fire') return { when: timeNavMod.whenWords(FIRE_ROAM_FROM, LANG), place: t('timenav.placeBarn') };
        if (id === 'after') return { when: timeNavMod.whenWords(afterRoam.clock ? fireMapIsoOf(afterRoam.clock.start) : AFTER_ROAM_START, LANG), place: t('timenav.placeCourt') };
        // T-3863: the visitor's own Season's day and own hour, where Before the fire lands.
        const ownDay = (seasonState.ownDate ?? seasonDate(seasonState.own, loaded.scene.target_date)) || loaded.scene.target_date;
        const ownHour = world.resolveTime(timeState.own, ownDay).hhmm;
        return { when: timeNavMod.whenWords(`${ownDay}T${timeNavMode() === 'town' ? timeNavMod.hhmm(town.minute()) : ownHour}`, LANG), place: t('timenav.placeHere') };
      },
      open(id) {
        holdTownClock();
        if (id === 'before') { afterRoam.bar?.close(); fireRoam.bar?.close(); }
        else if (id === 'fire' && !fireRoam.bar) void openFireRoam({ at: FIRE_ROAM_FROM, place: 'fire_oleary_barn' });
        else if (id === 'after' && !afterRoam.bar) void openAfterFire({ place: 'court-house' });
      },
    } : null,
    onToggle: (on) => { chipEl()?.setAttribute('aria-expanded', on ? 'true' : 'false'); paintChipClock(); },
  };
  /** Where a fire roam's bar is mounted: inside the time window (its slot). */
  async function timeNavHost() { return (await timeNavPanel())?.slot ?? document.body; }
  async function timeNavPanel() {
    timeNavLoading ??= Promise.all([import('./time-nav-view.js'), import('./fire-clock.js').then((m) => { fireClockMod = m; })])
      .then(([{ mountTimeNav }]) => (timeNavView ??= mountTimeNav(document.body, timeNavCtx)))
      .catch((err) => { timeNavLoading = null; console.warn('[time] the navigator did not load:', err?.message ?? err); return null; });
    return timeNavLoading;
  }
  /** The chip's time and its tag: ▶ ×60 while the town clock runs, JAUNT, FIRE or AFTER. */
  let chipPaintKey = '';
  /** The chip's clock, { time, ampm }: the one clock the Navigator's Home says too (teen playtest). */
  function chipClockText() {
    const mode = timeNavMode(), seq = (mode === 'fire' || mode === 'after') ? sequence() : null;
    const m = seq ? seq.minute() : town.minute();
    return seq && Number.isFinite(m) ? fireText(m) : timeNavMod.clockText(Number.isFinite(m) ? m : 0);
  }
  function paintChipClock() {
    const chip = chipEl(); if (!chip) return;
    const mode = timeNavMode(), seq = (mode === 'fire' || mode === 'after') ? sequence() : null;
    const m = seq ? seq.minute() : town.minute();
    const c = seq && Number.isFinite(m) ? fireText(m) : timeNavMod.clockText(Number.isFinite(m) ? m : 0);
    const running = seq ? seq.rate() > 0 : townClock.rate > 0;
    const rate = seq ? seq.rate() : townClock.rate;
    const tag = mode === 'jaunt' ? 'jaunt' : mode === 'fire' ? 'fire' : mode === 'after' ? 'after' : running ? 'run' : '';
    const key = `${c.time}|${c.ampm}|${tag}|${rate}|${world.sunDate}`;
    if (key === chipPaintKey) return;
    chipPaintKey = key;
    const time = document.getElementById('badge-time'), state = document.getElementById('badge-state');
    if (time) {
      const small = document.createElement('small'); small.textContent = c.ampm;
      time.replaceChildren(document.createTextNode(c.time), small); time.hidden = false;
    }
    chip.dataset.clock = mode === 'fire' || mode === 'after' ? mode : running ? 'run' : 'held';
    if (state) {
      const NS = 'http://www.w3.org/2000/svg', svg = document.createElementNS(NS, 'svg');
      svg.setAttribute('viewBox', '0 0 12 12'); svg.setAttribute('aria-hidden', 'true');
      const path = document.createElementNS(NS, 'path'); svg.append(path); path.setAttribute('fill', 'currentColor');
      if (tag === 'jaunt') path.setAttribute('d', 'M2 5.5h8v5.5H2z M4 5.5V4a2 2 0 0 1 4 0v1.5h-1.2V4a.8.8 0 0 0-1.6 0v1.5z');
      else path.setAttribute('d', 'M3 2 L10 6 L3 10 Z');
      const words = tag === 'jaunt' ? t('timenav.jaunt') : tag === 'fire' ? t('timenav.fire') : tag === 'after' ? t('timenav.after') : tag === 'run' ? `${rate}×` : '';
      if (!tag) state.replaceChildren();
      else if (tag === 'fire' || tag === 'after') state.replaceChildren(...(running ? [svg] : []), document.createTextNode(running ? `${words} ${rate}×` : words));
      else state.replaceChildren(svg, document.createTextNode(words));
      state.hidden = !tag;
    }
    const spoken = `${spokenDay(world.sunDate)} ${chip.querySelector('.badge-year')?.textContent ?? ''}`.trim();
    chip.setAttribute('aria-label', t('timenav.chipLabel', { day: spoken, time: `${c.time} ${c.ampm}` }, `${spoken}, ${c.time} ${c.ampm}. Open the time navigator`));
  }
  void import('./strings/time-nav.js').then(() => { chipPaintKey = ''; paintChipClock(); }).catch(() => {});
  const sheetOverTime = () => /^(half|full)$/.test(document.documentElement.dataset.sheet ?? '');
  api.timeNav = {
    async open(o) { const v = await timeNavPanel(); if (sheetOverTime()) navigatorUi?.dock(); v?.open(o); },
    async close(o) { timeNavView?.close(o); },
    // On a phone the Navigator's sheet, up at half or full, covers the window: the chip or T puts
    // the sheet down and shows the window, rather than toggling it unseen.
    async toggle(o) { const v = await timeNavPanel(); if (!v) return; if (sheetOverTime()) { navigatorUi?.dock(); v.open(o); } else v.toggle(o); },
    get isOpen() { return !!timeNavView?.isOpen; },
    get mode() { return timeNavCtx.mode(); },
    /** The town clock: { minute, rate } (rate 0 is held). */
    get town() { return { minute: town.minute(), rate: townClock.rate }; },
    /** What the chip's clock reads, { time, ampm } (a fire roam's hour in a fire roam). */
    get clock() { return chipClockText(); },
    run: (rate = timeNavMod.TOWN_DEFAULT_RATE) => town.setRate(rate),
    hold: () => town.setRate(0),
    set: (m) => town.set(m),
    paint: () => { chipPaintKey = ''; paintChipClock(); },
    update(dt) {
      if (townClock.rate > 0) {
        // A jaunt, or a fire roam, takes the hour: the town clock holds where it was.
        if (timeState.transient || jauntHolds() || fireRoam.bar || afterRoam.bar) holdTownClock({ keep: false });
        else {
          townClock.m = timeNavMod.advance(townClock.m, dt, townClock.rate);
          const now = performance.now();
          if (timeNavMod.relightDue({ minute: townClock.m, litMinute: townClock.litM, now, litAt: townClock.litAt, rate: townClock.rate })) {
            townClock.litM = townClock.m; townClock.litAt = now;
            applyTime(timeNavMod.hhmm(townClock.m));
          }
        }
      }
      chipTick += dt;
      if (chipTick >= 0.25) {
        chipTick = 0; paintChipClock();
        // The window follows who holds the clock (a jaunt, a fire roam), loading on the first.
        if (timeNavView) timeNavView.sync();
        else if (timeNavCtx.mode() !== 'town') void timeNavPanel().then((v) => v?.sync());
      }
    },
  };
  let chipTick = 0;
  // T: the time navigator, from the keyboard.
  window.addEventListener('keydown', (e) => {
    if (!e.key || e.repeat || e.ctrlKey || e.metaKey || e.altKey || isTyping(e.target) || e.key.toLowerCase() !== 't') return;
    if (document.getElementById('hud')?.hidden) return;
    e.preventDefault(); void api.timeNav.toggle();
  });
  let guideFaq = null; // T-2662
  const jauntCatalogs = {}; // T-2666: each destination's Jaunt catalog, for Guide › For teachers
  // T-2634: Free roam's one-time tip, once per device.
  // Teen playtest, 2026-12-05: one hint at a time while the Field Check runs: the tip waits
  // (still owed) behind the tour's bubble, as the Navigator's hints do.
  const roamTip = createRoamTip({ el: document.getElementById('roam-tip'), padLabel: () => controller.device && controller.label(0),
    blocked: () => !!(api.tour?.running || api.tour?.pending) });
  api.roamTip = roamTip;
  // Any first move of the visitor's own puts the tip away: it has said its piece.
  for (const type of ['pointerdown', 'keydown']) {
    window.addEventListener(type, (e) => { if (roamTip.showing && e.target?.id !== 'roam-tip') roamTip.hide(); }, { capture: true });
  }
  // ---- T-2664: the Field Check offered once per device on Home (welcome.js paints it),
  // and the one-time hints after it: the first Jaunt, the first Jump, the first
  // Reconstructed building. A hint waits while the Field Check runs, and goes at the
  // visitor's next move or after a few seconds.
  const tourOffer = createTourOffer();
  const hints = createHints({ el: document.getElementById('nav-hint'),
    words: id => id === 'interact' && controller.device ? `Press ${controller.label(2)} or R to choose something nearby.` : null,
    blocked: () => !!api.tour?.running });
  const jumpedIn = takeJumped();
  let tourEntering = false;
  api.tourOffer = tourOffer;
  api.hints = hints;
  // T-2665: the Navigator License, awarded once per device as the Field Check's Finish
  // closes it (below, at the tour), and kept with the Jaunt keepsakes in Jaunts' daybook.
  const license = createLicense();
  api.license = license;
  for (const type of ['pointerdown', 'keydown']) {
    window.addEventListener(type, () => { if (hints.showing) hints.hide(); }, { capture: true });
  }
  function enterWorld({ spawn: destination = null, resume = false } = {}) {
    if (!gateOpen || !api.ready) return false;
    if (!resume) {
      if (destination) {
        if (!spawnAtDestination(destination)) return false;
      } else {
        api.townTransport?.cancelDriverApproaches();
        // T-4046: Free roam from Home starts at the chosen showpiece (an anchor, stood where Go to
        // would stand); every other way in, and a start that cannot be stood on, keeps the spawn.
        const startId = tourEntering ? null : roamStart?.take();
        // T-4043: keep a link's exact camera on first entry unless the visitor chose another start.
        const linkedArrival = !enteredWorld && !tourEntering && (!startId || startId === requestedAnchor?.id) ? requestedAnchor : null;
        const start = startId && !linkedArrival ? destinations.byId('anchor', startId) : null;
        // Where the default is the scene's own opening spot, keep its authored framing (Grand Basin).
        const atSpawn = start && startId === roamStart.defaultId && start.local_e === loaded.scene.spawn?.local_e
          && start.local_n === loaded.scene.spawn?.local_n;
        if (!start || atSpawn || !spawnAtDestination(start)) {
          travel.stop('spawn'); popup.close();
          const arrival = linkedArrival ?? loaded.scene.spawn ?? spawn;
          hud.setFly(Number.isFinite(arrival.altitude_m), { announce: false });
          walker.teleport(arrival);
        }
      }
    }
    const firstEntry = !enteredWorld;
    gateOpen = false;
    visualClockReset = true;
    enteredWorld = true;
    // T-4188: the card's ghost glides left and folds into the docked Navigator (below, once docked).
    let fold = null;
    try { fold = gate.hidden ? null : captureFold(gate.querySelector('.gate-card')); } catch { fold = null; }
    gate.hidden = true;
    hudRoot.inert = false;
    hud.show();
    if (firstEntry) hud.restore();
    // T-3671 (WCAG 4.1.3): a screen reader hears where the visitor has arrived.
    announce(t('nav.a11y.arrived', { year: String(loaded.scene?.id ?? loaded.scene?.target_date ?? '').slice(0, 4) }));
    // T-2617: into the town with the Navigator docked (§07: Free roam docks it), and
    // the probe looks again at whatever the eye has just been set down in front of.
    navigatorUi?.dock();
    try { fold?.play(document.getElementById('navigator')); } catch { /* the town is in either way */ }
    target?.invalidate();
    targetTag?.setEnabled(true);
    backends.activate(coarse ? touch : pointerlock);
    // T-2661: no control-help popover on the way in; the line below says the two moves
    // that matter, and Guide in the Navigator holds the rest.
    // T-2614: audio was resumed by the Home choice that brought us here (gesture-gate.js);
    // the look waits for a click on the scene, and the tag says so until it is taken.
    gesture.setLook({ inWorld: true, backend: backends.name, locked: pointerlock.isLocked });
    // Teen playtest, 2026-12-05: not under a Field Check starting or picked up again, whose
    // own steps say how to walk and look; one hint at a time.
    if (!(tourEntering || api.tour?.running || api.tour?.pending)) hud.say(controller.device ? `Inspect with ${controller.label(0)} or E · Interact with ${controller.label(2)} or R` : backends.name === 'touch'
      ? 'Left thumb walks · drag the right side to look · tap a building'
      : 'W A S D to walk · R to interact · E to inspect what you are looking at');
    // T-2634: Free roam (no destination, not a resume) docks the Navigator, above, and
    // the first time on this device says how to inspect.
    if (!resume && !destination && !tourEntering) roamTip.show({ touch: backends.name === 'touch' });
    // T-1727: an address that asked for a structure version hears, on the way in, what
    // it got — above all when it did NOT get it, which must never pass silently.
    if (firstEntry) hud.announceStructureVersion();
    // T-3617: a house still drawing without a picture after every read says so, once,
    // on the way in, rather than standing there in white stone (the owner's 2026-11-16 boot).
    if (firstEntry && api.texturesLost.length) {
      hud.say(`${api.texturesLost.length === 1 ? 'One building' : `${api.texturesLost.length} buildings`} `
        + 'did not get all their pictures (a network hiccup). Reload the page to fetch them again.', 12000);
    }
    // T-2663: a Field Check left running before a reload picks up at the same step.
    if (firstEntry && !api.tour?.running) api.tour?.resume();
    // T-2664: the far year of a first Jump says, once, how to go back.
    if (firstEntry && jumpedIn) hints.show('jump');
    // A shared meeting link uses Find's checked stand and only the first Free
    // roam entry. Never move the visitor out of a chosen activity or a resume.
    const meet = params.get('meet');
    if (meet && firstEntry && !destination && !resume && !tourEntering && !api.tour?.running && !jauntEntering) {
      awaitMeeting(meet);
    }
    // A Go to selection from Home skips the travel callback. Show the
    // same fair card here, with the chosen picture only for a Photos row.
    if (destination?.kind === 'place' && destination.from?.startsWith('fair:')) {
      notePlace('arrived', destination.id);
      openBuilding(destination.id);
    } else if (destination?.kind === 'photo' && destination.picture &&
        (destination.picture.spot?.frame === 'scene' || contextCity?.exhibitRecord?.(destination.of))) {
      void api.fromSpot?.(destination.of, destination.picture);
      openBuilding(destination.of, { photo: destination.picture.id });
    }
    return true;
  }
  let jauntPreview, jauntRuntime, jauntPanel, jauntReady, jauntReturnId;
  // The teen playtest, 2026-12-05: leaving for the year picker or another year while a jaunt is
  // under way (parked at Home included) says, in the same question, that the jaunt ends.
  recallHome?.outing?.(() => { const rs = jauntRuntime?.state; return rs?.jaunt && rs.phase !== 'outcome' ? { title: rs.jaunt.title } : null; });
  recallHome?.onReturn(() => { try { if (jauntRuntime?.state?.jaunt && jauntRuntime.state.phase !== 'outcome') jauntRuntime.explore(); } catch { /* the page leaves anyway */ } });
  let jauntEntering = false;
  // T-3923: seconds until the closing scene's last words are done, for its music (sound.js).
  let jauntClosingLeft = () => null;
  let jauntOpeningHold = () => {}; // the owner, 2026-12-07: the opening flight stays up while its voice reads
  // T-1256: a saved outing is offered back once, the first time the Jaunts menu opens in
  // this visit, and never over an outing already under way.
  let jauntRestoreTried = false;
  const jauntRoot = document.getElementById('welcome-jaunts-content');
  function jauntError(error) {
    const message = document.createElement('p'); message.setAttribute('role', 'alert');
    message.textContent = `The outing could not start: ${error.message}. Choose Start Jaunt to try again.`;
    jauntRoot.append(message);
  }
  // T-3694: a jaunt stop's own place and building, from the destination list's record, without
  // the stand-off destinations.resolve works out (that plans on the route grid, and builds it).
  const jauntPlace = (target) => {
    const t = target && destinations.byId(target.kind, target.id);
    if (!t || !Number.isFinite(t.e) || !Number.isFinite(t.n)) return null;
    return { e: t.e, n: t.n, structureId: t.kind === 'structure' ? t.id : (t.at || null) };
  };
  // T-3694 (the owner, 2026-11-19: "after all that app loading when you click on jaunts it waits
  // and needs to load again ... i dont want to blow everyones memory up again"): what the Jaunts
  // list reads is fetched while Home shows, once the town is ready and settled, in idle time:
  // the outing's code (imported, not run: nobody's hands take the fight motions up until a list
  // opens), the year's catalog and daybook, and the cards' pictures file. About 0.1 to 0.2 MB
  // on the wire and a few megabytes held; no route, stage, voice or picture is fetched or
  // built. In the town it waits until Home shows again, so nothing is added while the visitor
  // walks. A tap that comes first loads the same files, as before.
  let jauntModules = null, jauntsModule = null, jauntActions = null;
  // The owner, 2026-11-30: the 18+ tellings' gunshots (battle-audio.js), loaded once a staged hand takes up a gun.
  let battleAudio = null, battleAudioLoad = null;
  const battleHear = {
    prepare() {
      battleAudioLoad ??= import('./battle-audio.js').then(({ createBattleAudio }) => (battleAudio = createBattleAudio({ sound: () => api.sound ?? null })))
        .catch((err) => { console.warn('[4D Chicago] battle audio', err); });
      void battleAudioLoad.then(() => battleAudio?.prepare());
    },
    shot(at, eye) { if (battleAudio) return battleAudio.shot(at, eye); battleHear.prepare(); return false; },
    get state() { return battleAudio?.state ?? null; },
  };
  api.battleAudio = battleHear;
  const loadJauntModules = () => (jauntModules ??= Promise.all([import('./jaunt-preview.js'), import('./jaunts.js'), import('./jaunt-panel.js'), import('./travel-estimate.js'), import('./jaunt-context.js'), import('./jaunt-cards.js'), import('./narration.js'), import('./jaunt-pace.js'),
    // T-3627: a stop's stage and what it plays with load with the outing, not with the town:
    // the cast (jaunt-stage.js), the adults jaunts' weapons and motions (human-fight.js) and
    // wounds (human-blood.js), the burning of the first fort (fort-fire.js) and the bier.
    import('./jaunt-stage.js'), import('./human-fight.js'), import('./human-blood.js'), import('./fort-fire.js'), import('./stage-props.js'), import('./fort-guns.js'),
    // What the list's own modules import, so they arrive in the same round, not one after another.
    import('./jaunt-menu.js'), import('./jaunt-journal.js'), import('./jaunt-understanding-view.js')])
    .then((mods) => { jauntsModule = mods[1]; return mods; })
    .catch((error) => { jauntModules = null; throw error; }));
  // A catalog or daybook read ahead, handed to the list's first read of it, then forgotten.
  const jauntWarm = new Map();
  const jauntFileUrl = (name) => String(new URL(`sidecars/${encodeURIComponent(YEAR)}/jaunts/${name}`, bases.dataBase));
  const warmJauntFile = (name) => {
    const url = jauntFileUrl(name);
    if (!jauntWarm.has(url)) jauntWarm.set(url, fetch(url, { cache: 'no-cache' })
      .then((res) => res.blob().then((body) => new Response(body, { status: res.status, statusText: res.statusText, headers: res.headers })))
      .catch(() => null));
  };
  const jauntFetch = (url, options) => {
    const key = String(url), warm = jauntWarm.get(key);
    if (!warm) return fetch(url, options);
    jauntWarm.delete(key);
    return warm.then((res) => res ?? fetch(url, options));
  };
  let jauntsWarmed = false;
  function warmJaunts() {
    if (jauntsWarmed || jauntReady) return;
    jauntsWarmed = true;
    warmJauntFile('catalog.json'); warmJauntFile('daybook.json');
    void ensurePictures();
    loadJauntModules().catch(() => { jauntsWarmed = false; });
  }
  // After ready, past the boot's settle (measure_boot_payload.mjs reads 3 s past ready), when the
  // page is next idle and Home is up.
  const JAUNT_WARM_AFTER_MS = 3500;
  let jauntWarmTimer = null;
  function warmJauntsSoon(delay = JAUNT_WARM_AFTER_MS) {
    if (jauntsWarmed || jauntReady || jauntWarmTimer) return;
    jauntWarmTimer = setTimeout(() => {
      const go = () => { jauntWarmTimer = null; if (api.ready && gateOpen) warmJaunts(); };
      if (typeof requestIdleCallback === 'function') requestIdleCallback(go, { timeout: 2000 }); else go();
    }, delay);
  }
  // A hand on its way to Take a Jaunt starts the reads at once.
  for (const type of ['pointerenter', 'pointerdown', 'focus']) {
    document.getElementById('welcome-jaunts')?.addEventListener(type, () => { if (api.ready) warmJaunts(); }, { passive: true });
  }
  function ensureJaunts() {
    return jauntReady ??= loadJauntModules()
      .then(([preview, runtime, panel, estimates, context, cards, voices, pace, { createJauntStage }, humanFight, humanBlood, { createFortFire }, { createBier, createGoods, createCord, createMattress, GOODS }, { createFortGuns }]) => {
      useFightMotions(humanFight); // every hand in town takes the fight motions up
      const resolveJaunt = target => {
        const resolved = destinations.resolve(target);
        return resolved?.structureId ? { kind: 'structure', id: resolved.structureId, label: resolved.label } : resolved;
      };
      // T-3728 (Bill's PC, 2026-11-23): the outing's time remaining is priced on the stand and
      // the route of the stop it is at or going to, and building to building past that, as the
      // Jaunts list times its cards (T-3694). Every stop's stand worked out at once (each a
      // stand-off search with its sight-line tests, and a route planned for every leg) was
      // about 2.8 s of the jaunt start on the UHD 630, and came back at every leg. A stand is
      // worked out once a visit; the stop being walked to has its own anyway.
      const jauntStands = new Map();
      const realStand = (target, mode) => {
        const key = `${target?.kind}:${target?.id}:${mode}`;
        if (!jauntStands.has(key)) {
          const resolved = resolveJaunt(target);
          jauntStands.set(key, (resolved && travel.destinationOf(resolved, { mode, card: false })) ?? null);
        }
        return jauntStands.get(key);
      };
      const sameStop = (a, b) => !!a && !!b && (a === b || (a.kind === b.kind && a.id === b.id));
      const estimateOptions = (mode, near = null) => ({ resolve: target => {
        if (!near || sameStop(target, near)) return realStand(target, mode);
        const place = jauntPlace(target);
        return place && { e: place.e, n: place.n, building: true };
      }, settings: hud.settings, router: { plan(from, to, options) {
        // Building to building is this estimate's way of timing a later leg, not a route that
        // failed to plan: the list's own figure (a third again on the straight line).
        if (from?.building || to?.building) {
          const length_m = Math.hypot(to.e - from.e, to.n - from.n) * 1.3;
          return { points: [[from.e, from.n], [to.e, to.n]], length_m };
        }
        return travel.router?.plan?.(from, to, options) ?? null;
      } } });
      // T-3694 (the owner, 2026-11-19: "i dont want to blow everyones memory up again"): the
      // Jaunts list times its cards from the stops' own places, building to building, and never
      // plans a route. Planning one built the whole town's route grid (11.9 million cells, about
      // 270 MB and 2 s in 1835) just to show the list, then ran a plan for every leg of thirty
      // cards before any card showed: most of the wait after Take a Jaunt. The outing itself
      // still times its legs by the routes it walks once it starts (`estimate` below).
      const menuEstimateOptions = () => ({ resolve: target => {
        const place = jauntPlace(target);
        return place && { e: place.e, n: place.n };
      }, settings: hud.settings, router: null });
      const menuEstimate = (row, mode) => {
        const e = estimates.estimateJaunt(row, mode, menuEstimateOptions(mode));
        // Building to building is the list's way of timing, not a route that failed to plan.
        return e && { ...e, approx: false };
      };
      // T-3578: the jaunt voices. A Listen tap turns sound on (and Narration up) if it is off;
      // with sound on, each stop's voice starts as you arrive.
      const narration = api.narration = voices.createNarration({
        deviceRetry: () => t('guideme.listen.retry'),
        speech: () => api.sound?.speech ?? null,
        wake: () => {
          if (isMuted(soundNow().current, MUTE_KEYS.all)) flipSoundKey(MUTE_KEYS.all);
          if (isMuted(soundNow().current, MUTE_KEYS.narration)) flipSoundKey(MUTE_KEYS.narration);
          gesture.unlockAudio();
          return loadSound().then(sound => sound?.sync());
        },
        duck: on => api.sound?.setSpeechActive(on),
        // T-3578: Settings › Sound › Narrator (the essayist unless the visitor chose otherwise).
        narrator: () => api.hud?.settings?.narrator ?? soundNow().saved.narrator,
        // T-3735 (the owner, 2026-11-23): only a telling voiced for its own ages speaks; the
        // catalog's `narrated` (data/narration/voices.json) says which. A telling for another
        // age that shares words with a voiced one stays silent rather than borrow its voice.
        voiced: async (jaunt) => ((api.jaunts.catalog ?? await routeJaunts()) || []).some((row) => row?.id === jaunt?.id && row.narrated === true),
      });
      jauntPreview = preview.createJauntPreview({ root: jauntRoot, scene: YEAR, dataBase: bases.dataBase, destinations, api: api.jaunts,
        fetcher: jauntFetch, // T-3694: the catalog and daybook Home read ahead
        // T-3578: a jaunt's Start (or Continue) tap primes the narration, so its opening and each
        // arrival can speak without another tap on an iPhone.
        onStart: (id, options) => { narration.prime(); return jauntRuntime.start(id, options); },
        onResume: () => { narration.prime(); return jauntRuntime.resume(); }, getSession: () => jauntRuntime?.state,
        onDismiss: () => jauntRuntime?.end(), // T-3432: Close on Outing complete
        // T-2631: each card's plate, a credited picture of its stops (pictures.js § plateFor).
        // T-3584: a route of anchors (the Glessner walks) names its building and picture itself.
        // T-3694: the stop's own record, not its resolved stand, which builds the route grid.
        plateFor: (row) => (row.plate ? jauntPlate(jauntPictures, [row.plate.structure], row.plate.picture) : jauntPlate(jauntPictures, (row.destinations ?? [])
          .map((d) => (d.kind === 'structure' ? d.id : jauntPlace(d)?.structureId)).filter(Boolean))),
        // T-2652/T-2727: with Jaunts use my choice on, the getting-there choice picks a Jaunt's
        // mode where the Jaunt allows it; one that cannot go that way keeps its own and says so.
        preferredMode: (jaunt) => jauntModeFor(hud.gettingThere, jaunt),
        modeNote: (jaunt) => jauntWay(jaunt).note,
        license, narration,
        // The teen playtest, 2026-12-05: Outing complete's Explore here (back into the town, where
        // the outing set you down) and Another year (the Navigator's Other years).
        afterOuting: {
          explore: () => { api.welcome.close(); },
          years: () => { api.welcome.close(); void navigatorUi?.select('jump', { focus: true }); },
        },
        estimate: menuEstimate });
      const actions = Object.fromEntries(['next', 'prev', 'jump', 'end', 'menu', 'choose', 'revise', 'retry', 'detail', 'returnFromDetail', 'setMode', 'straight', 'resumeRide', 'dismissContext', 'replay', 'kindle', 'skip', 'finish'].map(name => [name, (...args) => {
        // T-3578: Next, Previous and End are the visitor moving on: the voice still speaking stops
        // (and nothing it had queued plays), rather than talking over the next part. So are
        // Skip to the Start and Finish Jaunt (2026-11-16), over the opening and the ending.
        // The owner, 2026-11-27 ("I bumped it inadvertently and it dumped me out"): the panel's End
        // asks first (recall.js askEndJaunt), the same prompt by mouse, touch, keys or controller;
        // nothing stops until END is pressed.
        if (name === 'end' && recallHome) return recallHome.askEndJaunt(jauntRuntime?.state?.jaunt, () => { narration.stop(); jauntRuntime.end(); },
          { closing: jauntRuntime?.state?.phase === 'closing' });
        if (['next', 'prev', 'jump', 'end', 'skip', 'finish'].includes(name)) narration.stop();
        if (['next', 'prev', 'jump', 'straight'].includes(name)) narration.prime();
        return jauntRuntime[name](...args); }]));
      jauntActions = actions; // T-3893: the time navigator's stops and End go the panel's way
      const jauntCards = cards.createJauntCards({ registry: loaded.registry, popup, hud, api,
        sources: () => { openSources(); return sourcesPromise; }, onReturn: () => jauntRuntime.returnFromDetail() });
      actions.closeOverlay = jauntCards.close;
      // T-4031: Guide me to the next stop on this outing's route, from the stop the visitor is at.
      const guideStop = (outing) => {
        const ahead = outing?.jaunt ? runtime.routeStops(outing).stops[outing.stopIndex + 1] : null;
        const stop = ahead ? outing.jaunt.stops.find((x) => x.id === ahead.id) : null;
        if (!stop?.destination) return null;
        const name = outing.jaunt.places?.[stop.destination.id] || destinations.byId(stop.destination.kind, stop.destination.id)?.label;
        return name ? { stop, name } : null;
      };
      actions.guideAhead = (outing) => guideStop(outing);
      actions.guideNext = () => {
        const next = guideStop(jauntRuntime?.state);
        const target = next && resolveJaunt(next.stop.destination);
        if (!target) return false;
        const at = target.kind === 'structure' ? structurePosition(target.id) : null;
        if (at) router.prepare?.({ e: walker.state.e, n: walker.state.n }, at);
        const to = travel.destinationOf(target, { card: false, mode: 'walk' });
        return !!to && guideMe.start({ e: to.e, n: to.n, label: next.name });
      };
      jauntPanel = panel.createJauntPanel({ destinations, actions, narration,
        tellings: (jaunt) => jauntPreview.tellingsOf?.(jaunt?.id) ?? [], // T-3735: an age tab's own voice
        catalogRow: (id) => api.jaunts.catalog?.find((row) => row.id === id) ?? null }); // T-3432: the welcome's kind and premise
      let closingTimer = null;
      const closingClock = pace.createClosingClock({
        voice: { playing: () => { const outing = jauntRuntime?.state; return !!outing?.outcome && narration.isPlaying(outing.jaunt, 'ending', outing.outcome.id); },
          ended: () => { const outing = jauntRuntime?.state; return !!outing?.outcome && narration.ended(outing.jaunt, 'ending', outing.outcome.id); } },
        flying: () => travel.state?.phase === 'gliding',
        hold: () => !!jauntPanel?.holding, // T-3671 (WCAG 2.2.1): a visitor still at the scene keeps it
        finish: () => jauntRuntime?.finish() });
      // The owner, 2026-11-30: the closing music comes in under the last words, so the score
      // needs how long they have left: the ending's voice while it plays, else the scene's clock.
      jauntClosingLeft = () => {
        const outing = jauntRuntime?.state;
        if (outing?.phase !== 'closing' || !outing.outcome) return null;
        const spoken = narration.position(outing.jaunt, 'ending', outing.outcome.id);
        if (spoken?.done) return 0;
        if (spoken && Number.isFinite(spoken.d) && spoken.d > 0) return Math.max(0, spoken.d - spoken.t);
        return closingClock.left();
      };
      // The owner, 2026-12-07 ("there is a narration at the beginning, you skip that and jump
      // there"): while the opening's voice reads, the flight to the first stop stays in the air
      // until it is nearly done, however late it began (the index still loading at take-off).
      jauntOpeningHold = () => {
        const outing = jauntRuntime?.state, ride = travel.state;
        if (outing?.phase !== 'opening' || ride?.phase !== 'gliding' || !ride.glide) return;
        const spoken = narration.position(outing.jaunt, 'opening', 'opening');
        const longer = spoken && !spoken.done ? pace.openingStretch(ride.glide, spoken) : null;
        if (longer) travel.stretchGlide(longer);
      };
      // The owner, 2026-11-16: the jaunt's meter, the stop's scene filling as it plays.
      let meterTimer = null, meterLeg = null, meterWay = 0, meterSince = 0;
      const meterNow = () => {
        const outing = jauntRuntime?.state;
        if (!outing?.jaunt || !['opening', 'travelling', 'paused', 'atStop', 'closing'].includes(outing.phase)) { jauntPanel.meter(null); jauntPanel.loading(null); jauntPanel.way?.(false); return false; }
        const leg = `${outing.session}:${outing.leg}:${outing.phase === 'atStop'}`, ride = travel.state;
        if (leg !== meterLeg) { meterLeg = leg; meterWay = ride.dist_m ?? 0; meterSince = performance.now() / 1000; }
        // T-3754: the stop on this route (a branching jaunt's stopIndex counts the route, not
        // the file), and the route's own count of stops.
        const here = runtime.currentStop(outing), heard = here && narration.position(outing.jaunt, 'stop', here.id);
        const stage = api.jauntStage, staged = outing.phase === 'atStop' && stage?.playing && stage.length > 0;
        jauntPanel.meter(pace.meterReading({ phase: outing.phase, stopIndex: outing.stopIndex, count: runtime.routeCount(outing),
          glide: ride.glide, way: ride.dist_m != null && meterWay > 0 ? { t: meterWay - ride.dist_m, d: meterWay } : null,
          voice: heard ? (heard.done ? { t: 1, d: 1 } : heard) : null,
          read: here ? { t: performance.now() / 1000 - meterSince, d: here.read_s || pace.readingSeconds(here.text) } : null,
          stage: staged ? { t: stage.clock, d: stage.length } : null }));
        // T-3753: the stop's scene is still coming (its cast's figures, its guide on the way), and its voice.
        jauntPanel.loading({ scene: outing.phase === 'atStop' && (!!outing.hostWaiting || (stage?.loading ?? 0) > 0), voice: !!narration.buffering });
        jauntPanel.way?.(!!ride.forced); // the teen playtest, 2026-12-05: a leg flown for want of a ground way says so
        return true;
      };
      jauntRuntime = runtime.createJaunts({ scene: YEAR, load: jauntPreview.load, travel,
        // T-4293 (People H07): the leg's route and the stop's speaker, read by the people's build queue.
        meet: createTourApproach({ approach: () => api.humans?.approach ?? null }),
        preferredMode: (jaunt) => jauntModeFor(hud.gettingThere, jaunt),
        resolve: resolveJaunt, place: placeJauntStop,
        // T-3432: the start is flown to (travel.glide, at most 8 s), from where the eye was;
        // from Home, where it has not been anywhere yet, down onto it from behind and above.
        approach: () => {
          const w = walker.state;
          const from = enteredWorld ? { e: w.e, n: w.n, altitude: w.eyeY - w.groundY, yaw: w.yaw, pitch: w.pitch } : null;
          return { begin(callbacks) {
            const eye = walker.state, to = { e: eye.e, n: eye.n, altitude: eye.eyeY - eye.groundY, yaw: eye.yaw, pitch: eye.pitch };
            // The owner, 2026-11-16: with its opening read aloud, the flight lasts as long as
            // the voice, by way of a high look over the town behind the start (jaunt-pace.js).
            // The owner, 2026-12-07: from in the world it always rises and comes round, however
            // near the start the visitor stands (jaunt-pace.js openingFlightFromWorld).
            const seconds = from ? pace.openingFlightFromWorld(callbacks.seconds) : pace.openingFlightSeconds(callbacks.seconds);
            if (seconds) {
              const via = pace.openingOverlook(to, seconds);
              const start = from ?? { e: to.e + (via.e - to.e) * 1.5, n: to.n + (via.n - to.n) * 1.5, altitude: via.altitude * 1.15, yaw: to.yaw, pitch: -20 * DEG };
              return travel.glide(start, to, callbacks, { label: callbacks.label, seconds, via: from ? via : null });
            }
            const start = from ?? { e: eye.e + Math.sin(eye.yaw) * 90, n: eye.n - Math.cos(eye.yaw) * 90,
              altitude: 45, yaw: eye.yaw, pitch: -20 * DEG };
            return travel.glide(start, to, callbacks, { label: callbacks.label });
          } };
        },
        // The owner, 2026-11-16: how long the voice reading a part will take, once the index
        // has been looked up (or a moment has passed: then the plain flight).
        // T-4164: the first stop's route grid (or window) built off the frame before the start.
        prepare: (destination) => {
          const at = jauntPlace(destination), r = travel?.router;
          if (!at || typeof r?.warmLater !== 'function' || !r.wouldBuild(at)) return null;
          return Promise.race([r.warmLater(at, true), new Promise((res) => setTimeout(res, 20000))]);
        },
        voiceover: async (jaunt, part, id) => {
          await Promise.race([narration.prepare(jaunt), new Promise((r) => setTimeout(r, 1500))]);
          return narration.seconds(jaunt, part, id);
        },
        // The closing scene: up and back over the stand the jaunt began at, for about half the
        // ending's voice, and held there in the air while it finishes (jaunt-pace.js).
        closing: {
          begin: (state, callbacks) => {
            if (state.mode === 'instantly') return false;
            const first = state.jaunt.stops[0], resolved = first ? destinations.resolve(first.destination, { card: false }) : null;
            const off = resolved?.standOff;
            if (!off || !Number.isFinite(off.e) || !Number.isFinite(off.n)) return false;
            const stand = off.aim ? { e: off.e, n: off.n, aim: { e: off.aim.x, n: -off.aim.z } } : { e: off.e, n: off.n, bearing_deg: resolved.yaw_deg ?? 0 };
            const to = pace.closingView(stand), w = walker.state;
            const from = { e: w.e, n: w.n, altitude: w.eyeY - w.groundY, yaw: w.yaw, pitch: w.pitch };
            const seconds = pace.closingFlightSeconds(narration.seconds(state.jaunt, 'ending', state.outcome.id));
            return travel.glide(from, to, callbacks, { label: 'a last look', seconds, hover: true });
          },
        },
        // The teen playtest, 2026-12-05: the outing over, the visitor stands on the ground at its
        // last stop (not hovering over the closing's last look), facing what that stop showed.
        settle: ({ stop }) => {
          const target = stop?.destination ? resolveJaunt(stop.destination) : null;
          if (!target || !placeJauntStop(target)) { travel.stop('jaunt'); hud.setFly(false, { announce: false }); }
          // The chip gives the clock back now, not at the next frame (the outcome card may hold them).
          try { api.timeNav?.paint?.(); } catch { /* the chip repaints on its next tick */ }
          gateFrame.invalidate();
        },
        contextForRoute(state, route) {
          const to = runtime.currentStop(state), from = state.jaunt.stops.find(s => s.id === state.fromStopId);
          // T-2946: measured to the building's walls and named as the jaunt names it.
          const outlines = new Map();
          for (const f of footprints) {
            if (!outlines.has(f.id)) outlines.set(f.id, []);
            outlines.get(f.id).push(f.pts);
          }
          const places = [...loaded.registry.values()].map(record => ({ id: record.id,
            label: context.placeName(state.jaunt, record.id, record.sidecar),
            point: structurePosition(record.id), outlines: outlines.get(record.id),
            minor: context.minorPlace(record.sidecar) }));
          return context.legContext(state.jaunt, from?.id, to.id, route.points, places,
            [from && resolveJaunt(from.destination)?.id, resolveJaunt(to.destination)?.id]);
        },
        estimate: state => estimates.estimateJaunt(state.jaunt, state.mode, { ...estimateOptions(state.mode, state.jaunt?.stops?.[state.stopIndex]?.destination ?? null),
          startIndex: state.stopIndex, includeOpening: state.stopIndex === 0, chosen: state.modeChosen,
          from: ['travelling', 'paused'].includes(state.phase) ? { e: walker.state.e, n: walker.state.n, altitude: walker.state.altitude } : null }),
        enter(target, { resume = false } = {}) {
          jauntEntering = true;
          try {
            roamsYieldToJaunt(); // T-3863: the jaunt takes the clock from a roam left open
            const ok = api.welcome.state === 'world' || (resume ? api.welcome.close() : api.welcome.enter(target.kind, target.id));
            // T-2630: a Jaunt started from the Navigator's Jaunts app pockets the device.
            if (ok) navigatorUi?.dock();
            return ok;
          } finally { jauntEntering = false; }
        },
        render: state => {
          jauntPanel.render(state);
          // Low-power PC, 2026-12-17: Home's card stops the frame loop, so the chip (which repaints
          // on the loop) kept JAUNT and the jaunt's 9:00 AM after the outing ended: repaint it here.
          api.timeNav?.paint?.();
          // The owner, 2026-11-27: no "Click to look around" over a Jaunt, from its start to its
          // end (a Jaunt parked at Home is not under way; the town is not showing then anyway).
          gesture.setLook({ onJaunt: !!state?.jaunt && state.phase !== 'menu' });
          closingClock.update(state); // the owner, 2026-11-16: the closing scene ends on its own
          if (closingClock.active) closingTimer ??= setInterval(() => { if (!closingClock.tick() && closingClock.active) return; clearInterval(closingTimer); closingTimer = null; }, 400);
          if (meterNow()) meterTimer ??= setInterval(() => { if (meterNow()) return; clearInterval(meterTimer); meterTimer = null; }, 250);
          // T-2664: at the first Jaunt's first stop, once per device, how a Jaunt goes on.
          if (state?.jaunt && state.phase === 'atStop') hints.show('jaunt');
        },
        onComplete: state => jauntPreview.award(state),
        // T-3328: a stop's own hour, set for the stop and given back after (T-3331).
        // T-3687: a stop dated on or after the fire's first hour (1871-10-08T21:00) burns
        // the city at that hour, the front running on while the stop is held.
        hour: {
          get current() { return api.timeOfDay.current; },
          async set(value, opts = {}) {
            const at = YEAR === '1871' && opts.date && /^\d{1,2}:\d{2}$/.test(String(value))
              ? `${opts.date}T${String(value).padStart(5, '0')}` : null;
            void api.fire.set(at && at >= '1871-10-08T21:00' ? at : null, { rate: 12, light: false });
            return api.timeOfDay.set(value, opts);
          },
          async restore() { void api.fire.set(null, { light: false }); return api.timeOfDay.restore(); },
        },
        // T-3377: a jaunt's own season, held for the outing and given back after.
        season: api.season,
        // T-3863: or carried on into the fire roam, when the jaunt is left while the city burns.
        handoff: () => jauntHandoff(),
        // T-3495: the everyday people held out while a jaunt is on, but for those its stop
        // calls for; Settings › Show › People hidden stays hidden either way.
        crowd: {
          hold: (ids, { locals = null } = {}) => {
            // T-3553: a stop with no stage or hosts keeps the people about its stand.
            const target = locals ? resolveJaunt(locals.destination) : null;
            const stand = target ? travel.destinationOf(target, { mode: 'walk', card: false }) : null;
            // T-3553 (the owner, 2026-11-29: people "disappearing and reappearing" on the flowers
            // jaunt): OPEN, the whole town about its day as in free roam, so nobody blinks out
            // for walking past a ring about the stand; `r` is only how near the stand they are called out.
            const area = stand && Number.isFinite(stand.e) && Number.isFinite(stand.n)
              ? { e: stand.e, n: stand.n, r: JAUNT_LOCALS.r_m, structure: target.kind === 'structure' ? target.id : null, open: true } : null;
            api.humans?.holdCrowd?.(ids, { area }); gateFrame.invalidate();
          },
          restore: () => { api.humans?.releaseCrowd?.(); gateFrame.invalidate(); },
        },
        // T-3525: the people who tell a stop come to their marks, turned to its stand.
        hosts: {
          sync: (stop, { arrived, retain = [], cut = false, onReady = null, ahead = [] }) => {
            if (!api.humans) return;
            api.jauntHosts ??= createJauntHosts({ humans: api.humans, days: api.days ?? null,
              router: { plan: (...args) => api.router?.plan(...args) ?? null },
              visitor: () => ({ e: walker.state.e, n: walker.state.n }),
              eye: () => camera.getWorldPosition(new THREE.Vector3()),
              // T-4301: the clip sounding, and the timed sounds that shape its speaker's lips
              cue: () => api.narration?.cue?.() ?? null, lips: lipTimings() });
            const standOf = (at) => {
              const target = at ? resolveJaunt(at.destination) : null;
              const stand = target ? travel.destinationOf(target, { mode: 'walk', card: false }) : null;
              return stand && Number.isFinite(stand.e) ? stand : null;
            };
            // The owner, 2026-12-07: the hosts of the stops ahead are already out at their marks.
            const early = (ahead ?? []).map((at) => ({ hosts: at?.hosts ?? [], stand: standOf(at) }));
            api.jauntHosts.sync(stop?.hosts ?? [], { stand: standOf(stop), arrived, retain, cut, onReady, ahead: early });
            gateFrame.invalidate();
            return { waiting: api.jauntHosts.waiting.length > 0 };
          },
          release: () => { api.jauntHosts?.release(); gateFrame.invalidate(); },
        },
        // T-3553: a stop's history played by its people (jaunt-stage.js).
        stage: {
          sync: (stop, { arrived }) => {
            if (!api.humans) return;
            api.jauntStage ??= createJauntStage({ humans: api.humans, parent: api.humans.group,
              resolve: (id) => api.stagePerson?.(id) ?? null, tier: () => api.humans?.tier ?? 'full',
              eye: () => camera.getWorldPosition(new THREE.Vector3()),
              // The town's teams, saddle horses and loads alight a stage takes (stageTown above).
              ...stageTown(),
              // The adults jaunts (2026-11-15): weapons in the hand, and the guns' flash and smoke.
              fight: humanFight, blood: humanBlood,
              // ... and each shot heard (2026-11-30, battle-audio.js, loaded at the first gun).
              hear: battleHear,
              // The burning of the fort (2026-11-16): its buildings' fire, smoke and fall, and the
              // fort's gates thrown open while it burns (they are given back shut).
              fire: { create: () => createFortFire({ parent: scene3d, buildings: () => buildings,
                surfaces: () => ({ terrain, flora }),
                groundAt: (x, z) => terrain.surfaceHeight(x, -z),
                extras: (id) => [scene3d.getObjectByName(`fort-gates:${id}`),
                  // T-3553: a building's hung doors (house-doors.js) burn and fall with it.
                  ...(api.houseDoors?.group?.children ?? []).filter((h) => h.name.startsWith(`house-door:${id}:`))].filter(Boolean),
                nameOf: (id) => String(loaded.registry.get(id)?.sidecar?.name ?? loaded.registry.get(id)?.name ?? id).replace(/^First Fort Dearborn\s*[—-]\s*/, ''),
                tier: () => api.humans?.tier ?? 'full',
                setup: (spec) => {
                  const opened = spec.open_gates ? fortGates.gates.filter((g) => spec.burns.includes(g.structureId) && g.state === 'closed') : [];
                  for (const g of opened) { g.actions.closed[0].steps[0].run(1); g.state = 'open'; }
                  // No colours fly over the burning fort (what became of the flag is not recorded).
                  const flown = flags.group.visible; if (spec.strike_colours) flags.group.visible = false;
                  return () => { for (const g of opened) { g.actions.open[0].steps[0].run(1); g.state = 'closed'; } flags.group.visible = flown; };
                } }) },
              view: () => camera,
              // T-3553: the doors staged people go in and out of swing for them (house-doors.js
              // passages), and a stage's `open_gates` stand open while it plays.
              doors: () => api.houseDoors ?? null,
              // T-3553: a castmate's `cross` beat takes a drawn boat across (crossings.js carry).
              boats: { carry: (id, o) => crossings?.carry?.(id, o) ?? null },
              // ... and the dead are carried on a bier (stage-props.js).
              bier: createBier,
              // T-3814: the goods the Great Fire's people carried, wagons' loads and things set down.
              goods: { create: createGoods, cord: createCord, mattress: createMattress, spec: (kind) => GOODS[kind] ?? null },
              // T-3553: the fort's guns run out of their blockhouse ports (fort-guns.js), as a stop's words say.
              guns: { show: (specs) => (api.fortGuns ??= createFortGuns({ parent: scene3d, registry: loaded.registry, buildings,
                groundAt: (e, n) => terrain.surfaceHeight(e, n) })).show(specs) },
              gates: { open: (ids) => {
                const opened = fortGates.gates.filter((g) => ids.includes(g.id) && g.state === 'closed');
                for (const g of opened) { g.actions.closed[0].steps[0].run(1); g.state = 'open'; }
                return () => { for (const g of opened) { g.actions.open[0].steps[0].run(1); g.state = 'closed'; } };
              } } });
            api.jauntStage.sync(stop, { arrived });
            gateFrame.invalidate();
          },
          replay: () => { const ok = api.jauntStage?.replay() ?? false; gateFrame.invalidate(); return ok; },
          release: () => { api.jauntStage?.release(); gateFrame.invalidate(); },
          // The burning of the fort: the visitor's own torch, put to the nearest building.
          kindle: () => { const r = api.jauntStage?.kindle(camera.getWorldPosition(new THREE.Vector3())) ?? null; gateFrame.invalidate(); return r; },
        },
        showMenu({ returnId }) { jauntReturnId = returnId; api.welcome.show({ focus: false }); api.welcome.enter('jaunts'); },
        closeDetail: jauntCards.close,
        openDetail: jauntCards.open, onError: jauntError,
      });
      return jauntRuntime;
    }).catch(error => { jauntReady = null; jauntPanel?.destroy(); throw error; });
  }
  // T-2727: how a Jaunt travels under Move › Jaunts use my choice: its mode, whether it kept
  // its own against the visitor's choice, and the line that says so. The Jaunt menu and the
  // controller read the same rule (preferredMode / modeNote above).
  function jauntWay(jaunt) {
    const c = jauntChoice(hud.gettingThere, jaunt);
    const labels = Object.fromEntries(Object.entries(PACES).map(([id, way]) => [id, way.label]));
    return { mode: c.mode ?? jaunt?.default_mode ?? 'walk', kept: c.kept,
      note: c.kept ? t('hud.jaunt.keeps', { way: styleWords(hud.gettingThere, labels) }) : '' };
  }
  api.warmJaunts = () => warmJauntsSoon(); // T-3694: called once the town is ready
  api.jaunts = { catalog: null, get state() { return jauntRuntime?.state ?? null; },
    closingLeft: () => jauntClosingLeft(),
    modeFor: (jaunt) => jauntWay(jaunt),
    async daybook() { await ensureJaunts(); return jauntPreview.daybook(); },
    async start(id, options) { try { return (await ensureJaunts()).start(id, options); } catch (error) { jauntError(error); return false; } },
    ...Object.fromEntries(['next', 'prev', 'jump', 'end', 'menu', 'resume', 'restart', 'choose', 'revise', 'setMode', 'straight', 'resumeRide', 'detail', 'returnFromDetail', 'dismissContext', 'replay', 'kindle', 'skip', 'finish'].map(name => [name, (...args) => jauntRuntime?.[name](...args)])),
  };
  // T-2561: "Keep <year> on this device" on the welcome — the year's pack in Cache
  // Storage behind a service worker, so a kept year boots from disk, offline too.
  // T-3675: on a Chromebook the welcome line reads "Prepare for class" with its size, and
  // Settings › Graphics carries the same download, for a teacher readying a class set.
  api.pack = createYearPack({ year: String(CIVIL_YEAR ?? YEAR), mount: document.getElementById('welcome-pack'), dev: resolveBases().dev,
    classroom: !!device.signals?.chromeos });
  api.pack.attachSettings(document.querySelector('.panel-body[data-panel="settings"] .settings-group[data-set-pane="graphics"]'));
  // The Jaunts list, for the Welcome card's Jaunts choice and for the Navigator's Jaunts
  // app (T-2630), which shows the same list wherever it is.
  let jauntPictures = null;
  // T-4409 (the owner, 2026-12-18: "when you land you should be offered the treks just like free
  // roam"): Home's Treks, the same list the Navigator's Jaunts shows; a pick enters the town (from
  // the landing, or back from Home in it) and starts the trek at its gate.
  let homeTreks = null;
  function openHomeTreks() {
    const host = document.getElementById('welcome-treks-content');
    if (!host || !api.treks) return;
    if (homeTreks) { homeTreks.refresh(); return; }
    homeTreks = api.treks.mountList(host, { onStart: (id) => {
      if (!api.welcome?.enter('spawn')) return;
      void api.treks.start(id, { jump: true });
    } });
  }
  // T-3390: a change of year ends an active jaunt. A transfer within 1893
  // keeps the district's saved session so it can resume on the return journey.
  function confirmJump(to, go) {
    if (!recallHome) return go();
    return recallHome.askJump(to, () => {
      if (!to.district && jauntRuntime?.state?.jaunt && jauntRuntime.state.phase !== 'outcome') jauntRuntime.explore();
      go();
    });
  }
  async function openJauntList() {
    const root = document.getElementById('welcome-jaunts-content');
    try {
      root.setAttribute('aria-busy', 'true');
      // T-2631: the pictures file, for the cards' plates, fetched alongside — never at boot.
      [, jauntPictures] = await Promise.all([ensureJaunts(), ensurePictures().catch(() => null)]);
      if (!jauntRestoreTried) { jauntRestoreTried = true; if (!jauntRuntime.state.jaunt) await jauntRuntime.restore(); }
      await jauntPreview.open(jauntReturnId); jauntReturnId = null;
      if (isDistrict1893(YEAR) && api.jaunts.catalog?.length === 0 && !jauntRuntime.state.jaunt) {
        const { downtownChoices } = await import('./apps/jump-view.js');
        downtownChoices(root, loaded.scene, api.jaunts.catalog, {
          confirm: confirmJump,
          goTo: () => gateOpen ? api.welcome.enter('explore') : navigatorUi?.select('goto', { focus: true }),
          roam: () => gateOpen ? document.getElementById('home-roam').click() : navigatorUi?.dock(),
        });
      }
    } catch {
      root.textContent = 'Jaunt previews could not load. Choose Jaunts to try again, or explore on your own.';
    } finally { root.removeAttribute('aria-busy'); }
  }
  // T-4046 (the owner, 2026-12-07: "start 1871 at a more impressive view"): Free roam's
  // starting place, from the scene's `roam_starts`; a phone (or Light detail) takes the lighter
  // `phone_default`. Free roam from Home arms it, and enterWorld takes it once.
  const roamStart = roamStarts(loaded.scene, { initialAnchor: requestedAnchor, phone: coarse || api.detail === 'light',
    store: (() => { try { return globalThis.localStorage ?? null; } catch { return null; } })() });
  api.roamStarts = roamStart;
  api.welcome = createWelcome({ gate, scene: loaded.scene, destinations, isTouch: coarse,
    starts: roamStart,
    // T-3437: Home's stamp names the Season's day, as the year chip does.
    sceneDate: () => api.season?.date ?? seasonDate(api.season?.current ?? 'summer', loaded.scene.target_date),
    // T-3436: Go to's Photos read the cards' pictures file the first time Go to shows.
    photos: () => ensurePictures(),
    // T-2632: each Go to row's distance and bearing, from where the visitor stands.
    visitor: () => ({ e: walker.state.e, n: walker.state.n, bearingDeg: walker.bearingDeg }),
    units: () => hud.settings.units,
    // T-2633: Go to dims the grades the Confidence view is hiding.
    hiddenGrades: () => hud.hiddenLevels,
    onExplore: () => { if (!jauntEntering && jauntRuntime?.state.jaunt) jauntRuntime.explore(); },
    onJaunts: () => openJauntList(),
    // T-4409: Home's Treks: the year's list; a pick goes into the town and jumps to its start.
    onTreks: () => openHomeTreks(),
    // The teen playtest, 2026-12-05: Home's Other years, in the town (a jaunt's Home too): the
    // Navigator's Jump, whose Depart asks first and says a jaunt under way ends.
    onYears: () => { void navigatorUi?.select('jump', { focus: true }); },
    // T-2630: the Navigator's Jaunts app hands back what it borrowed before the card shows.
    onShow: () => api.jauntsApp?.restore(),
    // T-4118: Go to's Directory record key, beside a directory firm's row (the Map's, moved).
    onRecord: (row) => inspectBusiness(row.id),
    // T-2613: into the town is the journey's next state — on a Jaunt, or exploring.
    // T-2620: in the town a pick goes through goToTarget (see goToPick); from the gate, in.
    enter: (target) => {
      if (target?.directory) {
        if (gateOpen) {
          if (!enterWorld({ resume: enteredWorld })) return false;
          journey.go(jauntRuntime?.state.jaunt ? 'on-jaunt' : 'exploring');
        }
        return goToTarget(target, { keepJaunt: true });
      }
      return goToPick({
      inTown: () => !gateOpen && enteredWorld,
      goTo: (target) => goToTarget(target),
      enterWorld: (target) => enterWorld({ spawn: target }),
      dock: () => navigatorUi?.dock(),
        entered: () => journey.go(jauntEntering ? 'on-jaunt' : 'exploring'),
      })(target);
    },
    resume: () => { const ok = enterWorld({ resume: true }); if (ok) journey.go(jauntEntering ? 'on-jaunt' : 'exploring'); return ok; },
    pause: () => {
      warmJauntsSoon(500); // T-3694: back at Home, the Jaunts list's files, if not read yet
      if (jauntRuntime?.state.jaunt && !['menu', 'outcome'].includes(jauntRuntime.state.phase)) jauntRuntime.menu();
      gateOpen = true;
      visualClockReset = true;
      gateFrame.reset();
      xrMode.exit(); // T-3575: the arrival is a page, and a headset cannot show it
      windowMode.stop(); // T-3577
      backends.activate(null);
      gesture.setLook({ inWorld: false });
      targetTag?.setEnabled(false);
      api.showMe?.cancel(); // T-2640: no camera turn carries on behind the arrival device
      if (document.pointerLockElement) document.exitPointerLock?.();
      intent.clear();
      hud.setPanel(false);
      hudRoot.inert = true;
    },
    hasEntered: () => enteredWorld,
    // T-2664: Home's "First time? Take the 3-minute tour": into the town as Free roam
    // goes (without Free roam's tip, which the tour's own steps cover), then step 01.
    offer: { due: () => tourOffer.due() && !api.tour?.running, spend: (how) => tourOffer.spend(how) },
    onTour: () => {
      tourEntering = true;
      let ok = false;
      try { ok = api.welcome.enter('spawn'); } finally { tourEntering = false; }
      // Teen playtest, 2026-12-05: Home keeps the offer while a tour a reload left running is
      // unfinished; taking it then picks the tour up (entering the town resumed it), not over.
      if (ok && !api.tour?.running) api.tour?.start();
      return ok;
    },
  });

  // ---- the Navigator (T-2617) ------------------------------------------- //
  // T-3265: the household records a person's card reads, by the directory row's `file`.
  // Only a scene whose directory names its own `residents_root` (1904); 1835's cards are
  // the drawer's People section's, which reads its records its own way.
  const householdRecords = new Map();
  let residentCitations = null;
  async function householdRecord(file) {
    const root = String((await peopleDirectory.load())?.residents_root ?? '').replace(/^data\//, '');
    if (!root || !file) return null;
    if (!householdRecords.has(file)) {
      householdRecords.set(file, fetch(new URL(`${root}/${file}`, resolveBases().dataBase), { cache: 'no-cache' })
        .then((res) => { if (!res.ok) throw new Error(String(res.status)); return res.json(); })
        .catch((err) => { householdRecords.delete(file); throw err; }));
    }
    return householdRecords.get(file);
  }
  // T-3521: a person's story as written for a reader (data/residents_<scene>/stories.json,
  // beside the households), read once, the first time a card asks. No file is no stories:
  // the card then tells what the record has.
  let personStories = null;
  async function personStory(id) {
    const root = String((await peopleDirectory.load())?.residents_root ?? '').replace(/^data\//, '');
    if (!root || !id) return null;
    personStories ??= fetch(new URL(`${root}/stories.json`, resolveBases().dataBase), { cache: 'no-cache' })
      .then((res) => (res.ok ? res.json() : null)).then((doc) => doc?.stories ?? {}).catch(() => ({}));
    const story = (await personStories)?.[id] ?? null;
    const care = api.days?.careStatus?.(id);
    return care ? [...(story ?? []), care.text + ' Daily care and the choice of caregivers are liberties; infants remain in household care rather than walking outside independently.'] : story;
  }
  // T-3413: a face fitted to a portrait of the person, for their card's Likeness section. The
  // file is the one the humans layer reads (assets/humans/web/hm08_variation_persons.json), read once.
  let humanPersons = null, humanPhotoReferences = null;
  function personFace(id) {
    // The asset base, as humans.js reads it: data/ when published, assets/ in the source tree.
    const base = resolveBases().assetBase;
    humanPersons ??= fetch(new URL('humans/web/hm08_variation_persons.json', base), { cache: 'no-cache' })
      .then((res) => (res.ok ? res.json() : null))
      .catch(() => { humanPersons = null; return null; });
    // T-3491: and how he looks (`looks`), for the card's Looks section.
    // T-3508: the base goes back even with no face, for a card's own portrait (Shabbona's).
    // T-3522: and what they wear today (`dress.worn`), a row of that section; T-3553: in this season.
    humanPhotoReferences ??= fetch(new URL('humans/web/photo_faces/historical/review.json',base))
      .then(r=>r.ok?r.json():null).catch(()=>null);
    return Promise.all([humanPersons,humanPhotoReferences]).then(([d,photos])=>{
      const r=d?.persons?.[id],photo=photos?.faces?.find(f=>f.id===id&&f.historical?.scene===String(YEAR));
      // T-3553: a man's card names the suit he is drawn in (human-menswear.js suitWords).
      const season = api.season?.current ?? 'summer';
      const body = r?.scene === '1904' ? (r.dress?.asset ?? bodyOf(null, r.dress)) : null;
      // T-3553 (the owner, 2026-12-04): a person a jaunt stop stands in another man's dress (the
      // 1812 column's men in the company's coats) is described in that dress while it plays.
      const shown = api.jauntStage?.dressOf?.(id), dr = shown ? d?.persons?.[shown]?.dress ?? r?.dress : r?.dress;
      const worn = body ? suitWords(r.dress, { key: id, asset: body, year: YEAR, season }) : (dr?.seasons?.[season]?.worn ?? dr?.worn);
      let looks = r?.looks ? { ...r.looks, worn: worn ?? '' } : null;
      if(looks&&photo?.historical?.shape_mode==='new_photo_fit'){
        const h=photo.historical;
        looks={...looks,grade:'reconstructed',basis:h.limits.join(' '),
          complexion:{...looks.complexion,value:'owner-chosen reference model'},
          hair:{...looks.hair,value:h.hair_style?.colour?.replaceAll('_',' ')??looks.hair.value,drawn:h.hair_style?.colour??looks.hair.drawn},
          eyes:{...looks.eyes,value:'matched to the reference model'},
          reference:{image:`humans/web/photo_faces/historical/${id}_reference.jpg`,title:h.stand_in.label,
            artist:'owner-chosen model',date:'1904 styling',page_url:photo.source_url,why:h.stand_in.card_note}};
      }
      return{face:r?.face??null,looks,base:String(base)};
    });
  }
  // A nearby occupied driver can be inspected as soon as its model is ready.
  // Warm only the existing card code/metadata; never open Navigator or acquire a model.
  async function prepareSceneDirectoryPerson(id) {
    if (!supportsTownTransport(YEAR) || draws('residents')) return;
    await Promise.allSettled([
      navigatorUi?.preload?.('inspect') ?? import('./apps/inspect-view.js'), ensureInspect(), ensureReaderText(), ensurePictures(),
      peopleDirectory.load().then((directory) => {
        const row = directory?.people?.find(person => person.id === id);
        return row ? Promise.allSettled([householdRecord(row.file), ensureResidentCitations()]) : null;
      }),
    ]);
  }
  function ensureResidentCitations() {
    return residentCitations ??= fetch(new URL(`sidecars/${loaded.scene.id ?? YEAR}/residents_sources.json`, resolveBases().dataBase), { cache: 'no-cache' })
      .then((res) => { if (!res.ok) throw new Error(String(res.status)); return res.json(); })
      .then((doc) => doc?.citations ?? {})
      .catch((err) => { residentCitations = null; throw err; });
  }
  // T-3929: a person's card model (person-card.js personModel), from the directory row, their
  // household record, the scene's citations and their written story; null where no row names them.
  // T-4186: a person's story in their own words (data/residents_<scene>/own_words.json: 1812's
  // named people, as they would tell it on the scene's day), for "Tell me your story". Read once,
  // the first time someone is asked; no file is none.
  let personOwnWords = null;
  // Only these residents roots carry the file: asking another scene's logged a 404 on every
  // first "Tell me your story" (the low-power PC run, Kevin 2026-12-17).
  const OWN_WORDS_ROOTS = new Set(['residents_1812']);
  async function ownWordsOf(id) {
    const root = String((await peopleDirectory.load())?.residents_root ?? '').replace(/^data\//, '');
    if (!root || !id || !OWN_WORDS_ROOTS.has(root)) return null;
    personOwnWords ??= fetch(new URL(`${root}/own_words.json`, resolveBases().dataBase), { cache: 'no-cache' })
      .then((res) => (res.ok ? res.json() : null)).then((doc) => doc?.words ?? {}).catch(() => ({}));
    return (await personOwnWords)?.[id] ?? null;
  }
  async function personRecordModel(id) {
    const row = (await peopleDirectory.load().catch(() => null))?.people?.find((r) => r.id === id);
    if (!row?.file) return null;
    // T-4186: 1835's records are the residents layer's (data/residents/, the letter-list cohort
    // packed), read as its People section reads them; until now no 1835 person had a record to
    // tell their story from.
    const fromResidents = draws('residents') && !(await peopleDirectory.load().catch(() => null))?.residents_root;
    const [{ personModel }, household, citations, told, ownWords] = await Promise.all([
      import('./person-card.js'),
      (fromResidents
        ? import('./letter-list-roster.js').then(({ readHouseholdRecord }) => readHouseholdRecord(resolveBases().dataBase, row.file, { cohort: !!row.letter_list_only }))
        : householdRecord(row.file)).catch(() => null),
      ensureResidentCitations().catch(() => null),
      personStory(id).catch(() => null),
      ownWordsOf(id).catch(() => null),
    ]);
    const person = (household?.persons ?? []).find((one) => one.id === id) ?? null;
    if (!person) return null;
    return personModel({ row, person, household, citations, sceneYear: CIVIL_YEAR, told, ownWords });
  }
  // One public person-card route for figure picks, firms, Go to and Navigator.
  // The existing later-scene reader follows the directory's own residents_root.
  async function openSceneDirectoryPerson(id, { approach = false } = {}) {
    const row = (await peopleDirectory.load().catch(() => null))?.people?.find(r => r.id === id);
    const at = [row?.lives_at, row?.works_at].find(s => s && loaded.registry.has(s));
    if (at) return !!openBuilding(at, approach ? { person: id, approach } : { person: id });
    // Walked up to with no house to show them on: no card, rather than the People list
    // raised over the town and left there (nothing puts it away when they walk on).
    if (approach) return false;
    peopleByClick = navigatorUi ? { id, wasLevel: navigatorUi.level, wasApp: navigatorUi.app } : null;
    const selected = await navigatorUi?.select?.('people') ?? false;
    // Kevin 2026-12-09 (1871, Cornelius Potter: "I can click on them and hit 1 to interact but
    // then it thinks and just returns"): a person with no house in the registry (every 1871
    // townsperson lives in a context-city house) opened the People LIST and no card. Their own
    // card opens, as a firm's unplaced people's always did; only someone no row names gets the list.
    if (!selected || !row) return selected;
    const { openDirectoryPerson } = await import('./apps/people-view.js');
    return openDirectoryPerson(id) || selected;
  }
  async function findSceneDirectoryPerson(id) {
    const row = (await peopleDirectory.load().catch(() => null))?.people?.find(r => r.id === id);
    if (!row) return false;
    const at = [row.lives_at, row.works_at].find(s => s && loaded.registry.has(s)) ?? null;
    // T-3404: a driver on their round, or a figure standing or walking in town; T-3521: else
    // (and wherever no clear stand beside them is found) at the house they live or work in.
    // T-3573: or at home: Find goes to their door, and they come out of it on a walk.
    if (api.townTransport?.driverAnchorForPerson(id) || personInTown(id) || atHome(id) || api.vessels?.placeOf?.(id)) {
      return goToTarget({ kind: 'person', id, label: row.name, home: at }, { keepJaunt: true });
    }
    // T-3531: nobody in town to find (the card greys Find and says why); Go to house is the
    // way to where they live, not Find (the owner: Find "landed me at his house and i never
    // saw him").
    hud.say(`${row.name}: not out in town now`);
    return false;
  }
  /** T-3521: a person's card is showing (Inspect's People tab, the People screen, the drawer). */
  function personCardOpen() {
    // A card left in a docked Navigator (its × pressed) is not showing: the docked sheet
    // keeps its screen, and a phone's next walk-up must still open (Kevin, 2026-11-30).
    const docked = navigatorUi?.level === 0;
    return [...document.querySelectorAll('.insp-person-card, .people-card-name')]
      .some((n) => !(docked && n.closest?.('#navigator')) && (n.checkVisibility?.() ?? n.offsetParent !== null));
  }
  async function openPersonCard(id, { approach = false } = {}) {
    if (api.people && !document.querySelector('.panel-tab[data-tab="people"]')?.hidden) {
      hud.setPanel(true); hud.selectTab('people'); api.people.open?.(id); return true;
    }
    const opened = await openSceneDirectoryPerson(id, { approach });
    // A visitor who walked past before the directory answered gets no card at all.
    if (opened && approach && handInspect?.approach === id && !approachNear(id)) closeApproachCard(id);
    if (opened && momentSelectedPerson?.id !== id) rememberMomentPerson(id);
    return opened;
  }
  // ---- T-3404: the people placed in town, wherever they are now ------------------- //
  // Kevin, 2026-11-06: "making them fully available to interact with". A driver on their
  // round (town-transport) or a figure standing or walking (humans.js): where they are in
  // local ENU metres, the compass heading they face, their head's height, and the actor.
  let headAt = null;
  /** The height of a figure's head, world metres: the contract skeleton's `head` bone, else
   * near the top of its pick box (seated or standing, the box is the body's own bounds). */
  function headOf(actor) {
    if (!actor?.root) return null;
    headAt ??= new THREE.Vector3();
    const bone = actor.body?.scene?.getObjectByName?.('head');
    if (bone) return bone.getWorldPosition(headAt).y + 0.08;
    actor.root.updateWorldMatrix(true, true);
    return actor.proxy ? actor.proxy.localToWorld(headAt.set(0, 0.93, 0)).y : actor.root.getWorldPosition(headAt).y + 1.6;
  }
  function personInTown(id) {
    if (!id) return null;
    const driver = api.townTransport?.driverForPerson?.(id);
    if (driver && !driver.disposed) {
      if (!driver.visible) return null;
      const body = api.humans?.external?.(id) ?? null;
      const [e, n] = driver.at;
      return { e, n, heading_deg: driver.heading_deg, head_y: headOf(body), name: body?.person?.name ?? driver.name ?? null, driver, actor: body };
    }
    const a = api.humans?.get?.(id) ?? api.vessels?.placeOf?.(id)?.actor;   // T-1407: or a hand aboard or on a pier
    // T-3573: indoors is at home, not out in town (atHome below): Find and Follow bring them out.
    if (!a || a.disposed || !a.root?.parent || a.indoors) return null;
    const at = a.position;
    return { e: at.e, n: at.n, heading_deg: a.heading ?? 0, head_y: headOf(a),
      name: a.person?.name ?? null, driver: null, actor: a };
  }
  /**
   * T-3573: in town today and at home now (a figure gone indoors, or a household's resident
   * not drawn until asked for): { structure, name } or null. The owner, 2026-11-12: "if
   * someone is in one of the houses and in town they should be able to be go to find or
   * followed and if they are in their house they come outside and do a daily task outside".
   */
  const atHome = (id) => (personInTown(id) ? null : api.days?.homeNow?.(id) ?? null);
  /** Placed in town at all, loaded or not yet (a driver's round is known before its model),
   *  or at home in it (T-3573). */
  const placedInTown = (id) => !!(personInTown(id) || api.townTransport?.driverAnchorForPerson?.(id) || atHome(id) || api.vessels?.placeOf?.(id));
  // Use the same calendar, season and held afternoon as the free-roam clock.
  // Recheck at activation because the card can outlive a change of roam.
  function canWatchGame(id, date) {
    return YEAR === '1871' && timeNavMode() === 'town' && !!timeNavCtx.viewingDate
      && !rideViewNow() && !api.trainRide?.active && !crossings.riding
      && !!api.ballGame?.hasGame(id, date);
  }
  function watchGame(id, date) {
    if (!canWatchGame(id, date)) return false;
    if (!spawnAtDestination({ kind: 'anchor', id: 'start_ball_grounds' })) return false;
    if (follow.active) follow.stop('input');
    if (nearbyMenu?.active) nearbyMenu.close();
    timeNavCtx.viewingDate.set(date);
    town.named('afternoon');
    if (handInspect) releaseInspect();
    if (navigatorUi?.app === 'inspect') navigatorUi.closeApp?.();
    gateFrame.invalidate();
    return true;
  }

  /** Walk alongside them (follow.js): at once when they are near, else Find them first. */
  function followPerson(id) {
    if (!placedInTown(id)) { hud.say('Not in town now'); return false; }
    const name = personInTown(id)?.name ?? atHome(id)?.name ?? null;
    // T-3553 (2026-11-13): someone at home or in their doorway is followed from when they are
    // out of it (follow's `locate` does not see them on a door's way); until then the visitor
    // waits outside the door, facing it, as long as a door's way can take.
    const comingOut = !!(atHome(id) || api.days?.doorway?.(id));
    const begin = () => {
      // A carriage Find asked to wait for the visitor is let go: Follow goes with it.
      api.townTransport?.cancelDriverApproaches();
      const driver = personInTown(id)?.driver;
      // Following means going with them: a carriage stopped for the visitor goes on.
      if (driver?.state === 'stopped' && driver.canResume?.()) driver.resume();
      return follow.start(id, { name, wait: comingOut ? FOLLOW_OUT_WAIT_S : 20 });
    };
    // The town is what to look at now: the card that offered Follow is put away.
    popup.close(); if (handInspect) releaseInspect();
    if (navigatorUi?.app === 'inspect') navigatorUi.closeApp?.();
    hud.setPanel(false);
    const there = personInTown(id), eye = walker.state;
    if (there && Math.hypot(there.e - eye.e, there.n - eye.n) <= 30) return begin();
    return goToTarget({ kind: 'person', id, label: name ?? undefined, then: begin }, { keepJaunt: true });
  }
  // T-2618: whether this scene has a people directory, without paying for it at boot.
  const peopleDirectory = (() => {
    const url = new URL(`sidecars/${loaded.scene.id ?? YEAR}/people.json`, bases.dataBase);
    // Downtown reuses model assets without importing their 1904 residents.
    // Anonymous fair roles do not supply a resident directory.
    const contextOnly = (isFairScene(loaded.scene.id) ||
      (Array.isArray(loaded.scene.structure_ids) && loaded.scene.structure_ids.length === 0))
      && !draws('residents') && !draws('humans');
    let known = people ? true : false, asked = !!people || contextOnly, loading = null;
    return {
      get known() { return known; },
      /** After ready: a HEAD, so a scene with no `residents` layer can still show People. */
      ask() {
        if (asked) return;
        asked = true;
        // Complete the zero-byte body too: discarding Chromium's HEAD response
        // can leave its request aborted even after a successful HTTP status.
        fetch(url, { method: 'HEAD', cache: 'no-cache' }).then(async (r) => {
          await r.arrayBuffer(); known = r.ok;
        }).catch(() => { known = false; });
      },
      load() {
        if (contextOnly) return Promise.resolve(null);
        if (people) return Promise.resolve(people);
        loading ??= fetch(url, { cache: 'no-cache' }).then((r) => (r.ok ? r.json() : null)).catch(() => null);
        return loading;
      },
    };
  })();

  // RIGHT IN FRONT OF YOU is inspect()'s own aim "down the crosshair" (no point
  // given), over the structure layers whose hits carry a building record, nearest
  // first, within 40 m. target.js decides when to look; T-2627 and T-2638 read it too.
  // T-2827: on a phone the probe draws nothing. It answers from the buildings'
  // boxes (gpu-pick.js `boxPick`): the pick it drew twice a second while you
  // walked is where an iPhone stopped the page (Kevin's black-box records). A tap
  // still draws its pick, now of only the batches its ray meets.
  // T-2723: elsewhere the look is drawn in the frame and read back when the GPU has
  // got to it (`pickAtAsync`): reading it on the spot waited for the whole frame.
  const probed = () => (coarse ? [buildings, api.interiorEntry] : [buildings, enclosures, frontage, api.interiorEntry]); // read at each look: a detail switch rebuilds them (T-4096: and a room's furniture)
  const nearestRecord = (hits) => {
    let best = null;
    for (const hit of hits) {
      if (!hit) continue;
      const record = loaded.registry.get(hit.id) ?? hit.record ?? null;
      if (!record) continue;
      if (!best || hit.distance < best.distance) best = { id: hit.id, record, distance: hit.distance };
    }
    return best;
  };
  // The Intel UHD 630 can spend over 700 ms reading even a signalled
  // pixel buffer on a walk. Use the touch probe for a moving preview on
  // 32-bit desktops. A stop, an explicit request and a tap still pick exactly.
  target = createTarget({
    pickMoving: browser32 && !coarse
      ? () => nearestRecord([buildings, api.interiorEntry].map(layer => layer?.pickAtBox?.(null, camera)))
      : null,
    pick: () => nearestRecord(probed().map((layer) => (coarse ? layer?.pickAtBox?.(null, camera) : layer?.pickAt?.(null, camera)))),
    pickAsync: coarse ? null
      : () => Promise.all(probed().map((layer) => layer?.pickAtAsync?.(null, camera) ?? null)).then(nearestRecord),
    pose: () => ({ e: walker.state.e, n: walker.state.n, bearingDeg: walker.bearingDeg, pitchDeg: walker.state.pitch * 180 / Math.PI }),
  });
  api.target = target;
  let inspectHold = null; // T-2639: the building Inspect holds once it has closed the card
  // T-2654: the active Jaunt's stops as field points, for the Map app's dotted route. Each
  // stop resolves the way the Jaunt itself travels to it; kept until the Jaunt changes.
  let jauntRouteMemo = { id: null, stops: [] };
  // `jauntState`, not `s`: main.js binds `s` to a building's sidecar elsewhere, and
  // tools/validate.py's sidecar scan follows that name.
  function mapJauntRoute() {
    const jauntState = jauntRuntime?.state;
    if (!jauntState?.jaunt?.stops?.length) return null;
    if (jauntRouteMemo.id !== jauntState.jaunt.id) {
      const stops = [];
      for (const stop of jauntState.jaunt.stops) {
        const r = destinations.resolve(stop.destination);
        const t = r?.structureId ? { kind: 'structure', id: r.structureId } : r;
        const at = t ? travel.destinationOf(t, { card: false }) : null;
        if (at && Number.isFinite(at.e) && Number.isFinite(at.n)) stops.push({ id: stop.id, p: [at.e, at.n] });
      }
      jauntRouteMemo = { id: jauntState.jaunt.id, stops };
    }
    const current = jauntState.visited?.[jauntState.stopIndex]?.id;
    return { stops: jauntRouteMemo.stops.map((x) => x.p), at: jauntRouteMemo.stops.findIndex((x) => x.id === current) };
  }
  // T-2627 (§10): the HUD's target tag and the quick column's Inspect key — the same probe,
  // within 40 m, after a 400 ms dwell. Both open Inspect through the Navigator's registry
  // (Inspect's own screen since T-2638/T-2639), handing it this target.
  // T-3553: the staged castmate of a jaunt stop under `ndc` (the crosshair when null), or null.
  const stageRay = new THREE.Raycaster();
  function pickStaged(ndc = null) {
    if (!api.jauntStage?.pick && !api.fireScenes?.pick && !api.afterScenes?.pick && !api.ballGame?.pick && !api.vessels?.pickPerson) return null;
    stageRay.setFromCamera(ndc ?? new THREE.Vector2(0, 0), camera);
    stageRay.far = 220;
    // T-3816: the fire night's scenes in free roam are staged the same way.
    // T-3863: and the burnt district's in the days after.
    // T-4175: and the ball players on a game day.
    const hits = [api.jauntStage?.pick?.(stageRay), api.fireScenes?.pick?.(stageRay), api.afterScenes?.pick?.(stageRay), api.ballGame?.pick?.(stageRay),
      // T-1407: and the 1835 vessels' own hands and the harbour works' men, who live on no walk.
      api.vessels?.pickPerson?.(stageRay)].filter(Boolean);
    return hits.length ? hits.reduce((x, y) => (y.distance < x.distance ? y : x)) : null;
  }
  const meetStaged = (hit, visitor) => !!(api.jauntStage?.meet?.(hit, visitor) || api.fireScenes?.meet?.(hit, visitor) || api.afterScenes?.meet?.(hit, visitor) || api.ballGame?.meet?.(hit, visitor));
  // T-3404: the tag (and only the tag) also names a person under the crosshair — a driver
  // on their box, a figure on the walk — nearer than the building behind them.
  const peopleLook = createPeopleLook({
    target,
    probe: () => {
      if (gateOpen) return null;
      let hit = api.humans?.pickAt?.(null, camera) ?? null;
      const driver = api.townTransport?.pickDriverAt?.(null, camera) ?? null;
      if (driver && (!hit || driver.distance < hit.distance)) hit = driver;
      const staged = pickStaged();
      if (staged?.personId && (!hit || staged.distance < hit.distance)) {
        return { personId: staged.personId, distance: staged.distance, label: staged.name ?? personInTown(staged.personId)?.name ?? null };
      }
      if (!hit?.personId) return null;
      return { personId: hit.personId, distance: hit.distance, label: hit.person?.name ?? personInTown(hit.personId)?.name ?? null };
    },
  });
  api.peopleLook = peopleLook;
  targetTag = createTargetTag({
    target: peopleLook,
    tagEl: document.getElementById('target-tag'),
    // Kevin 2026-12-07: no Inspect key on screen; the Nearby menu's Examine rows (R) and E do it.
    keyEl: null,
    units: () => hud.settings.units,
    tagShown: hud.settings.lookTag !== false,
    // T-2942: right under the address by default, or the centre (its first place) or the
    // bottom row; fading by default. Docked, it never repeats the address the card shows.
    place: hud.settings.lookTagPlace,
    holdMode: hud.settings.lookTagHold,
    slots: (() => {
      const tagHome = document.getElementById('target-tag');
      const bottom = document.getElementById('hud-bottom');
      return {
        right: { parent: document.getElementById('instrument-below') },
        centre: { parent: tagHome?.parentNode ?? null, before: tagHome?.nextSibling ?? null },
        bottom: { parent: bottom, before: bottom?.firstElementChild ?? null },
      };
    })(),
    addresses: () => {
      const card = document.getElementById('street-readout');
      if (!card || card.hidden) return [];
      return ['street-historic', 'street-modern'].map((id) => document.getElementById(id)?.textContent ?? '');
    },
    onInspect: (t) => {
      // T-3022: as a click on the building does: Inspect, holding it until it is let go
      // (and a card left open on another building is put away first).
      if (t?.id && loaded.registry.get(t.id)) openBuilding(t.id);
      // T-3404: a person's tag opens their own card, as a click on them does.
      else if (t?.kind === 'person') { popup.close(); api.humans?.select?.(t.personId); }
      else if (navigatorUi?.select) void navigatorUi.select('inspect');
      else pick(t.id);
    },
  });
  targetTag.setEnabled(!gateOpen);
  api.targetTag = targetTag;
  // T-3404: Follow — the visitor walks with a person in town, right behind them since
  // T-3471 (follow.js). The key in the quick column names who and stops it; the visitor's
  // own movement stops it too.
  const followKey = document.getElementById('btn-follow');
  /** T-3553 (2026-11-13): how long Follow waits for someone to come out of their door: a
   *  door's way waits for the one ahead on it, then for the leaf to open (human-days PASSAGE
   *  busy_s 25 + open_wait_s 5), and the walk out. */
  const FOLLOW_OUT_WAIT_S = 45;
  /** Their own body's clearance off a house's stoop, porch or bay (house-barriers.js CORE). */
  const FOLLOW_BARRIER_R_M = 0.15;
  const follow = createFollow({
    walker, walk: WALK,
    // T-3553 (the owner, 2026-11-13: "wait until they get outside for us to land"): someone on
    // a door's way (its doorway and stoop, partly inside the house) is not there to follow yet,
    // and someone going back in is followed to their door, not into the house.
    locate: (id) => (api.days?.doorway?.(id) ? null : personInTown(id)),
    blockedAt: (e, n) => router.blockedAt(e, n),
    // T-3471: the stand right behind them is pulled in short of any wall in the line, by
    // the same capsule test the walker's own steps meet (houses, enclosure walls, steps);
    // and (T-3553, 2026-11-13) of what a 1904 house builds outside its walls, the stoops,
    // porches and bays the router's footprints do not hold (house-barriers.js).
    clearBetween: (ae, an, be, bn) => router.clearSegment(ae, an, be, bn)
      && (api.houseBarriers?.clearLeg({ e: ae, n: an }, { e: be, n: bn }, FOLLOW_BARRIER_R_M) ?? true),
    busy: () => (travel?.state?.phase ?? 'idle') !== 'idle',
    onChange: (state, why, was) => {
      if (followKey) {
        followKey.hidden = !state;
        const words = followKey.querySelector('.fk-who');
        if (state) {
          const who = state.name ?? 'them';
          if (words) words.textContent = who; else followKey.textContent = `Stop following ${who}`;
          followKey.setAttribute('aria-label', `Stop following ${who}`);
        }
      }
      if (state && why === 'start' && state.waitLeft > 0) hud.say(`Waiting for ${state.name ?? 'them'} to come out`);
      else if (state && (why === 'start' || why === 'found')) { hud.say(`Following ${state.name ?? 'them'}`); hints.show('follow'); } // T-3445
      else if (!state && why === 'gone') {
        // T-3573: back in by their own door at the end of a walk, not lost.
        const gone = api.humans?.get?.(was?.personId)?.indoors || api.days?.doorway?.(was?.personId);
        hud.say(gone ? `${was?.name ?? 'They'} went indoors` : `Lost sight of ${was?.name ?? 'them'}`);
      }
      else if (!state && why !== 'switched') hud.say(`Stopped following ${was?.name ?? 'them'}`);
    },
  });
  followKey?.addEventListener('click', (ev) => { ev.preventDefault(); follow.stop('button'); });
  api.follow = follow;
  api.followPerson = followPerson;
  // The teen playtest (2026-12-05): the person looked at, or whose card is open, stops and faces
  // the visitor, and goes on with their day after (person-attention.js; the day engine's hold).
  const attention = createPersonAttention({
    attend: (id, o) => api.days?.attend?.(id, o) ?? null,
    face: (id) => {
      const a = api.humans?.get?.(id);
      if (!a || a.indoors || (a.path && !a.path.arrived && !a.path.pauseStand)) return;
      const to = (Math.atan2(walker.state.e - a.e, walker.state.n - a.n) * 180 / Math.PI + 360) % 360;
      // (Held mid-walk, T-4314: the pause is faced round, the walk kept.)
      const from = a.path?.pauseStand ? a.path.pauseHeading : a.heading ?? 0;
      if (Math.abs((((to - from) % 360) + 540) % 360 - 180) > 40) { if (!a.pausePath?.(to)) a.turnTo?.(to); }
    },
  });
  api.attention = attention;
  setInterval(() => {
    if (gateOpen || !api.ready) { attention.clear(); return; }
    // Who is under the crosshair, by the screen-space test the click uses (no raycast, no
    // matrix update: a few microseconds), within LOOK_M of the eye.
    let look = null;
    if (!walker.state.flying) {
      const r = renderer.domElement.getBoundingClientRect?.();
      const near = nearestFigure(figureBoxes(), null, camera, { width: r?.width || innerWidth, height: r?.height || innerHeight });
      const id = near?.figure.actor.personId;
      if (id && near.score <= 0.5) look = { personId: id, distance: near.distance };
    }
    const shown = conversation?.personId ?? shownPersonId();
    // A card the visitor walked into never holds anyone (Kevin, 2026-11-23): only one they opened.
    // And only while they are near enough to be talking to (a card read from across town holds nobody).
    const there = shown && handInspect?.approach !== shown ? api.humans?.get?.(shown) : null;
    const carded = there && Math.hypot(there.e - walker.state.e, there.n - walker.state.n) <= 30 ? shown : null;
    attention.update({ looked: look?.personId ?? null, lookedM: look?.distance ?? Infinity, carded,
      following: follow.personId, flying: !!walker.state.flying });
  }, 250);
  api.personInTown = personInTown;
  api.placedInTown = placedInTown;
  api.atHome = atHome;
  // T-3521: a card's Find this person, by id (the harness tests it for everyone).
  api.findPerson = (id) => findSceneDirectoryPerson(id);
  // T-3553: Tell me a story, after Greet, for everyone in every year; Find goes to whom a story names.
  // T-3627: both are offered at once (tale-actions.js), and the teller that answers them, with its
  // stories, questions and cards (tale-teller.js and four more modules), loads the first time a
  // visitor asks: the 1835 first visit never did, and paid for all five at boot.
  let talesLoad = null;
  async function enablePersonSpeech() {
    gesture.unlockAudio();
    for (const key of [MUTE_KEYS.all, MUTE_KEYS.narration]) if (isMuted(soundNow().current, key)) flipSoundKey(key);
    (await loadSound())?.sync();
    await api.streetTalkReady;
  }
  async function personSpeechProfile(thing, model, lib) {
    const { speakerContext } = await import('./encounter.js');
    const { sex, age, child, toddler } = speakerContext({ thing, model, lib, scene: YEAR,
      routine: residentRoster?.get(thing.personId ?? thing.actor?.personId)?.routine, date: world.sunDate ?? loaded.scene.target_date });
    return { sex, age, child, toddler };
  }
  function greetPerson(thing) {
    const id = thing.personId ?? thing.actor?.personId;
    api.streetTalk?.greet(id, thing.actor ?? null, async () => {
      const [lib, model] = await Promise.all([conversationLibrary(), id && conversationModel(id)]);
      return personSpeechProfile(thing, model, lib);
    });
  }
  api.loadTales = () => talesLoad ??= import('./tale-teller.js').then(({ createTaleTeller }) => (api.tales = createTaleTeller({
    interactions: {}, // main.js extends the Interact engine itself, below
    scene: YEAR, base: new URL('tales/', resolveBases().dataBase).href,
    date: () => world.sunDate ?? loaded.scene.target_date ?? null, say: (text) => hud.say(text),
    canFind: (id) => (placedInTown(id) ? true : 'Not out in town now'),
    find: (id) => { void findSceneDirectoryPerson(id); },
    // T-3929: Ask your own question answers from the person's record, the card's own model.
    record: (id) => personRecordModel(id),
    soundOn: () => !!api.sound?.speech?.audible,
    enable: enablePersonSpeech,
    cast: personSpeechProfile,
    // T-3553: told aloud in their street voice, where the words are recorded (1904, 1871).
    voice: () => api.streetTalk ?? null }))).catch((error) => { talesLoad = null; throw error; });
  if (residentStories) interactions.extend?.((thing, actions) => withStory(thing, actions,
    (who) => { api.loadTales().then((teller) => teller.tell(who), () => hud.say('Stories could not be loaded just now')); },
    (who) => { api.loadTales().then((teller) => teller.ask(who), () => hud.say('Questions could not be loaded just now')); },
    // Kevin 2026-12-09: Tell me your story, their own life, for everyone.
    (who) => { api.loadTales().then((teller) => teller.life(who), () => hud.say('Stories could not be loaded just now')); }));
  // Extend every real greeting, including stand-ins and drivers. Leave the scheduled
  // action list intact, so a request is still decided by that person's day.
  interactions.extend?.((thing, actions) => {
    if (thing?.kind !== 'person' || !thing.personId || !Array.isArray(actions)) return actions;
    const i = actions.findIndex(a => a.id === 'greet');
    if (i < 0) return actions;
    const talk = { id: 'converse', label: 'Talk', detail: 'Stories, questions and requests', said: '',
      refuse: () => conversation ? 'Already in conversation' : !canConverse(thing) ? 'Move closer to talk' : null,
      steps: [{ label: 'Turning', seconds: 0.12, run(t) { if (t >= 1) void startConversation(thing); } }] };
    return [...actions.slice(0, i + 1), talk, ...actions.slice(i + 1)];
  });
  // T-3812: someone greeted answers aloud, where their scene has street talk (1904). After the
  // story's extension, so Tell me a story's own wave (Greet's first beat) stays silent.
  interactions.extend?.((thing, actions) => (thing?.kind !== 'person' || !Array.isArray(actions) ? actions : actions.map((a) => (a.id !== 'greet' ? a : {
    ...a, steps: (a.steps ?? []).map((st, i) => (i ? st : { ...st, run(t) { st.run?.(t); if (t === 0) greetPerson(thing); } })) }))));
  function inReach(thing) {
    const { e, n, flying } = walker.state;
    if (flying) return false;
    // Kevin 2026-12-07 (Christine Nelson's page held only Examine): the menu lists everyone drawn
    // within NEARBY_PERSON_M, so their Greet, Tell me a story and Ask a question answer that far
    // too, not only at arm's length (a person thing's own reach, 2.5 m).
    // Kevin 2026-12-09 (Cornelius Potter at 21 ft listed with no Greet, Edwin Bimey at 10 ft with
    // it: "one of these guys you could interact with and one you could not"): someone the look
    // round lists further off (up to NEARBY_LOOK_PERSON_M) answers as far, or the row is Examine alone.
    if (thing?.kind === 'person' && thing.at && interactions.get(thing.id) === thing
      && Math.hypot(thing.at[0] - e, thing.at[1] - n) <= NEARBY_LOOK_PERSON_M) return true;
    if (thing && thing === nearbyRide(api, interactions)) return true;
    return interactions.inReach(thing, e, n);
  }
  // ---- T-3978: the Nearby menu, on the right, for every input ---------------------------- //
  // Kevin, 2026-12-03: people and buildings first, each with at least Examine; trees, streets
  // and the like rolled up under one Around you at the end; and an action (Ask a question)
  // leaves the menu where it was, so the next one is a press away. nearby-menu.js is the menu.
  const nearbyPanel = document.getElementById('nearby-panel');
  /** Around you's kinds, by the layer that answered a look (hitUnderAim's `layer`). */
  const AROUND_KINDS = {
    tree: ['Trees', 'garden'], street: ['Streets and walks', 'street'], furniture: ['Lamps and posts', 'Wayfinding'],
    yard: ['Yards and gardens', 'garden'], vehicle: ['Horses and vehicles', 'horse'], boat: ['Boats', 'wharf'],
    well: ['Wells', 'view'], tunnel: ['Tunnels', 'view'],
  };
  /** Where the menu looks when it opens: the crosshair first, then a fan across the view, and
   *  a smaller fan to each side and behind, so Around you is all round the visitor. */
  const NEARBY_FAN = [[0, 0], [-0.45, 0], [0.45, 0], [-0.85, 0], [0.85, 0], [-0.25, -0.35], [0.25, -0.35],
    [-0.65, -0.4], [0.65, -0.4], [0, -0.65], [-0.3, 0.3], [0.3, 0.3], [0, 0.55]];
  const NEARBY_SIDE_FAN = [[0, 0], [-0.5, 0], [0.5, 0], [-0.4, -0.5], [0.4, -0.5], [0, -0.75]];
  const nearbyNdc = new THREE.Vector2(), nearbyUp = new THREE.Vector3(0, 1, 0), nearbyTurn = new THREE.Quaternion();
  const nearbyAimRay = new THREE.Raycaster();
  const distanceWords = (m) => formatDistance(m, hud.settings.units);
  // Kevin 2026-12-09 ("when you click on the thing can you pivot the view to be facing the thing
  // you are clicking on?"): where a row's thing is, for the turn choosing it makes (faceNearby).
  /** A person is faced at the chest (metres over their feet); anything else at eye level. */
  const AIM_PERSON_M = 1.4;
  const aimRoot = new THREE.Vector3();
  function aimPerson(actor, thing = null, found = null) {
    if (actor?.standSeat && !actor.disposed) return enuToWorld(actor.e, actor.n, actor.headY - .07);
    if (actor?.rider && !actor.disposed) {
      aimRoot.setFromMatrixPosition(actor.root.matrixWorld);
      return aimRoot.clone().setY(aimRoot.y + 1.05);
    }
    if (actor && !actor.disposed && !actor.indoors && actor.root?.getWorldPosition && actor.root.visible !== false) {
      actor.root.getWorldPosition(aimRoot);
      if (Number.isFinite(aimRoot.x) && Number.isFinite(aimRoot.y)) return aimRoot.clone().setY(aimRoot.y + AIM_PERSON_M);
    }
    const at = thing?.at;
    if (at) return enuToWorld(at[0], at[1], terrain.surfaceHeight(at[0], at[1]) + AIM_PERSON_M);
    return found?.at ? found.at.clone() : null;
  }
  /** A point faced level, at the visitor's own eye: a building's front, a door, a gate, a tree. */
  const aimLevel = (point) => (point ? new THREE.Vector3(point.x, walker.state.eyeY, point.z) : null);
  const aimThing = (thing) => (thing?.at ? enuToWorld(thing.at[0], thing.at[1], walker.state.eyeY) : null);
  /** One action of a thing as a row; `live` re-reads what it says while the page is up. */
  function actionRow(thing, action, { id = action.id, door = false, named = door } = {}) {
    const style = actionStyle(action);
    const now = () => {
      if (!inReach(thing)) return null;
      if (action.id === 'converse' && !canConverse(thing)) {
        return { title: 'Talk · come within ' + distanceWords(8), busy: true };
      }
      if (door) {
        const offer = interactions.offer(thing);
        const act = offer && [offer.action, ...(offer.more ?? [])].find((a) => isDoorAction(thing, a));
        return act ? { title: offer.busy || offer.waiting ? offer.label : act.label, busy: !!offer.busy, act } : null;
      }
      const r = thing.running;
      if (!r) return { title: action.label, busy: false };
      const step = r.action.steps?.[r.index];
      if (r.action.id !== action.id) return { title: action.label, busy: true };
      return r.waiting ? { title: step?.prompt ?? action.label, busy: false } : { title: `${step?.label ?? action.label}…`, busy: true };
    };
    return {
      id, title: action.label, detail: named ? thing.name : null, icon: door ? (thing.kind === 'gate' ? 'gate' : 'door') : style.icon, tone: style.tone,
      live: now,
      run() {
        if (!inReach(thing)) { hud.say('Out of reach'); return false; }
        const which = door ? now()?.act?.id ?? action.id : action.id;
        pendingReader = { ...screenNow(), thing }; // a card the action opens (an errand's) reads like Examine's
        const result = interactions.act(thing, which);
        if (result.ok) tourInteracted(); else if (result.why) hud.say(result.why);
        return result.ok && (which === 'converse' || NEARBY_CLOSES.has(which)) ? 'close' : result.ok;
      },
    };
  }
  /** A thing's actions as rows, a door's open and close as one row that follows the leaf. */
  function nearbyActions(thing) {
    const offer = inReach(thing) && interactions.offer(thing);
    if (!offer) return [];
    // While one runs, the rest stay listed (greyed), so the rows do not jump about.
    const actions = thing.running ? [...interactions.actionsOf(thing)] : [offer.action, ...(offer.more ?? [])];
    if (thing.running && !actions.some((x) => x.id === thing.running.action.id)) actions.unshift(thing.running.action);
    if (thing.kind === 'person') actions.sort((a, b) => actionStyle(a).order - actionStyle(b).order);
    const rows = [];
    let door = false;
    for (const action of actions) {
      if (isDoorAction(thing, action)) {
        // On the thing's own page its name is the page's title: the row need not say it again.
        if (!door) rows.push(actionRow(thing, action, { id: `${thing.id}/door`, door: true, named: false }));
        door = true;
      } else rows.push(actionRow(thing, action, { id: `${thing.id}/${action.id}` }));
    }
    return rows;
  }
  // Kevin 2026-12-07 (Charles Nelson's page held only Examine): the figure drawn of someone may be
  // another actor than the one their day engine registered (a coachman withheld from the layer
  // and drawn by his team, humans.withhold): their thing is found by who they are as well.
  const personThing = (actor) => {
    if (!actor) return null;
    const list = interactions.list;
    return list.find((t) => t.kind === 'person' && t.actor === actor)
      ?? (actor.personId ? list.find((t) => t.kind === 'person' && t.personId === actor.personId && !String(t.id).startsWith('talk:')) : null) ?? null;
  };
  /** The first row of everyone and everything: Examine, which opens its card. */
  const examineRow = (read) => ({ id: 'examine', title: 'Examine', icon: 'view', read });
  /**
   * Kevin 2026-12-07 (Charles Nelson, the Glessners' coachman, in front of him with only Examine):
   * a named person drawn in town with no Interact thing of their own (a coachman off his box, a
   * household figure no day engine walks) is still greeted, told a story and asked: one thing
   * made the first time the menu lists them, with Greet, which Tell me a story and Ask a question
   * follow (tale-actions.js). Their own movement is left alone: they wave, no more.
   */
  const talkThings = new Map(), seatActors = new Map(), talkAt = new THREE.Vector3();
  function talkThing(entry) {
    const a = entry.actor ?? null, driver = entry.driver ?? null;
    const personId = a?.personId ?? entry.personId ?? entry.found?.hit?.personId ?? a?.extraId
      ?? (a?.id && a.instance?.interaction?.opens === 'role_card' ? 'role:' + a.id : null);
    // A coachman's figure is drawn from an anonymous driver's body (identity 'anonymous') and
    // given the person by his row (driven-assembly-loader.js adoptPerson): his personId says who.
    if ((!a && !driver) || !personId || entry.found?.kind === 'staged' || a?.jauntHost || (a && api.classmates?.nameOf(a))) return null;
    const key = a ?? driver;
    let thing = talkThings.get(key);
    if (thing && interactions.get(thing.id) === thing) return thing;
    thing = {
      id: `talk:${a?.id ?? (a?.chairPick ? personId : `driver:${driver.id}`)}`, kind: 'person', personId, actor: a,
      name: entry.name ?? a?.person?.name ?? (isExtra(personId) ? extraLabel(personId) : personId),
      states: ['out'], state: 'out', reach: NEARBY_PERSON_M,
      // A coachman on or by his box rides in the carriage's group, so his own e/n can be stale:
      // where he is drawn is read from his root (east = x, north = -z), or from his team's row.
      get at() {
        if (a?.standSeat) return a.disposed ? null : [a.e, a.n];
        if (a?.rider) return a.disposed ? null : [a.rider.e, a.rider.n];
        if (a && !a.disposed && !a.indoors && a.root?.getWorldPosition && a.root.visible !== false) {
          a.root.getWorldPosition(talkAt);
          if (Number.isFinite(talkAt.x)) return [talkAt.x, -talkAt.z];
        }
        if (a?.chairPick) {
          talkAt.setFromMatrixPosition(a.box.matrixWorld);
          return [talkAt.x, -talkAt.z];
        }
        if (!driver) return null;
        try { const there = personInTown(personId); return there?.driver ? [there.e, there.n] : null; } catch { return null; }
      },
      actions: { out: [{ id: 'greet', label: 'Greet', said: '', steps: [{ seconds: 1.4, label: 'Greeting', run(t) {
        // A wave where the figure has one; never turned about (he may be on his box).
        if (t === 0) a?.actions?.greet?.();
        if (t >= 1 && a?.id && !a.rider && !a.standSeat) greetCard(a);
      } }] }] },
    };
    interactions.add(thing);
    talkThings.set(key, thing);
    return thing;
  }
  /** Kevin 2026-12-07 (Charles Nelson, the Glessners' coachman): a coachman drawn on or by his
   *  carriage, within NEARBY_PERSON_M, as the menu's people are listed. */
  function coachmenNear(e, n) {
    const out = [];
    for (const t of api.townTransport?.actors ?? []) {
      const personId = t?.personId;
      if (!personId) continue;
      let there = null;
      try { there = personInTown(personId); } catch { there = null; }
      if (!there?.driver) continue;
      const d = Math.hypot(there.e - e, there.n - n);
      if (!(d <= NEARBY_PERSON_M)) continue;
      const name = there.actor?.person?.name ?? /, (.+) driving$/.exec(t.name ?? '')?.[1] ?? null;
      out.push({ actor: there.actor ?? null, driver: t, personId, name: name ?? t.name ?? personId, d });
    }
    return out;
  }
  let midwayPlay = null;
  let ferrisActions = null, paintIntramural = null;
  if (daysScene === '1893' && draws('context')) {
    const { createFerrisRide, mountFerris } = await import('./ferris-ride-1893.js');
    let city, controller;
    const wheel = () => {
      if (city !== contextCity) {
        city = contextCity;
        controller = city?.group?.getObjectByName('context:fair:ferris-wheel-1893')?.userData.ferris;
      }
      return controller;
    };
    const ride = api.ferrisRide = createFerrisRide({wheel,walker,hour:sunHour,eyeHeight:()=>WALK.eyeHeight});
    const column = document.getElementById('quick-column');
    const canUse = () => viewIsOwn() && !navigation.fullOpen && !popup.openId && !personCardOpen();
    ferrisActions = mountFerris({ride,hud,column,canUse,menuOpen: () => nearbyMenu?.active});

    // T-4565. The same Board action as Interact, visible even when a
    // passenger or a station sign has the visitor's attention.
    const board = document.createElement('button');
    board.id = 'intramural-action';
    board.type = 'button';
    board.className = 'chip ride-action';
    board.hidden = true;
    board.setAttribute('aria-live','polite');
    column?.prepend(board);
    const trainOffer = () => {
      const target = transitRide.target;
      if (!target?.id?.startsWith('stop:1893:intramural:') || !canUse() || nearbyMenu?.active ||
          transitRide.thing.running || !inReach(transitRide.thing)) return null;
      const action = interactions.actionsOf(transitRide.thing).find(a => a.id === 'board');
      return action && {id:target.id, action, label:action.label + (target.id.endsWith(':south') ? ' · Southbound' : ' · Northbound')};
    };
    let offered = null;
    paintIntramural = () => {
      const next = trainOffer();
      if (next?.label !== offered?.label) board.textContent = next?.label ?? '';
      board.hidden = !next;
      offered = next;
    };
    board.addEventListener('click', () => {
      const next = trainOffer();
      if (next && next.id === offered?.id && next.label === offered.label) actionRow(transitRide.thing,next.action).run();
      paintIntramural();
    });
    window.addEventListener('keydown',event=>{
      if (event.key !== 'Escape' || !ride.active || event.defaultPrevented || nearbyMenu?.active
          || popup.openId || navigation.fullOpen || hud.panelOpen() || isTyping(event.target) || document.querySelector('dialog[open]') || !viewIsOwn()) return;
      event.preventDefault();
      event.stopPropagation();
      ride.cancel();
      ferrisActions.paint();
    },true);
  }
  // During Talk the speaker stays in their world. A modest optical zoom keeps
  // the player on their own side of walls, with the normal eye and near plane.
  const conversationView = createEncounterCamera(camera);
  function canConverse(thing) {
    const a = thing.actor, at = thing.at;
    if (a?.standSeat && !inStandReach(a)) return false;
    return !gateOpen && !walker.state.flying && !a?.disposed && !a?.indoors && a?.root?.visible !== false && !a?.jauntHost
      && !api.jauntHosts?.active?.includes?.(thing.personId)
      && !['lie', 'fallen', 'prone'].includes(a?.posture?.kind) && !a?.posture?.frame?.laid
      && !!at && Math.hypot(at[0] - walker.state.e, at[1] - walker.state.n) <= 8
      && interactions.get(thing.id) === thing;
  }
  // A resident may join the interaction list after Free roam starts, or
  // change actors before Find arrives. Keep their ID through both waits.
  function awaitMeeting(id, arrived = false) {
    if (gateOpen || conversation) return;
    pendingMeeting = { id, arrived, e: walker.state.e, n: walker.state.n, next: 0, remaining: 15 };
  }
  function updateConversation(dt, interacted) {
    if (pendingMeeting) {
      const { id, arrived, e, n, next } = pendingMeeting;
      // Count time in the walk. A cold shader can stall longer than the deadline.
      pendingMeeting.remaining -= Math.min(.1, Math.max(0,dt));
      const now = performance.now();
      if (!viewIsOwn() || conversation || nearbyMenu?.active || interacted || intent.moving || walkUpBlocked()
          || guideMe.active || api.tour?.running || api.tour?.pending || api.treks?.active || jauntEntering
          || pendingMeeting.remaining <= 0 || Math.hypot(e - walker.state.e, n - walker.state.n) > .75) {
        pendingMeeting = null;
      } else if (now >= next) {
        pendingMeeting.next = now + 150;
        const person = interactions.list.find(t => t.kind === 'person' && t.personId === id &&
          t.actor && !t.actor.indoors && !t.actor.disposed);
        if (person && !arrived) {
          pendingMeeting = null;
          goToTarget({ kind: 'person', id, label: person.name, then: () => awaitMeeting(id, true) }, { keepJaunt: true });
        } else if (person && canConverse(person)) {
          pendingMeeting = null;
          void startConversation(person);
        }
      }
    }
    if (!conversation && !conversationView.active) return;
    if (conversation && !canConverse(conversation.thing)) conversation.close();
    conversationView.update(dt, conversation?.distance, reducedMotion(), xrMode?.presenting);
  }
  // Look up the current drawing on both opening a shortlist and selecting
  // someone. A crowd figure can leave, change detail, or be redrawn between
  // the two. Never keep a mesh, a position or the player's path in the Pack.
  function streetContacts(scene) {
    if (scene !== loaded.scene.id || gateOpen || walker.state.flying) return [];
    const here = walker.state;
    const people = [];
    for (const { actor: a } of figureBoxes()) {
      const id = a.personId || a.extraId || (a.instance?.interaction?.opens === 'role_card' ? 'role:' + a.id : null);
      if (!id || a.jauntHost || a.disposed || a.indoors || a.posture?.frame?.laid ||
        ['lie', 'fallen', 'prone'].includes(a.posture?.kind) || api.jauntHosts?.active?.includes?.(id)) continue;
      const at = a.chairPick ? talkAt.setFromMatrixPosition(a.box.matrixWorld) : a.root?.getWorldPosition(talkAt);
      if (!at) continue;
      const metres = Math.hypot(at.x - here.e, -at.z - here.n);
      if (!(metres <= 8) || api.classmates?.nameOf(a)) continue;
      const role = a.extraId && fairCards?.fairCard(a.extraId, { day: api.fairThrong?.stats?.day ?? loaded.scene.target_date, hour: sunHour() });
      const name = a.person?.name || role?.title || (a.extraId ? extraLabel(a.extraId) : a.identity?.role?.title);
      if (name) people.push({ id, name, metres, actor: a });
    }
    return people;
  }
  const conversationLibrary = () => residentStories ? api.loadTales().then(t => t.tales.load()).catch(() => null) : null;
  const conversationModel = id => residentStories && !isExtra(id) && !id.startsWith('role:')
    ? personRecordModel(id).catch(() => null) : null;
  const streetVisits = api.streetVisits = {
    async list(scene, row, except) {
      const [lib, { nearbyWitnesses }] = await Promise.all([conversationLibrary(), import('./encounter.js')]);
      return nearbyWitnesses({ scene, contacts: streetContacts(scene), lib, row, except, loadModel: conversationModel,
        date: world.sunDate ?? loaded.scene.target_date, fire: !!(api.fire?.active || api.postFire?.active) });
    },
    meet(scene, id, from, leave) {
      if (conversation && !leave) return false;
      const entry = streetContacts(scene).find(c => c.id === id);
      if (!entry) return false;
      const known = personThing(entry.actor);
      const next = known?.actor === entry.actor ? known : talkThing(entry);
      if (!next || next.personId !== id || next.running || !canConverse(next) ||
          !interactions.actionsOf(next).some(a => a.id === 'converse')) return false;
      if (leave) leave();
      else navigatorUi?.close();
      void startConversation(next, from);
      return true;
    },
  };
  async function startConversation(thing, preferred) {
    if (conversation || !canConverse(thing)) return;
    const { actor, personId } = thing;
    api.tales?.card?.close(); api.tales?.askCard?.close();
    api.streetTalk?.stop();
    if (follow.active) follow.stop('button');
    const dest = aimPerson(actor, thing);
    if (dest && actor?.root?.getWorldPosition && actor.body) {
      const y = headOf(actor);
      if (Number.isFinite(y)) dest.y = y - .22;
    }
    if (dest) faceNearby(dest);
    const at = thing.at;
    const distance = Math.hypot(at[0] - walker.state.e, at[1] - walker.state.n);
    const turn = Math.atan2(walker.state.e - at[0], walker.state.n - at[1]) * 180 / Math.PI;
    const route = actor?.routeWalker && !actor.path?.pauseStand && actor.pausePath?.(turn) ? actor.path : null;
    const release = api.days?.attend?.(actor?.id ?? personId);
    const showNames = api.nameCards.group.visible;
    api.nameCards.group.visible = false;
    const session = { thing, actor, personId, distance, close() {
      if (conversation !== session) return;
      conversation = null;
      api.nameCards.group.visible = showNames;
      release?.();
      if (route && actor.path === route) actor.resumePath?.();
    } };
    conversation = session;
    const finish = session.close;
    try {
      const [lib, model, { openEncounter }] = await Promise.all([
        conversationLibrary(), conversationModel(personId),
        import('./encounter.js'), api.streetTalkReady,
      ]);
      if (conversation !== session || !canConverse(thing)) { finish(); return; }
      const card = openEncounter({ thing, scene: loaded.scene, model, lib, speech: api.streetTalk,
        streetVisits, preferred,
        rehearsalOutput: () => api.sound?.speech,
        rehearsalDate: () => world.sunDate ?? loaded.scene.target_date,
        routine: residentRoster?.get(personId)?.routine,
        date: world.sunDate ?? loaded.scene.target_date, hour: sunHour(), fire: !!(api.fire?.active || api.postFire?.active),
        where: () => walker.state, treks: api.treks, reducedMotion: reducedMotion(),
        reachable: () => canConverse(thing), onClose: finish,
        soundOn: () => !!api.sound?.speech?.audible,
        volume: () => api.sound?.speech?.volume ?? 1,
        enable: enablePersonSpeech,
        guide: dest => guideMe.start(dest),
        canFind: id => !!placedInTown(id),
        find: id => { void findSceneDirectoryPerson(id); },
        orders: () => interactions.actionsOf(thing).filter(a => /^(activity:|go_(home|inside|work)$)/.test(a.id)),
        order(id) {
          if (!canConverse(thing)) return;
          attention.clear();
          const result = interactions.act(thing, id);
          if (!result.ok) hud.say(result.why ?? 'They cannot do that just now.');
          return result;
        },
        note(response, who) {
          if (response.intent === 'story') logbook.note(logYear, 'story', personId, who.name);
          if (response.intent === 'returned') logbook.award({ id: response.row.item.id,
            title: 'Word brought back · ' + response.row.item.label + ' · ' + who.name, year: logYear });
        },
        onEvent: detail => window.dispatchEvent(new CustomEvent('chicago4d:encounter', { detail })),
      });
      session.close = card.close;
      if (actor?.root && !actor.chairPick) {
        const point = new THREE.Vector3();
        let body, head;
        session.markSpeaker = () => {
          if (body !== actor.body) {
            body = actor.body;
            head = body?.scene?.getObjectByName?.('head');
          }
          if (!head || !actor.root.visible || xrMode?.presenting) return card.pin();
          point.setFromMatrixPosition(head.matrixWorld);
          point.y += .39;
          point.project(camera);
          if (Math.abs(point.z) > 1) return card.pin();
          card.pin(.5 + point.x / 2, .5 - point.y / 2);
        };
      }
    } catch (error) {
      finish();
      problems.push('conversation: ' + error.message);
      hud.say('Conversation unavailable just now.');
    }
  }
  function roleActions(card, actor) {
    const thing = personThing(actor) ?? talkThing({ actor, name: card.title });
    return thing ? nearbyActions(thing).filter(row => row.id.endsWith('/converse')) : [];
  }
  function personRows(entry) {
    let thing = (entry.thing && interactions.get(entry.thing.id) === entry.thing ? entry.thing : null) ?? personThing(entry.actor);
    // Their own thing answers nothing here (it follows another drawing of them): talk to this one.
    if (!thing || !nearbyActions(thing).length) thing = talkThing(entry) ?? thing;
    const rows = [];
    const post = (entry.actor ?? thing?.actor)?.id;
    const booth = post && midwayPlay?.row(post);
    if (booth) rows.push(booth);
    if (post === 'stander:fair1893-ferris-north' || post === 'stander:fair1893-ferris-south') {
      const offer = ferrisActions?.row();
      if (offer) rows.push(offer);
    }
    const opens = (thing?.actor ?? entry.actor)?.instance?.interaction?.opens;
    if (thing?.actor && ['role_card', 'resident_card'].includes(opens)) rows.push(examineRow(() => api.humans.select({ actor: thing.actor })));
    else if (entry.found) rows.push(examineRow(() => inspectHit(entry.found, 'hand')));
    else if (thing?.personId && !isExtra(thing.personId)) rows.push(examineRow(() => { void openPersonCard(thing.personId); }));
    if (thing) rows.push(...nearbyActions(thing));
    return rows;
  }
  // This takes a Nearby row. Keep it distinct from the title filter
  // imported from met-found.js, which receives a string.
  const nearbyPlaceTitle = (place) => splitTitle(place.found ? tagName(place.found.hit) : sceneTitle(loaded.registry, place.id, contextCity) ?? 'A building')[0];
  const examinePlace = (place) => place.found ? inspectHit(place.found, 'hand') : openBuilding(place.id);
  function placeRows(place) {
    const rows = [examineRow(() => examinePlace(place))];
    if (place.id === 'ferris_wheel') {
      const offer = ferrisActions?.row();
      if (offer) rows.unshift(offer);
    }
    for (const thing of place.things) if (interactions.get(thing.id) === thing) rows.push(...nearbyActions(thing));
    return rows;
  }
  /** What the visitor sees round about: the layers' own picks along a fan across the view and to
   *  each side and behind. The crosshair is asked at once; the rest a few picks at a time after
   *  the menu is up (a full look is tens of milliseconds a pick on a weak machine), and the list
   *  fills in when it is done. */
  const NEARBY_POINTS = [
    ...NEARBY_FAN.slice(1).map(([x, y]) => [0, x, y]),
    ...[1, 2, 3].flatMap((q) => NEARBY_SIDE_FAN.map(([x, y]) => [q, x, y])),
  ];
  let lookSeen = [], lookJob = 0, lookAt = 0;
  // T-4009 (the owner's iPhone, 1871, 2026-12-06): a look round drew some 70 building picks in
  // two seconds, each a pass per batch and a pixel read the GPU must finish first. On a phone
  // the fan beside and behind asks the buildings' boxes, as the gaze probe does (T-2827); the
  // crosshair's own pick, the one a tap would make, is still drawn.
  function lookOne(quarter, x, y) {
    const box = coarse && (quarter || x || y);
    let found = null;
    try { found = hitUnderAim(nearbyNdc.set(x, y), { names: !quarter, pad: false, box }); } catch { return null; }
    // Where the look met it (a world point), so choosing its row turns the view to it.
    const d = found?.hit?.distance ?? found?.hit?.depth;
    if (found && Number.isFinite(d)) { nearbyAimRay.setFromCamera(nearbyNdc, camera); found.at = nearbyAimRay.ray.at(d, new THREE.Vector3()); }
    return found;
  }
  function startLook() {
    const job = ++lookJob;
    const ahead = lookOne(0, 0, 0);
    lookSeen = ahead ? [{ ...ahead, ahead: true }] : [];
    lookAt = 0;
    const slice = () => {
      if (job !== lookJob || !nearbyMenu.active) return;
      const held = camera.quaternion.clone();
      try {
        const until = performance.now() + 12;
        for (let k = 0; lookAt < NEARBY_POINTS.length && (k < 1 || performance.now() < until); k++, lookAt++) {
          const [quarter, x, y] = NEARBY_POINTS[lookAt];
          camera.quaternion.copy(held);
          if (quarter) camera.quaternion.premultiply(nearbyTurn.setFromAxisAngle(nearbyUp, quarter * Math.PI / 2));
          camera.updateMatrixWorld(true);
          const found = lookOne(quarter, x, y);
          if (found) lookSeen.push({ ...found, ahead: false });
        }
      } finally { camera.quaternion.copy(held); camera.updateMatrixWorld(true); }
      if (lookAt < NEARBY_POINTS.length) { setTimeout(slice, 0); return; }
      lookJob++;
      nearbyMenu.refreshTop();
      if (nearbyMenu.page?.top && !nearbyMenu.reading) paintNearby({ focus: !!nearbyPanel?.contains(document.activeElement) });
    };
    setTimeout(slice, 0);
  }
  /** The whole look at once (for the smoke and the console). */
  function lookAround() {
    const out = [];
    const held = camera.quaternion.clone();
    try {
      for (const [quarter, x, y] of [[0, 0, 0], ...NEARBY_POINTS]) {
        camera.quaternion.copy(held);
        if (quarter) camera.quaternion.premultiply(nearbyTurn.setFromAxisAngle(nearbyUp, quarter * Math.PI / 2));
        camera.updateMatrixWorld(true);
        const found = lookOne(quarter, x, y);
        if (found) out.push({ ...found, ahead: !quarter && !x && !y });
      }
    } finally { camera.quaternion.copy(held); camera.updateMatrixWorld(true); }
    return out;
  }
  /** Anyone drawn this near is listed by Nearby, ahead or not (metres). */
  const NEARBY_PERSON_M = 6;
  // Include height so the visitor cannot speak through an upper tier.
  function inStandReach(a) {
    const { e, n, eyeY, flying } = walker.state;
    return !flying && !a.disposed && Math.hypot(a.e-e, a.n-n, a.headY-eyeY) <= NEARBY_PERSON_M;
  }
  function spectators(limit) {
    const { e, n, eyeY, flying } = walker.state;
    return flying ? [] : api.standAudience?.nearby?.(e, n, NEARBY_PERSON_M, eyeY, limit) ?? [];
  }
  /** A person the look round meets is listed out to this far, and is greeted and asked as far. */
  const NEARBY_LOOK_PERSON_M = 30;
  /**
   * An action and the thing it is done to, as one row title: "Mount" + "Saddle horse" reads
   * "Mount saddle horse". A label that already names the thing ("Open gate") stays as it is;
   * a name with a capital past its first letter ("Lady Elgin") or a possessive keeps its case.
   */
  function actionOn(label, name) {
    if (!label || !name) return label || name || '';
    const last = name.trim().split(/\s+/).pop().toLowerCase();
    if (label.toLowerCase().split(/\s+/).includes(last)) return label;
    const proper = /[A-Z]/.test(name.slice(1)) || /^\S+'s\b/.test(name);
    return `${label} ${proper ? name : name[0].toLowerCase() + name.slice(1)}`;
  }
  /**
   * Kevin 2026-12-07 (Saddle horse › Mount): "if there is one option at the end then that should
   * be the option on the leaf menu, you should not have to go down twice for one item". A row
   * whose own page would hold one choice IS that choice, and (Kevin, the same day: "its 'mount
   * horse' because that is the only thing you could do to a horse") reads as the action done to
   * the thing, "Mount saddle horse"; Examine alone opens the card from the row.
   */
  function oneChoice(row) {
    if (!row?.rows) return row;
    const kids = row.rows();
    if (kids.length !== 1 || kids[0].rows) return row;
    const { rows: _, ...plain } = row;
    const kid = kids[0];
    if (kid.read && !kid.run) return { ...plain, read: kid.read };
    // The row's live words (a step under way, "Lift the latch") name the thing too.
    const live = kid.live && (() => { const now = kid.live(); return now && { ...now, title: actionOn(now.title, row.title) }; });
    return { ...plain, title: actionOn(kid.title, row.title), detail: row.detail,
      icon: kid.icon ?? row.icon, tone: kid.tone, live, run: kid.run };
  }
  /** The page of a person picked by a click or a tap, as the Nearby menu's row for them. */
  function pickedRow(thing) {
    return { id: `p:${thing.id}`, title: thing.name, icon: 'People', actor: thing.actor ?? null,
      aim: () => aimPerson(thing.actor, thing),
      rows: () => personRows({ thing, actor: thing.actor ?? null, name: thing.name }) };
  }
  /** How many named people drawn within NEARBY_PERSON_M are not among the key's own things
   *  (a staged figure, one of a jaunt's cast); looked at four times a second at most. */
  let peopleNear = { at: -Infinity, n: 0 };
  function peopleNearCount(list) {
    const now = performance.now();
    if (now - peopleNear.at < 250) return peopleNear.n;
    const { e, n } = walker.state;
    const own = new Set(list.map((t) => t.actor).filter(Boolean));
    let count = 0;
    for (const m of namedFigures()) {
      const a = m.actor;
      if (!a || own.has(a) || (!m.personId && !m.staged) || a.disposed || a.indoors || !a.body || a.root?.visible === false || !Number.isFinite(a.e)) continue;
      if (Math.hypot(a.e - e, a.n - n) <= NEARBY_PERSON_M) count++;
    }
    const ownIds = new Set(list.map((t) => t.personId).filter(Boolean));
    for (const c of coachmenNear(e, n)) if (!ownIds.has(c.personId) && !own.has(c.actor)) count++;
    if (spectators(1).length && !list.some(t => t.actor?.standSeat)) count++;
    peopleNear = { at: now, n: count };
    return count;
  }
  function nearbyTargets() {
    const { e, n, flying } = walker.state;
    if (flying) return [];
    // A remade walker is a fresh drawing even when its story id persists.
    for (const [actor, thing] of talkThings) {
      if (!actor.disposed && (thing.running || thing.at)) continue;
      if (interactions.get(thing.id) === thing) interactions.remove(thing.id);
      talkThings.delete(actor);
    }
    for (const [id, a] of seatActors) if (a.disposed) seatActors.delete(id);
    const near = interactions.nearby(e, n, walker.bearingDeg);
    const dist = (at) => (at ? Math.hypot(at[0] - e, at[1] - n) : Infinity);
    const people = new Map(), places = new Map(), doors = [], others = [], around = new Map();
    const placeOf = (id, record) => {
      if (!places.has(id)) places.set(id, { id, record, things: [], d: Infinity, found: null, ahead: false });
      return places.get(id);
    };
    const aboard = nearbyRide(api, interactions);
    let transit = null;
    for (const thing of near) {
      if (thing === aboard) continue;
      if (thing.actor?.standSeat) continue; // grouped below, even after a previous visit
      const d = dist(thing.at);
      if (thing.kind === 'transit') { transit = thing; continue; }
      if (thing.kind === 'person') { people.set(thing.actor ?? thing.id, { thing, actor: thing.actor ?? null, name: thing.name, d }); continue; }
      const record = thing.structureId && loaded.registry.get(thing.structureId);
      if (thing.kind === 'door') {
        const entrance = nearbyEntrance(thing, interactions.actionsOf(thing), record);
        if (entrance) {
          if (record) placeOf(entrance.placeId, record);
          doors.push({ ...entrance, d });
          continue;
        }
      }
      if (record) { const place = placeOf(thing.structureId, record); place.things.push(thing); place.d = Math.min(place.d, d); }
      else others.push({ thing, d });
    }
    // The teen playtest (2026-12-05: John Murphy stood a metre to the right and Nearby listed
    // only the building): everyone drawn within a few metres is listed first, whichever way
    // the visitor faces and whatever the look round's rays happened to meet.
    for (const m of namedFigures()) {
      const a = m.actor;
      if (!a || (!m.personId && !m.staged) || a.disposed || a.indoors || !a.body || a.root?.visible === false || !Number.isFinite(a.e)) continue;
      const d = Math.hypot(a.e - e, a.n - n);
      if (!(d <= NEARBY_PERSON_M)) continue;
      const was = people.get(a);
      if (was) { was.close = true; was.d = Math.min(was.d, d); continue; }
      const found = m.staged ? { kind: 'staged', hit: { actor: a, personId: m.personId ?? null, person: a.person ?? null, name: m.name, about: null, distance: d } } : null;
      people.set(a, { thing: personThing(a), actor: a, name: m.name, d, close: true, found });
    }
    // A whole walker is a person even without a directory card. Previously
    // only a ray directly on them could find an anonymous fair visitor.
    for (const { actor: a } of figureBoxes()) {
      if (!a.extraId || people.has(a)) continue;
      const at = a.chairPick ? talkAt.setFromMatrixPosition(a.box.matrixWorld) : a.root?.getWorldPosition(talkAt);
      if (!at) continue;
      const d = Math.hypot(at.x - e, -at.z - n);
      if (!(d <= NEARBY_PERSON_M)) continue;
      const role = fairCards?.fairCard(a.extraId, { day: api.fairThrong?.stats?.day ?? loaded.scene.target_date, hour: sunHour() });
      const name = role?.title ?? extraLabel(a.extraId);
      const found = { kind: 'extra', hit: { actor: a, personId: a.extraId, label: name, distance: d } };
      people.set(a, { actor: a, name, d, close: true, found });
    }
    if (daysScene === '1893_downtown') for (const rider of contextCity?.fairFigures?.passengers ?? []) {
      const d = Math.hypot(rider.e - e, rider.n - n);
      if (rider.disposed || !(d <= 8)) continue;
      const id = 'downtown-' + rider.chatId, sex = rider.personId.endsWith('_f') ? 'f' : 'm';
      if (!seatActors.has(id)) seatActors.set(id, { id, rider, seated: true, root: rider.root,
        extraId: 'extra:' + sex + ':' + id, get disposed() { return rider.disposed; } });
      const actor = seatActors.get(id);
      people.set(actor, { actor, name: 'A passenger on the car', d, close: true });
    }
    for (const c of coachmenNear(e, n)) {
      const was = [...people.values()].find((row) => (row.actor?.personId ?? row.thing?.personId) === c.personId);
      if (was) { was.close = true; was.d = Math.min(was.d, c.d); continue; }
      people.set(c.actor ?? `driver:${c.driver.id}`, { ...c, thing: (c.actor && personThing(c.actor)) ?? talkThing(c), close: true, found: null });
    }
    for (const found of lookSeen) {
      if (found.kind === 'readable') continue; // T-4033: a document is listed as its Interact thing
      const hit = found.hit, d = hit.distance ?? hit.depth ?? Infinity;
      if (found.kind === 'record' && found.layer === 'building') {
        if (d > 45) continue;
        const id = hit.record?.id ?? hit.id;
        if (!id) continue;
        const place = placeOf(id, hit.record);
        if (!place.found || found.ahead) place.found = found;
        place.ahead ||= found.ahead; place.d = Math.min(place.d, d);
      } else if (found.kind === 'record') {
        const key = hit.record?.id ?? hit.id;
        if (d > 30 || !key) continue;
        const was = around.get(key);
        if (was) { was.ahead ||= found.ahead; was.d = Math.min(was.d, d); } else around.set(key, { found, d, ahead: found.ahead });
      } else {
        if (d > NEARBY_LOOK_PERSON_M) continue;
        const actor = hit.actor ?? null;
        const key = actor ?? hit.personId ?? hit.id ?? hit.name;
        const was = people.get(key);
        if (was) { was.found ??= found; was.ahead ||= found.ahead; continue; }
        people.set(key, { actor, found, d, ahead: found.ahead,
          name: hit.label ?? hit.name ?? hit.person?.name ?? hit.roleCard?.title ?? 'Someone' });
      }
    }
    const order = (a, b) => (b.ahead - a.ahead) || (a.d - b.d);
    const where = (x) => (x.ahead ? 'In front of you' : Number.isFinite(x.d) ? distanceWords(x.d) : '');
    const rows = [];
    // Put the current ride's actions directly on the first page in their usual order.
    // Picking a person deliberately still opens their page, with Back returning here.
    if (aboard) for (const row of nearbyActions(aboard)) {
      const icon = aboard.kind === 'boat' ? 'wharf' : aboard.kind === 'horse' ? 'horse'
        : aboard.id === 'train:aboard' ? 'train' : 'wagon';
      rows.push({ ...row, detail: aboard.rideName || aboard.name, icon: row.icon === 'chore' ? icon : row.icon });
    }
    const game = midwayPlay?.row();
    if (game) rows.push(game);
    const ferris = ferrisActions?.row();
    if (ferris) rows.push(ferris);
    // T-3978: a train, a horse car or an omnibus going by: Board (or, aboard, Get off) leads, a
    // press away, since it will not wait.
    if (transit) for (const action of interactions.actionsOf(transit)) {
      const row = { ...actionRow(transit, action, { id: `transit/${action.id}` }), detail: transit.name, aim: () => aimThing(transit) };
      rows.push(action.id === 'board' || action.id === 'board-upper'
        ? nearbyBoarding(row, transitRide, () => nearbyMenu.refreshTop()) : row);
    }
    // Match the actual structure, never the next shop along or a sign advertising an
    // upstairs tenant. Keep a selected storefront even if the look passes through its door.
    const entrances = new Map();
    for (const door of doors) {
      const id = door.placeId;
      let place = places.get(id);
      if (!place && id && handInspect?.id === id && handInspect.record) {
        place = placeOf(id, handInspect.record);
        place.found = { kind: 'record', layer: 'building', hit: { id, record: handInspect.record } };
      }
      const key = place ?? door;
      if (!entrances.has(key)) entrances.set(key, { place, leaves: [] });
      entrances.get(key).leaves.push(door);
    }
    for (const { place, leaves } of entrances.values()) {
      if (place) {
        places.delete(place.id);
        const title = nearbyPlaceTitle(place);
        place.d = Math.min(place.d, leaves[0].d);
        rows.push({ id: `b:${place.id}`, title, detail: `Examine · ${where(place)}`, icon: 'Architecture',
          aim: () => aimThing(leaves[0].thing), read: () => examinePlace(place) });
        for (const thing of place.things) others.push({ thing, d: dist(thing.at) });
      }
      for (const { thing, swing, visits, d } of leaves) {
        const aim = () => aimThing(thing);
        const row = actionRow(thing, swing, { id: `${thing.id}/door`, door: true });
        rows.push({ ...row, detail: [thing.name, distanceWords(d)].join(' · '), aim });
        for (const visit of visits) {
          const call = actionRow(thing, visit, { id: `${thing.id}/${visit.id}` });
          rows.push({ ...call, detail: thing.name, aim });
        }
      }
    }
    for (const who of [...people.values()].sort((a, b) => (!!b.close - !!a.close) || order(a, b))) {
      const key = who.thing?.id ?? who.actor?.personId ?? who.actor?.extraId ?? who.actor?.id ?? who.name;
      rows.push(oneChoice({ id: `p:${key}`, title: who.name, detail: where(who), icon: 'People', actor: who.actor,
        aim: () => aimPerson(who.actor ?? who.thing?.actor, who.thing, who.found), rows: () => personRows(who) }));
    }
    // Register a Talk action only for the selected seat. Recheck both
    // the section and the distance after the visitor chooses a row.
    if (spectators(1).length) {
      rows.push({ id:'spectators', title:'Spectators in the stands', icon:'People',
        rows: () => spectators().map(({actor,distance}, i) => ({
          id:actor.id, title:'Talk to spectator ' + (i+1), detail:distanceWords(distance), icon:'People',
          aim:() => aimPerson(actor),
          run() {
            if (!inStandReach(actor)) { hud.say('Out of reach'); return false; }
            const thing = talkThing({actor, name:'A spectator'});
            const talk = thing && nearbyActions(thing).find(row => row.id.endsWith('/converse'));
            return talk?.run() ?? false;
          },
        })) });
    }
    for (const place of [...places.values()].sort(order)) {
      const title = nearbyPlaceTitle(place);
      // Faced at its door where it has one in reach, else where the look met its front.
      const aim = () => aimThing(place.things.find((t) => interactions.get(t.id) === t && t.at)) ?? aimLevel(place.found?.at);
      rows.push(oneChoice({ id: `b:${place.id}`, title, detail: where(place), icon: 'Architecture', aim, rows: () => placeRows(place) }));
    }
    for (const o of others.sort(order)) {
      // T-4033: a document reads at once, as Examine does: Back puts its card away.
      if (o.thing.kind === 'readable') { rows.push({ id: `t:${o.thing.id}`, title: o.thing.name, detail: where(o), icon: 'story', aim: () => aimThing(o.thing), read: () => api.readables?.open(o.thing.readable) }); continue; }
      rows.push(oneChoice({ id: `t:${o.thing.id}`, title: o.thing.name, detail: where(o), icon: o.thing.kind === 'gate' ? 'gate' : 'more',
        aim: () => aimThing(o.thing), rows: () => nearbyActions(o.thing) }));
    }
    // T-4118: what can be taken here for the Pack (a paper at its office, a directory at a stationer's).
    for (const r of packNearby(e, n)) rows.push(r);
    const kinds = new Map();
    for (const [key, a] of [...around.entries()].sort((x, y) => order(x[1], y[1]))) {
      const [group, icon] = AROUND_KINDS[a.found.layer] ?? ['Other things', 'view'];
      const [title] = splitTitle(tagName(a.found.hit));
      if (!kinds.has(group)) kinds.set(group, { icon, items: [] });
      kinds.get(group).items.push({ id: `a:${key}`, title, detail: where(a), icon, aim: () => aimLevel(a.found.at), read: () => inspectHit(a.found, 'hand') });
    }
    if (kinds.size) {
      const groups = [];
      for (const [group, { icon, items }] of kinds) {
        groups.push(items.length === 1 ? { ...items[0], detail: [group.replace(/s$/, '').replace(/ and .*/, ''), items[0].detail].filter(Boolean).join(' · ') }
          : { id: `g:${group}`, title: group, detail: `${items.length}`, icon, rows: () => items });
      }
      const count = [...kinds.values()].reduce((s, k) => s + k.items.length, 0);
      rows.push({ id: 'around', title: 'Around you', detail: [...kinds.keys()].join(', ').toLowerCase(), icon: 'explore',
        count, rows: () => groups });
    }
    return rows;
  }
  // The card Examine opened: where the Navigator was, so Back puts it there again.
  let reader = null, pendingReader = null, nearbyOpenedAt = null;
  /** T-4033: the document reader card, once one has been opened (readable-card.js). */
  let readableNow = null;
  /** How far off a document may be and still be read by Interact (metres). */
  const READ_AIM_M = 6;
  const screenNow = () => ({ app: navigatorUi?.app ?? null, level: navigatorUi?.level ?? 0, panel: hud.panelOpen(), seen: false, at: performance.now() });
  function openReader() { reader = screenNow(); }
  function readerAway(r = reader) {
    if (!r) return false;
    return !!popup.openId || !!readableNow?.open || !!document.querySelector('dialog[open]') || hud.panelOpen() !== r.panel
      || (navigatorUi?.level ?? 0) !== r.level || (r.level > 0 && navigatorUi?.app !== r.app);
  }
  function closeReader() {
    const from = reader; reader = null;
    if (popup.openId) popup.close();
    if (readableNow?.open) readableNow.close();
    const role = document.getElementById('human-role-card');
    if (role?.open) role.close();
    if (handInspect) { handInspect = null; inspectHold = null; }
    if (navigatorUi && from) {
      if (from.level === 0) { if (navigatorUi.level > 0) navigatorUi.closeApp(); }
      else if (navigatorUi.app !== from.app) void navigatorUi.select(from.app);
    }
    if (from && !from.panel && hud.panelOpen()) hud.setPanel(false);
  }
  const nearbyLabels = () => (controller.device ? `${controller.label(0)} select · ${controller.label(1)} back · ${controller.label(2)} close` : '');
  let cardWasUp = false, topKeptAt = 0;
  function paintNearby({ focus = true } = {}) {
    if (!nearbyPanel) return;
    const active = document.activeElement;
    const row = active?.closest?.('#nearby-panel [data-choice]');
    if (row && nearbyMenu.page && !focus) nearbyMenu.page.focus = row.dataset.choice;
    renderNearby(nearbyPanel, nearbyMenu, nearbyLabels, { icon: iconSvg, focus: focus && !nearbyMenu.reading });
    document.documentElement.toggleAttribute('data-nearby', nearbyMenu.active);
    document.getElementById('btn-interact')?.setAttribute('aria-expanded', String(nearbyMenu.active));
  }
  /** Kevin 2026-12-09: the view is the visitor's own on foot; a ride, the helm, a saddle, a
   *  carriage, a boat's crossing, a flight, a Go to, a walk with someone or a jaunt's stage
   *  holds it, and choosing a row there turns nothing. */
  const viewIsOwn = () => !gateOpen && !walker.state.flying && travel.state.phase === 'idle' && !follow.active
    && !api.trainRide?.active && !api.townTransport?.ride?.actor && !api.townTransport?.ride?.aboard && !api.pilot?.active
    && !api.riding?.active && !transitRide.aboard && !crossings.riding
    && !['opening', 'travelling', 'closing', 'outcome'].includes(api.jaunts?.state?.phase);
  if (gamesSite && draws('context')) {
    const { mountMidwayPlay } = await import('./midway-play-1933.js');
    midwayPlay = api.midwayPlay = mountMidwayPlay({
      site: gamesSite, ground: (e,n) => terrain.surfaceHeight(e,n), world: scene3d,
      camera, walker, hour: sunHour, column: document.getElementById('quick-column'),
      canUse: () => viewIsOwn() && !navigation.fullOpen && !popup.openId && !xrMode.presenting && !windowMode.on,
      menuOpen: () => nearbyMenu?.active || personCardOpen(),
    });
  }
  /** Turn to face a chosen row's thing: about 0.4 s eased, at once under reduced motion. */
  const FACE_S = 0.4;
  function faceNearby(aim) {
    if (!viewIsOwn()) return 0;
    const point = typeof aim === 'function' ? aim() : aim;
    const seconds = reducedMotion() ? 0 : FACE_S;
    const turned = point ? walker.faceToward(point, { seconds }) : 0;
    // The pick's "looked away" clock (interact.js keep) waits out the turn: the turn is not a look away.
    if (turned) api.interactKey?.holdLook?.(seconds + 0.1);
    return turned;
  }
  nearbyMenu = createNearbyMenu({
    targets: nearbyTargets,
    face: (aim) => faceNearby(aim),
    attend: (row) => (row.actor ? api.days?.attend?.(row.actor.id) : null),
    origin: () => { nearbyOpenedAt = [walker.state.e, walker.state.n]; startLook(); return { focus: document.activeElement }; },
    readerClose: closeReader,
    show: () => {
      if (nearbyMenu.reading) openReader();
      if (document.pointerLockElement) { cardTookPointer = true; document.exitPointerLock?.(); }
      paintNearby();
    },
    leave: (from) => {
      lookJob++; pendingReader = null;
      if (reader) closeReader();
      const had = nearbyPanel?.contains(document.activeElement) || document.activeElement === document.body;
      if (nearbyPanel) { nearbyPanel.hidden = true; nearbyPanel.replaceChildren(); }
      document.documentElement.removeAttribute('data-nearby');
      document.getElementById('btn-interact')?.setAttribute('aria-expanded', 'false');
      if (!had) return;
      const trigger = from?.focus;
      if (trigger?.isConnected && trigger !== document.body && !nearbyPanel?.contains(trigger) && trigger.getClientRects().length) trigger.focus({ preventScroll: true });
      else canvas.focus({ preventScroll: true });
    },
  });
  // For the smoke and the console: the menu, and what a look round finds (kind, layer, how far).
  api.nearbyMenu = nearbyMenu;
  api.nearbyLookState = () => ({ seen: lookSeen.length, at: lookAt, of: NEARBY_POINTS.length, job: lookJob });
  api.nearbyLook = () => lookAround().map((f) => ({ kind: f.kind, layer: f.layer ?? null, ahead: f.ahead,
    d: Math.round(f.hit.distance ?? f.hit.depth ?? -1), title: f.kind === 'record' ? tagName(f.hit) : f.hit.label ?? f.hit.name ?? null }));
  /** Four times a second while the menu is up: its rows kept true, and put away when walked from. */
  function tickNearby() {
    if (!nearbyMenu.active) return;
    const { e, n } = walker.state;
    if (nearbyOpenedAt && !nearbyRide(api, interactions) && Math.hypot(e - nearbyOpenedAt[0], n - nearbyOpenedAt[1]) > 12) { nearbyMenu.close(); return; }
    if (nearbyMenu.reading) {
      // Examine's card put away by its own close, or nothing opened at all: back to the menu.
      if (readerAway()) reader.seen = true;
      else if (reader?.seen || (reader && performance.now() - reader.at > 3000)) { reader = null; nearbyMenu.doneReading(); }
      return;
    }
    if (pendingReader) {
      // Watched while the action runs and a moment after it ends.
      if (pendingReader.thing?.running) pendingReader.at = performance.now();
      if (performance.now() - pendingReader.at > 3000) pendingReader = null;
      else if (readerAway(pendingReader)) {
        reader = { ...pendingReader, seen: true }; pendingReader = null;
        if (nearbyMenu.adoptReading()) paintNearby({ focus: false });
        return;
      }
    }
    const page = nearbyMenu.page;
    page?.refresh?.();
    const inside = nearbyPanel?.contains(document.activeElement);
    if (page && !page.top && !page.paragraphs && rowsSignature(page.rows()) !== page.signature) paintNearby({ focus: inside });
    // Kevin 2026-12-09 (Cornelius Potter, a row of Examine alone while he stood beside Edwin Bimey):
    // the whole list is kept true while it is up, once a second after the look round: someone who
    // walks up is listed, and a row that could only be examined becomes one to talk to. It is drawn
    // again only when a row comes, goes or changes what it does (not for its distance or order).
    else if (page?.top && lookAt >= NEARBY_POINTS.length && performance.now() - topKeptAt >= 1000) {
      topKeptAt = performance.now();
      const shape = (rows) => rows.map((r) => `${r.id}|${r.title}|${r.rows ? 'page' : r.run ? 'act' : r.read ? 'read' : ''}`).sort().join('\n');
      const was = shape(page.rows());
      page.fresh?.();
      if (shape(page.rows()) !== was) {
        const row = document.activeElement?.closest?.('#nearby-panel [data-choice]');
        if (row) page.focus = row.dataset.choice;
        paintNearby({ focus: inside });
      }
    }
    // A story or question card closed with its opener redrawn: focus comes back to the menu.
    const cardUp = !!document.querySelector('.tale-card:not([hidden])');
    if (cardWasUp && !cardUp && !inside && (document.activeElement === document.body || document.activeElement === canvas)) paintNearby();
    // Focus dropped on nothing (a card closed under it) while the menu is up: it comes back here.
    else if (!inside && !cardUp && document.activeElement === document.body && !readerAway(screenNow())
      && !document.querySelector('dialog[open], [aria-modal="true"]:not([hidden])')) paintNearby();
    cardWasUp = cardUp;
  }
  const interactKey = createInteractKey({ interactions,
    keyEl: document.getElementById('btn-interact'),
    moreEl: document.getElementById('interact-more'),
    // T-3642: the Field Check's Interact step waits on the key used: a press, or its list opened.
    onPress: () => tourInteracted(),
    // T-3978: R, the key and the controller's Nearby button open the menu on the right, and close it.
    onChoose: (picked) => {
      if (gateOpen) return false;
      // T-4033: with a document open the key puts it away; looking at one within reach, it reads it.
      if (readableNow?.open && !nearbyMenu.active) { readableNow.close(); return true; }
      const aimed = !nearbyMenu.active && !walker.state.flying && !nearbyRide(api, interactions) ? api.readables?.pickAt(null, camera) : null;
      if (aimed && aimed.distance <= READ_AIM_M) { tourInteracted(); void api.readables.open(aimed.readable); return true; }
      if (nearbyMenu.active) { nearbyMenu.close(); return true; }
      // Kevin 2026-12-07: a person picked by a click or a tap opens straight on their own page.
      tourInteracted(); return nearbyMenu.open(picked ? pickedRow(picked) : null);
    },
    // People drawn near who are not Interact things of their own count toward "more than one".
    others: (list) => peopleNearCount(list),
    onExpand: (thing) => {
      tourInteracted();
      api.navigator?.dock?.();
      return thing?.kind === 'person' ? api.days?.attend?.(thing.actor?.id) : null;
    },
    where: () => ({ e: walker.state.e, n: walker.state.n, bearing: walker.bearingDeg, flying: walker.state.flying }),
    say: text => hud.say(text), enabled: () => !gateOpen, keys: window, isTyping,
    menuUp: () => !!nearbyMenu?.active,
  });
  api.interactKey = interactKey;
  // T-4034: a fine outline on what the key would work, on foot, while Settings › Show has it on;
  // never in a photograph (pendingPhoto, read in the frame, so declared by then).
  const outlineSize = new THREE.Vector2();
  // Kevin 2026-12-07: a picked person is outlined only where Settings › Display › Show who you
  // picked says so (or their name cards are off and Outline what you can use is on, 2026-12-09:
  // use-outline.js personOutlined); a door, gate or team where Outline what you can use is on.
  const outlinePerson = () => personOutlined(hud.settings);
  api.useOutline = createUseOutline({ scene: scene3d,
    current: () => { const t = interactKey.lead ?? interactKey.current; return !t ? null : t.kind === 'person' ? (outlinePerson() && t === interactKey.selected ? t : null) : hud.settings.useOutline !== false ? t : null; },
    enabled: () => !gateOpen && !walker.state.flying && !pendingPhoto
      && !api.townTransport?.ride?.aboard && !api.townTransport?.ride?.actor && !api.trainRide?.active && !api.riding?.active && !api.pilot?.active,
    height: () => renderer.getDrawingBufferSize(outlineSize).y });
  // Kevin 2026-12-11: "something discrete marking the doors you can open so we don't just try random
  // doors, like a gentle glow outline understated": the same line, fainter, on the shut doors and gates
  // near that open (use-outline.js createDoorGlow), while Glow on doors you can open is on.
  api.doorGlow = createDoorGlow({ scene: scene3d,
    doors: () => glowDoors(interactions.list, walker.state.e, walker.state.n,
      { exclude: hud.settings.useOutline !== false ? (interactKey.lead ?? interactKey.current) : null }),
    enabled: () => hud.settings.doorGlow !== false && !gateOpen && !walker.state.flying && !pendingPhoto
      && !api.townTransport?.ride?.aboard && !api.trainRide?.active && !api.riding?.active && !api.pilot?.active,
    height: () => renderer.getDrawingBufferSize(outlineSize).y });
  // T-4033: documents a visitor can read where they lie (data/readables/<scene>.json, tools/readables.py):
  // a paper on its office wall, a notice on its board, a paper on a front walk. Fetched after the town
  // is up and off the boot path; each is an Interact thing (the Nearby menu lists it), and Interact
  // while looking at one, a tap on it or the controller's A opens its reader card.
  let readableCard = null;
  const readCard = () => (readableCard ??= import('./readable-card.js').then((m) => {
    readableNow = m.createReadableCard({
      imageBase: new URL('readables/', bases.dataBase),
      pictureOf: async (r) => { const doc = r.picture?.structure ? await ensurePictures() : null; return doc ? jauntPlate(doc, [r.picture.structure]) : null; },
    });
    return readableNow;
  }));
  const openReadable = (r) => readCard().then((card) => {
    if (document.pointerLockElement) { cardTookPointer = true; document.exitPointerLock?.(); }
    card.show(r);
    // T-4118: the Log book's Things you read.
    try { if (r?.id) logbook.note(String(loaded.scene.id ?? YEAR).slice(0, 4), 'read', r.id, r.title ?? ''); } catch { /* a convenience */ }
    return card;
  });
  // The fair exhibits use Inspect. Only the town scenes ship loose documents.
  if (!isFairScene(YEAR)) void import('./readables.js').then((m) => m.createReadables({
    dataBase: bases.dataBase, sceneId: String(loaded.scene.id ?? YEAR), buildings,
    groundAt: (e, n) => terrain.surfaceHeight(e, n), lowSpec: lowMem,
    read: (r) => { void openReadable(r); }, problems,
    // T-4172 (L14): a sheet the fire takes is no longer read; the fire put back returns it.
    gone: (thing, isGone) => { if (!thing) return; if (isGone) interactions.remove(thing.id); else if (!interactions.get(thing.id)) interactions.add(thing); },
  })).then((layer) => {
    if (!layer.list.length) return;
    scene3d.add(layer.group);
    for (const thing of layer.things) interactions.add(thing);
    // T-4172 (L14): sheets on a building the 1871 fire burns burn with it, minute by minute.
    if (api.fire?.onFire) api.fire.onFire(() => { try { layer.burn(api.fire.stateAt); } catch { /* the fire's own */ } });
    api.readables = { census: layer.census, list: layer.list, things: layer.things, group: layer.group, burn: layer.burn,
      pickAt: layer.pickAt, open: openReadable, close: () => readableNow?.close(), get card() { return readableNow; } };
    void readCard().then((card) => card.addLevels(layer.list));
  }).catch((err) => { problems.push(`readables: ${err.message}`); });
  // T-3673: people met and places found, by the two rules in met-found.js: a talk that ends
  // with you on foot within 8 m of them, and standing at or inside a place, about once a second.
  const metFoundPose = { e: 0, n: 0, flying: false, aboard: false, riding: false, piloting: false, inspecting: false, gate: false };
  let metFoundPlaces = null;
  api.metFound = createMetFoundWatch({ year: String(loaded.scene.id ?? YEAR).slice(0, 4),
    walker: () => {
      const pose = metFoundPose, ws = walker.state;
      pose.e = ws.e; pose.n = ws.n; pose.flying = !!ws.flying; pose.aboard = !!api.townTransport?.ride?.aboard || !!api.trainRide?.active || !!api.transitRide?.aboard;
      pose.riding = !!api.riding?.active; pose.piloting = !!api.pilot?.active; pose.inspecting = inspectingByHand(); pose.gate = gateOpen;
      return pose;
    },
    places: () => (metFoundPlaces ??= navigation.outlines ? scenePlaceIndex(navigation.outlines, loaded.registry, contextCity) : null) });
  interactions.on((thing, event) => { if (event === 'done') try { api.metFound.talked(thing, thing.last?.id); } catch { /* nor a talk */ } });
  // ---- T-4118: the Log book and the Pack (js/logbook.js, js/pack-items.js) ---------------- //
  // Kevin, 2026-12-09: "Add log book and pack as main menu items and then you can review the log
  // book and also collect things in your pack and use them". Both are kept in this browser only.
  const logYear = String(loaded.scene.id ?? YEAR).slice(0, 4);
  // The treks' way in (still being designed): api.logbook.award({ id, title, year, at }), or a
  // 'chicago4d:logbook' event whose detail is { award: { … } }.
  api.logbook = { award: (a) => logbook.award(a), awards: () => logbook.awards(), year: (y = logYear) => logbook.year(y), store: logbook };
  logbook.listen(globalThis);
  api.logbookPlace = (id) => placeTitle(sceneTitle(loaded.registry, id, contextCity));
  interactions.on((thing, event) => {
    if (event !== 'done') return;
    try {
      const act = thing?.last?.id, who = thing?.personId ?? thing?.actor?.personId ?? null;
      if (thing?.kind === 'person' && act === 'tale' && who) logbook.note(logYear, 'story', who, thing.name ?? '');
      else if (thing?.kind === 'transit' && (act === 'board' || act === 'board-upper') && api.transitRide?.aboard) {
        const car = api.transitRide.aboard;
        logbook.note(logYear, 'ride', car.kind ?? car.word ?? 'ride', car.name ?? car.word ?? '');
      }
    } catch { /* a convenience */ }
  });
  api.packItems = packItems;
  // Arrival hands over the year's map (where no seller of one is placed in the town).
  const packArrive = () => {
    const got = packItems.arrive(loaded.scene.id ?? YEAR);
    if (got.length) hud.say(t('pack.taken', { item: packWords(got[0]).title }));
  };
  journey.on(({ to }) => { if (to === 'landed') packArrive(); });
  if (journey.state === 'landed' || journey.state === 'exploring') packArrive();
  /** The Nearby menu's Take rows: what the Pack can take where the visitor stands. */
  function packNearby(e, n) {
    const year = String(loaded.scene.id ?? YEAR);
    let offers = [];
    try { offers = packOffers({ year, e, n, readables: api.readables?.list ?? [], businesses: directoryRows, has: (id) => packItems.has(id) }); } catch { offers = []; }
    return offers.map((o) => ({
      id: `pack:${o.item}`, title: o.title, detail: o.detail, icon: 'keep',
      live: () => (packItems.has(o.item) ? { title: t('pack.held'), busy: true } : { title: o.title, busy: false }),
      run: () => {
        if (!packItems.add(o.item, o.from)) return false;
        hud.say(t('pack.taken', { item: packWords(o.item).title }));
        return true;
      },
    }));
  }
  /** T-3557: Get down, from the travel bar's key: true when the visitor was aboard. */
  api.getDown = () => {
    // T-3945 ride: aboard a train, the bar's key is Get off (Climb down from a cab).
    if (api.trainRide?.active) {
      const res = interactions.act('train:aboard', 'get-off');
      if (res.refused) hud.say(res.why);
      return true;
    }
    // T-3978: on a train, a horse car or an omnibus, the bar's key is Get off.
    if (transitRide.aboard) { const res = interactions.act(transitRide.thing, 'alight'); if (res.refused) hud.say(res.why); return true; }
    // T-3612: at the helm of a boat, the bar's key is Go ashore.
    if (api.pilot?.active) { api.pilot.leave(); return true; }
    // T-3560: in the saddle, the bar's key is Get down.
    if (api.riding?.active) { api.riding.leave(); return true; }
    const aboard = api.townTransport?.ride?.aboard;
    if (!aboard) return false;
    const res = interactions.act(`driver:${aboard.id}`, 'get-down');
    if (res.refused) hud.say(res.why);
    return true;
  };
  /** T-3978: the travel bar on a train, a horse car or an omnibus: Riding · its name · Get off. */
  let transitPainted = '';
  function paintTransit() {
    const a = transitRide.aboard;
    if (!a) {
      if (transitPainted) { transitPainted = ''; if (travel?.state?.phase === 'idle') hud.travelBanner(null); }
      return;
    }
    const stop = transitRide.stopInfo;
    const state = { kind: 'ride', verb: t('hud.transit.riding'), dest: a.name, destTitle: a.name,
      note: stop?.note ?? '', stop: stop?.button ?? t('hud.transit.getOff'),
      view: driveViewKey({ cam: transitRide, seat: a.seated ? 'seat' : 'platform' }) }; // T-4118
    if (transitRide.walkable) {
      const touch = backends.name === 'touch' || (backends.name === 'none' && coarse);
      state.note = [state.note, t(touch ? 'hud.ride.walkStick' : 'hud.ride.walkKeys')].filter(Boolean).join(' · ');
    }
    // T-4413 land: at the wheel, the controller or the handle: the speed, what holds it, the keys
    const dv = transitRide.drive;
    if (dv) {
      const touch = backends.name === 'touch' || (backends.name === 'none' && coarse);
      const notes = [t('hud.transit.speed', { mph: Math.round(Math.abs(dv.speed) * 2.23694) })];
      if (dv.held) notes.push(t('hud.transit.held', { why: dv.held }));
      notes.push(t(`hud.transit.${touch ? 'stick' : 'keys'}${dv.steers ? '' : 'Track'}`));
      Object.assign(state, { verb: dv.verb ?? t('hud.train.driving'), note: notes.join(' · '), stop: t('hud.transit.getOff'),
        view: driveViewKey({ cam: transitRide, seat: dv.seat ?? 'cab' }) });
    }
    // T-4413 land: the bar's own Take the wheel / Hand back the wheel, beside Get off
    // (and, between stops, Get off now: down onto the nearest ground there is, Kevin 2026-12-25)
    const offers = [!dv && stop && transitRide.offNow ? { id: 'off-now', label: t('hud.transit.offNow') } : null,
      dv ? { id: 'hand-back', label: dv.back } : transitRide.controls ? { id: 'drive', label: transitRide.controls.label } : null].filter((o) => o?.label);
    const key = JSON.stringify([state, offers]);
    if (key === transitPainted) return;
    transitPainted = key;
    state.rideActions = offers.map((offer) => ({ ...offer, press() { // T-4413 land
      const result = interactions.act(transitRide.thing.id, offer.id);
      if (!result?.ok && result?.why) hud.say(result.why);
    } }));
    hud.travelBanner(state);
  }
  /** T-3978: is the car Board would take under the click (ndc) or the crosshair? */
  const transitRay = new THREE.Raycaster(), transitLocal = new THREE.Vector3(), transitDir = new THREE.Vector3();
  function transitUnderAim(point, found) {
    const car = transitRide.target && transitRide.targetCar?.();
    if (!car || !Number.isFinite(car.y) || personCardOpen()) return false;
    transitRay.setFromCamera(point ? new THREE.Vector2(point.x, point.y) : new THREE.Vector2(0, 0), camera);
    // into the car's frame: x across, y up from its floor line, z forward (e = sin yaw, n = -cos yaw)
    const o = transitRay.ray.origin, d = transitRay.ray.direction;
    const c = Math.cos(car.yaw), s = Math.sin(car.yaw);
    const toLocal = (v, out, pos) => {
      const e = v.x - (pos ? car.e : 0), n = -v.z - (pos ? car.n : 0), y = v.y - (pos ? car.y : 0);
      return out.set(e * c + n * s, y, e * s - n * c);
    };
    const lo = toLocal(o, transitLocal, true), ld = toLocal(d, transitDir, false);
    return boardUnderAim(car, lo, ld, found);
  }
  /** T-3557: the travel bar while the visitor rides a team: Aboard or Driving, the keys, Get down. */
  let ridePainted = '', ridePaintAt = 0;
  function paintRide(ride, elapsed) {
    const a = ride?.aboard;
    if (!a) {
      if (ridePainted) { ridePainted = ''; if (travel?.state?.phase === 'idle') hud.travelBanner(null); }
      return;
    }
    const touch = backends.name === 'touch' || (backends.name === 'none' && coarse);
    const notes = [];
    if (a.mode === 'reins') {
      if (a.blocked) notes.push(t('hud.ride.held', { why: a.blocked }));
      notes.push(t(touch ? 'hud.ride.stick' : 'hud.ride.keys'));
    } else if (a.mode === 'returning') notes.push(t('hud.ride.returning'));
    else if (a.mode === 'path' || a.mode === 'backing' || a.mode === 'parked') {
      // T-3557: in, standing in, or out of the coach house (out: backed into 18th, then on forward).
      const phase = api.townTransport?.trips?.[a.id];
      notes.push(t(phase === 'out' || phase === 'forward-out' ? 'hud.ride.out' : a.mode === 'parked' ? 'hud.ride.stood' : 'hud.ride.home'));
    }
    if (ride.reducedMotion()) notes.push(t('hud.ride.still'));
    // The team's short name (its row's ride_name): on a phone the long one was cut to "Carriage
    // driver on Pra…". The long one stays the bar's tooltip.
    const short = interactions.get(`driver:${a.id}`)?.rideName;
    // T-3557: inside a closed carriage's cab, Riding in … · Get out.
    const state = { kind: 'ride', verb: t(a.mode === 'reins' ? 'hud.ride.driving' : ride.inCab ? 'hud.ride.inside' : 'hud.ride.aboard'),
      dest: short || a.name, destTitle: a.name, note: notes.join(' · '), stop: t(ride.inCab ? 'hud.ride.getOut' : 'hud.ride.getDown'),
      view: driveViewKey(teamView(ride)) }; // T-4118: on the seat, with the reins or without
    const key = JSON.stringify([state, a.id, a.state]);
    // Repainted on a change, and twice a second besides (a Go to's bar may have taken it).
    if (key === ridePainted && (ridePaintAt += elapsed) < .5) return;
    ridePainted = key; ridePaintAt = 0;
    state.rideActions = ride.barActions(interactions).map(({ id, label }) => ({
      id, label, press() {
        if (ride.aboard !== a || ride.reducedMotion()) return;
        const result = interactions.act(`driver:${a.id}`, id);
        if (result.ok) { if (nearbyMenu?.active) nearbyMenu.close(); tourInteracted(); }
        else if (result.why) hud.say(result.why);
      },
    }));
    hud.travelBanner(state);
  }
  /** T-3612: the travel bar at the helm of a boat: who she is, the keys, her way, Go ashore. */
  let pilotPainted = '', pilotPaintAt = 0;
  function paintPilot(elapsed) {
    const helm = api.pilot;
    if (!helm?.active) {
      if (pilotPainted) {
        pilotPainted = '';
        // T-4407: handed back and riding on, the bar is the ride's already (paintTransit, this same frame): draw it afresh, not clear it
        if (transitRide.aboard) { transitPainted = ''; paintTransit(); }
        else if (travel?.state?.phase === 'idle') hud.travelBanner(null);
      }
      return;
    }
    const c = helm.craft;
    const touch = backends.name === 'touch' || (backends.name === 'none' && coarse);
    const notes = [];
    const phase = helm.captainPhase; // T-4413 boats: riding while her captain sails her
    if (phase === 'alongside' || phase === 'moored') notes.push(t(`hud.pilot.${phase}`));
    else if ((helm.blocked || (helm.easing && Math.abs(helm.speed) < 0.3)) && !phase) notes.push(t('hud.pilot.held', { why: helm.blocked || helm.easing }));
    else notes.push(t('hud.pilot.speed', { knots: (Math.abs(helm.speed) * 1.944).toFixed(1) }));
    notes.push(t(phase ? (touch ? 'hud.pilot.captain.touch' : 'hud.pilot.captain') : touch ? 'hud.pilot.stick' : 'hud.pilot.keys'));
    const verb = phase ? 'hud.pilot.riding' : c.kind === 'bark_canoe' || c.kind === 'dugout' ? 'hud.pilot.paddle'
      : c.kind === 'rowboat' || c.kind === 'skiff' || c.kind === 'bateau' || c.kind === 'gondola' ? 'hud.pilot.oars' : 'hud.pilot.helm';
    const state = { kind: 'ride', verb: t(verb), dest: c.short || c.name, destTitle: c.name, note: notes.join(' · '), stop: t('hud.pilot.ashore'), // T-4413 boats: short on a phone
      view: driveViewKey({ cam: helm, seat: 'helm' }) }; // T-4118
    const key = JSON.stringify(state);
    if (key === pilotPainted && (pilotPaintAt += elapsed) < .5) return;
    pilotPainted = key; pilotPaintAt = 0;
    hud.travelBanner(state);
  }
  /** T-3945 ride: the travel bar aboard a train: which train, its speed, the throttle's keys, Get off. */
  let trainPainted = '', trainPaintAt = 0;
  function paintTrain(elapsed) {
    const ride = api.trainRide;
    if (!ride?.active) {
      if (trainPainted) { trainPainted = ''; if (travel?.state?.phase === 'idle') hud.travelBanner(null); }
      return;
    }
    const touch = backends.name === 'touch' || (backends.name === 'none' && coarse);
    const cab = ride.kind === 'loco';
    const notes = [t('hud.train.speed', { mph: Math.round(ride.speed * 2.23694) })];
    if (ride.driving) {
      if (ride.held) notes.push(t('hud.train.held', { why: t(`hud.train.why.${ride.held}`, null, ride.held) }));
      notes.push(t(touch ? 'hud.train.stick' : 'hud.train.keys'));
    }
    // The train in a few words on the bar ("the 4:50 p.m. express"); its whole name is the bar's tooltip:
    // on a phone the whole one pushed Get off past the screen's edge.
    const name = ride.car?.name ?? '';
    const state = { kind: 'ride', verb: t(ride.driving ? 'hud.train.driving' : cab ? 'hud.train.cab' : 'hud.train.aboard'),
      dest: ride.car?.short || name, destTitle: name, note: notes.join(' · '), stop: t(cab ? 'hud.train.down' : 'hud.train.off'),
      view: driveViewKey(trainView(ride)) }; // T-4118: seated, with the throttle or without
    // Kevin, 2026-12-25: walk about it, and between riding and driving, from the bar too
    if (!ride.driving) notes.push(t(touch ? 'hud.ride.walkStick' : 'hud.ride.walkKeys'));
    state.note = notes.join(' · ');
    const offers = ride.seated ? ride.swaps : [];
    state.offers = offers.map((o) => o.id + o.label);
    const key = JSON.stringify(state);
    if (key === trainPainted && (trainPaintAt += elapsed) < .5) return;
    trainPainted = key; trainPaintAt = 0;
    state.rideActions = offers.map((offer) => ({ ...offer, press() {
      const result = interactions.act('train:aboard', offer.id);
      if (!result?.ok && result?.why) hud.say(result.why);
    } }));
    hud.travelBanner(state);
  }
  /** T-3560: the travel bar in the saddle: the horse, its gait, the keys, Get down. */
  let ridingPainted = '', ridingPaintAt = 0;
  function paintRiding(elapsed) {
    const ride = api.riding;
    if (!ride?.active) {
      if (ridingPainted) { ridingPainted = ''; if (travel?.state?.phase === 'idle') hud.travelBanner(null); }
      return;
    }
    const touch = backends.name === 'touch' || (backends.name === 'none' && coarse);
    const notes = [];
    if (ride.blocked) notes.push(t('hud.riding.held', { why: ride.blocked }));
    else notes.push(t(`hud.riding.${ride.gait ?? 'standing'}`));
    notes.push(t(touch ? 'hud.riding.stick' : 'hud.riding.keys'));
    const name = ride.horse?.row?.name ?? '';
    const state = { kind: 'ride', verb: t('hud.riding.verb'), dest: name, destTitle: name, note: notes.join(' · '), stop: t('hud.riding.down'),
      view: driveViewKey({ cam: ride, seat: 'saddle' }) }; // T-4118: the same view key as the drive bar's
    const key = JSON.stringify(state);
    if (key === ridingPainted && (ridingPaintAt += elapsed) < .5) return;
    ridingPainted = key; ridingPaintAt = 0;
    hud.travelBanner(state);
  }
  // T-4118 (Kevin, 2026-12-09: "switch the camera ... for anything that you drive"; "On that drive
  // camera don't forget horses, anything you can get on and ride"): the ride the visitor is on (a
  // boat's helm, a team's seat, a train, a saddle, a horse car or an omnibus, a crossing boat
  // afloat), the word for its own seat, and a step to its next view (drive-view.js: from the seat,
  // from behind, from above). Each ride starts its stint on its seat (the saddle: from behind).
  function teamView(ride) { return ride?.aboard ? { cam: ride, seat: ride.inCab ? 'seat' : 'box' } : null; }
  function trainView(ride) { return ride?.active && ride.seated ? { cam: ride, seat: ride.driving || ride.kind === 'loco' ? 'cab' : 'seat' } : null; }
  function rideViewNow() {
    if (api.pilot?.active) return { cam: api.pilot, seat: 'helm' };
    const team = teamView(api.townTransport?.ride);
    if (team) return team;
    const train = trainView(api.trainRide);
    if (train) return train;
    if (api.riding?.active) return { cam: api.riding, seat: 'saddle' };
    if (transitRide.aboard) return { cam: transitRide, seat: transitRide.aboard.seated ? 'seat' : 'platform' };
    if (crossings?.afloat) return { cam: crossings, seat: 'seat' };
    return null;
  }
  function driveViewWord(d, kind) {
    const v = d.cam.view;
    return t(`hud.drive.${kind}.${v === 'helm' || !v ? d.seat : v}`);
  }
  function cycleDriveView() {
    const d = rideViewNow();
    if (!d || d.cam.cycleView?.() == null) return false;
    hud.say(driveViewWord(d, 'view'));
    return true;
  }
  /** The drive bar's view key (hud.js § paintViewKey); the bar repaints when its words change. */
  function driveViewKey(d) {
    return d ? { label: driveViewWord(d, 'key'), title: t('hud.drive.key.title', { now: driveViewWord(d, 'view') }), press: cycleDriveView } : undefined;
  }
  // T-3560: V changes the view in the saddle. T-4118: on anything driven or ridden, V steps its camera.
  window.addEventListener('keydown', (e) => {
    if (isTyping(e.target) || e.repeat || e.key.toLowerCase() !== 'v') return;
    if (cycleDriveView()) e.preventDefault();
  });
  const transportReducedMotion = motionQuery; // T-3671: Settings › Look › Motion (js/motion.js)
  transportReducedMotion.addEventListener('change', resetVisualClock);
  let interactPaintAt = 0, metFoundAt = 0;
  /** T-3527: the date and the buildings the dated structures were last drawn for. */
  const datedFor = { date: undefined, buildings: null };
  let interactHinted = false;
  window.addEventListener('pagehide', event => {
    if (event.persisted) return;
    // Driver leases and standing transfers finish before the human asset cache
    // loses its remaining scene actors. BFCache pagehide keeps the scene alive.
    api.riding?.dispose();
    api.townTransport?.dispose();
    api.workActivity?.dispose();
    void api.personSettings?.dispose();
    void Promise.resolve(api.personPortrait?.dispose?.()).catch(() => {});
    api.humans?.dispose();
    void Promise.resolve(api.person?.dispose?.()).catch(() => {});
    interactKey.dispose();
  });
  // T-2640 (§08 "Look for", §13): Show me stands you outside the building on the line its
  // record's camera looks along, faces that bearing, and pulses an outline on the building.
  const showMeOutline = document.getElementById('show-me-outline');
  let showMeId = null, showMeOutlineGen = 0;
  function paintShowMeOutline() {
    const fp = footprints.find((f) => f.id === showMeId);
    if (!showMeOutline || !fp) return false;
    const record = loaded.registry.get(showMeId);
    const h = buildingBounds[showMeId]?.size?.[1] ?? record?.sidecar?.attributes?.wall_height_m?.value ?? 8;
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity, ahead = 0;
    const v = new THREE.Vector3();
    for (const [e, n] of fp.pts) {
      const g = terrain.surfaceHeight(e, n);
      for (const up of [0, h]) {
        v.copy(enuToWorld(e, n, g + up)).project(camera);
        if (v.z < 1) ahead++;
        const x = (v.x + 1) / 2 * innerWidth, y = (1 - v.y) / 2 * innerHeight;
        x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y);
      }
    }
    if (!ahead) return false;
    const pad = 8;
    Object.assign(showMeOutline.style, { left: `${Math.max(0, x0 - pad)}px`, top: `${Math.max(0, y0 - pad)}px`,
      width: `${Math.min(innerWidth, x1 + pad) - Math.max(0, x0 - pad)}px`, height: `${Math.min(innerHeight, y1 + pad) - Math.max(0, y0 - pad)}px` });
    return true;
  }
  const showMe = createShowMe({
    pose: () => ({ e: walker.state.e, n: walker.state.n, yaw: walker.bearingDeg, pitch: walker.state.pitch * 180 / Math.PI, flying: hud.flying }),
    place: ({ e, n, yaw, pitch }) => walker.teleport({ local_e: e, local_n: n, yaw_deg: yaw, pitch_deg: pitch }),
    land: () => hud.setFly(false, { announce: false }),
    // Drawn once the camera has drawn the frame it moved to (two animation frames); resolves
    // then, so show-me.js counts the 2 s from there. A later call supersedes a pending draw.
    outline: ({ on, pulse }) => {
      const gen = ++showMeOutlineGen;
      if (!showMeOutline) return undefined;
      if (!on) { showMeOutline.hidden = true; showMeOutline.classList.remove('is-pulsing'); return undefined; }
      return new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => {
        if (gen === showMeOutlineGen && paintShowMeOutline()) {
          showMeOutline.hidden = false;
          showMeOutline.classList.toggle('is-pulsing', !!pulse);
        }
        resolve();
      })));
    },
  });
  function showMeFor(id, item) {
    const fp = footprints.find((f) => f.id === id);
    // Stand where the router lets you stand, and where no other building is in the way.
    const sighted = (e, n, we, wn) => {
      const lo = [Math.min(e, we) - 1, Math.min(n, wn) - 1], hi = [Math.max(e, we) + 1, Math.max(n, wn) + 1];
      const near = footprints.filter((f) => f.id !== id && f.pts.some(([x, y]) => x >= lo[0] - 30 && x <= hi[0] + 30 && y >= lo[1] - 30 && y <= hi[1] + 30));
      return !crossesShowMe([e, n], [we, wn], near.map((f) => f.pts));
    };
    const target = planShowMe(item, fp?.pts, { blocked: (e, n) => !!router.blockedAt?.(e, n), sighted });
    if (!target) return Promise.resolve(false);
    travel?.stop?.('show-me');
    showMeId = id;
    countField('showMe'); // T-2660
    return showMe.show(target);
  }
  api.showMe = { show: showMeFor, get last() { return showMe.last; }, cancel: () => showMe.cancel() };
  // Keep the separately labelled visitor comparison out of the historical
  // camera registry. Both buttons use Show me's glide and subject outline.
  function fromSpotFor(id, picture) {
    const target = picture.walk_view ?? spotTarget(picture, loaded.registry.get(id)?.sidecar?.placement)
      ?? spotTarget(picture, contextCity?.exhibitRecord?.(id)?.sidecar?.placement);
    if (!target) return Promise.resolve(false);
    travel?.stop?.('show-me');
    showMeId = id;
    return showMe.show(target);
  }
  api.fromSpot = fromSpotFor;
  // T-3780: a class in town together. The teacher leads from where they stand (on the ground,
  // never in the air) and opens the town to a class; a student goes with them and walks with
  // classmates, drawn by classmates.js once anyone is there (loaded then, off the boot's path).
  let classmatesP = null;
  const classmatesNow = () => (classmatesP ??= (api.humans ? import('./classmates.js').then(({ createClassmates }) => {
    api.classmates = createClassmates({ humans: api.humans, parent: api.humans.group, year: YEAR,
      catalog: () => api.person?.catalog ?? null, eye: () => camera.getWorldPosition(new THREE.Vector3()) });
    return api.classmates;
  }) : null)?.catch(() => { classmatesP = null; return null; }) ?? null);
  api.together = createTogether({
    year: YEAR, config: SIGN_IN,
    here: () => {
      if (!api.ready || walker.state.flying) return null;
      const st = walker.state;
      return { year: String(YEAR), e: st.e, n: st.n, yaw: walker.bearingDeg,
        label: eraWhere.at(st.e, st.n, walker.bearingDeg)?.place ?? loaded.scene.title ?? '' };
    },
    go: (stop) => goToTarget({ kind: 'intersection', local_e: stop.e, local_n: stop.n, yaw_deg: stop.yaw, label: stop.label || String(YEAR) }),
    draw: {
      set: (places) => { if (!places.size && !api.classmates) return; void classmatesNow()?.then((c) => c?.set(places)); },
      clear: () => api.classmates?.clear(),
    },
    say: (text) => hud.say(text),
  });
  // A student sent from another year's page by Go to <year> arrives with it on.
  if (new URLSearchParams(location.search).get('follow') === 'teacher') {
    const off = classSession.subscribe((st) => { if (st.loaded) { off(); api.together.follow(true); } });
    if (classSession.state.loaded) { off(); api.together.follow(true); }
  }
  // T-4165 (A3): the town in words for a screen reader: the canvas's description, and one
  // polite line when the visitor comes to rest somewhere new (js/town-reader.js).
  townReader = createTownReader({
    canvas: document.getElementById('view'),
    pose: () => ({ e: walker.state.e, n: walker.state.n, bearingDeg: walker.bearingDeg }),
    words: () => {
      const here = walker.state, bearing = walker.bearingDeg;
      const at = eraWhere?.at?.(here.e, here.n, bearing) ?? null;
      const t = target?.current?.(NAV_FRONT_M) ?? null;
      return {
        place: at?.address ?? at?.place ?? '',
        facing: facingWords(bearing),
        front: t ? { name: displayName(t.record?.sidecar ?? {}, t.id).title || 'a building',
          distance: `${formatDistance(t.distance, hud.settings.units)} away` } : null,
        people: api.nameCards?.inView?.() ?? [],
      };
    },
  });
  navigatorUi = createNavigator({
    root: document.getElementById('navigator'),
    scene: loaded.scene,
    target,
    where: eraWhere,
    pose: () => ({ e: walker.state.e, n: walker.state.n, bearingDeg: walker.bearingDeg }),
    // The teen playtest: Home's hour is the chip's, not the scene file's fixed one.
    clock: () => { const c = api.timeNav?.clock; return c?.time ? `${c.time} ${String(c.ampm ?? '').toLowerCase()}`.trim() : ''; },
    jaunt: () => jauntRuntime?.state ?? null,
    move: () => ({ flying: hud.flying, pace: hud.settings.pace, riding: (travel?.state?.phase ?? 'idle') !== 'idle' }),
    confidence: () => hud.confidenceOn,
    units: () => hud.settings.units,
    onInspect: (id) => openBuilding(id),
    // T-2622: its keys wait for the arrival to close, and Escape goes to the drawer or a
    // building card first when one is open.
    keysActive: () => !gateOpen,
    escFree: () => (document.getElementById('panel')?.hidden ?? true) && !popup.openId,
    // T-4188: Escape pauses only when the town is quiet: no card, list, question, picture,
    // pick, guide, time machine or tour that the press would otherwise close.
    pauseOk: () => !(gateOpen || popup.openId || hud.panelOpen() || navigation.fullOpen || nearbyMenu?.active
      || guideMe.active || api.timeNav?.isOpen
      || [...document.querySelectorAll('dialog[open], [role="dialog"], [aria-modal="true"], .pic-viewer, .trek-modal, '
        + '.tale-card, [class~="term-tip"], .tour, #nearby-panel, .ik-clear, #jaunt-stops, .tb-ask')]
        .some((el) => !el.hidden && (el.checkVisibility?.() ?? true))),
    // T-2618: the rail's apps (js/apps/), and what they read the page through. An app
    // takes what it needs from `ctx` — the api object included — and never imports main.js.
    apps: appsForScene(loaded.scene.id ?? YEAR),
    context: () => ({
      api,
      scene: loaded.scene,
      journey: journey.state,
      // The card's building, or the one Inspect is holding: on a phone the card hides the
      // device, so Inspect closes it and holds its building for as long as Inspect stays open.
      nearby: nearbyMenu,
      selected: popup.openId ?? (navigatorUi?.app === 'inspect' ? inspectHold : (inspectHold = null)),
      // T-2627: what the HUD's tag is showing, for Inspect when the device's own probe is idle.
      target: targetTag?.current ?? null,
      // A scene has people when it has a people directory: 1835 loads its own at boot for the
      // drawer (the `residents` layer); a scene without that layer is asked after ready, with a
      // HEAD, and its directory is fetched only when People first opens (1904, T-2702).
      hasPeople: peopleDirectory.known,
      peopleSection: !document.querySelector('.panel-tab[data-tab="people"]')?.hidden && !!people,
      confidenceOn: hud.confidenceOn,
      jaunt: jauntRuntime?.state ?? null,
      whatsNewUnread: !document.getElementById('help-dot')?.hidden,
      // T-2661: the controls in use, for Guide's controls sheet (controls/intent.js).
      controls: document.documentElement.dataset.input === 'gamepad' ? 'gamepad' : backends.name,
      coarse,
      actions: {
        // The drawer's own sections, where they are until they move in (T-2620).
        openSection: (id) => { hud.setPanel(true); hud.selectTab(id); },
        inspect: (id) => (id ? openBuilding(id) : pick()),
        jaunts: () => { api.welcome.show(); api.welcome.enter('jaunts'); },
        // T-2630: what the Navigator's Jaunts app asks of the page.
        jauntList: () => openJauntList(),
        visitAnchor: id => {
          if (!loaded.scene.anchors.some(a => a.id === id)) return false;
          return goToTarget({ kind: 'anchor', id });
        },
        visitState: () => ({ hour: sunHour(), date: loaded.scene.target_date }),
        visitClock: () => api.timeNav?.open(),
        visitJaunts: () => api.openJaunts?.('jaunts'),
        startVisitTrek: id => {
          if (!api.treks?.list?.some(k => k.id === id) || api.treks.active || travel.state.phase !== 'idle'
              || (jauntRuntime?.state?.jaunt && jauntRuntime.state.phase !== 'outcome')) return false;
          if (gateOpen && !api.welcome?.enter('spawn')) return false;
          return api.treks.start(id);
        },
        // T-4123: the year's treks, listed above the jaunts (null in a year with none).
        treks: () => api.treks ?? null,
        gotoList: () => api.welcome.refresh?.(),
        freeRoam: () => { navigatorUi?.dock(); roamTip.show({ touch: backends.name === 'touch' }); },
        // T-3863 (the owner, 2026-11-29: "once you have started a roam i did not see a way to
        // change to the other roam modes"): in 1871 Free roam is three roams, any of them reached
        // from inside another; `current` marks the one the visitor is in.
        roams: () => (String(YEAR) !== '1871' ? null : [
          { id: 'before', current: !fireRoam.bar && !afterRoam.bar, sub: beforeRoamDay(),
            go: () => { fireRoam.bar?.close(); afterRoam.bar?.close(); navigatorUi?.dock(); } },
          { id: 'fire', current: !!fireRoam.bar,
            go: () => { navigatorUi?.dock(); void openFireRoam({ at: FIRE_ROAM_FROM, place: 'fire_oleary_barn' }); } },
          { id: 'after', current: !!afterRoam.bar,
            go: () => { navigatorUi?.dock(); void openAfterFire({ place: 'court-house' }); } },
        ]),
        map: () => navigation.setFullVisible(true),
        // T-2654: the Map app's Go (the getting-there style decides how), the active
        // Jaunt's stops for its dotted route, and a ride's remaining waypoints.
        goTo: (id) => {
          // The Logbook also lists fair exhibits outside the registry.
          const place = !loaded.registry.has(id) && destinations.byId('place', id);
          return goToTarget(place?.from?.startsWith('fair:') ? place : { kind: 'structure', id });
        },
        inspectBusiness,
        goToBusiness: id => goToTarget({ kind: 'business', id }, { keepJaunt: true }),
        jauntRoute: () => mapJauntRoute(),
        travelRoute: () => travel.routeAhead(),
        // T-4031: the Map's Guide me, and the way ahead it draws.
        guideTo: (id) => {
          const target = { kind: 'structure', id, label: sceneTitle(loaded.registry, id) ?? undefined };
          const at = structurePosition(id);
          if (at) router.prepare?.({ e: walker.state.e, n: walker.state.n }, at);
          travel.stop('replaced');
          const to = travel.destinationOf(target, { card: false, mode: 'walk' });
          return !!to && guideMe.start({ e: to.e, n: to.n, label: target.label ?? null });
        },
        guideRoute: () => (guideMe.active ? guideMe.routeAhead() : null),
        // T-2735: Recall asks first; the journey moves only as the page leaves.
        recall: (href) => recallHome?.ask(href),
        confirmJump,
        // T-4824: preview the same viewing day the destination will use.
        jumpDate: date => seasonDate(readSeasonPreference(seasonForDate(date)).season, date),
        // T-3669: where you stand, for Jump to land on the same ground in the far year.
        jumpPose: () => {
          if (!api.ready || gateOpen) return null;
          const st = walker.state;
          return { e: st.e, n: st.n, bearing: walker.bearingDeg, pitch: st.pitch / DEG,
            altitude: st.flying ? st.altitude : null, season: api.season.current, hour: world.sunTime };
        },
        peopleDirectory: () => peopleDirectory.load(),
        onControls: (fn) => backends.onChange(fn),
        // T-2662: the Guide's questions, read the first time Guide opens, never at boot.
        guideFaq: () => (guideFaq ??= fetch(new URL('guide/faq.json', resolveBases().dataBase), { cache: 'no-cache' })
          .then((res) => { if (!res.ok) throw new Error(String(res.status)); return res.json(); })
          .catch((err) => { guideFaq = null; throw err; })),
        // T-2666: a destination's Jaunt catalog, for the teacher handout's suggested Jaunts;
        // read the first time Guide opens, never at boot. No catalog is no Jaunts.
        jauntCatalog: (year) => (jauntCatalogs[year] ??= fetch(new URL(`sidecars/${encodeURIComponent(year)}/jaunts/catalog.json`, resolveBases().dataBase), { cache: 'no-cache' })
          .then((res) => { if (res.status === 404) return []; if (!res.ok) throw new Error(String(res.status)); return res.json().then((doc) => localCatalog(doc?.jaunts ?? [], new URL(`sidecars/${encodeURIComponent(year)}/jaunts/`, resolveBases().dataBase))); })
          .catch((err) => { delete jauntCatalogs[year]; throw err; })),
        jauntDocument: async (year, id) => {
          if (!ROUTE_YEARS.includes(String(year)) || !/^[a-z0-9][a-z0-9_-]{0,95}$/i.test(id ?? ''))
            throw new Error('Unknown outing.');
          const res = await fetch(new URL(`sidecars/${year}/jaunts/${id}.json`, resolveBases().dataBase), { cache: 'no-cache' });
          if (!res.ok) throw new Error('The outing could not be read.');
          return localJaunt(readerCopy(await res.json(), await loadReaderText(resolveBases().dataBase, `jaunts_${year}`)),
            new URL(`sidecars/${year}/jaunts/`, resolveBases().dataBase));
        },
        // T-2667: Guide › About this destination opens one of its cards in the section
        // under the Guide's sheet (the old research hub, js/evidence.js).
        aboutCard: (id) => {
          if (!hud.panelOpen()) hud.setPanel(true);
          hud.selectTab('evidence');
          return api.evidenceHub?.showCard?.(id) ?? false;
        },
        // T-2638: what Inspect's front page reads. The compiled summaries (inspect/<scene>.json,
        // tools/compile_summaries.py), the pictures (the card's own file), a building's record,
        // and the card itself, on a tab, as the full record until the Inspect tabs (T-2639).
        inspectSummaries: () => Promise.all([ensureInspect(), ensureReaderText().catch(() => null)]).then(([doc]) => doc),
        canWatchGame, watchGame,
        pictures: () => ensurePictures(),
        // The Guide searches one scene at a time unless the visitor requests all years.
        // A foreign catalogue must never replace the active scene’s Inspect pictures.
        sourcePictures: async (scene) => {
          if (!ROUTE_YEARS.includes(scene)) return null;
          if (scene === String(YEAR)) {
            const local = await ensurePictures();
            if (local) return local;
            picturesPromise = null;
            return null;
          }
          const res = await fetch(new URL(`pictures/${scene}.json`, bases.dataBase), { cache: 'no-cache' });
          if (!res.ok) return null;
          const data = await res.json();
          return data.scene === scene ? data : null;
        },
        inspectPicture: (id, photo) => openBuilding(id, { photo, record: inspectRecord(id) }),
        // The hunt reads the same catalogue and canonical photo ownership as Go to.
        // Its optional visit validates the actual stand before starting ordinary travel.
        photoHunt: {
          load: async () => {
            if (!huntSet(YEAR)) return null;
            const doc = await ensurePictures();
            if (doc) destinations.addPhotos(doc);
            else picturesPromise = null; // The hunt's retry may read a restored connection.
            return { doc, destinations };
          },
          position: () => api.welcome?.state === 'world' ? { e: walker.state.e, n: walker.state.n } : null,
          visit: (id) => {
            const row = destinations.byId('photo', id);
            if (!huntSpotSafe(row, { inBounds: (e, n) => terrain.inBounds(e, n),
              isWater: (e, n) => terrain.isWater(e, n), blockedAt: (e, n) => router.blockedAt(e, n),
              barrierAt: (e, n) => houseBarriers?.near(e, n, BODY_R_M) })) return false;
            return goToTarget({ kind: 'photo', id });
          },
        },
        // T-3676: Watch a block grow — one block of the loaded 1904 town, one year at a
        // time, from its buildings' recorded years (block-grow.js); no other year is read.
        blockGrow: {
          available: String(YEAR) === '1904',
          blocks: async () => {
            if (String(YEAR) !== '1904') return [];
            const { offeredBlocks } = await import('./block-grow.js');
            return offeredBlocks(loaded.registry).map((b) => ({ id: b.id, title: b.title,
              dated: b.dated.length, undated: b.undated.length }));
          },
          open: (id) => openBlockGrow(id),
          get active() { return !!blockGrow.bar; },
        },
        // T-3816: the Great Fire in free roam (1871): from the barn, or where the visitor stands.
        fireRoam: {
          available: String(YEAR) === '1871',
          start: () => openFireRoam({ at: FIRE_ROAM_FROM, place: 'fire_oleary_barn' }),
          here: () => openFireRoam(),
          get active() { return !!fireRoam.bar; },
        },
        // T-2825: the record as the card says it — its notes without a ticket, a record id or
        // a file path, once the scene's reader overlay is in (inspectSummaries waits for it).
        objectFacts: id => handInspect?.id === id && !loaded.registry.has(id) ? popup.sections(handInspect.record)?.design : null,
        record: (id) => {
          const record = inspectRecord(id);
          return record ? { ...record, sidecar: popup.say(record.sidecar) } : null;
        },
        // T-2639: the card's content as Inspect's tabs show it, once the lazy data it reads
        // (liberties, pictures, a seated record's household notes) is in hand.
        cardSections: async (id, { tab = null } = {}) => {
          const record = inspectRecord(id);
          if (!record) return null;
          ensureHouseholdNotes(record);
          // People reads the record/households, not the Sources/Research liberties index.
          await Promise.all([tab === 'people' ? null : ensureLiberties(), ensurePictures(), householdNotes.get(record.id), ensureReaderText()].map((x) => Promise.resolve(x).catch(() => null)));
          return popup.sections(record);
        },
        // A person by directory id: in the drawer's People section where the scene has one
        // (1835), else their own card in Inspect on the house they lived or worked in
        // (T-3265), else the Navigator's People screen (1904, T-1740).
        openPerson: (id) => openPersonCard(id),
        onPersonSelected: rememberMomentPerson,
        findPerson: !draws('residents')
          ? (id) => findSceneDirectoryPerson(id) : null,
        // T-3404: someone placed in town (a driver on their round) can be followed.
        followPerson: (id) => followPerson(id),
        inTown: (id) => placedInTown(id),
        // T-3573: at home now: Find and Follow bring them out (the card says so).
        atHome: (id) => !!atHome(id),
        // T-3265: a person's card reads their household's own record (the scene's
        // data/residents_<scene>/, published by publish.sh) and the citations it cites,
        // each once, when a card first asks.
        householdRecord: (file) => householdRecord(file),
        residentCitations: () => ensureResidentCitations(),
        personFace: (id) => personFace(id),
        personStory: (id) => personStory(id),
        openPicture: (id, i) => openPictureViewer(popup.picturesDoc, id, i),
        holdInspect: (id) => { inspectHold = id ?? null; },
        // Kevin, 2026-11-30: a walked-into card swiped down or closed by its own key.
        dismissWalkUp: () => dismissWalkUpCard(),
        closeCard: () => popup.close(),
        openCard: (id, tab) => {
          const hit = pick(id);
          if (hit && tab) document.querySelector(`#popup [data-pop-tab="${tab}"]`)?.click();
          return hit;
        },
        // T-2640: Show me — only along a camera the building's own summary record names.
        showMe: (id, item) => showMeFor(id, item),
        fromSpot: (id, picture) => fromSpotFor(id, picture),
        // T-3672: a teacher's route — what this year can name, Go there for a stop, and a
        // route a teacher built in Guide opened here as a student will see it.
        routeCatalog: () => routeCatalogFor(),
        routeGo: (stop) => goRouteStop(stop),
        beginRoute: (route, assigned = null) => beginRoute({ route, assigned }),
        // T-3780: lead the class, classmates in town (class-together-view.js).
        together: api.together,
      },
    }),
  });
  api.navigator = navigatorUi;
  // T-3897: the simple Navigator has no Confidence view. Turning Expert mode off (or arriving
  // with it off and a coloured town remembered) puts the town back to Normal, and an app whose
  // icon the simple rail does not show (Confidence) closes to Home rather than stay open with
  // no way back to it.
  const simpleAgain = () => {
    if (api.researcher?.on) return;
    if (hud.confidenceOn || [...(hud.hiddenLevels ?? [])].length) applyPreset('normal', { hud, view: confidence, storage: safeStorage(), announce: false });
    if (navigatorUi?.app === 'confidence') navigatorUi.closeApp();
  };
  // Kevin, 2026-12-04: the TODAY address line shows in both modes; its key opens Google
  // Street View in Expert mode only. Off Expert the key is a label and the window closes,
  // quietly: a visitor's Settings › Show choice is kept and comes back with Expert mode.
  const todayKeyMode = () => {
    const expert = api.researcher?.on === true;
    const key = document.getElementById('street-today-key');
    if (key) key.disabled = !expert;
    api.todayView?.setShown(expert && hud.settings.todayView === true, { quiet: true });
  };
  // T-4118 (Kevin, 2026-12-09: "put flying behind expert mode"): turning Expert mode off while
  // flying by hand lands you where you are, and Go to's Fly over stands down to Teleport (the
  // stored choice comes back with Expert). A ride that flies for you (a Jaunt's glide, a flight
  // where no street goes) is left to land itself.
  const groundAgain = () => {
    travel.setMode(hud.travelModeNow);
    hud.paintMove?.();
    if (api.researcher?.on || !hud.flying || travel.state.phase !== 'idle') return;
    hud.setFly(false, { announce: false });
  };
  simpleAgain();
  todayKeyMode();
  api.researcher?.onChange?.(simpleAgain);
  api.researcher?.onChange?.(todayKeyMode);
  api.researcher?.onChange?.(groundAgain);
  paintChipDay(timeState.transient?.date); // T-3437: the Navigator's date is the Season's too
  // T-3022: Inspect opened on a building by hand is let go once the device leaves it.
  navigatorUi?.onChange?.(({ app, level }) => { if (handInspect && !handInspect.opening && (app !== 'inspect' || level === 0)) handInspect = null; });
  api.openBuilding = openBuilding;
  /** T-3022: put away what the visitor has open on a building: the card, or Inspect. */
  navigatorUi?.onChange?.(({ app, level }) => {
    if (app !== 'settings' || !level) controller.cancel();
  });
  api.closeBuilding = () => { popup.close(); if (handInspect) releaseInspect(); };
  /** T-3022: the building on screen for the visitor — the card's, or Inspect's while it is open
   *  (from the moment it is asked for: a first open loads Inspect before it draws). */
  Object.defineProperty(api, 'inspecting', { enumerable: true, configurable: true,
    get: () => popup.openId ?? handInspect?.id ?? (!letting && navigatorUi?.app === 'inspect' && navigatorUi.level > 0
      ? (document.getElementById('nav-app-inspect')?.dataset.structure || null) : null) });
  // T-2620: the drawer's sections now live in the Navigator's apps; hud.setPanel and
  // hud.selectTab open and close them there.
  // Go to is not a drawer section any more but the Jaunts app's own segment (T-2630): G and
  // hud.selectTab('goto') open it. Its search takes focus for a keyboard, not on a phone,
  // where focusing raises the on-screen keyboard over the list the tap was for.
  installDrawerHost({ hud, navigator: navigatorUi, openGoTo: async () => {
    await api.openJaunts?.('goto');
    if (coarse && document.activeElement?.id === 'welcome-search') document.activeElement.blur();
  } });
  // (T-2655's year chip opens Jump through T-2626's #year-badge binding above.)
  // T-3629 (A8): inside the Navigator the section's own × stands down (drawer.css), so the
  // Navigator's × does what it did: it puts the open section away as well as the device.
  document.getElementById('nav-close')?.addEventListener('click', () => {
    if (hud.panelOpen() && document.getElementById('panel')?.closest('.nav-screen')) hud.setPanel(false);
  });
  // T-2662: a locked term's first appearance explains itself on tap — the Navigator's
  // Confidence view, and the Evidence hub's Liberties (the arrival's intro marks its own).
  markTerms(document.getElementById('nav-home'));
  markTerms(document.querySelector('.ev-topic[data-topic="liberties"] .ev-topic-title'));
  // T-2630 (§04 E, §07): the Navigator Home's choices open Jaunts, Go to or Roam, as the
  // Welcome card's do on the arrival. T-4118: each is its own app now (jaunts-view.js); the
  // name is still called a segment, so every older caller lands where it did.
  api.openJaunts = async (segment = 'jaunts') => {
    const id = ['jaunts', 'goto', 'roam'].includes(segment) ? segment : 'jaunts';
    const ok = await navigatorUi?.select(id);
    if (ok) await api.jauntsApp?.segment(id, { by: 'hand' });
    return !!ok;
  };
  // Home's choices are drawn by home.js (T-4118: the arrival's own, for the year), so one
  // listener on Home answers each, whenever it was made.
  document.getElementById('nav-home')?.addEventListener('click', (event) => {
    const choice = event.target?.closest?.('.nav-choices [data-segment]');
    if (choice) void api.openJaunts(choice.dataset.segment);
  });
  // T-2621: Back closes the Navigator before it leaves the page (nav-link.js), and a deep
  // link (?nav=app[:id]&tab=) opens its app once the landing is over. A link to an app the
  // rail does not have, or to a building this scene does not hold, is dropped quietly.
  api.navHistory = createNavHistory({ nav: navigatorUi });
  // Photo capture queues one copy of a normal frame. It never keeps a second renderer,
  // drawing buffer or render target alive, and a second request shares the pending work.
  let pendingPhoto = null, photoPromise = null;
  function readMoment() {
    if (!api.ready || gateOpen) return null;
    const st = walker.state;
    const structure = popup.openId ?? (navigatorUi?.app === 'inspect' ? inspectHold : null)
      ?? targetTag?.current?.id ?? null;
    const record = loaded.registry.get(structure)?.sidecar;
    const personCards = [...document.querySelectorAll('.insp-person-card[data-person-id]')];
    const visibleCard = personCards.find(card => card.checkVisibility?.() ?? card.offsetParent !== null);
    // Keep an explicit selection when Home covers its card, but never read an arbitrary
    // hidden card from another screen. Its caption must belong to the same person id.
    const directoryPerson = api.people?.state?.open ?? null;
    const person = momentSelectedPerson?.id ?? visibleCard?.dataset.personId ?? directoryPerson;
    const personCard = personCards.find(card => card.dataset.personId === person);
    const place = eraWhere.at(st.e, st.n, walker.bearingDeg)?.place
      ?? loaded.scene.title ?? 'Chicago';
    // The fire's sky updates less often than its clock. Capture the exact minute the visitor sees.
    const chapter = api.postFire?.active ? 'after' : api.fire?.active ? 'fire' : null;
    const at = chapter ? api.fire.time() : null;
    const yearLabel = isDistrict1893(YEAR) ? t(`moment.${districtName1893(YEAR)}`) : YEAR;
    const pose = normalMoment({ year: YEAR, e: st.e, n: st.n, bearing: walker.bearingDeg,
      pitch: st.pitch / DEG, altitude: st.flying ? st.altitude : null,
      season: api.season.current, hour: at?.slice(11, 16) ?? world.sunTime, date: at?.slice(0, 10) ?? world.sunDate,
      chapter, day: fairScene ? fairDay() : null, person, structure: record ? structure : null });
    if (!pose) return null;
    const sources = (record?.citations ?? []).filter(c => c.source_id && c.citation)
      .map(c => ({ id: c.source_id, title: c.citation, url: c.url || c.archived_url || '' }));
    return { ...pose, pose, yearLabel, place, title: `${place}, ${yearLabel}`, sources,
      personName: person ? (momentSelectedPerson?.name ?? (person === directoryPerson
        ? document.querySelector('.people-card-name')?.textContent?.trim() : null)
        ?? personCard?.querySelector('h3, h4')?.textContent?.trim() ?? null) : null,
      sourceSubject: record?.name ?? place, url: momentLink(pose) };
  }
  api.moment = {
    read: readMoment,
    link: () => readMoment()?.url ?? null,
    capture() {
      if (photoPromise) return photoPromise;
      if (!readMoment() || renderer.xr.isPresenting) return Promise.reject(new Error('The town view is not ready.'));
      const request = {};
      photoPromise = new Promise((resolve, reject) => {
        request.resolve = resolve; request.reject = reject;
        request.timer = setTimeout(() => {
          if (pendingPhoto === request) { pendingPhoto = null; reject(new Error('No photo frame arrived.')); }
        }, 10000);
        pendingPhoto = request;
      }).finally(() => { photoPromise = null; });
      return photoPromise;
    },
  };
  // T-3743: the Report a bug key's picture, one small JPEG of the next frame drawn, read
  // inside that frame (bug-report.js § frameJpeg); nothing is kept between presses.
  let pendingBugShot = null;
  const bugShot = () => new Promise((resolve) => {
    if (!api.ready || contextPaused || renderer.xr.isPresenting) { resolve(''); return; }
    const request = { resolve };
    request.timer = setTimeout(() => { if (pendingBugShot === request) { pendingBugShot = null; resolve(''); } }, 4000);
    pendingBugShot = request;
  });
  // What a report says about the scene, read only when one is filed.
  bugs.setExtra(() => {
    let spot = null;
    try { spot = readMoment(); } catch { spot = null; }
    const st = walker.state;
    const { render, memory } = renderer.info;
    const sig = device?.signals ?? {};
    return {
      gpu: [sig.vendor, sig.renderer].filter(Boolean).join(' · '),
      place: spot?.place ?? '', link: spot?.url ?? '',
      position: { e: Math.round(st.e * 10) / 10, n: Math.round(st.n * 10) / 10, bearing: Math.round(walker.bearingDeg),
        pitch: Math.round(st.pitch / DEG), flying: !!st.flying, altitude: Math.round(st.altitude ?? 0) },
      profile: { cls: device?.cls ?? null, why: device?.why ?? null, webgl2: sig.webgl2 ?? null, maxTexture: sig.maxTexture ?? null,
        formats: sig.formats ?? null, lowMemory: !!device?.choice?.lowMemory },
      scene: { detail: detailLevel, sharpness: drawingQuality, ratio: +renderer.getPixelRatio().toFixed(2),
        draws: driverDraws.draws, tris: render.triangles, geometries: memory.geometries, textures: memory.textures,
        heapMB: performance.memory ? Math.round(performance.memory.usedJSHeapSize / 1048576) : null, sinceReadyS: bootController.readyAt != null ? Math.round((performance.now() - bootController.readyAt) / 1000) : null },
      open: { card: popup.openId ?? null, app: navigatorUi?.app ?? null, level: navigatorUi?.level ?? null,
        jaunt: api.jaunts?.state?.id ?? api.jaunts?.state?.jaunt?.id ?? null },
      crashGuard: { notice: crashGuard.state.notice ?? null, stepdown: crashGuard.state.stepdown ?? null },
      settings: hud.settings,
    };
  });
  api.bugKey = mountBugKey({ doc: document, reports: bugs, capture: bugShot, steps: () => blackbox.box,
    shown: hud.settings.bugKey !== false });
  // T-3939: the keys round the map, in the visitor's order (Settings › Display › Map ring). The ring
  // makes Sound, Music and the Navigator shortcuts; the keys other modules made keep their jobs.
  api.ring = mountRing({ doc: document, cameraAvailable, stored: hud.settings.ring, bugKey: hud.settings.bugKey,
    act: (id, app) => {
      if (id === 'camera') cycleCamera?.();
      else if (id === 'sound') flipSoundKey(MUTE_KEYS.all);
      else if (id === 'music') flipSoundKey(MUTE_KEYS.music);
      // T-4118: Expert mode on or off, the same switch as Settings › Expert.
      else if (id === 'expert' && api.researcher) hud.say(t(api.researcher.toggle() ? 'ring.key.expert.on' : 'ring.key.expert.off'));
      else if (app && navigatorUi?.has?.(app)) {
        if (navigatorUi.app === app && navigatorUi.level > 0) navigatorUi.close();
        else void navigatorUi.select(app, { focus: true });
      }
    } });
  paintSoundToggle();
  const paintExpertKey = () => api.ring?.paint({ expert: api.researcher?.on === true });
  paintExpertKey();
  api.researcher?.onChange?.(paintExpertKey);
  // Use the usual arrival gate. Scene coverage and collision checks reject stale views;
  // a shared link cannot load another world or manufacture an out-of-bounds stand.
  if (sharedMoment) {
    const restoreMoment = async () => {
      // The router classifies water with bridge and wharf decks taken into account.
      const ground = { inBounds: (e, n) => terrain.inBounds(e, n),
        blockedAt: (e, n) => router.blockedAt(e, n) || houseBarriers?.near(e, n, BODY_R_M) };
      const jumped = sharedMoment.via === 'jump';
      const yearLabel = id => isDistrict1893(id) ? t(`moment.${districtName1893(id)}`) : id;
      let moved = 0;
      if (!momentFits(sharedMoment, { year: YEAR, ...ground })) {
        // T-3669: a Jump keeps your ground where this year has it: a house or the river
        // where you stood moves you to the nearest open ground; land this year's town does
        // not cover leaves this year's own arrival (its Welcome) in place, and says so.
        // A shared link never moves.
        const open = jumped && sharedMoment.year === String(YEAR) && sharedMoment.altitude === null
          ? nearestOpen(sharedMoment.e, sharedMoment.n, ground) : null;
        if (!open) {
          if (jumped) {
            api.jumpLanding = { kept: false, outside: true, from: sharedMoment.from ?? null };
            hud.say(t('moment.jumpOutside', { from: yearLabel(sharedMoment.from) ?? t('moment.thatYear'), year: yearLabel(YEAR) }));
          } else {
            if (api.welcome?.state === 'welcome') api.welcome.enter('spawn');
            hud.say(t('moment.invalid'));
          }
          return;
        }
        sharedMoment.e = open.e; sharedMoment.n = open.n; moved = open.moved;
      }
      if (api.welcome?.state === 'welcome') api.welcome.enter('spawn');
      travel.stop('shared-moment'); follow.stop('input');
      // T-3854: stand at the spot first; the season's regrown trees come in around the visitor.
      // The stand used to wait on them, and a link with season= sat at the start spot for minutes.
      const { seasoned, chapterMissing } = await landMoment(sharedMoment, {
        stand: () => {
          hud.setFly(sharedMoment.altitude !== null, { announce: false });
          walker.teleport({ local_e: sharedMoment.e, local_n: sharedMoment.n,
            yaw_deg: sharedMoment.bearing, pitch_deg: sharedMoment.pitch, altitude_m: sharedMoment.altitude });
          target?.invalidate();
        },
        season: (s, opts) => api.season.set(s, opts),
        hour: (h, opts) => api.timeOfDay.set(h, opts),
        chapter: async (kind, at) => {
          try {
            return kind === 'after' ? await openAfterFire({ at, place: null }) : await openFireRoam({ at, rate: 0 });
          } catch { return false; }
        },
      });
      api.momentSeasoned = seasoned;
      let missingPerson = false;
      if (sharedMoment.person) {
        const directory = await peopleDirectory.load().catch(() => null);
        if (directory?.people?.some(person => person.id === sharedMoment.person)) await openPersonCard(sharedMoment.person);
        else missingPerson = true;
      } else if (sharedMoment.structure && loaded.registry.has(sharedMoment.structure)) openBuilding(sharedMoment.structure);
      api.momentRestored = sharedMoment;
      if (jumped) {
        api.jumpLanding = { kept: true, outside: false, moved, e: sharedMoment.e, n: sharedMoment.n, from: sharedMoment.from ?? null };
        hud.say(t(moved ? 'moment.jumpNear' : 'moment.jumpSame', { year: yearLabel(YEAR), m: moved }));
      }
      else hud.say(t(chapterMissing ? 'moment.chapterMissing' : missingPerson ? 'moment.personMissing' : 'moment.arrived'));
    };
    const open = () => { void restoreMoment().catch(() => hud.say(t('moment.invalid'))); };
    if (journey.state === 'landed' || journey.state === 'exploring') open();
    else { const off = journey.on(({ to }) => { if (to === 'landed') { off(); setTimeout(open, 0); } }); }
  }

  // ---- T-3672: a teacher's route ------------------------------------------------------
  // The route travels whole in its link (`?route=`, teacher-route.js) or a file a teacher
  // opens in Guide. What it names is read against this year's own Go to rows, people
  // directory and jaunt catalog; a stop this town does not hold is left out and counted, a
  // route for another year offers that year's link, and a link that cannot be read leaves the
  // visitor in the town with a line that says so. Nothing is sent anywhere.
  let routeCatalogMemo = null;
  const routeJaunts = () => (jauntCatalogs[YEAR] ??= fetch(new URL(`sidecars/${encodeURIComponent(YEAR)}/jaunts/catalog.json`, resolveBases().dataBase), { cache: 'no-cache' })
    .then((res) => { if (res.status === 404) return []; if (!res.ok) throw new Error(String(res.status)); return res.json().then((doc) => doc?.jaunts ?? []); })
    .catch((err) => { delete jauntCatalogs[YEAR]; throw err; }));
  function routeCatalogFor() {
    return routeCatalogMemo ??= Promise.all([peopleDirectory.load().catch(() => null), routeJaunts().catch(() => [])])
      .then(([dir, jaunts]) => routeCatalog({ year: YEAR, targets: destinations.targets,
        people: dir?.people ?? dir?.persons ?? [], jaunts, has: (id) => loaded.registry.has(id) }))
      .catch((err) => { routeCatalogMemo = null; throw err; });
  }
  /** Go there: a building or viewpoint as Go to goes; a person found where they are in town,
   *  else at the house they live or work in, else their card. */
  function goRouteStop(stop) {
    if (stop?.kind === 'place') return goToTarget({ kind: 'structure', id: stop.id });
    if (stop?.kind === 'spot') return goToTarget({ kind: 'anchor', id: stop.id });
    if (stop?.kind !== 'person') return false;
    const home = stop.home && loaded.registry.has(stop.home) ? stop.home : null;
    if (placedInTown(stop.id)) {
      const found = goToTarget({ kind: 'person', id: stop.id, label: stop.label, home });
      if (found) return found;
    }
    if (home) { hud.say(t('route.atHouse', { name: stop.label })); return goToTarget({ kind: 'structure', id: home }); }
    void openPersonCard(stop.id);
    return true;
  }
  async function beginRoute(parsed) {
    const here = parsed?.route?.year === String(YEAR);
    let catalog = null;
    if (here) {
      try { catalog = await routeCatalogFor(); } catch { hud.say(t('route.unread')); return false; }
    }
    const { session, message } = routeSession(parsed, { year: YEAR, catalog, href: location.href });
    activeRoute.set(session);
    if (session) await api.openJaunts?.('jaunts');
    if (message) hud.say(t(message.key, message.params));
    return !!session;
  }
  api.teacherRoute = { store: activeRoute, begin: (route) => beginRoute({ route }) };
  if (sharedRoute) {
    const open = () => {
      // Into the town first, as a moment link does: an unreadable route still lands there.
      if (api.welcome?.state === 'welcome') api.welcome.enter('spawn');
      void beginRoute(sharedRoute).catch(() => hud.say(t('route.invalid')));
      api.routeOpened = sharedRoute;
    };
    if (journey.state === 'landed' || journey.state === 'exploring') open();
    else { const off = journey.on(({ to }) => { if (to === 'landed') { off(); setTimeout(open, 0); } }); }
  }

  if (!sharedMoment && !sharedRoute && navLink && navigatorUi?.has(navLink.app)) {
    const link = navLink.app === 'inspect' && navLink.id && !inspectRecord(navLink.id)
      ? null : navLink;
    const open = () => {
      if (!link) return;
      // Jaunts opens on the arrival device itself; every other app is in the town, so the
      // visitor is set down at the spawn (as Free roam does) and the device opens on it.
      if (link.app !== 'jaunts' && api.welcome?.state === 'welcome') api.welcome.enter('spawn');
      void navigatorUi.openLink(link);
      api.navLinkOpened = link;
    };
    if (journey.state === 'landed' || journey.state === 'exploring') open();
    else {
      const off = journey.on(({ to }) => { if (to === 'landed') { off(); setTimeout(open, 0); } });
    }
  }

  // ---- T-2663: Tour mode, the Field Check ------------------------------------------
  // Ten steps (js/tour.js, T-3642), each completing on its real action, read here every quarter
  // second while it runs; replayed from the section Guide opens (#tour-start); a reload
  // mid-tour resumes at the same step once the visitor is back in the town.
  let tourTimer = null, tourApp = null, tourGoto = false;
  // T-2954: each Navigator app opened, counted as it opens (Move and Settings are steps).
  let navOpenWas = null;
  navigatorUi?.onChange?.(({ app, level }) => {
    const now = level > 0 ? app : null;
    if (now && now !== navOpenWas) tourCounts.apps[now] = (tourCounts.apps[now] ?? 0) + 1;
    navOpenWas = now;
  });
  // Teen playtest, 2026-12-05 (js/tour.js): Select a building turns the visitor to the nearest
  // named building, ahead of them by preference (in 1904 the Glessner House), and names it; Meet
  // someone turns them towards the nearest person out in town and says how far. A person's card
  // opening, or a talk with someone ending, is what meets them (`meets`), never a press of the
  // Interact key with nobody in reach.
  const TOUR_AIM = { buildingM: 90, personM: 160, turnToM: 70 };
  let tourAim = null, tourCardWas = false;
  const tourMet = () => { tourCounts.meets = (tourCounts.meets ?? 0) + 1; };
  api.tourMet = tourMet; // the smoke's stand-in for a person met, where no one may be out
  interactions.on((thing, event) => { if (event === 'done' && thing?.kind === 'person') tourMet(); });
  const tourBearing = (e, n) => (Math.atan2(e - walker.state.e, n - walker.state.n) * 180 / Math.PI + 360) % 360;
  function tourTurnTo(e, n) {
    if (walker.state.flying || !Number.isFinite(e) || !Number.isFinite(n)) return;
    const seconds = tourTurnSeconds(walker.bearingDeg, tourBearing(e, n), reducedMotion());
    if (seconds === null) return;
    // Share Nearby's eased pivot. A look from the visitor takes over immediately.
    const step = tour.step;
    walker.faceToward({ x: e, z: -n }, {
      seconds, active: () => tour.step === step && !walker.state.flying && !reducedMotion(),
    });
  }
  function tourNearestBuilding() {
    const at = walker.state, ahead = walker.bearingDeg;
    if (String(loaded.scene?.id ?? YEAR).startsWith('1904')) {
      const g = destinations.byId('structure', 'glessner_house');
      if (g && Number.isFinite(g.e) && Math.hypot(g.e - at.e, g.n - at.n) < 400) return g;
    }
    for (const withReconstructed of [false, true]) {
      let best = null, bestScore = Infinity;
      for (const t of destinations.targets) {
        if (t.kind !== 'structure' || !Number.isFinite(t.e) || !Number.isFinite(t.n) || !loaded.registry.has(t.id)) continue;
        if ((!withReconstructed && t.presence === 'reconstructed') || !theName(t.label)) continue;
        const d = Math.hypot(t.e - at.e, t.n - at.n);
        if (d > TOUR_AIM.buildingM || d < 3) continue;
        const off = Math.abs(((tourBearing(t.e, t.n) - ahead + 540) % 360) - 180);
        // Nearer, and more nearly ahead, wins; but a wall a few steps off fills the screen and
        // shows nothing of the building, so one whose footprint comes within 8 m counts double.
        const fp = loaded.registry.get(t.id)?.sidecar?.footprint?.polygon;
        const reach = Array.isArray(fp) && fp.length > 2
          ? Math.hypot(...[0, 1].map(k => Math.max(...fp.map(q => +q[k] || 0)) - Math.min(...fp.map(q => +q[k] || 0)))) / 2 : 0;
        const score = d * (1 + off / 90) * (d - reach < 8 ? 2 : 1);
        if (score < bestScore) { best = t; bestScore = score; }
      }
      if (best) return best;
    }
    return null;
  }
  function tourNearestPerson() {
    const at = walker.state;
    let best = null, bestD = TOUR_AIM.personM;
    for (const a of api.humans?.actors ?? []) {
      if (!a || a.disposed || a.indoors || !a.root?.parent || a.root.visible === false || !a.person?.name) continue;
      const pos = a.position;
      if (!Number.isFinite(pos?.e) || !Number.isFinite(pos?.n)) continue;
      const d = Math.hypot(pos.e - at.e, pos.n - at.n);
      if (d < bestD) { best = { name: a.person.name, e: pos.e, n: pos.n, d }; bestD = d; }
    }
    return best;
  }
  /** "About 40 ft" in round tens of feet (or fives of metres), so the bubble does not tick. */
  function tourAway(m) {
    const units = hud.settings.units;
    if (formatDistance(1, units).endsWith(' m')) return formatDistance(Math.max(5, Math.round(m / 5) * 5), units);
    const ft = Math.max(10, Math.round((m * 3.28084) / 10) * 10);
    return formatDistance(ft / 3.28084, units);
  }
  const tourOverlay = createTourOverlay({ onNext: () => tour.press(), onSkip: () => tour.skip() });
  const tour = createTour({
    act: (aim) => {
      tourAim = null;
      if (aim === 'building') {
        const b = tourNearestBuilding();
        if (b) { tourAim = { id: b.id, name: b.label }; tourTurnTo(b.e, b.n); }
      } else if (aim === 'person') {
        const near = tourNearestPerson();
        if (near && near.d <= TOUR_AIM.turnToM) tourTurnTo(near.e, near.n);
      }
    },
    probe: (step) => {
      // Teen playtest, 2026-12-05: a person's card coming up is a person met.
      const personCard = personCardOpen();
      if (personCard && !tourCardWas) tourMet();
      tourCardWas = personCard;
      const near = step?.aim === 'person' ? tourNearestPerson() : null;
      // Inspect opening on a structure counts as opening its record, as the card does.
      const app = navigatorUi?.app ?? null;
      if (app === 'inspect' && tourApp !== 'inspect') tourCounts.opens++;
      tourApp = app;
      const level = navigatorUi?.level ?? 0;
      // T-3897: Go to opened (Home's choice, or T-4118 its own rail key) is the Go to step.
      const onGoto = app === 'goto' && level > 0;
      if (onGoto && !tourGoto) tourCounts.gotos++;
      tourGoto = onGoto;
      return { yawDeg: walker.bearingDeg, e: walker.state.e, n: walker.state.n, opens: tourCounts.opens,
        acts: tourCounts.acts, gotos: tourCounts.gotos, apps: { ...tourCounts.apps }, touch: backends.name === 'touch', level, app,
        selected: !!popup.openId || (app === 'inspect' && level > 0), card: !!popup.openId,
        scene: loaded.scene?.id ?? YEAR, front: navigatorUi?.snapshot?.()?.front?.name ?? null,
        bugKey: !!api.bugKey && !api.bugKey.key.hidden,
        aim: step?.aim === 'building' ? tourAim : null, person: near ? { name: near.name, away: tourAway(near.d) } : null,
        meets: tourCounts.meets ?? 0, personCard };
    },
    render: (v) => {
      // T-3743: on a phone an open Navigator hides the compass row and its bug key, so the
      // Report a bug step docks it, and the key is there to ring.
      if (v?.target === '#bug-key' && backends.name === 'touch' && (navigatorUi?.level ?? 0) > 0) navigatorUi.dock();
      // Teen playtest, 2026-12-05: one hint at a time; the bubble has the screen.
      if (v) { roamTip.hide(); if (hints.current !== 'license') hints.hide(); }
      tourOverlay.paint(v);
      if (v && !tourTimer) tourTimer = setInterval(() => { tour.tick(); tourOverlay.place(); }, 250);
      if (!v && tourTimer) { clearInterval(tourTimer); tourTimer = null; }
    },
    onFinish: () => awardLicense(),
  });
  api.tour = tour;
  // T-2665: Finish (never Skip) awards the Navigator License, and the hint line says where it
  // is kept, once: a replay that finishes again keeps the one license and says nothing.
  let licenseTimer = null;
  function awardLicense() {
    if (!license.award()) return false;
    const el = document.getElementById('nav-hint');
    if (!el) return true;
    hints.hide();
    el.textContent = license.awardedText(); el.dataset.hint = 'license'; el.hidden = false;
    clearTimeout(licenseTimer);
    licenseTimer = setTimeout(() => { if (el.dataset.hint === 'license') el.hidden = true; }, HINT_MS);
    return true;
  }
  document.getElementById('tour-start')?.addEventListener('click', () => { hud.setPanel(false); tour.start(); });

  // T-4508. No query or stored setting can opt a visitor in. Check the
  // actual loaded scene as well as the requested one before installing UI.
  let camera1835 = null;
  function cameraPaused() {
    return gateOpen || tour.running || xrMode.presenting || windowMode.on || document.hidden
      || !!popup.openId || hud.panelOpen() || navigation.fullOpen || nearbyMenu.active
      || inspectingByHand() || api.timeNav?.isOpen || !!pendingPhoto;
  }
  if (cameraAvailable) {
    const label = document.createElement('label');
    label.className = 'field row';
    const control = document.createElement('input');
    control.type = 'checkbox';
    control.id = 's-camera-1835';
    control.autocomplete = 'off';
    const caption = document.createElement('span');
    caption.textContent = 'Camera modes';
    label.append(caption, control);
    document.getElementById('s-look-speed')?.closest('label')?.after(label);
    let extraPresses = 0;
    const onMode = camera => api.ring?.paint({ camera });
    function disableCamera() {
      extraPresses = 0;
      onMode('first');
      control.checked = false;
      camera1835?.dispose();
      camera1835 = null;
    }
    async function enableCamera(initialMode) {
      control.checked = true;
      control.disabled = true;
      try {
        const [{ createCamera1835 }, { createRoomArm }] = await Promise.all([import('./camera1835.js'), import('./camera1835-rooms.js')]);
        if (!control.checked || xrMode.presenting || windowMode.on) { disableCamera(); return; }
        camera1835 = createCamera1835({
          initialMode, onMode,
          walker, camera, scene: scene3d, year: String(CIVIL_YEAR), person: () => api.person, humans: () => api.humans,
          pick: () => hitUnderAim(null, { names: false, pad: false }),
          selected: () => interactKey.selected, onDisable: disableCamera, motionReduced: reducedMotion,
          // Indoors the body takes the room's light, and the arm keeps to the rooms (camera1835-rooms.js).
          roomFigures: () => api.interiorEntry?.figures ?? null,
          obstacles: { terrain, footprints, decks, occluders: standOccluders,
            around: (e, n) => api.contextCity?.footprintsNear?.(e, n),
            rooms: createRoomArm(() => api.interiorEntry?.entries?.values(), (id) => api.interiorEntry?.people?.held.get(id)?.figs.values()),
            bodies: (e, n, r, y0, y1) => api.humans?.bodiesNear?.(e, n, r, y0, y1) },
        });
        for (let i = 0; i < extraPresses; i++) camera1835.cycle();
        extraPresses = 0;
      } catch (error) {
        disableCamera();
        hud.say('Could not start the camera.');
        console.warn('Walk camera', error);
      } finally { control.disabled = false; }
    }
    control.addEventListener('change', () => control.checked ? enableCamera() : disableCamera());
    // T-4539. The ordinary walk is already first person. Start one step
    // beyond that view, even when Settings remembers a different preference.
    cycleCamera = () => {
      if (cameraPaused() || walker.state.flying || intent.flying) return;
      if (camera1835) camera1835.cycle();
      else if (control.disabled) extraPresses++;
      else void enableCamera('shoulder');
    };
    window.addEventListener('keydown', e => {
      // Once loaded, the controls own J along with the other camera keys.
      if (camera1835 || e.code !== 'KeyJ' || e.defaultPrevented || e.repeat || e.isComposing ||
          e.metaKey || e.ctrlKey || e.altKey || ownsKeyboard(e.target)) return;
      cycleCamera();
    });
    window.addEventListener('pagehide', disableCamera);
  }

  // ---- resize ----------------------------------------------------------- //

  function resize() {
    const { width: w, height: h } = viewportSize();
    // Pinch/pan emits visual-viewport events without changing the layout. Keep
    // the existing drawing buffer instead of clearing/reallocating it each time.
    if (renderer.domElement.style.width !== `${w}px` || renderer.domElement.style.height !== `${h}px`) {
      renderer.setSize(w, h, true);
    }
    camera.aspect = w / h;
    // Hor+ : hold the horizontal field of view and let the vertical follow, so a
    // portrait phone does not end up looking down a drinking straw.
    const hFov = H_FOV_DEG * DEG;
    const vFov = 2 * Math.atan(Math.tan(hFov / 2) / camera.aspect);
    camera.fov = THREE.MathUtils.clamp(vFov * 180 / Math.PI, 55, 94);
    camera.updateProjectionMatrix();
    document.documentElement.style.setProperty('--vh', `${h}px`);
    gate?.classList.toggle('welcome-compact', h <= 500);
  }
  window.addEventListener('resize', resize);
  window.addEventListener('orientationchange', resize);
  window.visualViewport?.addEventListener('resize', resize);
  resize();

  // ---- loop ------------------------------------------------------------- //

  let resolveFirstFrame, rejectFirstFrame;
  const firstFrame = new Promise((resolve, reject) => { resolveFirstFrame = resolve; rejectFirstFrame = reject; });
  const passage = createPlantPassage();
  const clock = new THREE.Clock();
  let frames = 0;
  let fpsMark = performance.now();
  let fps = 0;
  /** Set by capture(); read back at the end of the frame it asked for. */
  let pendingCapture = null;
  /**
   * Harness only, default off: keep drawing, advance nothing. The gate compares
   * two captures of the same scene to decide whether the confidence view left
   * anything behind, and the wind blows between them — which is a comparison of
   * the weather, not of the tint. Holding the clock takes that variable out
   * instead of widening the tolerance around it.
   */
  let animationHold = false;
  // T-4178, HARNESS ONLY (setHeldStreets): a held frame still fills the street with the people
  // and the streamed teams a visitor standing there would see, each settled where the held
  // clock has it, so a critic's frozen frame is not an empty street. Nothing moves.
  let heldStreets = false;

  /**
   * Hold the near plane at a twenty-fifth of the eye's height above the ground,
   * quantised, between `NEAR.min` and `NEAR.max`. See the NEAR block at the top
   * of this file for why the depth buffer needs it and why the water material
   * must not be biased instead. Returns the value in force, for the harness.
   */
  function setNearFor(altitude) {
    const wanted = THREE.MathUtils.clamp(
      Math.round(((altitude || 0) / NEAR.divisor) / NEAR.step) * NEAR.step,
      NEAR.min, NEAR.max);
    if (Math.abs(camera.near - wanted) > 1e-6) {
      camera.near = wanted;
      camera.updateProjectionMatrix();
    }
    return camera.near;
  }

  /**
   * T-2106. The milliseconds of a frame the flora's near rebuild may spend: the
   * animation loop spreads a pass over the frames its margin allows rather than
   * paying for it all in the frame that needs it, which on a phone was a 44 ms
   * hitch on every small turn. `step()` keeps the whole pass in one frame,
   * because every test that drives it reads the buffers straight after;
   * `setFloraSpread(true)` lets a measurement drive the loop's own behaviour.
   */
  const FLORA_SLICE_MS = 4;
  let stepFloraSpread = false;

  // T-3553: whether something carried the visitor this frame (a crossing's boat, a team's seat,
  // the helm, a saddle): the frame governor then keeps every frame's shadow fresh, because the
  // horses, the teamster and the wagon beside the eye move with it (frame-governor.js).
  let visitorCarried = false;
  // T-4956: what is underfoot, for the sound of the visitor's steps (underfoot.js, footsteps.js).
  void Promise.all([import('./underfoot.js'), import('./rain-wet.js')]).then(([{ createUnderfoot, createFooting, createCarSources }, { WET_UNIFORMS }]) => {
    const underfoot = createUnderfoot({ year: YEAR, deckAt: walker.deckAt, context: () => api.contextCity, grid: streetGrid.grid, surfaces: streetGrid.surfaces,
      worn: swardBlocked, zoneAt: (e, n) => api.flora?.zoneAt?.(e, n), room: () => api.interiorEntry?.room, place: () => api.soundWalls?.state?.place,
      snow: () => seasonUniforms.uChiSnow.value, wet: () => WET_UNIFORMS.chiWetP.value.x });
    api.footing = createFooting({ underfoot, walker, riding: () => travel.state.phase !== 'idle' && ['wagon', 'horse'].includes(travel.state.mode) });
    if (YEAR === '1871') api.carSources = createCarSources({ rail: () => api.horseRailway, eye: () => api.camera?.position });
  }).catch((error) => { problems.push(`footing: ${error.message}`); });
  let pendingPreset = null;
  function tick(floraBudget = FLORA_SLICE_MS, force = false) {
    // Keep visual simulation stable, but do not make a visitor crawl in direct
    // proportion to a slow renderer. At 2 fps the former 0.05 s clamp advanced
    // walking by only 0.10 s per real second. Movement now consumes up to a
    // quarter-second of real frame time in <= 0.05 s collision/terrain steps.
    // The clock is read either way, so releasing a hold does not deliver the
    // whole held interval as one enormous frame.
    const rawElapsed = clock.getDelta();
    const elapsed = Math.min(rawElapsed, 0.25);
    const frameDt = animationHold || gateOpen ? 0 : elapsed;
    const dt = Math.min(frameDt, 0.05);
    const visualHeld = animationHold || gateOpen || document.hidden;
    const visualDt = visualHeld || visualClockReset || !Number.isFinite(rawElapsed) || rawElapsed < 0
      ? 0 : rawElapsed;
    visualClockReset = visualHeld;
    // T-4323: a fresh list of the ground under the people; every layer that draws a person adds theirs.
    // A held frame (nothing moves) keeps the last list: crowd.js writes nothing when no time passed.
    if (frameDt > 0) api.figureContact?.begin(); else api.figureContact?.hold();

    // T-3749: the controller is read first, in the town and on the arrival screen alike (there it
    // drives the menu), so the live backend's turn sees what it wrote.
    if (!gateOpen) { gamepad.poll(Math.min(elapsed, 0.1)); backends.active?.update?.(dt); }
    else { gamepad.poll(elapsed); intent.clear(); }
    terrain.update(dt);
    nightLights.update(dt);
    // T-3586: one gust clock for every swaying plant and the wind you hear.
    advanceGust(dt); syncGustUniform();
    const asked = intent.takeInteract();
    if (asked && !gateOpen) travel.stop('input');
    // T-3978: Board follows the nearest moving car (or Get off, aboard).
    contextCity.fairTransit?.update(visualDt);
    transitRide.aim(walker.state.e, walker.state.n, { groundY:walker.state.groundY, onFoot: !walker.state.flying && !api.trainRide?.active && !api.townTransport?.ride?.actor && !api.pilot?.active && !api.riding?.active });
    contextCity.launches?.observe(walker.state.e, walker.state.n);
    for (const g of [...(contextCity.gondolas ?? []), ...(contextCity.lakeCraft ?? [])]) g.observe(walker.state.e, walker.state.n);
    interactions.update(frameDt);
    updateConversation(frameDt, asked);
    // The inspect KEY toggles: the reach that opened the card also closes it
    // (T-0108). Since T-2954 a click or tap on the scene does too: an open card
    // holds the visitor until it is closed or the town is touched again (the owner,
    // 2026-10-20), so a second building is one more click away, not one less.
    // T-3022: Inspect opened on a building by hand is released the same way.
    const askedAt = asked?.point ? new THREE.Vector2(asked.point.x, asked.point.y) : null;
    // Kevin 2026-12-11: a click or tap on what the Nearby menu is open for puts it away.
    if (asked && clickClosesNearby(askedAt)) { /* the menu it opened, closed */ }
    else if (asked && (popup.openId || inspectingByHand()) && switchPersonCard(askedAt)) { /* their card, at once */ }
    else if (asked && popup.openId) popup.close();
    else if (asked && inspectingByHand()) releaseInspect();
    else if (asked && api.readables?.card?.open) api.readables.close(); // T-4033: a document's card, as a card
    else if (asked && clickClosesPersonCard(askedAt)) { /* the person's card a click opened, closed */ }
    else if (asked) inspect(askedAt, { by: 'hand' });
    // T-3557: aboard a team, a Go to or a walk with someone takes the visitor off it where they
    // sit; otherwise the movement keys are the team's reins (or nothing) and never walk.
    const teamRide = api.townTransport?.ride ?? null;
    if (teamRide?.actor && (travel.state.phase !== 'idle' || follow.active)) teamRide.release('travel', { land: false });
    if (transitRide.aboard && (travel.state.phase !== 'idle' || follow.active)) transitRide.leave('travel', { land: false });
    // The touch stick writes the intent only when the thumb moves, so the walk is kept from it
    // for this frame and it is put back after: a thumb held to the side keeps the team turning.
    const heldStick = (teamRide?.actor || api.trainRide?.active || transitRide.driving || transitRide.walkable || api.ferrisRide?.active) && backends.name === 'touch' // T-4413 land
      ? { forward: intent.forward, strafe: intent.strafe, sprint: intent.sprint } : null;
    teamRide?.drive(intent);
    // T-3612: at the helm, a Go to or a walk with someone puts the visitor ashore; else the keys steer.
    if (api.pilot?.active && (travel.state.phase !== 'idle' || follow.active)) api.pilot.leave();
    api.pilot?.drive(intent);
    // T-3560: in the saddle, a Go to or a walk with someone puts the visitor down; else the keys are the reins.
    if (api.riding?.active && (travel.state.phase !== 'idle' || follow.active)) api.riding.leave();
    api.riding?.drive(intent);
    // T-3945 ride: aboard a train, a Go to or a walk with someone puts the visitor down beside it;
    // else the movement keys are the throttle and brake in the cab (or nothing).
    if (api.trainRide?.active && (travel.state.phase !== 'idle' || follow.active)) api.trainRide.release('travel', true);
    api.trainRide?.drive(intent, visualDt, walker.bearingDeg);
    // T-4413 land: at the wheel or the controller of what the visitor rides, the keys drive it
    transitRide.steer(intent, visualDt, walker.bearingDeg);
    if (api.ferrisRide?.active) {
      const near = api.ferrisRide.nearWheel();
      if (!near || intent.flying || (!gateOpen && !viewIsOwn())) {
        api.ferrisRide.cancel({land:near && !intent.flying});
      } else {
        api.ferrisRide.walk(intent, visualDt, walker.bearingDeg); // Kevin, 2026-12-25: about the car
        intent.forward = intent.strafe = 0;
      }
    }
    // Let inspection and the reins finish with their native inputs first.
    camera1835?.before({ dt: elapsed, intent, ride: rideViewNow(),
      travelling: travel.state, following: follow.active,
      // Jaunts guide the visitor. The onboarding tutorial tests the walker's
      // own yaw, so give it the normal camera throughout its Look step.
      touring: ['travelling', 'atStop'].includes(api.jaunts?.state?.phase),
      paused: cameraPaused() });
    const walkSteps = Math.max(1, Math.ceil(frameDt / 0.05));
    const walkDt = frameDt / walkSteps;
    if (!gateOpen && !midwayPlay?.active) for (let i = 0; i < walkSteps; i++) {
      // Steering and movement consume the same time step. Reusing one steering
      // decision for five walker steps on a slow frame overshot street corners.
      follow.steer(walkDt, intent);
      travel.update(walkDt, intent);
      walker.update(walkDt, intent);
      follow.afterWalk(intent);
      travel.afterWalk(intent, walkDt);
    }
    // T-4031: Guide me follows the visitor's own steps; a ride taken meanwhile replaces it.
    if (guideMe.active && !gateOpen) {
      if (travel.state.phase !== 'idle') guideMe.cancel('replaced');
      else guideMe.update(frameDt);
    }
    // T-4123: a trek reads where the visitor stands, its light and its banner follow.
    api.treks?.update(frameDt, camera, { hideEdge: gateOpen || navigation.fullOpen });
    if (heldStick) Object.assign(intent, heldStick);
    // T-3510: while a crossing runs, the visitor sits in the boat whatever the walk did.
    visitorCarried = !!crossings.holdVisitor(walker, WALK);
    if (teamRide?.hold(walker, WALK)) visitorCarried = true;
    // T-3612: the boat at the visitor's helm makes her way, the vessels sail and ride the water,
    // and the eye goes with the helm.
    api.pilot?.update(visualDt);
    api.lagoonHelm?.update(visualDt, camera); // T-4413 boats
    api.fairBoatsHelm?.update(visualDt, camera); // T-4413 boats
    vessels.update(visualDt, camera);
    // T-3887: the tunnels' lamps, the shafts' cages and the tunnel railway's car.
    api.tunnels1871?.update(visualDt, camera);
    // T-3553: onto a cage, into the earth car and out: the eye walks there (walkEyeTo), then is put there.
    if (eyeWay.active) {
      const q = eyeWay.place(null, null);
      if (q) { eyeTo(walker, q, WALK.eyeHeight); visitorCarried = true; }
      if (!q || q.done) { const done = eyeWayDone; eyeWayDone = null; try { done?.(); } catch (error) { problems.push(`eye way: ${error.message}`); } }
    }
    // T-4147: the lagoon's ripple moves.
    api.lagoon1871?.update(visualDt);
    // T-4579: 1835's rooms are read once the visitor first moves (startInteriors, above)
    if (interiorsWake && api.ready) {
      if (!Number.isFinite(interiorsWake.e)) Object.assign(interiorsWake, { e: walker.state.e, n: walker.state.n });
      else if (Math.hypot(walker.state.e - interiorsWake.e, walker.state.n - interiorsWake.n) > INTERIORS_WAKE_M) api.wakeInteriors();
    }
    // T-4068: the doors round the visitor prepared, and the crossing's ease (1871; off with ?interiors=0).
    api.interiorEntry?.update(visualDt);
    if (api.pilot?.hold(walker, WALK)) visitorCarried = true;
    // T-3560: every saddle horse near the visitor; the one ridden carries the eye.
    api.riding?.update(visualDt, camera.position, { paused: animationHold || gateOpen || document.hidden });
    if (api.riding?.hold(walker, WALK)) visitorCarried = true;
    // T-3945 ride: a moving train carries the eye too (it is placed after the trains move, below).
    if (api.trainRide?.carried) visitorCarried = true;
    if (api.ferrisRide?.update(visualDt)) visitorCarried = true;
    // T-3553: carried, the shadow box rides with the visitor (world.js setCarried).
    world.setCarried?.(visitorCarried);
    // T-3575: in a headset, the reference space follows the walker (controls/xr.js).
    if (xrMode.presenting) xrMode.sync();
    // Before the render, after the walker: the near plane is a function of where
    // the eye ended up this frame (R-BUG1, and the NEAR block above).
    setNearFor(walker.state.altitude);
    world.follow(camera.position);
    // T-1631, at the same moment and for the same reason: the haze is a
    // function of the bearing the eye ended up facing this frame. `aim` reports
    // whether it actually moved, so the two surfaces that copy the haze are
    // only rewritten on the frames the view crossed one of the ring's bearings.
    updateAvenueAir();   // T-4957: before aim, like the next
    updateCoalSmoke();   // T-4180: before aim, which writes the smoke's colour into the haze
    if (world.aim(camera)) terrain.setHaze(scene3d.fog?.color);
    // The 2026-12-05 playtest (1812 at 469 ft, "the edge of the world is a flat grey slab"): the haze grows with height.
    world.setEyeAltitude?.(walker.state.flying ? walker.state.altitude : 0);
    // The clouds' sky picture, re-projected to this eye (sky-clouds.js).
    // T-3921: the 1871 fire lights the clouds' undersides over the burning district.
    if (fireState.engine) world.clouds?.setFire(fireState.engine.skyFire);
    // T-4631: beside the fire its own light stands in for the night's cool key (world.js setFireKey).
    if (fireState.engine) world.setFireKey?.(fireState.engine.nightKey ?? 1);
    // T-4631: the fire night's own ruins behind the front (fire-ruins.js `night`): on in the Great
    // Fire roam and its jaunt stops, off in the days after (the after-fire roam lays its own).
    if (fireState.engine) {
      const want = fireState.engine.active && !afterRoam.bar;
      if (want && !fireState.nightRuins && !fireState.nightRuinsLoading) {
        fireState.nightRuinsLoading = import('./fire-ruins.js').then(({ createFireRuins }) => {
          fireState.nightRuins = createFireRuins({ parent: scene3d, engine: fireState.engine, doc: null, night: true,
            rows: () => (typeof contextCity?.streetRows === 'function' ? contextCity.streetRows() : []),
            groundAt: (e, n) => terrain.surfaceHeight(e, n), tier: () => api.humans?.tier ?? 'full' });
        }).catch((err) => { console.warn('[fire] night ruins', err?.message ?? err); });
      }
      const nr = fireState.nightRuins;
      if (nr) {
        if (nr.on !== want) nr.setOn(want);
        if (want) nr.update({ e: walker.state.e, n: walker.state.n });
      }
    }
    world.updateClouds(camera, frameDt);
    api.weather?.update(camera, frameDt, { light: scene3d.fog?.color });
    // After the camera has finished moving and before anything is submitted:
    // what the furniture's reach hides is a function of where the eye ended up
    // this frame (T-0150).
    updateFurnitureReach();
    prairieFar?.update(camera.position);
    // The same moment, for the same reason, one layer further down: what the
    // ground's reach holds back is a function of where the eye ended up this
    // frame (T-1154).
    terrain.updateGroundReach(camera.position);
    contextCity.update?.(dt, camera, fairWindMps, visualDt);
    api.floridaShow?.update(visualDt, camera);
    api.boatCrew?.update(visualDt, camera); // T-4420: the boats' men, where their boats are now
    api.fairSitters?.update(visualDt, camera); // T-4419: visitors resting on the fair's seats
    api.fairPeople?.update(visualDt,camera,api.timeOfDay.current.hhmm,detailLevel);
    contextCity.updateBasin?.(visualDt, world.sun?.elevationDeg, world.sunTime, api.timeOfDay?.current?.date);
    // T-4416: the 1893 illumination, on the evenings the fair was lit (fair-lighting-1893.js).
    contextCity.illumination?.update(visualDt, world.sun?.elevationDeg, world.sunTime, api.timeOfDay?.current?.date);
    // T-4428: the fireworks over the lake, on the show nights (fireworks-1893.js).
    contextCity.fireworks?.update(visualDt, world.sunTime, api.timeOfDay?.current?.date);
    // T-4431: Buffalo Bill's audience in its stands at show times (wild-west-audience-1893.js).
    api.standAudience?.update(camera.position, visualDt, world.sunDate ?? api.timeOfDay?.current?.date, world.sunTime,
      detailLevel, api.humans?.shown !== false && contextCity.group.visible && !confidence.hidden.reconstructed,
      transportReducedMotion.matches);
    contextCity.wildWestAudience?.update(world.sunTime, api.timeOfDay?.current?.date);
    contextCity.wildWestShow?.update(visualDt, world.sunTime, api.timeOfDay?.current?.date,
      camera.position, transportReducedMotion.matches);
    contextCity.updateRide?.(visualDt, world.sun?.elevationDeg, animationHold || gateOpen || document.hidden);
    flora.update(dt, camera, floraBudget);
    trees.update(dt, camera, scene3d.fog?.color);
    streetTrees.update(dt, camera);
    streetFurniture.update(dt, camera);
    lots1871?.update(dt, camera);
    if (townAnimals) { townAnimals.setHour(world.sunTime); townAnimals.update(dt, camera); }
    frontYards.update(dt, camera);
    backYards.update(dt, camera);
    gardens.update(dt, camera);
    visitors.update(visualDt, camera.position, seasonState.date, sunHourNow(), api.weather?.current,
      detailLevel, confidence.hidden.reconstructed || gateOpen || document.hidden || transportReducedMotion.matches);
    railway.update(camera);
    flags.update(dt);
    crossings.update(dt, camera);
    parkedTransport.update(camera, visualDt, { paused: animationHold || gateOpen || document.hidden,
      reducedMotion: transportReducedMotion.matches });
    // T-3439: Settings › Show › Carriages and horses, hidden: nothing driven is fetched,
    // and a team already on its round is hidden the way the Confidence view hides it.
    api.townTransport?.ensureNear(camera.position, shownLayers.vehicles && !gateOpen && (!animationHold || heldStreets) && !document.hidden && !confidence.hidden.reconstructed);
    // The journey bounds travelled metres, then checks every <= .05s sweep.
    // The shared visible clock has already rejected held/document lifecycle time.
    api.townTransport?.update(visualDt, camera.position, {
      elapsedFrame: true,
      paused: animationHold || gateOpen || document.hidden,
      reducedMotion: transportReducedMotion.matches,
      hidden: confidence.hidden.reconstructed || !shownLayers.vehicles,
      visualDt,
      held: animationHold && heldStreets && !gateOpen,
      // T-3497: a team keeps its teamster's hours, by the same sun clock as his duty's.
      hour: (() => { const [h, m] = String(world.sunTime ?? '').split(':').map(Number); return Number.isFinite(h) ? h + (m || 0) / 60 : null; })(),
    });
    api.townTransport?.refreshInteractions();
    // T-3806: the horse cars on their runs (their own clock, the scene's hour).
    api.horseRailway?.update(visualDt, camera.position, { paused: animationHold || gateOpen || document.hidden });
    // T-4957: after the last of them has moved (the 1933 cars moved with their city, above).
    if (api.streetTraces && api.weather) api.streetTraces.update(visualDt, camera.position, { wet: api.weather.wetness.wet,
      puddles: api.weather.wetness.puddles, rain: api.weather.current.falling ? api.weather.current.intensity : 0,
      snow: seasonUniforms.uChiSnow.value, paused: animationHold || gateOpen || document.hidden, reducedMotion: transportReducedMotion.matches,
      hidden: confidence.hidden.reconstructed || !shownLayers.vehicles });
    // T-3945: the 1871 trains on their timetable (their own clock from the scene's hour).
    // T-3945 ride: the train the visitor drives, and the car they stand by, before the trains move;
    // after, the eye on its seat or on its way aboard or off.
    api.trainRide?.update(visualDt, { paused: animationHold || gateOpen || document.hidden });
    api.trains1871?.update(visualDt, camera, { paused: animationHold || gateOpen || document.hidden });
    // T-4629: the smoke over the works' stacks (its own clock; stack-smoke-1871.js).
    api.stackSmoke1871?.update(visualDt, camera, { paused: animationHold || gateOpen || document.hidden });
    if (api.trainRide?.hold(walker, WALK)) { setNearFor(walker.state.altitude); world.follow(camera.position); }
    // T-3978: aboard a train, a horse car or an omnibus, the eye rides on its platform or seat.
    if (transitRide.hold(walker, WALK)) { visitorCarried = true; world.setCarried?.(true); setNearFor(walker.state.altitude); world.follow(camera.position); }
    // T-4390: seated where their cars and coaches are now, and after the ride has the visitor's eye in
    // its seat: until then the eye is on the ground under a Sky Ride car, 60 m from the people beside it.
    api.fairRiders?.update(visualDt, camera);
    paintTransit(elapsed);
    api.trafficCards?.update(visualDt, camera, { hidden: confidence.hidden.reconstructed || !shownLayers.vehicles || document.hidden,
      hour: (() => { const [h, m] = String(world.sunTime ?? '').split(':').map(Number); return Number.isFinite(h) ? h + (m || 0) / 60 : null; })() });
    // T-3557: the team has moved this frame; the eye goes with it, and the bar says so.
    if (teamRide?.hold(walker, WALK)) { setNearFor(walker.state.altitude); world.follow(camera.position); }
    // The final seat pose has now been applied. Never feed the displaced
    // view back to the walker, routing, follow or transport controllers.
    camera1835?.after({ dt: elapsed, carried: visitorCarried, showPeople: shownLayers.people });
    midwayPlay?.update(frameDt);
    // The rooms and the street through their openings, as seen from where the view ended up.
    api.interiorEntry?.seenFrom(camera1835 ? camera.position : null);
    paintRide(teamRide, elapsed);
    paintPilot(elapsed);
    paintRiding(elapsed);
    paintTrain(elapsed);
    // Contacts follow the loaded horses' accepted gait advance in this frame.
    // Held/hidden frames clear the baseline rather than replaying missed steps.
    api.sound?.transportFrame({ active: !visualHeld && visualDt > 0 });
    api.sound?.stepFrame?.(visualHeld ? null : api.footing?.read(visitorCarried), elapsed, camera); // T-4956
    // T-3673: where you stand, against the places' footprints, about once a second.
    if ((metFoundAt += elapsed) >= 1) { metFoundAt = 0; try { api.metFound?.tick(); } catch { /* a count never stops the town */ } }
    // T-3445: the first time the key offers something, once per device, what it is.
    if ((interactPaintAt += elapsed) >= .25) {
      interactPaintAt = 0;
      tickNearby();
      midwayPlay?.paint();
      ferrisActions?.paint();
      paintIntramural?.();
      if (interactKey.refresh() && !interactHinted) interactHinted = hints.show('interact') || hints.seen('interact');
      // Kevin 2026-12-07: the picked person's name card is marked, unless the setting says not.
      api.nameCards?.setPicked?.(['card', 'both'].includes(hud.settings.pickMark ?? 'card') ? interactKey.selected?.actor ?? null : null);
    }
    if (shownLayers.vehicles) standingHorses.update(camera, visualDt, { paused: animationHold || gateOpen, visualFrame: true });
    // T-2598: which house pictures are on the GPU, from where the eye ended up; at
    // most a frame's allowance of them is uploaded here, before the draw.
    residency?.tick(camera.position);
    // Consume the same real elapsed interval as walking and the standing horse.
    // A 0.05 s visual-effects step made human clips/routes crawl on slow devices.
    // T-4109: where the teams are now, after they have moved, before the people do.
    api.teamBodies?.update(visualDt);
    api.humans?.update(frameDt, camera, walker.state, visualDt);
    // T-3555: after the figures, so a figure that left its range this frame is a card at once.
    // T-3816: the burning district's light on the crowd (none when the fire is out).
    // The 2026-12-05 playtest: people flat in the firelight. The way to the fire gives them a lit side.
    { const sf = fireState.engine?.skyFire ?? null;
      api.crowd?.setGlow?.(fireState.engine?.glow ?? 0, sf ? { x: sf.x - walker.state.e, z: sf.z + walker.state.n } : null); }
    // T-4030: the lamps', windows' and fire's light map under the figures (nothing by day).
    api.figureLight?.setFire(fireState.engine ?? null);
    api.figureLight?.update(frameDt, camera);
    api.crowd?.update(frameDt, camera, walker.state);
    api.fairSpecks?.update(frameDt, camera, renderer);
    passage(frameDt, walker.state, api.humans?.actors, api.teamBodies?.list, transportReducedMotion.matches);
    api.duties?.update(frameDt);
    // T-3527: the 1812 gathering's camps, their worn ground and paths come and go with
    // the date the Season or a jaunt sets (buildings.js / yards.js setDate).
    if (world.sunDate !== datedFor.date || buildings !== datedFor.buildings) {
      datedFor.date = world.sunDate;
      datedFor.buildings = buildings;
      buildings?.setDate?.(world.sunDate);
      api.yards?.setDate?.(world.sunDate);
      gateFrame.invalidate?.();
    }
    // T-3676: a detail change rebuilt the buildings under a time-lapse: hold its year again.
    if (blockGrow.bar && blockGrow.buildings !== buildings) {
      blockGrow.buildings = buildings;
      blockGrow.scene?.reapply();
    }
    api.days?.update(frameDt);
    jauntOpeningHold(); // the owner, 2026-12-07: the opening flight stays up while its voice reads
    api.jauntHosts?.update(frameDt);
    // T-3553: the host whose voice is reading their stop aloud moves their mouth with it.
    api.jauntHosts?.speak(api.narration?.voice?.() ?? null);
    // T-3812: and now and then someone near the visitor says something aloud.
    api.streetTalk?.update(frameDt);
    // T-3553: a jaunt stop's staged history plays on the same clock as the people.
    api.jauntStage?.update(frameDt);
    // T-3816: the fire night's scenes about the visitor in free roam, on the fire clock.
    api.fireScenes?.update(frameDt);
    // T-4175: the White Stockings' game on a game day.
    api.ballGame?.update(frameDt);
    // T-3780: classmates in town walk to where their pages say they are.
    api.classmates?.update(frameDt);
    // T-3863: the burnt district in the days after: its people, ruins and coal heaps.
    api.postFire?.update(frameDt);
    // T-3687: the Great Fire, at the fire time a stop set (nothing at all in free walk).
    api.fire?.update(frameDt, camera);
    // T-4625: the Saturday night fire's burnt blocks, on the scene's day (after the fire's engine, which clears the ground it shares).
    api.saturdayFire?.update(frameDt, camera);
    // T-3893: the town's own clock, when the visitor runs it.
    api.timeNav?.update(frameDt);
    // T-3524: the doors people hold open swing toward open, or shut behind them.
    api.houseDoors?.update?.(frameDt);
    // T-3504: and then nobody stands in anybody else (human-spacing.js).
    api.spacing?.update(frameDt);
    // T-3553 (owner, 2026-11-14: "you should not see inside people's heads and bodies"):
    // whatever put the eye where it is, nobody is drawn round it.
    api.humans?.hideAtEye?.(camera.getWorldPosition(eyeAtDraw));
    // T-3614: the name cards over them, where they now stand.
    // T-3630: on the held clock like the people under them. On `elapsed` the cards kept fading
    // in and bobbing under setAnimationHold, so every 'restores the frame' pair read them moving.
    api.nameCards?.update(frameDt);
    conversation?.markSpeaker?.();
    // The day and spacing engines have finished moving the person. Hands, tool
    // and sound now share this frame's real contact, not a separate hammer timer.
    api.workActivity?.update(frameDt, { paused: visualHeld || transportReducedMotion.matches,
      scene: YEAR, date: world.sunDate, hour: sunHour() });
    api.sound?.workFrame({ active: !visualHeld && frameDt > 0 && !transportReducedMotion.matches });

    api.useOutline?.update(elapsed);
    api.doorGlow?.update(elapsed);
    // T-4323: the people's contact shades and own shadows, uploaded, against the key light now.
    if (api.figureContact) {
      api.figureContact.end();
      api.figureContact.setLight(world.light, scene3d.userData.chiSkyFill, renderer.shadowMap.enabled);
    }
    // T-2113. Under the gate, draw only a frame that differs from the last one
    // drawn: the first, one a capture or a test asked for, or one in which
    // something the renderer reads has moved. Out in the town, every frame.
    if (!gateOpen || force || pendingCapture || pendingPhoto || pendingBugShot || gateFrame.due()) {
      // T-2646: `renderer.render(scene3d, camera)`, and — only while a grade is
      // ghosted with the Confidence view on — that grade drawn see-through, last,
      // in a pass of its own (confidence.js § render).
      // XR supplies its own eye cameras during render. Keep the room-wide selection there.
      api.interiorEntry?.beforeRender?.(renderer.xr.isPresenting ? null : camera);
      // Kevin 2026-12-11 (a State Street horse car's conductor, his shirt through his coat every
      // second frame on Balanced): a frame that skips the sun's shadow map still poses every body
      // for the view (skins-current.js).
      keepSkinsCurrent(renderer);
      // T-4174: on Ultra the town is drawn into Ultra's own frame, then shaded onto the canvas.
      const ultraFrame = ultraWanted({ on: ultraOn, detail: detailLevel, xr: renderer.xr.isPresenting }) && ultra.begin();
      world.streetShadows(streetMode !== 'original' && ultraFrame);
      gaslight?.update(streetFurniture, camera.position, ultraFrame && !confidence.enabled);
      try {
        indirectMask.value = !!ultraFrame && streetLook.indirect && !confidence.enabled && streetMode !== 'original';
        // T-4325. Only the ordinary city view uses the shorter street list.
        const restoreCity = !confidence.enabled && !confidence.ghosting && !renderer.xr.isPresenting
          ? contextCity.prepareDraw?.(scene3d) : null;
        try { confidence.render(renderer, scene3d, camera); } finally { restoreCity?.(); }
        // A returned render call doesn't establish GPU completion or presentation.
        if (pendingPreset) {
          blackbox.log('confidence-render-returned', { to: pendingPreset });
          pendingPreset = null;
        }
        if (!visualHeld && !force && detailLevel === 'full') {
          api.crowd?.observeFrame(rawElapsed, renderer.info.render.triangles, driverDraws.draws, currentBudget(),
            !lowMem && !coarse && !headset && !governor.fast && governor.scale === 1 && governor.pace === 1 && !renderer.xr.isPresenting, !!ultraFrame);
        }
      } finally {
        indirectMask.value = false;
        if (ultraFrame) {
          streetLook.sun = streetLook.contacts ? world.light : null;
          streetLook.daylight = world.grade.sunK;
          if (optics) {
            streetLook.streetSun = world.indoor || api.interiorEntry?.room || api.fire?.active || api.postFire?.active ? null : world.light;
            streetLook.air = scene3d.fog;
            streetLook.block = contextCity;
          }
          ultra.end(camera, undefined, confidence.enabled ? null : streetLook);
        }
      }
      if (!ultraFrame && ultra.target) ultra.release();
      api.interiorEntry?.afterRender?.();
      if (sharpenWanted({ enabled: sharpenOn, scale: governor.scale, xr: renderer.xr.isPresenting })) sharpen.apply();
      else sharpen.release();
      bootController.frameRendered();
      resolveFirstFrame();
    }

    // Read back inside the frame that drew it. Outside the loop the drawing
    // buffer has already been composited and cleared, and readPixels quietly
    // returns the PREVIOUS frame — which makes a toggle look like it changed
    // nothing at all.
    if (pendingCapture) {
      const { grid, resolve } = pendingCapture;
      pendingCapture = null;
      resolve(readbackSignature(renderer, grid));
    }

    if (pendingPhoto) {
      const request = pendingPhoto;
      pendingPhoto = null; clearTimeout(request.timer);
      try {
        const metadata = readMoment();
        if (!metadata) throw new Error('The town view is not ready.');
        stampMoment(renderer.domElement, metadata).then(request.resolve, request.reject);
      } catch (error) { request.reject(error); }
    }
    if (pendingBugShot) {
      const request = pendingBugShot;
      pendingBugShot = null; clearTimeout(request.timer);
      let url = '';
      try { url = frameJpeg(renderer.domElement); } catch { url = ''; }
      request.resolve(url);
    }

    const st = walker.state;
    api.player.e = st.e;
    api.player.n = st.n;
    api.player.y = st.eyeY;
    api.player.bearingDeg = walker.bearingDeg;
    api.player.pitchDeg = st.pitch * 180 / Math.PI;
    api.player.speed = st.speed;
    api.player.moving = st.speed > 0.001;
    api.player.altitude = st.altitude;
    api.player.flying = st.flying;
    hud.setAltitude(st.altitude);
    navigation.update({ e: st.e, n: st.n, bearingDeg: walker.bearingDeg });
    api.todayView?.update({ e: st.e, n: st.n, bearingDeg: walker.bearingDeg, pitchDeg: st.pitch * 180 / Math.PI });
    if (!gateOpen) { target?.tick(performance.now(), api.player.moving); navigatorUi?.update(); townReader?.tick(frameDt); }

    // Wall-clock, not the clamped dt: a clamped dt reports a healthy 20 fps on
    // a machine that is actually drawing three frames a second.
    frames++;
    const now = performance.now();
    if (now - fpsMark >= 500) {
      fps = (frames * 1000) / (now - fpsMark);
      frames = 0;
      fpsMark = now;
    }
  }
  // T-2158: before anything is uploaded, a phone marks the layers that may let
  // go of their page arrays once the GPU has them (upload-release.js).
  await distantBase;
  // Read by tools/measure_boot_phases.mjs, beside the frontage measure above.
  performance.measure('distant-base', 'distant-base:start');
  // T-4833: 1871 starts with distant tiles visible. Select the actual
  // arrival view before marking arrays and compiling, or the first frame
  // must build the near view while the driver still holds the far one.
  const stageCity = paceGpu && weakDesktop && YEAR === '1871' && params.get('firstupload') !== '0';
  if (stageCity) contextCity.update?.(0, camera);
  if (lowMem) releaseAfterUpload(scene3d);
  // T-4609: a phone held 1933's city twice (228 MB of page arrays at the arrival). Its layer is
  // 'context', which the release list never named; it reads back from the GPU what a tap asks for.
  if (lowMem && String(YEAR) === '1933') readBackAfterUpload(scene3d, ['context']);
  else if (desktopReadBack) readBackAfterUpload(scene3d);
  // T-4107: 1871's swing bridges cut the drawn bridges' (and the city's shared plank, timber
  // and iron) programs the first time the fleet asks for them, which was in the first frames
  // after this compile: three programs built here and thrown away, built again in a frame.
  // Asked here, the cut is in before anything is compiled.
  void api.vessels?.helm?.bridges?.rows;
  roughSurfaceLighting.prepareScene(scene3d);
  // Compile programs while the gate can still repaint, before the first draw.
  // The horizon creates its initial geometry on update, so include that too.
  trees.update(0, camera, scene3d.fog?.color);
  await yieldToPaint();
  performance.mark('first-view-programs:start');
  await compileFirstView(renderer, camera, scene3d, { touch: coarse, width: linkWidth, pause: bootCheckpoint });
  performance.measure('first-view-programs', 'first-view-programs:start');
  // T-3728 (Bill's PC, 2026-11-23): a weak computer's first frame stood for a second
  // uploading the textures it drew first, and painting the back yards' leaf atlas for the
  // crops it planted. The yards plant what the first frame would (`settle`), and that
  // frame's uploads go up a layer at a time while the loader still paints
  // (upload-release.js uploadSceneSliced). `?firstupload=0` leaves them to the frame.
  if ((weakDesktop || touchUploads) && params.get('firstupload') !== '0') {
    if (weakDesktop) backYards.settle?.(camera);
    // The fair is one large layer. Stage only what the camera would draw,
    // keeping the 1871 desktop's earlier choice of near tiles separate.
    const splitView = stageCity || (touchUploads && YEAR === '1933');
    await uploadSceneSliced(renderer, scene3d, camera, {
      pause: touchUploads?.afterPiece ?? (paceGpu ? drainUploads : bootCheckpoint),
      slicedLayer: splitView ? contextCity.group : null, maxPieceBytes: settlePacing.maxPieceBytes,
    });
  }
  await yieldToPaint();
  // Wait for that cast before drawing the linked view. On slow devices
  // drawing the whole fair can leave very little time to prepare a rider.
  if (arrivalShow) await arrivalShow.ready;
  // T-3728 (Bill's PC, 2026-11-22): from here on, whatever first appears later (a jaunt's stage,
  // the yards, rails and buildings of the place it flies to) is drawn from the frame its
  // program is ready, its link started off the frame, instead of the frame waiting on the link.
  // `?warm=0` draws as before, for comparison.
  api.programWarm = warmBeforeDraw(renderer, {
    scene: scene3d, camera, enabled: params.get('warm') !== '0',
    beforePrime: paceGpu ? drainUploads : null, linkGraceMs: paceGpu ? 4000 : 0,
    paceStaticShadows: paceGpu && YEAR === '1871',
  });
  // The low-power PC, 2026-12-17: on Edge (ANGLE over D3D11) a ready program's first use still
  // blocks 0.1-0.8 s, and a coachman walking into view brought several into one frame. Every
  // program the boot built is read here, behind the loader (program-warm.js primeBoot).
  // `?bootprime=0` leaves them to their first draw, for comparison.
  if (params.get('bootprime') !== '0') {
    performance.mark('boot-prime:start');
    const primed = await api.programWarm.primeBoot({ pause: bootCheckpoint });
    performance.measure('boot-prime', 'boot-prime:start');
    if (primed.read) console.info(`[4D Chicago] read ${primed.read} programs before the first frame in ${primed.ms} ms`);
  }
  if (lowMem && detailLevel === 'light' && ['1871', '1933'].includes(String(YEAR)) && contextCity?.group
      && !uploadReleaseState().keptForHarness) {
    const { packColdGeometry } = await import('./cold-geometry-1871.js');
    api.coldGeometry = await packColdGeometry(contextCity.group, bootCheckpoint);
  }
  // Bill's PC, 2026-11-29: 1871's Great Fire brings two point lights (city-fire.js) the first
  // time a jaunt or the fire clock sets the city burning, and every lit material relinked inside
  // that frame: a 17 s freeze on the UHD 630. Their programs are linked in the background once
  // the town has settled, with stand-in lights like the fire's, so they are ready when it comes.
  // Low-memory devices already have the lights in the scene and need only one set of programs.
  if (YEAR === '1871' && api.programWarm.active && !lowMem) {
    setTimeout(async () => {
      const { points, glow, fill } = (await import('./fire-lights.js')).createFireLights();
      const fireLights = [...points, glow, fill];
      void api.programWarm.prewarmLights?.(fireLights, { width: browser32 ? linkWidth : 0 });
    }, 8000);
  }
  // T-2555. Whether the camera moved in the frame just drawn — position or
  // facing, so a turn in place is moving too. The governor reads only this and
  // the interval between drawn frames.
  const lastPose = { position: new THREE.Vector3(), quaternion: new THREE.Quaternion(), seen: false };
  function cameraMoved() {
    const moved = !lastPose.seen
      || camera.position.distanceToSquared(lastPose.position) > 1e-8
      || 1 - Math.abs(camera.quaternion.dot(lastPose.quaternion)) > 1e-10;
    lastPose.position.copy(camera.position);
    lastPose.quaternion.copy(camera.quaternion);
    lastPose.seen = true;
    return moved;
  }
  /**
   * T-3728 (Bill's PC, 2026-11-23): a jaunt's closing view hovers over the town, the whole of
   * it in sight (12-15 fps on the UHD 630), and a hover is a camera that does not move, so it
   * was drawn as a still frame. On a weak computer it is drawn as the flight up to it is, at
   * the moving sharpness, until the visitor comes down. A capture or a photo still rests.
   * T-3736: it follows Settings' Fast pacing (Auto on a weak computer), not the class alone.
   */
  const weakOverlook = () => governor.fast && !!walker.state.flying
    && ['closing', 'outcome'].includes(api.jaunts?.state?.phase);
  /** T-3736: Frame pacing — Adaptive, Fast or Fixed — to the governor and the line. */
  function applyPacing(pacing) {
    governor.setFast(pacing === 'fast');
    governor.setEnabled(pacing !== 'fixed');
    applyGovernor();
    paintDrawing();
  }
  /** The governor's decision for the frame about to be drawn, put in force. */
  function applyGovernor() {
    const scale = applySharpness();
    renderer.shadowMap.autoUpdate = governor.shadowFresh;
    // T-4106: a weak computer's people are posed to the pixels this frame is drawn at (humans.js).
    setHumanPixelScale(governor.fast && governor.enabled ? scale : 1);
  }
  // T-2826: what the visitor has open, as a step in the black box when it changes.
  let seenCard = null, seenNav = null;
  function watchSteps() {
    const card = popup.openId ?? null;
    if (card !== seenCard) { blackbox.log(card ? 'card' : 'card-closed', card ? { id: card } : null); seenCard = card; }
    const nav = navigatorUi ? `${navigatorUi.level}:${navigatorUi.app ?? ''}` : null;
    if (nav !== seenNav) { if (seenNav !== null || nav !== '0:home') blackbox.log('nav', { level: navigatorUi?.level, app: navigatorUi?.app ?? null }); seenNav = nav; }
    residentWalk.step();
    blackbox.tick();
  }
  // T-4052: a frame that throws is dropped, never the loop (frame-faults.js).
  const frameFaults = createFrameFaults({
    log: (entry) => blackbox.log('frame-fault', entry),
    rethrow: (err) => setTimeout(() => { throw err; }, 0),
    stuck: () => hud.say(t('frame-faults.stuck')),
  });
  api.frameFaults = frameFaults;
  // T-4816: give the pressed control one paint opportunity before
  // rendering a changed preset (X-ray can need a second scene pass).
  // A burst of taps still applies synchronously and yields only once.
  let paintConfidence = false;
  const xrayWarmup = createXrayWarmup(renderer, {
    scene: scene3d, camera, confidence, paint: yieldToPaint, pause: createCheckpoint(),
    paused: () => contextPaused,
    fallback(reason) {
      // Keep the chosen looks. Switch off colouring through the HUD so
      // the selected control, saved preference and the scene agree.
      pendingPreset = null;
      hud.setConfidence(false, { announce: false });
      gateFrame.invalidate();
      blackbox.log('confidence-xray-stop', { reason });
      hud.say(t('confidence.xray.retry'));
    },
  });
  frameLoop = (t) => {
    if (contextPaused) return;
    try {
      watchSteps();
      governor.setTier(detailLevel);
      // A capture, the welcome and a held clock are still frames by definition,
      // and are drawn exactly as they were before the governor existed.
      // T-3575: a headset is drawn every frame it asks for — a skipped XR frame is a
      // stale or black eye — and at its own framebuffer scale, never the governor's.
      const showSelection = paintConfidence;
      paintConfidence = false;
      // A held frame or capture cannot safely draw unlinked ghost materials either.
      if (xrayWarmup.pending()) return;
      if (pendingCapture || pendingPhoto || pendingBugShot || gateOpen || animationHold || renderer.xr.isPresenting) governor.rest();
      else if (showSelection || !governor.shouldDraw(t)) return;
      applyGovernor();
      tick();
      // Include the shadow and material compiles queued by this draw.
      if (paceGpu && !renderer.xr.isPresenting) queueMicrotask(() => {
        if (!contextPaused) markFrameEnd(renderer.getContext());
      });
      governor.frameDrawn(t, cameraMoved() || weakOverlook(), { carried: visitorCarried });
      frameFaults.ok();
    } catch (err) {
      if (bootController.readyAt === null) { renderer.setAnimationLoop(null); rejectFirstFrame(err); return; }
      // The owner, 2026-12-07 (1904 Go to the Grey house; an 1871 jaunt walk): "it totally
      // froze", the menus still working. One throw in a frame used to stop the loop for good:
      // the town stood still behind live buttons and no crash card came. Now a faulty frame is
      // dropped and the next one is drawn; each new fault is still thrown (a page error, for the
      // black box and the smoke) once, and a run of them says so (frame-faults.js).
      frameFaults.fail(err);
    }
  };
  if (!contextPaused) renderer.setAnimationLoop(frameLoop);

  // ---- harness ---------------------------------------------------------- //

  Object.assign(api, {
    renderer, camera, scene3d, world, terrain, buildings, walker, intent, popup, hud,
    confidence,
    roughSurfaceLighting: { get light() { return roughSurfaceLighting.light; },
      get materials() { return roughSurfaceLighting.materials; } },
    backends, streets, flora, trees, navigation,
    // Where the dataset was loaded from, so a gate can re-read an authored
    // record and ask whether what it says reached the renderer — rather than
    // comparing the renderer against a copy of itself.
    dataBase: bases.dataBase,
    detailLevels: sceneDetailLevels,
    detailOrder: DETAIL_ORDER,
    // The setter side only. `detail` and `furnitureShadows` are LIVE readings
    // and are defined with the other live ones below — FOUND BY T-0115, and it
    // is the trap the K24 note twenty lines down already names: a getter
    // written in this literal is invoked ONCE by Object.assign and its value
    // copied, so `api.detail` had been frozen at whatever level the page booted
    // into ever since it was added. Nothing looked wrong, which is the trouble
    // with it — the smoke's "the level the visitor started on is restored"
    // check was comparing a constant with the constant it was made from and
    // could not fail. The rule was written down; it had simply not been applied
    // to this one.
    setDetail(level) { return applyDetail(level); },
    confidenceStep(step, id) {
      blackbox.log('confidence-' + step, { to: id });
      if (step !== 'selected') return;
      pendingPreset = id;
      if (!coarse) return;
      paintConfidence = true;
      void xrayWarmup.select();
    },
    setConfidenceView(on) { return hud.setConfidence(!!on, { announce: false }); },
    // R-A1. The gates measure the DEFAULT, so they need to be able to read this
    // back as well as set it: "the aid is off unless a visitor moved it" is an
    // assertion, not a comment.
    setRoadAid(v) { return streets.setLegibilityAid(v); },
    // K24. The setter side only. Every LIVE reading — roadAid, brightness,
    // exposure — is defined below, because a getter written in this literal is
    // read once by Object.assign and frozen. See the note there.
    setBrightness(v) { return world.setBrightness(v); },
    // T-0002. Not a visitor setting — the town's facade tones are what the town
    // looks like. It is here because a gate has to be able to turn the tone off
    // to prove it is on (R-BUG6(a)), and the reading below is defined with the
    // other live ones for the reason K24 gives.
    setFacadeWeathering(v) { return buildings.setWeathering(v); },
    setFly(on) { return hud.setFly(!!on, { announce: false }); },
    get flying() { return walker.state.flying; },
    get altitude() { return walker.state.altitude; },
    pick,
    // T-2825: the scene's reader overlay, loaded and handed to the card; resolves to it.
    readerText: () => ensureReaderText(),
    frame,
    framing,
    /** A local ENU point (metres, y above datum) through the live camera, as NDC
     *  — the harness's way of asking "is this corner of the building in frame". */
    project(e, n, y) {
      camera.updateMatrixWorld();
      const v = new THREE.Vector3().copy(enuToWorld(e, n, y)).project(camera);
      return { x: v.x, y: v.y, z: v.z };
    },
    goToTarget,
    spawnAtDestination,
    structurePosition,
    setTravelMode(mode) { return hud.setTravelMode(mode); },
    setPace(pace) { return hud.setPace(pace, { announce: false }); },
    /** Harness only: run the ride forward `seconds` of simulated time, synchronously. */
    travelSimulate(seconds, dt = 1 / 30) { return travel.simulate(seconds, dt); },
    goTo(anchorId) {
      const a = anchorFor(loaded.scene, anchorId);
      if (!a) return false;
      api.townTransport?.cancelDriverApproaches();
      // Set the MODE through the HUD, not on the walker: intent.flying is the
      // one master, and a walker flipped directly would be reverted on the very
      // next frame when update() reconciled it against an intent still reading
      // false. The HUD's setter is what writes the intent.
      const aerial = typeof a.altitude_m === 'number';
      hud.setFly(aerial, { announce: false });
      walker.teleport({
        local_e: a.local_e,
        local_n: a.local_n,
        yaw_deg: a.yaw_deg,
        altitude_m: aerial ? a.altitude_m : null,
        pitch_deg: typeof a.pitch_deg === 'number' ? a.pitch_deg : null,
      });
      return true;
    },
    /** The culling grid the ground was cut on, and the box it was derived from
     *  (T-0466). A reading, not a setting: `terrain.js` owns the rule. */
    groundTiling,
    /** What the ground's reach is doing, for the harness and `?debug=1`
     *  (T-1154). A reading, not a setting: `terrain.js` owns the rule. */
    groundReach() { return terrain.groundReach(); },
    setGroundReach(m) { return terrain.setGroundReach(m); },
    stats() {
      const info = renderer.info;
      const budget = currentBudget();
      // T-2970: `drawCalls` is the driver's draws, the figure the budgets are held
      // to; `rendererCalls` is three's own count, which takes a BatchedMesh's whole
      // multi-draw as one and is kept so the readings before T-2970 stay comparable.
      const drawCalls = driverDraws.draws;
      return {
        drawCalls,
        rendererCalls: info.render.calls,
        multiDraw: driverDraws.native,
        triangles: info.render.triangles,
        programs: info.programs?.length ?? 0,
        geometries: info.memory.geometries,
        textures: info.memory.textures,
        batches: buildings.batches.length,
        // T-1963: what the walls were bound with, or `{ off: true }` under ?walls=flat.
        wallRelief: buildings.wallRelief,
        // T-3295: the K03 brick panels shuffled per brick, by panel.
        brickBond: buildings.brickBond,
        structures: loaded.registry.size,
        // T-1126 § 4: drawn against indexed. `structures` above counts what the
        // scene was TOLD to place; these two count what it managed to.
        structuresExpected: buildings.roll.expected,
        structuresStanding: buildings.roll.standing,
        bytes: loaded.bytes,
        fps: Math.round(fps),
        // R-BUG1: the near plane is no longer a constant, so a harness asking
        // why an edge is or is not stable can read the number that decides it.
        cameraNear: camera.near,
        budget,
        withinBudget: drawCalls <= budget.drawCalls
          && info.render.triangles <= budget.triangles,
        // T-3285: the far-view allowance the tier declares, where it declares one
        // (null otherwise). A reading for a harness that frames a far view; it
        // does not move `budget` or `withinBudget`.
        // Kept out of `detailLevels`, whose Full keys T-3084's policy gate pins.
        farBudget: inspectionLod && detailLevel === 'full'
          ? { triangles: GLESSNER_V4_FULL_FAR_TRIANGLES, drawCalls: GLESSNER_V4_FULL_FAR_DRAWS } : null,
      };
    },
    /**
     * A pixel signature of the next rendered frame. Resolves from inside the
     * render loop, so it always measures a frame that includes whatever you
     * just changed — and it needs no `preserveDrawingBuffer`, which means the
     * test measures the same renderer configuration a visitor gets.
     */
    capture(grid = 12) {
      return new Promise((resolve, reject) => {
        pendingCapture = { grid, resolve };
        setTimeout(() => {
          if (pendingCapture?.resolve === resolve) {
            pendingCapture = null;
            reject(new Error('capture: no frame rendered within 10 s'));
          }
        }, 10000);
      });
    },
    /** T-0150, HARNESS ONLY and never a visitor setting: drive the furniture's
     *  reach directly, so `tools/measure_furniture_reach.mjs` can sweep candidate
     *  reaches at one page load and a gate can prove the cull is the thing doing
     *  the saving. `null` restores "draw it all". The live reading is
     *  `furnitureReach` below, defined with the other getters for the reason the
     *  K24 note gives. */
    setFurnitureReach(m) {
      furniture.reachM = typeof m === 'number' && Number.isFinite(m) ? m : null;
      updateFurnitureReach();
      return furniture.reachM;
    },
    /** T-1976, HARNESS ONLY and never a visitor setting, for the reason
     *  `setFurnitureReach` above is one: drive the detailed ground's reach
     *  directly so a sweep can read candidate reaches at one page load. `null`
     *  restores the tier's own. The live reading is `groundReach()`. */
    setGroundDetailReach(m) {
      return terrain.setDetailReach(typeof m === 'number'
        ? m : (DETAIL[detailLevel] ?? DETAIL.full).groundDetailReachM);
    },
    /** T-0146, HARNESS ONLY and never a visitor setting, for the reason
     *  `setFurnitureReach` above is one: the merge's whole claim is that it
     *  changes the call count and not the triangle count, and the only honest
     *  way to read that is the same frame with it off and with it on.
     *  `tools/measure_far_merge.mjs` is what does. */
    /** T-2529, HARNESS ONLY, for the same reason: the cull's claim is that it
     *  changes the triangle count and not the picture, and the only honest way
     *  to read that is the same frame with it off and on
     *  (`tools/qa_shadow_casters_t2529.mjs`). The tier sets it back on change.
     *  Returns what took effect and how many pieces it has left out so far;
     *  called with no argument it only reads. */
    setCastersTowardView(on) {
      if (on !== undefined) shadowCasters.on = Boolean(on);
      return { on: shadowCasters.on, culled: shadowCasters.culled };
    },
    setFarMerge(on) {
      const state = farMerge.setEnabled(on);
      // The merge only ever hides a chunk; the reach is what makes one visible
      // again, so turning the merge OFF has to run that pass rather than just
      // hiding the batches.
      updateFurnitureReach();
      return state;
    },
    /** Force one frame — for tests that must not race the animation loop. */
    step() { governor.rest(); applyGovernor(); tick(stepFloraSpread ? FLORA_SLICE_MS : Infinity, true); },
    /** T-2555: Adaptive (true) or Fixed (false), as Settings' Frame pacing sets
     *  it; the live reading is `governor` below. */
    setGovernor(on) { const v = governor.setEnabled(on); applyGovernor(); return v; },
    /** T-2555, HARNESS ONLY: force the governor's scale and pace, as a slow
     *  moving window would, so a GPU-less runner can ask what a rest does. */
    forceGovernor(state) { return governor.force(state); },
    /** T-4038: the sharpen pass (sharpen.js) — `apply()` sharpens the canvas as drawn now,
     *  `stats` its copy's size; `setSharpen(on)` is Settings' switch, for this page only. */
    sharpen,
    setSharpen(on) { sharpenOn = !!on; return sharpenOn; },
    /** T-4174: Ultra (ultra.js) on or off for a harness, past the device's offer; `set` its strengths. */
    ultra,
    // T-4532. A held comparison changes neither the camera nor saved settings.
    // A disabled scene cannot be enabled through the comparison harness.
    setStreetLighting(mode) {
      if (mode !== 'original' && mode !== lighting && !(mode === 'shadows' && lighting === 'combined')) return false;
      streetMode = mode;
      ultra.set({ glass: mode === 'combined' ? 1 : 0 });
      gateFrame.invalidate();
      return true;
    },
    setUltra(on) { ultraOn = !!on; if (!ultraOn) ultra.release(); applyPeopleBudget(); applyShadowTier(detailLevel); paintDrawing(); gateFrame.invalidate(); return ultraOn; },
    /** T-2106. Let `step()` spread the flora rebuild as the animation loop
     *  does — for `tools/measure_walk_frames.mjs`, which times that loop. */
    setFloraSpread(on) { stepFloraSpread = !!on; return stepFloraSpread; },
    /** Keep rendering, advance nothing — for tests comparing two frames of the
     *  same scene. Never set by the application. */
    setAnimationHold(on) {
      const next = !!on;
      if (next !== animationHold) visualClockReset = true;
      animationHold = next;
      return animationHold;
    },
    /**
     * T-4178, HARNESS ONLY: while the clock is held, still draw the street's people and its
     * streamed teams as a visitor stopped there sees them (crowd.js setHeld; the teams chosen
     * near the eye are built where they stand). Advances nothing. `heldStreetsPending()` is 0
     * once everything such a frame will draw is on screen. Never set by the application.
     */
    setHeldStreets(on) {
      heldStreets = !!on;
      api.crowd?.setHeld?.(heldStreets);
      return heldStreets;
    },
    heldStreetsPending() {
      return (api.crowd?.census?.().waiting ?? 0) + (api.townTransport?.pending?.() ?? 0);
    },
    /** T-4178, HARNESS ONLY: what heldStreetsPending counts, by kind, for a harness to name. */
    heldStreetsWhy() {
      return { crowd: api.crowd?.census?.().waitingWhy ?? null, transport: api.townTransport?.pendingWhy?.() ?? null };
    },
    /** Same-camera on/off proof, like setFarMerge; no visitor setting. */
    setGlessnerOcclusion(on) { return glessnerOcclusion?.setEnabled(on) ?? false; },
    glessnerOcclusionStats() { return glessnerOcclusion?.stats ?? {active:false}; },
    /** T-3152: the proven planar backings alone, for the same on/off proof. The filter
     *  caches its occluders by camera, so the next frame is re-projected either way. */
    setPlanarCovers(on) { const v=buildings.setPlanarCovers?.(on) ?? false; glessnerOcclusion?.setEnabled(glessnerOcclusion.enabled); return v; },
    /** T-3857, HARNESS ONLY: the frame's passes the api does not otherwise hold, read live,
     *  so tools/measure_frame_costs.mjs can time each one on the real animation loop and
     *  leave it out for an on/off reading of what it costs in frames a second. */
    framePasses: () => ({ nightLights, interactions, follow, travel, vessels, contextCity, streetTrees,
      streetFurniture, frontYards, backYards, gardens, railway, flags, crossings, parkedTransport,
      standingHorses, residency, interactKey, navigatorUi, governor, buildings, gateOpen, animationHold, fastCull }),
    /** T-3857, HARNESS ONLY: the sharpness cap as Settings › Sharpness sets it; returns the ratio drawn. */
    setSharpness(value) { applySharpness(value); return renderer.getPixelRatio(); },
    walkBudget: WALK,
  });

  // Live getters, defined rather than assigned: Object.assign COPIES the value
  // a getter returns at assignment time, which would have frozen these at their
  // boot-time answer and made every later reading wrong.
  //
  // K24 FOUND THAT THE NOTE ABOVE WAS TRUE AND THAT THE LITERAL HAD BEEN
  // ACQUIRING GETTERS ANYWAY. `get roadAid()` shipped inside the Object.assign
  // literal with R-A1 and was frozen at 0 from the moment it was written. Its
  // two gates both assert `=== 0` — off at boot, and back to 0 when dropped —
  // so a constant 0 passed both, and the third gate (raising it changes the
  // frame) reads a frame signature and never touched the getter. The control
  // itself was always live; the READBACK was the dead thing, which is R-A1's
  // own finding one level in: an assertion that can only ever see one value is
  // not an assertion. The brightness aid caught it because `exposure` is the
  // first of these readings whose expected value MOVES.
  //
  // So the rule, and it is why this block is the only place a live reading may
  // be written: anything on the harness whose answer changes after boot is
  // defined HERE. A getter in the literal above is a frozen snapshot.
  Object.defineProperties(api, {
    /** T-2037, harness-only: exact deck tops currently replacing reach-culled chunks. */
    farWalkTops: { get: () => frontage.farWalkTops ?? null, enumerable: true },
    /** The level the visitor is actually on, now rather than at boot (T-0115). */
    detail: { get: () => detailLevel, enumerable: true },
    /** T-2555: what the frame governor is doing now — its mode, the scale of the
     *  Sharpness ceiling and the pixel ratio drawn, the paced rate, the shadow's
     *  cadence and whether the camera is moving. */
    governor: { get: () => ({ ...governor.state, ceiling: sharpnessCap, ratio: renderer.getPixelRatio() }),
      enumerable: true },
    /** T-4038: whether the sharpen pass is switched on, and whether it ran on the last frame. */
    sharpenState: { get: () => ({ on: sharpenOn, ...sharpen.stats }), enumerable: true },
    /** T-4174: whether Ultra is chosen, whether it is drawn now, and its frame's size. */
    ultraState: { get: () => ({ on: ultraOn, eligible: device.ultraEligible, drawn: ultraWanted({ on: ultraOn, detail: detailLevel, xr: renderer.xr.isPresenting }),
      streetMode, shadowMap: world.shadowRig?.mapSize ?? null, ...ultra.stats }), enumerable: true },
    /** T-4291 (H05): the people's budget in force: which (`id`: ultra, full, balanced or light),
     *  whether this device may take Ultra's, why not (`fallback`), the numbers the figures are
     *  drawn by now (`drawn`), the face pages' capacity, and the groom's heads this frame. */
    peopleBudget: { get: () => ({ id: peopleBudget?.id ?? detailLevel, ultra: !!peopleBudget?.ultra, eligible: !!peopleBudget?.eligible,
      fallback: peopleBudget?.fallback ?? null, portraits: { ...(peopleBudget?.portraits ?? {}) },
      drawn: humanPeopleBudget(detailLevel), hair: api.humans?.hairStats ?? null }), enumerable: true },
    /** T-4327 (People H42): what is drawn under load, on one reading — the drawing buffer's real
     *  size and the canvas it is stretched to (`upscaled` and its Settings `label` when fewer pixels
     *  are drawn than shown), the governor's state, the crowd's extra step and the people in it,
     *  how often the speaker in an open conversation and the people's distance bands are posed,
     *  and every scale, pace and crowd transition with the stager's waits (detail-stager.js). */
    motionGuard: { get: () => {
      const buffer = renderer.getDrawingBufferSize(new THREE.Vector2());
      const canvas = renderer.domElement;
      const state = governor.state, ratio = renderer.getPixelRatio();
      const budget = humanPeopleBudget(detailLevel);
      const speakers = nearbyMenu?.active ? (api.humans?.actors ?? [])
        .filter((a) => nearbyMenu.holds((page) => page.actor === a))
        .map((a) => ({ id: a.id, distance: a.distance, poseEvery: poseEveryAt(a.distance, budget) })) : [];
      const census = api.crowd?.census?.() ?? null;
      return {
        buffer: [buffer.x, buffer.y], css: [canvas.clientWidth, canvas.clientHeight], ratio, ceiling: sharpnessCap,
        upscaled: ratio < sharpnessCap - 1e-9, label: governorLine?.textContent ?? null,
        governor: state, crowdStep: census?.detailStep ?? 0,
        population: census ? { mid: census.mid, far: census.far, outdoors: census.outdoors, built: census.built } : null,
        poses: { speakers, bands: budget.strideM.map(([m, n]) => ({ from: m * budget.pixelScale, every: n })), until: budget.animateM },
        transitions: detailStager.report(),
      };
    }, enumerable: true },
    /** The ride in progress — phase, destination, distance left — live. */
    travelState: { get: () => travel?.state ?? { phase: 'idle' }, enumerable: true },
    /**
     * T-0115. What the level's shadow half actually DID to the scene, read off
     * the scene rather than off the table that asked for it — R-A1's rule about
     * assertions again: a gate that reads `DETAIL[level]` back is reading its
     * own intent, and the failure worth catching is a policy that reaches the
     * table and not the meshes. `casting` counts the furniture meshes still
     * drawn for the sun, so 0 is the claim `light` makes and anything else is
     * the bug — including a NEW furniture layer mounted outside the policy,
     * which is the way this will most likely be broken.
     */
    furnitureShadows: {
      get: () => {
        let meshes = 0;
        let casting = 0;
        // T-0127 — COUNTED, NOT ASSUMED. Before the per-mesh opt-out above, the
        // gate could read "every furniture mesh casts" as a single equality.
        // With an exemption in the layer that equality is false by design, so
        // the exempt meshes are counted here and the gate asserts
        // casting === meshes - groundHugging. A layer that silently stopped
        // casting would still fail; an exemption nobody declared cannot hide in
        // the difference.
        let groundHugging = 0;
        for (const name of FURNITURE_LAYERS) {
          const group = scene3d.getObjectByName(name);
          if (!group) continue;
          group.traverse((o) => {
            if (!o.isMesh) return;
            // The merged far batches are a BATCHING of these same meshes, not
            // furniture of their own, and they never cast (T-0146). Counting
            // them would put a non-caster into both sides of the bar
            // `casting === meshes - groundHugging` and quietly weaken it.
            if (o.userData.farMerged || o.userData.farWalkTops) return;
            meshes += 1;
            if (o.userData.groundHugging) groundHugging += 1;
            if (o.castShadow) casting += 1;
          });
        }
        return { layers: FURNITURE_LAYERS.slice(), meshes, casting, groundHugging };
      },
      enumerable: true,
    },
    /**
     * T-0150. What the level's REACH half did to the scene, read off the meshes
     * for the same reason `furnitureShadows` is: the failure worth catching is a
     * reach that reaches `DETAIL` and not the frame. `hidden` counts the
     * furniture meshes the reach is holding back at this instant, so it is a
     * function of WHERE THE VISITOR STANDS as well as of the level — 0 at every
     * level with a null reach, and 0 at `light` too if the whole town happens to
     * be inside it.
     */
    furnitureReach: {
      get: () => {
        let meshes = 0;
        let hidden = 0;
        for (const name of FURNITURE_LAYERS) {
          const group = scene3d.getObjectByName(name);
          if (!group) continue;
          group.traverse((o) => {
            if (!o.isMesh) return;
            if (o.userData.farMerged || o.userData.farWalkTops) return;
            meshes += 1;
            // `reachCulled` and not `!visible`: since T-0146 a chunk can also be
            // invisible because its cluster is being drawn as one mesh, and
            // reporting that as "the reach held it back" would make this
            // reading say `full` has a reach when it has none.
            if (o.userData.reachCulled) hidden += 1;
          });
        }
        return { reachM: furniture.reachM, layers: FURNITURE_LAYERS.slice(),
                 meshes, hidden, banked: furniture.spheres.length };
      },
      enumerable: true,
    },
    /**
     * T-0146. What the far merge is doing at this instant — clusters formed,
     * clusters merged in the frame just drawn, and the calls that saved. A
     * function of where the visitor stands, like `furnitureReach`: 0 merged in
     * a frame that is looking at a wall, and most of them merged down an axial
     * street. Read off the clusters rather than off the constants, for the
     * reason R-A1 gives above.
     */
    farMerge: { get: () => farMerge.state, enumerable: true },
    confidenceView: { get: () => confidence.enabled, enumerable: true },
    /** T-2113. Ticks the welcome let pass without drawing an unchanged town. */
    gateFramesHeld: { get: () => gateFrame.held, enumerable: true },
    controlBackend: { get: () => backends.name, enumerable: true },
    footprints: { get: () => footprints, enumerable: false },
    decks: { get: () => decks, enumerable: false },
    roadAid: { get: () => streets.legibilityAid, enumerable: true },
    brightness: { get: () => world.brightness, enumerable: true },
    exposure: { get: () => renderer.toneMappingExposure, enumerable: true },
    facadeWeathering: { get: () => buildings.weathering, enumerable: true },
    uploadRelease: { get: () => uploadReleaseState(), enumerable: true },
    canvasRelease: { get: () => canvasReleaseState(), enumerable: true },
    /** T-2548: GLBs banked for a detail switch — none on a phone. */
    bankedAssets: { get: () => loaded.bankedAssets, enumerable: true },
    /** T-2597: the boot pool, and the most GLB bytes it held unparsed at once. */
    bootPool: { get: () => loaded.bootPool, enumerable: true },
    /** T-3617: structures still drawing without a picture after every read, and the sheet asks. */
    texturesLost: { get: () => [...loaded.registry.values()].filter((r) => r.texturesLost?.length)
      .map((r) => ({ id: r.id, pictures: r.texturesLost })), enumerable: true },
    sheetRetries: { get: () => loaded.sheetRetries, enumerable: true },
  });
  // T-2732: Settings' dev-only Read frame pacing, for the reading T-2733 takes on
  // a phone. Mounted after the live readings above, which it drives and restores.
  mountPacingRead({ api, hud });

  // Optional census work may finish later; it cannot hold the street closed.
  await firstFrame;
  bootController.end('interaction');
  // Ground protection can replace terrain batches while later layers build.
  // Install the hooks only after the final startup geometry is in the scene.
  refreshGlessnerOcclusion();
  api.ready = true;
  // The low-power PC, 2026-12-17: from here the programs built after the boot that nobody has
  // drawn yet are read in the background (program-warm.js).
  api.programWarm?.afterBoot?.();
  if (YEAR === '1871' && paceGpu && restingFireLights && api.programWarm.active) {
    setTimeout(async () => {
      try {
        const { fireStreetVariants } = await import('./city-fire.js');
        if (!fireState.engine && !fireState.want) {
          await api.programWarm.rekey(fireStreetVariants(contextCity), { copiesOnly: true });
        }
      } catch { /* the first fire draw still builds its own materials */ }
    }, 12000);
  }
  // The owner's phone, 2026-12-02: 1871 at Light lets go of its layers' page pictures once the GPU
  // holds them, and again now and then for the ones a walk uploads later (upload-release.js).
  if (YEAR === '1871') {
    const freePictures = () => {
      if (api.detail !== 'light') return;
      for (const layer of [api.contextCity, api.railway, api.lots1871, api.trains1871, api.streetFurniture, api.tunnels1871]) {
        try { freeUploadedPictures(layer?.group, renderer); } catch (err) { console.warn('[pictures]', err); }
      }
    };
    freePictures();
    setInterval(freePictures, 20_000);
  }
  // Kevin, 2026-11-30: work that still holds a weak computer for a second or more (a Go to
  // across 1871, a long walk planned in 1812) shows a turning ring instead of a stopped page.
  // From here on: the boot has its own loading screen.
  api.freezeSpinner = createFreezeSpinner();
  setTimeout(() => peopleDirectory.ask(), 0);
  api.warmJaunts?.(); // T-3694
  if (!bootController.finish()) {
    api.ready = false;
    if (gateBtn) gateBtn.disabled = true;
    throw new Error('Boot readiness barrier failed');
  }
  // The next part of a story told in two places (an ending's `then`) opens its own scene by link.
  const linkedJaunt = params.get('jaunt');
  if (linkedJaunt && /^[a-z0-9-]+$/.test(linkedJaunt) && !api.jaunts.state?.jaunt) void api.jaunts.start(linkedJaunt);

  if (DEBUG) {
    console.info('[4D Chicago]', api.stats(), world.describe());
    if (problems.length) console.warn('[4D Chicago] problems:\n - ' + problems.join('\n - '));
  }
}

/**
 * Reduce the current drawing buffer to a small comparable signature: a mean, a
 * lit fraction, and a coarse grid of cell luminances. Small enough to hand back
 * over a debug protocol, specific enough that a shader change moves it.
 */
function readbackSignature(renderer, grid) {
  const gl = renderer.getContext();
  const w = renderer.domElement.width;
  const h = renderer.domElement.height;
  const px = new Uint8Array(w * h * 4);
  gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, px);

  const cells = new Array(grid * grid).fill(0);
  const counts = new Array(grid * grid).fill(0);
  let sum = 0;
  let lit = 0;
  let n = 0;
  for (let y = 0; y < h; y += 2) {
    const row = Math.min(grid - 1, ((h - 1 - y) * grid / h) | 0);   // readPixels is bottom-up
    for (let x = 0; x < w; x += 2) {
      const i = (y * w + x) * 4;
      const lum = 0.2126 * px[i] + 0.7152 * px[i + 1] + 0.0722 * px[i + 2];
      sum += lum;
      n++;
      if (lum > 8) lit++;
      const c = row * grid + Math.min(grid - 1, (x * grid / w) | 0);
      cells[c] += lum;
      counts[c]++;
    }
  }
  return {
    width: w,
    height: h,
    mean: sum / (n || 1),
    litFraction: lit / (n || 1),
    cells: cells.map((v, i) => Math.round(v / (counts[i] || 1))),
  };
}

/** Look up a named camera anchor in the scene file. */
function anchorFor(scene, id) {
  if (!id || !Array.isArray(scene?.anchors)) return null;
  return scene.anchors.find((a) => a.id === id) ?? null;
}
