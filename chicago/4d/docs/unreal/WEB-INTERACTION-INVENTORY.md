# Web navigation and interaction inventory (T-1475, step 1)

What a visitor can do in the web app, row by row, so the native app can match it.
[PARITY.md](PARITY.md) stays the tracker; this page is the detail behind its navigation,
search, card, confidence, settings and year rows.

- **Pinned revision:** `dev` at `0ba4175cb2b8ac1278552cc3845e8bef2e23e090`
  (2026-12-27 03:23 UTC). Both columns, web and native, describe that commit.
- **How it was read:** from the source of both renderers. Nothing here was played in a
  browser or in a packaged build, so a row is a lead to test against, not a receipt.
- **Refresh it** before closing a slice: the web app changes daily.
- Web paths are under `renderers/web/js/`. Native means `renderers/unreal/`.

**Status words**

| Word | Meaning |
|---|---|
| **Yes** / **Part** / **No** | The native app at the pin does this, does some of it, or does not |
| **Slice** | T-1475's own native work: map, search, place card, input focus. Planned, not evidence |
| **Next** | The one bounded successor T-1475 item 5 asks for: compass, map, travel, pace, time and year, confidence |
| **Later** | Stays on T-1356 until it has evidence or an owner-accepted deferral |

## Read first: where the two apps disagree

| Key or value | Web | Native at the pin | Why it matters |
|---|---|---|---|
| `R` | Interact: opens the Nearby list | Restarts the level | A web visitor pressing Interact loses their place |
| `Esc` | Lets go of the mouse, closes what is open, and with nothing open pauses (desktop) | Quits at once | Closing search or a card with `Esc` must not quit |
| `Space` | Inspects on foot, climbs in flight | Jumps | The web has no jump at all |
| Mouse | Click the scene to capture, `Esc` releases | Captured for good, no cursor | Search, map and cards need a cursor and a way back to walking |
| Walking speed | 4.47 m/s by default, `Shift` hurries | 3.0 m/s, no hurry | Walk times differ by half again |
| Highest step | 0.35 m | 0.40 m | A route the web refuses can be walked natively |
| Eye height | 1.68 m, adjustable 1.4 to 2.6 | About 1.60 m, fixed | Same-view comparisons need one eye |

Recommendation for the slice: `Esc` closes, then pauses; quitting is a choice on the pause
screen; restart moves off `R` and is also on that screen.

## 1. Movement and camera

| # | What the visitor can do | Web source | Native | Owner |
|---|---|---|---|---|
| 1.1 | Walk with `W A S D`; the arrows walk too | `controls/pointerlock.js` | Part: letters only | Later |
| 1.2 | Look with the mouse once the scene is clicked; `Esc` gives the cursor back | `controls/pointerlock.js` | Part: always captured | Slice (focus) |
| 1.3 | Turn without a mouse: `Z` left, `X` right, 1.6 rad/s | `controls/pointerlock.js` | No | Later |
| 1.4 | Hurry with `Shift` | `controls/pointerlock.js`, `travel-settings.js` | No | Next |
| 1.5 | Pick a pace: Walk, Run, Wagon, Horse. `P` cycles them; each has its own remembered speed (table below) | `move-modes.js`, `travel-settings.js`, `apps/move.js` | No | Next |
| 1.6 | Fly with `F`, `Space` up and `Q` down. Expert mode only; otherwise the key says so. 14 m/s, faster with height, 1.2 to 900 m up | `hud.js` (`flyByHand`), `travel-settings.js` | No | Later |
| 1.7 | Be stopped by buildings, fences, gates, people and water; walk on bridges, decks and plank walks | `walker.js`, `route.js` | Part: imported meshes collide; water, gates and the web's own layers do not exist natively | T-1358, T-1360 |
| 1.8 | Eye height, head bob, field of view 55 to 100, mouse sensitivity 0.2 to 3 | `hud.js`, `../index.html` | No | Later |
| 1.9 | Walk by touch: left thumb stick, right side looks, tap inspects, optional 30° snap turn | `controls/touch.js` | No | Later (no native touch target yet) |
| 1.10 | Walk by controller, detected on first press, remappable; it presses the keyboard's own keys | `controls/gamepad.js`, `controls/controller-profile.js` | No | Later |
| 1.11 | Look through a VR headset, or hold a phone up as a window using its location and compass | `controls/xr.js`, `controls/window.js` | No | Later |
| 1.12 | See yourself: Camera mode (`J`) cycles First person, Shoulder, Close, Follow, High, Orbit. **Dev preview and local copies only**, not production | `camera1835*.js`, `scene-loader.js` (`allowsWalkCamera`) | No | Later |

