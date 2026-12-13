# T-4176 Mac shoot kit: "Chicago's past. Your move." trailer

The cut intercuts the four years (Kevin, 12 Dec 2:44 PM); the beat sheet in the plan doc says where each shot lands.
The burnt-records shots (t01-t03, t19) are one beat, not the spine.

Shoot on the Mac GPU with Ultra on, 1920x1080, 24 fps, using the T-4104 filming copy
(`tools/site_films/t4104/site_films.mjs` from branch films-4104-out, with `q.py`), one browser at a time:
`node tools/site_films/t4104/site_films.mjs --year Y --ctl /tmp/sfY --view 1920x1080 --gpu` (PW_CHANNEL=chrome).
Ultra (PR 2896): load with `?ultra=1` (or localStorage `chicago4d.settings` = `{detail:'full', ultra:true}` before load), or after ready `await page.evaluate(() => window.__chicago4d.setUltra(true))` with detail at Full. Check `window.__chicago4d.ultraState` shows `drawn: true, shadowMap: 6144`. Headed Chrome on the real GPU, not SwiftShader. Costs ~100 MB GPU at 1920x1200 + ~84 MB shadow map; 4K costs more. Reflections show most on the 1835/1871 river shots, corner shade in close street shots. Raw films go to branch films-4176-out
under scratch/films-4176/films/, with a 3x4 contact sheet per film.

Rules for every take: name cards and target tag off; 8-12 settle steps; check each film frame by frame
for anything popping in or out (people, masts, ropes, signs, trees) and for anyone standing inside a plant
or wall; retake if so. Close, low, sweeping drone moves are wanted (Kevin): keep the camera moving.

Common fire setup (1871): `await api.fireRoam.open({at:'<ISO>', rate:1}); await api.fire.set('<ISO>',{rate:1, light:true}); api.nameCards.setShown(false); api.targetTag?.setTagShown?.(false);` then 20 steps.

Orbit track (a drone arc round a point; replace C, H0, SW, R0, R1, A0, A1, LH):
```js
const sm = t => t*t*(3-2*t), k = sm(u);
return { e: C[0], n: C[1], heading: H0 + SW*k, offset: { back: R0+(R1-R0)*k, side: 0, alt: A0+(A1-A0)*k }, look_h: LH };
```

## 1871 evening (8 Oct)
| id | hour | job |
|---|---|---|
| t01-night-push | 20:40 | 9 s spline, keys (980,-900,240 look 476,-349,420) (760,-640,140 look 476,-349,90) (560,-430,40 look 476,-349,34). Stars first, tilt down to the Court House. Keep the far yellow-green tree band out of frame. |
| t02-courthouse-dusk | 18:30 | 8 s spline abs, keys (560,-250,2.2) (545,-268,2.6) (530,-286,3.0), all looking at (476,-349,18). |
| t03-dekoven | 20:30 | 7 s spline abs, keys (-300,-1905,2) (-303,-1910,2) (-306,-1915,2), look (-321,-1930,2.5). Lamp-lit windows, no fire yet. |
| t05-river-golden | 17:30 | 8 s spline, low drone over the main river toward Clark St bridge (576,61): (760,62,6 look 576,61,6) (690,58,4.5 look 560,62,6) (625,66,4 look 520,64,5). Check masts and rigging never pop. |
| t10-green-room | 20:00 | Find the nearest outdoor person to the Green Room door (779.6,-555.7); 6 s slow push from 3 m to 1.4 m in front of them at eye height. Full-detail face. |
| t11-observatory | 20:20 | 9 s orbit track: C (2262,-6113), H0 200, SW 90, R0 55, R1 32, A0 32, A1 18, LH 14. |

