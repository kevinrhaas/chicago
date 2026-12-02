# Browser-only classroom work

Owner request, 18 November 2026; delivery tracked by T-3656, T-3657 and T-3658
in PR #2197.
The source is the owner's “4D Chicago: features that would make it compelling”
list dated 17 November. This records the whole list without treating every item
as delivered in the first implementation.

## First delivery

Parallel work on **2–5**: an on-demand photo and public moment link, a local
field notebook, optional evidence-based reflection at a jaunt's ending, and
printable lesson guides. These use existing static hosting, with no new server
or service activation. Print-to-PDF uses the browser; downloadable notebooks
are files the student chooses to hand in, not automatic submissions.

The owner's priority correction is explicit: **1 is lower priority**. Keep
Jump in the Navigator and keep replacing the current document as the default.
If an additional session is offered later, explain the choice between releasing
the current world and opening another tab. A browser controls whether that is a
tab or window. A hidden or paused tab still holds GPU resources; it is not a
released session. Same-ground transfer also requires destination bounds and
ground validation. Do not preload multiple years to implement it.

## Photo hunt and accessibility in the same delivery

T-3657 and T-3658 add **7** and a bounded first slice of **10** to the same
classroom PR: a five-photo hunt in 1904, native browser magnification/panning in the
Navigator, keyboard-safe picture dialogs, and a visible rail Tab stop while Move or
Jump is open. The combined PR #2197 merged to DEV after its source and renderer gates
passed. Keyboard ownership
also keeps arrows and Space with focused controls and releases held world movement
when focus enters a reader. The earlier draft PR #2199 is superseded by #2197.
The hunt reuses five photographs of four places, with a daily order and shared date,
and reveals their recorded dates rather than treating them as photographs taken in 1904.

## Next separate delivery: one source investigation

T-3663 uses the existing *Gossip or Printed Notice?* route and its five tellings.
**Make your case** stays collapsed until requested and preserves the general reflection.
It displays our readings of two newspaper transcriptions, with dates, locators,
citations and uncertainty. The lost sale figure remains lost; the Springfield building
is an inference. Save keeps the student's chosen support and answer with both readings
in the existing notebook. No new account, service, route or source image is involved.
This separate implementation follows the merged first delivery and still requires
its own complete release gates in PR #2205.

T-3678 generalizes it: a small case table names each case's jaunt, year, readings and
evidence, and four more completed outings offer one (1812 twice, 1835, 1904). Each case is
refused unless every named claim is still cited, visited and graded as recorded.
`docs/RESEARCH/investigations-3678.md` records each case's evidence and why it conflicts.

T-3693 adds the 1871 case jaunt *Who Started the Fire?* to that table. It compares four
accounts, each the telling's own cited claim on the stop that cites it: Catherine O'Leary's
testimony, Sullivan's affidavit, the Board's finding and the Tribune's account of Richard
Bales's case against Sullivan. Its four student tellings offer it; the 18+ telling, like the
other later cases', does not.

## Teacher routes (item 11)

T-3672 adds a teacher's own route without a server, account or upload. In Guide ›
For teachers, *Make a route for your class* starts from a jaunt (its buildings and
viewpoints, in order; the jaunt itself stays startable) or from places and people found
by name in the year the teacher is in. Each stop may carry a note and a question of up to
280 characters; the title is up to 80; a route holds up to 20 stops. The route is one
object (`renderers/web/js/teacher-route.js`): a `?route=` link carries it as base64url of
compact UTF-8 JSON, bounded to 6,000 characters, and a downloaded route file carries the
same object in readable JSON for the teacher to open again and change.

A student who opens the link lands in that year with the Route panel pinned above the
Jaunts list: stops in order, Go there for each (a person found in town, else at the house
they live or work in, else their card), and the teacher's note and question labelled as
the teacher's words, drawn as text only. Answers save to the field notebook under the
route's and stop's names; its existing download or print is how they are handed in. A
malformed or over-long link lands in the town with a message; a link for another year
names that year and offers its link; ids this town does not hold are dropped and counted.
Nothing about the route is recorded or sent anywhere.

## Disposition of all twenty items