Ground speeds in metres a second (`travel-settings.js`). A hurry never passes the maximum.

| Pace | Default | Maximum | Hurry |
|---|---|---|---|
| Walk | 4.47 | 13.41 | × 2.28 |
| Run | 6.71 (floor 2.6) | 13.41 | × 1.6 |
| Wagon | 7.15 | 17.88 | none |
| Horse | 11.18 | 35.76 | × 1.7 |

## 2. Compass, street names and units

| # | What the visitor can do | Web source | Native | Owner |
|---|---|---|---|---|
| 2.1 | Read the heading: a ring tick, a 16-point direction and three digits, on the round instrument at top right | `navigation.js` | No | Next |
| 2.2 | Read where they are: "Then" (the scene year's street or address) and "Today" (the modern one), and the street they are approaching with its distance | `navigation.js`, `streets.js` | No | Next |
| 2.3 | Hide or show the compass, the map, street names and the target name (Expert mode, Settings › Show) | `hud.js`, `settings-app.js` | No | Next |
| 2.4 | Choose imperial (the default) or metric. Long distances turn to miles or kilometres | `hud.js` (`units`) | No | Slice (card and search distances); setting: Next |
| 2.5 | Arrange the round keys at the map: Fly, Street names, Sound, Expert, Camera, Report a bug, and shortcuts to apps | `instrument-ring.js` | No | Later |
| 2.6 | Open a small Google Street View of today from the same spot. Off by default, needs a network | `today-view.js` | No | Later |

## 3. Maps

| # | What the visitor can do | Web source | Native | Owner |
|---|---|---|---|---|
| 3.1 | Glance at the round inset: 112 px on a desktop, 92 px on a phone, about 8.15 m to the pixel. **North is always up**; the visitor's arrow turns, the map does not. The window follows the visitor and stops at the edge of the mapped ground | `navigation.js` | No | Slice (map and player marker); inset polish: Next |
| 3.2 | Open the full map with `M` or by clicking the inset. North up, live arrow (4 times a second) | `navigation.js`, `apps/map-view.js` | No | Slice |
| 3.3 | Switch between "Close up" (1.25 px to the metre, around you) and "Whole field". There is no free pan or zoom | `apps/map-view.js` | No | Slice |
| 3.4 | Tap a building: it is outlined and previewed with name, grade and distance. The name is never a raw id; an unnamed one reads "A building" | `apps/map-view.js` | No | Slice |
| 3.5 | From the preview, **Go** (by the visitor's travel choice) or **Guide me** | `apps/map-view.js`, `travel.js`, `guide-me.js` | No | Go as a jump: Slice, optional. Guide me: Next |
| 3.6 | See streets, water, footprints and shaded land; colour buildings by confidence, with stripes and hatching so colour is not the only cue | `navigation.js`, `apps/map-view.js` | No | Base map: Slice. Confidence colours: Next |
| 3.7 | See a Jaunt's route, a ride's route, the Guide me line, and places already found | `apps/map-view.js`, `met-found.js` | No | Later |
| 3.8 | Year extras: the 1871 transit lines, stops and trains; the 1904 block view | `navigation.js`, `apps/map-view.js` | No | Later |

## 4. Search (Go to)

`goto.js` still builds an older list, but that list is hidden. The Go to a visitor sees, from
`G`, Home or the arrival screen, is `welcome.js` inside the Navigator
(`apps/drawer-host.js`, `apps/jaunts-view.js`). **Match `welcome.js` and `destinations.js`.**

| # | What the visitor can do | Web source | Native | Owner |
|---|---|---|---|---|
| 4.1 | Search places, businesses and people by name. Case and accents do not matter | `destinations.js`, `welcome.js` | No | Slice (places first) |
| 4.2 | Type without walking: the town ignores keys while a field, card or panel has the keyboard, and held keys are dropped when it takes over | `controls/keyboard.js` | No | Slice |
| 4.3 | Filter by kind. A kind with nothing in it is not offered | `destinations.js`, `welcome.js` | No | Next |
| 4.4 | Sort by Nearest (the default), Furthest, Address, Name or Owner | `destinations.js` | No | Nearest: Slice. Others: Next |
| 4.5 | See each result's distance and direction, 40 at a time, then "More places" | `welcome.js`, `goto.js` (helpers) | No | Slice |
| 4.6 | Be told plainly when nothing matches: "No matching places. Try another name or kind." | `welcome.js` | No | Slice |
| 4.7 | See a place with no known location listed but not selectable: "no known starting place" | `welcome.js` | No | Slice |
| 4.8 | Be told a result is hidden: "Reconstructed is hidden in the Confidence view, so it is not drawn in the town now." | `goto.js` (`hiddenReason`) | No | Next, with confidence |
| 4.9 | Start from quick tiles for the scene's viewpoints | `welcome.js` | No | Later |
| 4.10 | Choose photographs and be set down where the camera stood | `destinations.js`, `welcome.js` | No | Later |

## 5. Travel and guidance

| # | What the visitor can do | Web source | Native | Owner |
|---|---|---|---|---|
| 5.1 | Choose what picking a place does: Teleport (the default), Ride there, Fly over (Expert), Guide me | `move-modes.js`, `hud.js` | No | Teleport: Slice, optional. Rest: Next |
| 5.2 | Arrive facing the building with all of it in the part of the screen the card leaves free | `main.js` (`framing`, `freeRegion`) | No | Slice, if it offers a jump |
| 5.3 | Ride a walkable route at the chosen pace, with a banner naming the place, the distance and Stop | `travel.js`, `route.js` | No | Next |
| 5.4 | Stop a ride by moving. Looking around does not stop it at once | `travel.js` | No | Next |
| 5.5 | Be told when a ride fails: "The route is blocked. Stopped here — choose another destination or Go instantly." With no way on foot it takes a boat, else flies, and says so | `travel.js` | No | Next |
| 5.6 | Walk it yourself with Guide me: an arrow, a distance and a line, re-planned after straying 14 m | `guide-me.js` | No | Next |
| 5.7 | Follow a person through town | `follow.js` | No | Later |

`route.js` has no renderer in it and runs in node, so its paths can check native travel.

## 6. Selecting a place, and Interact

| # | What the visitor can do | Web source | Native | Owner |
|---|---|---|---|---|
| 6.1 | See the name of what the crosshair is on | `target-tag.js` | No | Slice |
| 6.2 | Inspect it with a click, a tap, `E`, or `Space` on foot. Nothing there says "Nothing there. Try a person or a building." | `main.js` (`inspectHit`) | No | Slice |
| 6.3 | Let it go with `Esc`, Back, a click on the town, or by selecting the same thing again. A new selection replaces the old card and opens on Overview | `main.js`, `apps/inspect-view.js` | No | Slice |
| 6.4 | Press `R` for the Nearby list: gates, doors, people, horses, vehicles. `1` to `9` choose; an action that cannot happen gives its reason | `interact.js`, `nearby-menu.js` | No | Later |
| 6.5 | Outline and door-glow cues for things that can be used | `use-outline.js` | No | Later |
| 6.6 | Walk through opened doors into furnished rooms | `interior-entry.js` | No | Later |

## 7. Information, sources and confidence

`popup.js` is no longer a building's card. A building opens in the Navigator's **Inspect**
app (`apps/inspect-view.js`), which borrows sections from it. The floating card remains for
streets, trees, railways and other things Inspect does not show.

| # | What the visitor can read | Web source | Native | Owner |
|---|---|---|---|---|
| 7.1 | Overview: name, address, picture, status, a summary, key facts, who lived there, a confidence meter | `apps/inspect-view.js` | No | Slice: name, address, status, facts |
| 7.2 | A grade beside every fact: attested, inferred or reconstructed, in words as well as colour | `apps/inspect-view.js`, `popup.js` | No | Slice |
| 7.3 | Whether the model shows the fact at all: "not built" or "not modelled from this" | `popup.js`, `geometry.js` | No | Slice. The native model may differ, so do not copy the web's marks unchecked |
| 7.4 | Sources, by title, grouped by grade, with a link and an archived copy or "not archived" | `inspect-sources.js`, `citations.js` | No | Slice |
| 7.5 | Gaps said as gaps: "No citations in this record — that is itself a finding.", "No source is named for this one." | `citations.js`, `strings/inspect-sources.js` | No | Slice |
| 7.6 | "Under review", with the record's own reason, wherever `review_required` is set | `popup.js` | No (flags are kept in the imported sidecars) | Slice |
| 7.7 | Liberties taken. An empty list reads "No liberties are written down for this building. That does not mean none were taken."; a failed load says so instead | `inspect-sources.js`, `liberties.js` | No | Next |
| 7.8 | People, Photos, and in Expert mode Design, Timeline, Details and Research tabs | `apps/inspect-view.js` | No | Later |
| 7.9 | Colour the town by confidence with `C` or the Confidence app (both Expert mode): Normal, By grade, Attested only, X-ray, and show, hide, tint or fade each grade | `confidence.js`, `apps/confidence-view.js`, `confidence-presets.js` | No | Next |

The web's Research section links to dossiers in the repository. The native card must not
ship or link those private files: use only fields present in the packaged sidecars.

## 8. Reset, return and shared views

| # | What the visitor can do | Web source | Native | Owner |
|---|---|---|---|---|
| 8.1 | Return to a known spot. **The web has no reset key**: the nearest are Go to a viewpoint, or reloading | `welcome.js`, `destinations.js` | Yes: `R` restarts at the spawn | Slice: keep it, off `R` |
| 8.2 | Save a view as a picture and a link with place, direction, season and hour. 1812, 1835 and 1904 only | `moment.js`, `moment-view.js` | No | Later |
| 8.3 | Open a link straight to a building, viewpoint, app or teacher's route | `nav-link.js`, `teacher-route.js` | No | Later |
| 8.4 | Look back at places, people and jaunts in the Log book, and at things collected in the Pack | `apps/logbook-view.js`, `apps/pack-view.js` | No | Later |

## 9. Menus, settings and help

| # | What the visitor can do | Web source | Native | Owner |
|---|---|---|---|---|
| 9.1 | Open the Navigator with `N` or `Tab`; `1` to `9` open its apps: Home, Jaunts, Go to, Roam, Inspect (Expert), People, Map, Log book, Pack, Confidence (Expert), Guide, Settings | `navigator.js`, `nav-rail.js`, `apps/index.js` | No | Later. Do not build menus for apps that do not exist |
| 9.2 | Pause with `Esc` when nothing is open (desktop) and resume the same way | `navigator.js` | No | Slice |
| 9.3 | Quit | Closing the page | Yes: `Esc`, with no warning | Slice: from the pause screen |
| 9.4 | Turn on Expert mode. It reveals flying, Inspect, Confidence and the Show, Look and What's new settings. Off by default | `researcher.js` | No | Later: decide whether native has one |
| 9.5 | Search the settings: Display, You, Show, Look, Graphics, Sound, About, What's new, Expert. Choices are remembered on the device | `settings-app.js`, `settings-search.js` | No (engine defaults only) | Later |
| 9.6 | Set graphics quality: Auto, or detail, sharpness, frame pacing and antialiasing by hand | `hud.js`, `settings-app.js` | No | T-1358 presets |
| 9.7 | Set season, weather, people, street trees and lot lines (Expert, Settings › Show) | `settings-app.js` | No | Later, with those layers |
| 9.8 | See the controls for the device in use (`H` or `?`; `K` for a controller), a glossary, and a ten-step tour | `apps/guide-view.js`, `tour.js` | Part: one line of controls | Slice: list every native key |
| 9.9 | Accessibility: text size to 200 %, light or dark, reduced motion, letter keys off, live announcements, focus returned on close, English or Spanish | `motion.js`, `letter-keys.js`, `language.js`, `settings-app.js` | No | Slice: readable text, visible focus. Rest: Later |
| 9.10 | Report a bug, with a picture if wanted | `bug-report.js` | No | Later |

## 10. Time and year

| # | What the visitor can do | Web source | Native | Owner |
|---|---|---|---|---|
| 10.1 | See the year | `hud.js` | Yes: on screen, from the level's own name (`Slice1904`, `Year1893_downtown`); a level that names no year shows none | Done; add the full scene date: Next |
| 10.2 | Change the hour with `T` or the year chip: run or hold the clock at 1, 10, 60, 300 or 900 times, step 15 minutes, or drag through the day | `time-nav.js`, `time-nav-view.js` | No | Next |
| 10.3 | Change the season. Hour and season are viewing choices; the record keeps its own date | `time-nav-view.js`, `season.js` | No | Later |
| 10.4 | Jump to another year after a DEPART or CANCEL question: 1812, 1835, 1871, 1904, and between the two 1893 districts | `apps/jump-view.js`, `recall.js` | No: one level per year, chosen before launch | Next |
| 10.5 | Land on the same ground in the other year, moved to the nearest open spot if something stands there | `moment.js`, `main.js` (`restoreMoment`) | No | Next |
| 10.6 | Go back to the Observatory to choose any year, 1933 included | `recall.js`, `../portal/index.html` | No | Later |

Same-ground landing does not work for 1871 at the pin: `jumpHref` returns the plain page
because `MOMENT_YEARS` leaves 1871 out, so that jump uses the year's ordinary arrival.
Confirmed by calling the function; do not copy the gap.

## 11. Guided and shared activities

All **No** natively and all **Later**. Listed so none is lost.

| Activity | Web source |
|---|---|
| Jaunts and treks: guided walks with narration, music, choices and staged scenes | `jaunts.js`, `jaunt-panel.js`, `trek.js`, `narration.js` |
| The three 1871 roams: before, during and after the fire | `apps/roam.js`, `fire-clock.js` |
| Talking with people: greet, hear a story, ask a question | `interact.js`, `stand-ins.js`, `life-story.js` |
| Riding and driving horses, wagons, boats, horse cars and trains; `V` changes the view | `riding.js`, `transport-interactions.js`, `boat-pilot.js`, `transit-ride.js`, `train-ride-1871.js`, `drive-view.js` |
| Documents to read where they lie; the photo hunt | `readables.js`, `photo-hunt.js` |
| Classes, a teacher's route, and the on-site Prairie Avenue tour | `class-together.js`, `teacher-route.js`, `onsite.js` |

## 12. Research and community views: entry points

PARITY.md asks T-1475 to list these. None exists natively; the native views are **Later**.

| View | How a visitor gets there | Web source |
|---|---|---|
| Residents and households, including Native, Métis and Black residents. Records marked `review_required` carry that mark to the card | People app; a building's People tab | `residents.js`, `apps/people-view.js`, `people-directory.js`, `person-card.js` |
| Businesses, including Black-owned ones | People app (1835); Go to › businesses; a building's card | `businesses.js`, `destinations.js` |
| City census and population | Guide › About this destination | `census.js`, `population.js` |
| Sources, grades, liberties, exclusions and uncertain cases | Guide › About this destination; a building's Sources tab | `evidence.js`, `liberties.js`, `inspect-sources.js` |
| Ground, plants and animals | Guide › About this destination | `evidence.js`, `plants.js`, `fauna.js` |

Human figures may be drawn, through the portable-human files alone: the owner lifted the earlier
rule on 2026-10-16 (`AGENTS.md`, [PARITY.md](PARITY.md)). The native app of 1835 draws the people who are
out of doors along Lake Street ([TILES.md](TILES.md), "The people in the engine"); none of the views
above opens from them yet.

## What the T-1475 slice should prove

Taken from the **Slice** rows, in the order a tester would meet them:

1. Open search, type a name containing `w`, `a`, `s`, `d` and `r`, and the walker does not
   move or restart (4.2).
2. A name that matches nothing says so; a place with no location cannot be chosen (4.6, 4.7).
3. Choose a place, see it on a north-up map with a turning player marker (3.1 to 3.4).
4. Open its card: grade in words, sources, "Under review" with its reason (7.1 to 7.6).
   Try one record with no sources.
5. Select a second place: nothing from the first remains (6.3).
6. `Esc` closes the card, returns the mouse to walking, and does not quit (1.2, 9.2, 9.3).
7. Repeat at two window sizes. If a jump to a place is offered, keep it out of the walking
   test: `-ChicagoWalkTest` must still pass by walking.