## 1871 fire night
| id | hour | job |
|---|---|---|
| t12-barn-flame | 8 Oct 21:08 | 6 s spline abs, (-300,-1975,2.2) (-303,-1965,2.0) (-306,-1955,1.9), look (-319,-1927,4). |
| t13-barn-air | 8 Oct 21:30 | 8 s spline, descending drone (-150,-1750,120) (-230,-1840,60) (-280,-1890,25), look (-321,-1930,8). |
| t14-sparks-roofs | 8 Oct 23:00 | 7 s fast glide NE (downwind) at roof height, ~15 m: (-120,-1350,16 look 60,-1150,12) (-40,-1260,15) (40,-1170,14 look 220,-980,10). Move it to where the fire front is if no flames show. |
| t15-firemen | 8 Oct 21:35 | Retake 1871-fire-firemen exactly (helpers/jobs/fire.json). |
| t16-bridge-crowds | 9 Oct 01:30 | 7 s spline abs on the Rush/State bridge approach (822,262,3 look 812,150,8) moving 10 m south. Wait for the crowd to fill the deck before rolling. |
| t17-ships-burning | 9 Oct 02:00 | 8 s low drone along the river westward: (820,70,8 look 600,55,8) (740,64,6) (660,60,5 look 500,58,6). |
| t18-collapse | 9 Oct 02:20-02:40 | Locked-off mid-distance on a front as it falls in pieces (near Crosby's, 744.6,-384.9). Find the minute it falls (fire-collapse), start 3 s before. |
| t19-courthouse-cupola | 9 Oct 01:50 | 7 s low push up: (585,-410,6 look 520,-328,30) to (540,-370,5 look 476,-349,40). Flames in the windows. |
| t20-water-tower | 9 Oct 03:30 | 9 s orbit track: C (1125,1147), H0 220, SW 70, R0 60, R1 40, A0 22, A1 10, LH 20. |
| t21-lake | 9 Oct 05:30 | 7 s behind people at the lake (1425,838,2 look 1520,830,3). Use a moment when people are in the water; if none wade, say so. |
| t22-city-air | 9 Oct 01:30 | 10 s high banking drone over the burning city: (1600,-1200,260 look 500,-300,0) (1200,-700,200) (900,-300,150 look 300,-200,0). |
| t26-morning-rain | 10 Oct 06:30 | After-fire roam, rain on: slow low push through the burnt district by the Court House shell. |

## 1812 (16 Aug, the burning)
t23-fort-flyover: goto-stop 'battle-of-fort-dearborn' / 'the-burning' (goto-stop.js), let the burn run until most roofs
are alight (~40 s of stage clock), then 8 s orbit track: C (1150,218), H0 150, SW 140, R0 70, R1 24, A0 30, A1 14,
LH 6. Flames stay 12-20 m from the lens; pass through the smoke. Kevin's ask: at least one CLOSE flyover.

## 1835 and 1904 reshoots (Kevin's two)
- 1835-forks-fly retake: the river flyover with the schooners; check every frame that no rope or ratline pops (fixed on
  branch claude/project-thread-8q6u30; shoot from that branch or from dev once PR 2891 merges).
- 1904-night-people retake: helpers/jobs/night.json at 15 Oct 1904 19:00; nobody may stand in a shrub or the linden at 1730 Prairie.
- t25-lightning (1904, 15 Oct 20:30): weather manual, rain 0.95, wind 7 from 225, overcast; `api.weather.lightning.strikeNow(700)`
  timed to land mid-shot; 8 s spline abs (1405.5,-3220,1.75) to (1404.5,-3232,1.75), look (1395,-3250,4).

## Rides, sweeping (Kevin, 12 Dec 2:38 PM: "I liked the side the train views from before too also show the best sweeping views of driving the best boat and best horse train ride with great view maybe crossing bridge over river")
- t27-train-side: keep the T-4121 side views of the IC express on the lake-front trestle (1871-lakefront-train, 1871-train-ride from films-4121-out), and add a drone that tracks alongside the moving train at 10-15 m out over the water, rising to 30 m as it passes (track job on the engine, offset back -5 side 14 alt 4 to back 10 side 22 alt 30).
- t28-steamer-helm: at the helm of the finest boat we can drive: a sidewheel steamer if `api.pilot.take` accepts one (vessels_1871 kind sidewheeler), else a three-masted schooner or the big propeller Navarino; 8 s on the main river heading for a swing bridge as it opens, then a drone pull-back and rise off the stern to show the river and the city (two takes: helm POV and the pull-back).
- t29-horse-car-bridge: a Clark Street horse car crossing the Clark Street swing bridge (576,61) from the north bank; drone track beside it at 6-10 m, swinging out over the river to look back at the car on the bridge with the masts and the city behind. Late-afternoon light, 8 Oct about 16:30.

## Across the years, intercut (Kevin, 12 Dec 2:42-2:44 PM: show the scope of all four years, cut across them for tension)
- t30-fort-sunrise (1812, 15 Aug 05:40, the day before): orbit track C (1150,218), H0 240, SW 80, R0 120, R1 70, A0 60, A1 25, LH 8. Calm flag, river mouth, sentries. Mirrors t23 for the match cut.
- t31-garrison-column (1812, 15 Aug 09:00): jaunt battle-of-fort-dearborn, the march-out stop; low drone ahead of the column at 3-4 m, pulling back as it comes.
- t32-lake-street-1835 (1835, summer 11:00): 8 s low glide down Lake St among wagons and people, ending on the river and schooners. Retake check: no rope pops.
- t33-river-moon-1835 (1835, evening, moon up): locked-off wide of the river mouth with the moon rising; 6 s slow push.
- t34-prairie-glide-1904 (1904, 15 Oct 16:30): 9 s glide up Prairie Ave at 5-8 m from 1700 past 1730 to Glessner (1800), golden light, carriages moving.
- t35-brougham-1904 (1904, same light): drive a brougham (api.pilot.take on a carriage), 6 s driver POV then a drone pull-back over the horses.
- t36-snow-1904 (1904, January, snow on): 6 s still-ish push on Prairie Ave lamps in falling snow (the "every year has its night" beat).
- t37-fort-roof-falls (1812, the burning, late): the blockhouse roof falling in, locked-off at 25 m; start 3 s before it goes.
- t38-fort-ashes (1812, 17 Aug 07:00): smoke drifting over the burnt fort, slow high pull-back to the lake. Cuts against t26 (1871 morning rain).