| # | Feature | Delivery / next step |
|---|---|---|
| 1 | Same spot, another year | T-3669 (owner, 19 November: "finish the rest of the top 5"): Jump carries the ground you stand on, your facing, season and hour to the far year by the moment link's bounded fields plus `via=jump&from=`. The far page validates against its own coverage and obstruction map: open ground keeps the spot, built-over or flooded ground moves to the nearest open ground within 24 m and says how far, and ground outside its town leaves that year's own Welcome and says so. Still one document replaced per Jump; nothing preloaded. |
| 2 | Photo and share a moment | First delivery: bounded capture of the existing frame; stamped PNG and validated public view link. No notes, credentials or private identifiers in links. |
| 3 | Field notebook | First delivery: browser-local notes, chosen photos, people and citations; explicit deletion and portable/print export. No teacher upload service. |
| 4 | Understanding checks | T-3670: each of the three questions now has one answer the jaunt's own data settles, asked in the guide's voice at each band: where on the walk we heard the claim, who on the walk told us (the stop's one host), and how sure we can be (its grade). A "which source" question was tried and dropped on the owner's reading: a citation is not something a student can recall, and the record behind a line can differ from the book the telling echoes. Each question quotes the line the walk actually said, and the record behind it waits under "Where does this come from?" with where we read it. A sweep of all 240 tellings found 1,846 of 4,528 stop records were never said aloud at their stop; those are never quizzed now (`heardLine`, enforced in `test_jaunt_understanding.mjs`), and two loosely retold 3-5 tellings get no check rather than a wrong one. Every option is a real stop, person or grade from the jaunt, so a wrong option is never an invented fact; retry is unlimited and "Show me the answer" follows two tries. Nothing is scored or stored; the own-words reflection remains under each question. |
| 5 | Lesson guides | First delivery: current catalog groups, document tasks, discussion and suggested standards connections; preserve source type and provenance. |
| 6 | Class codes and teacher view | T-3778 (Stage 1, behind `cloudFeatures`): Guide › For teachers › Your classes makes a class (name and year group) with a six-character join code (no vowels or look-alike characters, good for 30 days, renewable); Settings › About › Your class takes the code once and holds on every device the student signs in on. The teacher's page lists who joined, when each was last in, and how many hand-ins and reflections each has, with each student's work; CSV and print. A hand-in is the student's choice of one notebook entry (Hand in, again after an edit, Take back); a jaunt's check can now be saved to the notebook as a reflection. The teacher removes a student or closes the class, which deletes it with everything handed in (the school agreement). Rules: only the teacher reads the roster and hand-ins, a student only their own; never from a sign-in with the email alone. One class per student; no grades, scores or rankings. T-3934 (the owner, 2026-12-01, "Teachers you approve"): only a teacher the owner or an admin approved makes a class; anyone else sees Ask to teach (their school and a note) and is approved from the launch page's Admin sheet. T-3943: the class's year group holds its students' reading age (grades 3-5 at 8-10, 6-8 at 11-13, 9-10 at 14-15, 11-12 at 16-17; an adult class sets none), so a student in a class never sees an 18+ telling; Settings says the class set it. |
| 7 | Where and when? | T-3657 implemented the 1904 hunt: five licensed photographs, deterministic daily/shareable order, ground-distance scores, source/date reveals and bounded local progress. T-3677 adds **1835**: three prints and drawings of the Green Tree Tavern (Andreas 1884, Kurz & Allison 1893, Trowbridge 1902), a shorter honest set, with its own link (`year=` must name it), daily order and saved record; 1904's are unchanged. Each reveal says what the picture is and when it was made; none is called a photograph. T-3764 adds **1812** (four prints of the Kinzie house; Lossing 1869 and Sarony/Currey 1912 are drawn from the river, so those two rounds are guessed from a boat and have no Visit) and **1871** (three stereograph halves: the Chamber of Commerce before the fire, the Water Works and the Ogden house just after it; the Court House, Tremont House and O'Leary cameras stand inside a footprint the pre-fire town builds, so they stay out), each with the copy its camera was solved on now held. No leaderboard service. |
| 8 | Mysteries with sources | T-3663: the Gossip case (two cited newspaper readings). T-3678: a case table drives it, with four more cases built only from each jaunt's own cited claims: where the 1812 attack began, who bought Du Sable's trading post (1812), where Eliza Chappel's school met (1835) and whether the 1893 bronze shows what happened (1904). T-3693 adds who started the 1871 fire. T-3765 adds one more case in each year, again from each jaunt's own cited claims: where Fort Dearborn's blockhouses stood (the 1808 drawing against Wau-Bun, 1812), whether the South Branch bridge was floating logs or a bridge on bents (1835), which South Side building burned first (1871) and what a ghost tour's story of Richardson can and cannot show (1904). Student bands; the 18+ tellings are left out of the later cases. Claim, chosen support, uncertainty and ungraded review, saved to Notebook only on request. No invented witnesses, engine or service. |
| 9 | Play a part | T-3679 first delivery: three role jaunts on the existing engine, each with two route-changing choices and four endings. *Errands Before the March* (1812, Errands): a runner of the settlement carries the evacuation order of August 1812 and ends on the eve of the march, with no fighting told. *Apprentice at the Democrat* (1835, Work): the paper's new apprentice carries the 1 July number round the town. *Ice for Prairie Avenue* (1904, Work): an iceman's helper finds the right door at 1800 Prairie. Every grade band and 18+ telling built; the roles, choices and endings are reconstructed (L-play-a-part-3679). T-3766 (2026-11-26, "finish these for all years"): four more, one in every year. *A Message for the Opera House* (1871, Errands): the Sherman House's messenger carries a note to Crosby's on the afternoon of 8 October 1871 and ends at dusk, before the fire. *Water for the Garrison* (1812, Errands): a water carrier's round on the morning of 14 August 1812, the day before the march. *A Parcel Across the River* (1835, Errands): the Sauganash's errand runner finds a traveller across the South Branch. *Flowers for Prairie Avenue* (1904, Work): a florist's runner takes four orders to the houses of four of the avenue's notable women. Every grade band and 18+ telling built (L-play-a-part-3766). |
| 10 | Accessibility | T-3658 first slice (Navigator zoom, keyboard picture viewers, rail Tab stop), then T-3671 the full pass toward WCAG 2.1 AA: keyboard and screen-reader paths through every menu, Settings tab, jaunt and card; Text size to 200 %; contrast and focus ring in every appearance; grades told by shape as well as colour; narration transcripts and Pause; Settings › Look › Motion and Letter keys. Criterion by criterion with its tests and the known gaps (the canvas itself; no physical screen-reader run yet): docs/ACCESSIBILITY.md. No third-party audit or legal conformance claim. |
| 11 | Assign/build a jaunt | T-3672 implemented the browser-only subset: Guide › For teachers builds a route from a jaunt or from one year's buildings, viewpoints and people (up to 20 stops, a note and a question each), as one bounded `?route=` link and a reopenable route file; the student's Route panel in Jaunts gives Go there per stop, shows the teacher's words as theirs, and saves answers to the local field notebook. T-3779 (behind `cloudFeatures`): a signed-in teacher saves routes to their account (`users/<uid>/routes`; open, rename, duplicate, delete) and **Assign to** one of their classes (`classes/<id>/routes`); class members find them under *From your teacher* at the top of Jaunts (a route for another year links there), and saving an answer to an assigned route also hands it in, with the route and stop it answers, so the teacher's class card lists each stop's question with every student's answer, no download. Taking a route back leaves the answers; closing the class deletes both. Routes are built in 1871 too. The `?route=` link and file still work with no account. |
| 12 | Classroom/Clever/Canvas | T-3928, the first step: **Share with your class** on a route's share link, each saved route and each lesson guide (its jaunt, as a route that holds the jaunt alone) opens Google Classroom's or Microsoft Teams' own public share page in a new tab with the link and its title, where the teacher picks the class and posts it; **Copy for Canvas or Schoology** puts the title and link on the clipboard. Nothing is sent to either provider by the app. Still deferred: a Classroom add-on with one-click sign-in and grade sync (Google's review), Clever or ClassLink sign-in (a district signs up), LTI for Canvas. |
| 13 | Follow the teacher | T-3780, behind `cloudFeatures`: on a class's card the teacher presses **Bring the class here**, which writes where they stand (the year, the spot on the ground, which way they face, the place's name) to `classes/<id>/live/lead`; never from the air. A student turns on **Go with my teacher** in Jaunts › Your class, which reads the lead every 10 seconds and takes them there whenever it changes; a lead in another year gives a Go to <year> link that arrives with it on. A stop, not a live position stream. Stop leading turns it off; closing the class deletes it. Projection works too. |
| 14 | People met, places found | T-3673 implemented: a bounded browser-local list per year (`chicago4d.metfound.v1`, an id and its first day only, never evicted). **Met** = a Greet, Tell me a story or Ask a question finished in town, on foot (not flying) within 8 m of someone standing outside; a card opened from People, search, Inspect, a jaunt or a link never counts. **Found** = on foot (not flying, riding, aboard, at a helm, in Inspect or on the arrival screen) inside a named place's footprint or within 3 m of its walls, checked once a second; unnamed buildings, privies and sheds are not places. People (1812, 1835, 1904) shows a Met badge and a "Met N of M" filter; the Map outlines found places with "Found N of M places" and a toggle; both have Clear <year> with an inline confirm. Damaged or unavailable storage is said on screen. No streaks, scores, leaderboards or network. Notebook still saves chosen person cards. |
| 15 | Spanish | Later browser-only localization infrastructure and reviewed UI/narrative translations. Existing string registries are a foundation, not a complete locale system. |
| 16 | On-site mode | T-3674 implemented in 1904: Window mode offers a seven-stop on-site tour of Prairie Avenue ending at the Glessner House. Each stop has today's position (derived from its 1904 parcel and checked against the City's landmark lot) and a cited card; live distance and direction from the fix; arrival inside a radius scaled to the reported accuracy, never on a fix rougher than 35 m; a fix off the tour's ground is said and never walked to; Window mode now opens without motion access too (a sideways drag turns the view); `?window-at=` drives it. Desk checks and 390×780 / 1280×800 captures only: the walk on the real street with a phone or tablet is the owner's field test. Other neighbourhoods and years remain. |
| 17 | Chromebook class set | T-3675: ChromeOS is recognised (user agent `CrOS` or userAgentData) and profiled as a computer, touch screen or not: `weak`, so Balanced, Sharpness Low, light textures and the memory diet, with people, horses, carriages and wagons drawn, never Light; keyboard/trackpad controls unless in tablet mode. PowerVR joins the shared-memory GPUs. The loading screen names the Chromebook. The year's offline copy reads "Prepare for class" with its size on a Chromebook's welcome and sits in Settings › Graphics on every device, with progress, a ready state and how to check it offline; the copy says each device keeps its own copy. An emulated Chromebook (ChromeOS UA, 4 GB, 4 threads, Intel UHD 600) has a memory ceiling in every year, held in CI with its routing. Remains: a real Chromebook (Intel and Arm) and a school network, a teacher-side view of which devices are ready, and any room-wide cache, which needs a local server. |
| 18 | Ask your own question | T-3929 implemented as a local cited-record search, no model and no network: a person's card (Inspect, People) and the Ask card in town (under the five authored questions) take a typed question and answer **only** with the record's own lines: the card's facts, sentences of their story, research notes, census line, Blue Book line and name basis, and their household's entries, each quoted with its grade and the record's sources. A question the record cannot answer gets "The record doesn't say." and what it can tell. Matching is by topic (born, from, work, home, family, staff, death, name, the day, how we know; English and Spanish words) and shared words. The question is never sent or kept. A figure no record names gets no box. Generated free-form answers stay out (cost and grounding). |
| 19 | Classmates in town | T-3780, behind `cloudFeatures` and the Realtime Database (created 2026-12-01, docs/SIGN-IN.md § Classmates in town). The teacher opens the town to a class (its roster, first names only); a student turns on **Walk with my class** and sees the classmates in the same year walking the town as people of that year, a look per classmate from the year's own wardrobe, with their first name over them, and the teacher by name. Places are sent about every 2 seconds and only when moved; nothing else is sent: no chat, no messages, nobody outside the class. Closing the town removes every place; a page closed is taken for gone after 30 seconds. The rules run in the emulator (`tools/test_class_together_emulator.mjs`). |
| 20 | Watch a block grow | T-3676 implemented in 1904 (Map › Watch a block grow): the 1800 block of Prairie Avenue, west side (Glessner) first, plus the 1700 block east and the 1900 block west — the blocks where at least half the lots carry a sourced `built` year. A year slider and Play step one state at a time through the already-loaded town: a building is held out until its recorded year, a recorded span is an outline until its last year, an undated building is a pale outline until 1904 and listed as undated (never given a year), and an undated coach house or shed follows its lot's dated house. Each house appearing has a card with its year, confidence and source; Leave restores the town and the eye exactly. Remaining: yards, walks, fences, trees and people stay as 1904 has them; houses are drawn as in 1904 (no earlier fronts); buildings gone before 1904 are not shown; other blocks wait on recorded years. |

## People met, places found (T-3673)

Item **14** keeps its two words literal. You *met* someone when you talked with them here:
the Interact engine finished a Greet, Tell me a story or Ask a question with a person standing
in the town, and you were on foot within 8 m of them (their 2.5 m reach plus the few metres the
Interact key holds them while they turn to you). You *found* a place when you stood there:
inside its footprint or within 3 m of its walls, on foot. Cards opened from the directory,
search, Inspect, jaunt cards and shared links never add anyone or anywhere, and a Map preview
or Go to card is not a visit. The check is a box test over the Map's footprints once a second,
with no new GPU work. The list is per year, bounded and kept in this browser only.

## Resource and privacy boundaries

- Educational panels load on demand; capture allocates only when requested.
- Capture dimensions and notebook storage are bounded; failed saves are visible.
- Notebook entries stay in this browser until explicitly exported. Shared devices
  share browser storage; students can delete entries and should export before clearing it.
- Reflection is ungraded. Source quotations retain confidence and citation context.
- New controls must work by keyboard and at phone width. Hardware performance and
  complete assistive-technology conformance need their own measurements.

STATUS.md records the checks actually run and any remaining limitations. Production
promotion remains the owner's existing dispatch workflow.
