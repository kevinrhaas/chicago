# Recorded audio pilot — T-3532

For the owner's hosting questions, see [AUDIO-HOSTING.md](AUDIO-HOSTING.md):
streaming behavior, the project versus provider limits, separate dev/main sites,
shared audio storage, current published provider pricing and the upload bundle.

## Scope and delivery status

Current checkpoint (2026-11-11): PR #1912 is merged and live on DEV after all 18
published smoke jobs and a public speaker/playback check at both viewport sizes.
The older pilot measurements below describe pre-integration checkpoints. This
increment, T-3544, adds continuous music, a quieter environmental mix and moving transport; production promotion remains separate.
Eighteen candidates now remain audition-only, with two additional dated mechanical
textures using the existing verified R2 files. The owner-selected calmer river adds one verified 352,940-byte MP3; the existing deliveries are retained.

Moving transport uses the Effects bus: actual mesh anchors and accepted travelled
metres drive direction, distance and intensity. Harness jingles serve four loaded
moving teams; rolling wood serves the three 1812/1835 wagons and, quieter, the 1904 brougham (T-3587).
The catalogue names each actor and scene date. Stop, dwell, pause, reduced motion,
hidden/cull, off-hours and disposal silence those sources. Two nearest teams share
two mono 48 kHz buffers (6,737,316 decoded bytes, 8 MiB ceiling) across four finite
voices. Four-to-six-second recorded excerpts have unchanged pitch, edge fades and
short gaps; they are mechanical textures, not individual hoof strikes. Pending
decode work cannot restart a retired source. The shared listener updates even with
Ambience and Music both off. Human listening and Safari/device qualification remain.

### Owner listening adjustment — 2026-11-11

The owner liked the insects and found wind too strong in town, especially 1904, and the river proxy too busy for the visibly slow, nearly still water. Habitat recordings, scheduling and gains remain unchanged. Wind now uses subdued town gains of 0.030 / 0.022 / 0.012 in 1812 / 1835 / 1904, versus the former constant 0.13. Classified lake proximity raises that mix gradually to at most 0.055; fall halves leaf rustle and winter stops it. These are listening presets and shoreline proximity, not simulated weather or calculated building shelter. Lake waves keep their separate gain and geography.

The owner selected **Light water on rocks** (TRP575244) from three actual loop auditions. Its exact 22-second mono loop now supplies classified river edges; it is a modern Manitoulin rocky-lake recording used as an explicitly reconstructed river proxy. It does not replace lake surf or supply slough audio. Source crop 121–145 seconds, a two-second end-to-start overlap and unity gain are preserved; both source and accepted delivery hashes are pinned. Generation verifies a temporary encoding before replacing the accepted file. The previous busy TRP577323 take remains `river-held`, disabled and excluded from scene requests, with its original rights and review history.

The owner uploaded the selected MP3, and full public verification passed for its exact hash, CORS, MIME and byte ranges. It adds 352,940 transferred bytes. Three eligible 22-second environmental buffers use 12,672,000 decoded bytes within the 14 MiB environmental cache. Habitat and transport have their separate existing bounds; insects remain unchanged.

Other audition candidates remain inactive: [McClintock Bay](https://freesound.org/people/SoundsLikeYukon/sounds/758708/) includes a possible faint dock cleat/flagpole clang; [Pier Lap](https://freesound.org/people/craigsmith/sounds/438839/) has wooden-dock character. The selected [Manitoulin recording](https://freesound.org/people/TRP/sounds/575244/) retains its rocky-lake provenance rather than being relabelled a historical Chicago recording.

### Rain and thunder — T-4161 (2026-12-12)

Rain was silent and storms had no lightning (PR 2711, T-4035, left them). Now any year's rain plays a 20 s mono loop of steady rain (`rain-weather`, Anthousai, Freesound 405630, CC0) as an ambience bed at `rainGain(k) = 0.12 + 0.5k` for intensity k, muffled indoors like the other beds; a thunderstorm (heavy rain, ≥50 °F; `STORM` in weather.js) brings lightning flashes (`renderers/web/js/lightning.js`, 8–34 s apart, struck 0.9–12 km off) and each flash's thunder arrives after distance ÷ 343 m/s: `thunder-strike` (BlueDelta, Freesound 446753, CC0) for strikes within 2.5 km, `thunder-clap` (Dave Welsh, Freesound 194364, CC0) for farther ones, at gain (1000/d)^0.7 and low-passed to 12000·e^(−d/1900) Hz (`thunderHeard`). Claps (≤17 s) are loaded on the first strike only. Flashes keep under WCAG 2.3.1 (at most two pulses a strike, a third as bright with reduced motion). Liberty L-weather-rain-4161.

### Horses and carriages you can hear — T-3587 (2026-11-13)

The owner could barely hear the teams roll past. Hoofbeats played only in 1812, the 1904 brougham had no wheel sound, the 1835 and 1904 teams were silent outside summer, and every team was set low (harness 0.15, wheels 0.22, hoofs 0.24) and faded as (1 − d/max)², so a team ten metres off was near a robin's level. Now: hoof contacts (`horse-walking`, timed by each horse's own gait) sound for the 1835 Western Hotel wagon team and the 1904 Prairie Avenue brougham pair as well as the two 1812 teams; harness, wheels and hoofs are bound at each scene's four seasonal viewing dates; levels are 0.3 at the team (wheels 0.18 for the light 1904 brougham on paving, a per-binding gain that can only lower the placement's); reach is 48 m (hoofs 40 m) and the fade is (1 − d/max)^1.5 (`TEAM_FALLOFF`). A team passing five metres off is about 0.2–0.3, clearly over the birds (about 0.05–0.12) and the 1904 wind (at most 0.019); across a 20 m street it is still about 0.1, and beyond its reach it is gone. Any year with an approved hoof recording takes the 1812 six-voice / 10 MiB transport budget (peak 8,824,988 decoded bytes). No new recording or upload: the same three R2 files. The dirt hoof and downhill-wagon recordings on 1904 asphalt and brick are declared proxies. Liberty L-team-sounds-3587.

### Your own steps, and a team going by — T-4956 (2027-01-02)

**Steps.** `renderers/web/js/footsteps.js` adds up the ground the walker has really covered and plays one footfall every `strideOf(v) = 0.30 + 0.31v` metres (0.73 m at a stroll, 1.69 m at the default walk), so there is no timer and no step without movement. Silent when riding, driving, sailing, carried, flying, held, standing, or put somewhere (a move faster than 15 m/s is an arrival). `renderers/web/js/underfoot.js` says what is underfoot, asked once a step: the room or tunnel, the deck (`walker.deckAt`), 1871's floors and street rows, 1904's street grid, the fairs' paved walks and mapped streets, the worn ground, the plant zone; then snow (drawn cover times what that ground keeps, over 0.3) and rain (earth over 0.35 wet is mud). Recordings are catalogue rows with `scene_placement.mode: "footstep"`, a `surface`, and `takes` `[start s, length s, gain]`: single footfalls found by level in the delivery, each brought to one A-weighted level. No cut plays twice within three steps; pace ±5 %, level ±1.5 dB, tone ±12 %.

| Surface | Recording (all CC0, Freesound HQ previews) |
|---|---|
| earth | `step-earth` (aglinder 264469), `dirt-footstep` (Yoyodaman234 223153) |
| grass | `step-grass` (Guy_Personface 880335): wet grass, its top taken down when dry |
| plank | `step-plank` (Fission9 521589) |
| boards (indoors) | `step-boards` (alec_mackay 463668) |
| stone, brick, asphalt, concrete | `step-stone` (Yuval 205748); 1871's wood block is the same, duller |
| snow | `step-snow` (mshahen 559459) |
| mud, marsh | `step-mud` (Vrymaa 770097) |

They play on the Effects bus at 0.36, ducked to 0.3 of that under speech. The two nearest people walking within 11 m are heard the same way, in their place, through the walls, on their own gait. Bounds: one fetch at a time, four surfaces' cuts held (4 MiB), six voices, nothing fetched until Effects is up. Rendered offline through these modules (40 steps a second of simulation, no listener's judgement): a stroll is −50 to −54 dB LAeq, 14 to 18 dB over the 1835 wind and some 24 dB under a wagon passing at 4 m.

**Teams.** `transport-audio.js` now aims each panner ahead by the team's own speed, so it moves evenly from side to side between its four readings a second; inside 14 m it swells (to 1.45×) and after it has passed it falls more slowly than it rose, its top going with distance; within 24 m the next excerpt comes in under the last, so no gap falls as it goes by. `wood-wagon` plays only its first five seconds (`steady_s`): the recorded wagon runs off down a hill after that, and excerpts from there were a team gone silent alongside. The wheels are filtered by the street under them (`WHEELS`): earth, mud, grass, snow, planks (a 210 Hz boom), stone, asphalt, wood block. All four 1904 broughams have hoofs (one had). 1871's horse cars, omnibuses, hacks and carriages, drawn but silent, take the harness, and those on tyres the wheels (`actor_kinds` on the 1871 bindings); their hoofs are not timed. 1893 downtown draws no horse teams. 1933's motor traffic is still silent: no hosted recording fits.

**Walls.** Every placed source asks `wallsHeard`. The fairs' crowd and group-footsteps beds did not, and are now muffled indoors like the other beds. Liberty L-steps-and-passing-4956; test `tools/test_footsteps.mjs`.

### Wind follows the trees — T-3586 (2026-11-13)

The leaf-rustle loop's gain is now `windGain(...) × windGustGain(gustAtScene(listener))` (`renderers/web/js/wind-gust.js`): the same gust rhythm that scales every tree, vine and plant's sway in its vertex shader. A gust front crosses the town from the south-west at 7 m/s; the sound runs 0.3× the old level in a lull to 1.6× at a gust's top, averaging about 0.69× (under the 2026-11-11 town mix). All years; winter still has no leaf rustle. Liberty L-wind-gusts-3586; test `tools/test_wind_gust.mjs`.

### 1904 nature sounds — T-3585 (2026-11-13)

The owner heard few birds in 1904 summer daytime: 1904 had no habitat sound at all, only the 0.012 leaf rustle. It now has its own `town_placements` (catalogue and intake), read by `renderers/web/js/habitat-town.js` through the existing habitat scheduler, on four recordings already licensed and verified on R2, so no new bytes are uploaded or shipped:

| Recording | 1904 seasons and hours | Where |
|---|---|---|
| robin-calls | spring and summer dawn/day/dusk (gaps 25–55 s, 20–45 s), fall dawn/day (90–180 s) | one mature parkway elm's crown, 9 m up, 24–110 m away, behind the listener when the phrase begins |
| summer-cicada-proxy | summer, after noon, day/dusk | listener within 45 m of a parkway elm |
| summer-crickets | summer dusk/night | listener within 45 m of a parkway elm |
| late-summer-katydid | summer nights from 20 July only (silent on the scene's 1 July) | listener within 45 m of a parkway elm |

The habitat is the scene's own `data/street_trees/1904.json` (main.js passes `streetTrees` into the audio environment); a date whose own season disagrees with the visitor's season stays quiet; winter is silent and no insect plays outside summer. The robin's season rests on Woodruff 1907 (`woodruff_1907_birds_chicago_area`: abundant summer resident, early April to October) and the Illinois DNR account. Unlike the 1835 red-wing, a robin phrase that has begun is not cut when the visitor turns toward its tree, since it sings inside a drawn crown. One habitat voice and the 12–25 s global gap are unchanged. The house sparrow, 1904's commonest street bird, has no licensed recording yet and is left silent rather than faked; the European starling is excluded (not in Woodruff's 1907 list). Liberty: L-1904-nature-sounds-3585. Test: `tools/test_habitat_audio_1904.mjs`.

### Pre-integration pilot checkpoints

This is a local, reviewable foundation, not a completed town soundscape or a
production release. It implements the owner's music, recorded wind/river/lake,
opt-in controls and the catalogue. Three dated 1835 habitat recordings now have a
first scheduler; actor events, additional wildlife, weather, speech,
interior filtering and scheduled activity below are implementation requirements.

The generated development build now points to verified, content-addressed R2
media. Its 40 delivery files (39.266 MiB) are omitted from the Pages artifact;
authoring files remain local. The pre-integration pilot measured 431.363 MiB within
its then-unchanged 432 MiB budget, including a lossless whitespace reduction in the
published liberties data. Incoming dev work now sets a 433 MiB allowance; the
combined build requires fresh validation. These are local builds, not a deployed release. The
bucket's r2.dev endpoint is for development; production hostname/cache setup and
the complete repository release gate remain outstanding. See AUDIO-HOSTING.md.

The actual published arrival page passes in Chromium at 390px and 1280px:
no audio requests before opt-in, a trusted speaker click starts real R2 samples
through the master gain, and a second click mutes. Published-module checks also
cover era changes, wind decoding and hidden/mute cleanup. The full-scene smoke
now targets the evidenced workplace action explicitly, since the People card's
first button is Find/Follow and can legitimately be disabled. A focused regression
test covers both a person present and a person away. The complete release gate
still requires both viewports and every smoke stage.

## Narration (T-3578)

**Current production rule.** Record one edition of each Jaunt. Use the full adult
story with grades 6–8 language, or the single existing story when it has no
adult companion. Existing school recordings remain available for playback.
The command-line production plan skips alternate editions even for an explicit
`--jaunt`. The older batch order below applies only to eligible scripts.

The owner, 2026-11-13, asked for the jaunt scripts (first *The Glessner Household*) to be read
aloud in his ElevenLabs voices, made automatically rather than by copying text out of the app.

**What is spoken.** `renderers/web/js/narration.js` § `narrationScripts` lists a jaunt's opening
(its title, then the welcome's paragraphs), each stop (its `since` lead and text, read by the
stop's first host, else the narrator) and each ending (the narrator). The app and the voicer
both use that one function on the compiled jaunt the app loads, so what is voiced is exactly
what the panel shows. Each script is keyed by the SHA-256 of its words.

**Trims (T-3923).** The owner, 2026-11-30, had the Battle of Fort Dearborn's closing end before
its last sentence (Wau-Bun and Quaife's "grave injustice") in every telling. New words would be
voiced again, so `data/narration/trims.json` names, for each voiced telling, the clip of its old
words and a time inside the pause before the cut sentence; `narrate_jaunts.mjs` makes the new
words' clip by cutting that recording on a whole MP3 frame (`cutMp3`: no re-encoding; the ID3
tag and the encoder's Info frame, whose counts would be stale, are dropped) and indexes it under
the new words, at no ElevenLabs cost. A listed script is never sent to ElevenLabs: with no
source clip in the index, the run skips it and says why.

**Closing lines (T-3755).** The owner, 2026-11-26: "End each scene's narration with an invitation
to proceed to the next stop or explore the current location. Vary the language ... do what you can
to minimize [re-recording] so we save eleven labs tokens". Every stop also has an `onward` script:
one short line of the narrator's from the shared set in `narration.js` § `ONWARD_LINES` (look
around, then go on; look round first, after a stop that already sends you on; choose, at a choice;
a last look, at the last stop; simpler words for grades 3-5; Spanish for a jaunt read in Spanish),
picked by `onwardLines` so no line comes twice in a jaunt until its list runs out. It is shown
under the stop's words and played straight after the stop's own voice (not after a voice heard
away from its stop). No stop's words changed, so nothing already voiced was voiced again; a line
is one clip shared by every jaunt that says it, and the voicer plans each clip once per run.

**Voices.** `data/narration/voices.json` lists the voiced jaunts and a voice per speaker: an
ElevenLabs voice id, or the exact name of one of the owner's voices; `null` is not yet chosen
and that speaker is skipped. The owner chose his voices on 2026-11-13 by name ("Character -
Glessner, John" and so on), and gave two narrators, the **Cultivated Essayist** (default) and the
**Midwestern Storyteller**: every narrator script is voiced once in each (index key
`<sha>~essayist`, `<sha>~storyteller`), and a visitor picks one in Settings › Sound › Narrator; a
narrator not yet voiced falls back to the essayist. The two lists (`narration.js` `NARRATORS`,
`voices.json` `narrators`) are held equal by `tools/test_narration.mjs`. Model, output format (`mp3_44100_64`, mono speech at 64 kbit/s,
about 0.5 MB a minute), voice settings and a per-run character cap live there too.

**Direction.** The owner, 2026-11-15: the voices were "a bit robotic without pauses or tags for
direction". Each voiced script is now performed from `data/narration/direction/<jaunt>.json`
(keyed `<part>:<id>`): the same words the panel shows, with ElevenLabs v3 audio tags in square
brackets (`[warmly]`, `[laughs]`, `[sighs]`, `[whispers]`, `[short pause]` …) and ellipses and
dashes for breath. The model is `eleven_v3`, the one that performs the tags (its `stability` takes
0, 0.5 or 1; we use 0.5, natural). The words may not drift: `narrate_jaunts.mjs` compares a
direction's words with the script's (tags, case and punctuation aside), voices the plain words
when they differ and says so in the run, and `tools/test_narration.mjs` fails, so a script edited
without its direction is caught at the gate. A clip is still found by the shown words' SHA-256;
the index also records the performed text's (`spoken_sha256`), so a changed direction re-voices
that clip alone. A laugh or a whisper is a reading, not evidence of how anyone spoke
(L-jaunt-voices-3578).

**Narration style: smooth (owner, 2026-11-19, T-3696).** Of the 3rd-grade Glessner Household:
*"there is not a lot of transition between topics and also pauses between subjects topics as they
speak. mattie seems like she is delivering a lot of facts and does not pause"*, and *"the parts
where they whisper and laugh could be toned down a bit"*; then *"that smother narration rule
applies for all the jaunts"*. So every spoken script, in every jaunt, band and language:

- **Words** (the jaunt or words file): a speaker groups their facts into a few subjects (who I am,
  what I do, this place, one story, where to go next) and walks from one to the next with a short
  joining line (*"Let me start with how we got here."*, *"Now, about this house."*, *"Here is my
  favorite story."*). A joining line carries no fact of its own. No run of more than about five
  bare facts in a row. The hand-on to the next stop is its own last subject.
- **Direction** (`data/narration/direction/<jaunt>.json`): a `[short pause]` (or `[long pause]`
  after a long subject) at every change of subject, ellipses for a breath inside one, a warm tag
  at the start; at most one laugh or chuckle in a script, and no whispering. A file written this
  way says `"style": "smooth"`, and `tools/test_narration.mjs` holds it to that (no
  `[whispers]`, at most one laugh, a pause at least every 50 words; `SMOOTH` in
  `tools/narrate_jaunts.mjs`). Every new or re-made direction is marked smooth. Older voiced
  files are brought to it when they are next voiced, since re-directing a voiced script re-voices
  it and spends ElevenLabs credits (the narration budget plan says when).

**Credits.** ElevenLabs bills a character of the performed text (tags and ellipses included) as
a credit; a re-voiced script costs its whole length again. Every run, push or by hand, prints the
account's quota before it voices (credits used this period, the limit, the reset date), refuses
a run that would spend more than is left, and after voicing prints the credits that run used, so
a re-recording's cost is read off the run, not estimated. A run voices in the order of
`voices.json`'s `jaunts` list, which is the narration budget plan's order (1812 battle and 1904
first, grades 6-8 originals first, English first; the owner approved it 2026-11-19, T-3697), up to
`max_chars_per_run` and what the quota has left above `quota_reserve`; what does not fit waits for
the next run, which picks up where this one stopped. Jaunts in `voices.json`'s `held` list are not voiced at all: a batch waits there while the month's credits are uncertain (month 2 of the plan was held there on 2026-11-20 until the owner gave the balance, 98,961 credits left, and released the same day) and is released by moving its entries back into `jaunts`. A jaunt entry may name its narrators
(`{ "id": …, "narrators": ["essayist"] }`): the owner, 2026-11-19, chose the Cultivated Essayist
alone for new jaunts and the Storyteller later, and the app plays the Essayist's clip to a visitor
who chose the Storyteller until hers exists. `docs/RESEARCH/narration-smooth-3696/smooth.py`
drafts a smooth direction from a jaunt's words (`--draft`) or tones an old one down
(`--restyle`). `node tools/narrate_jaunts.mjs --quota`
prints it alone. It needs an API key with the `user_read` permission; without it the run says the
quota is not readable and voices as before.

**Voicing.** `.github/workflows/chicago-4d-narration.yml` runs on a push to dev that touches a
compiled jaunt, the voice file or the script function, and by hand (plan / voice / list-voices).
`tools/narrate_jaunts.mjs` reads the media host's `narration/index.json` and sends ElevenLabs
only the scripts with no clip for their words, or a clip made with another voice or settings:
an unchanged jaunt costs nothing. Clips are uploaded to the R2 bucket as
`narration/<sha256 of the bytes>.mp3` (immutable), then the index (no-cache), and the run
fetches both back from the public host to verify them. The index only gains entries, so a
build still showing older words (production before a promote) keeps finding its clips. The run
keeps the clips as an artifact for 30 days. Secrets: `ELEVENLABS_API_KEY`, `R2_ACCESS_KEY_ID`,
`R2_SECRET_ACCESS_KEY`, `R2_ENDPOINT` (an R2 API token with Object Read & Write on the
bucket); without them a push run says so and stops green.

**Playback.** The app finds the index beside the hosted media (`hosting.public_base` in the
published catalogue; a local build looks beside its own audio). A part with a clip for its
current words shows **Listen**; one without shows nothing, so changed words are silent until
voiced again. One media element, primed with a moment of silence inside a tap (WebKit, so
iPhone Chrome, then lets later stops start unprompted), streams through Settings › Sound's
**Narration** bus under Master, and music, ambience and effects duck to 0.3 while it speaks.
With sound on and Narration up, arriving at a stop starts its voice, or queues it behind the one
still speaking; travelling on does not cut a voice off; muting Narration or all sound, hiding
the page or leaving the jaunt ends it. A Listen tap with sound off turns it on. A jaunt's Start, Continue, Next Stop and Straight-there taps also prime the element, so the opening (the title, then the Background) plays as the jaunt begins and John follows it at the first stop. The
Navigator's **Mute narration** key flips the Narration level as Mute music flips Music.

**Finding the narrated jaunts (T-3711, owner 2026-11-20).** `tools/compile_jaunts.py` writes
`narrated: true` on the catalog row of every jaunt listed in this file's `jaunts` (not `held`),
and `music: true` on every jaunt listed in `data/music/jaunts.json` `jaunts` (same form: an id or
`{id, ...}`). The music work (T-3710) fills that file in as it attaches a jaunt's score cues; with
no file, no jaunt has music. The Jaunts menu's **Listen** row shows a **Narrated** pill (and a
**Music** pill once any jaunt has music); a picked pill lists only those jaunts, and each such
card says *Narrated* / *Music* on its tags. Editing either list means compiling the jaunts again.

**Only the telling's own voice (T-3735, owner 2026-11-23).** *"If they are on 11-13 … and you do
not have narration for that then don't play that other wrong narration unless you have the
correct one."* Clips are found by their words, and a jaunt's tellings for other ages (and its 18+
telling) share words with it, so the player now asks first whether the running telling is itself
voiced (`createNarration({ voiced })`, main.js: its catalog row's `narrated`); one that is not, or
whose catalog cannot be read, offers no Listen and plays nothing, while its words and music run
on. A reading-age tab that puts another telling's words on a stop or the opening is read in
THAT telling's recording (owner, 2026-11-23: *"when you switch tabs to an age that has its own
recording, it should start playing that recording"*): jaunt-panel.js finds the telling for the
tab's age (main.js `tellings`, the siblings jaunt-preview.js already fetches for the tabs) and
hands the part's words to `narration.retell(jaunt, part, id, from)`. The part keeps its own slot
(Pause, the stop meter and the speaker's mouth follow it) but is keyed to the other telling's
words: a voice reading the old words stops and the new one starts at once with narration
audible. A tab whose telling is not voiced, or whose words no telling says as shown, has no
voice (no Listen, nothing plays). With **Narrated** picked, the menu keeps one telling per
picked age first and then filters (jaunt-menu.js `listTellings`), so an unvoiced telling is never
replaced by another age's voiced one.

**Liberty.** The voices are synthetic and chosen by ear, not the people's voices
(L-jaunt-voices-3578). A stop's `narrative` and the road notes are not voiced yet.

### Numbers said as they were said — T-4050 (2026-12-07)

The owner, 2026-12-07: John Glessner said "1-800 Prairie Avenue" and "1 December". The voice is
now sent figures written as an American of the time said them (`tools/speak_numbers.mjs`):
house numbers and years in pairs (eighteen hundred Prairie, nineteen oh four), day-first dates
month first with an ordinal (December first, eighteen eighty-seven), decades, ordinals and
`No.`; counts, money and clock times stay as written. The panel keeps the figures, and a clip is
still found by the panel's words. Every new recording is said this way. A clip already voiced
from the figures stays current until `respeak_numbers` in voices.json asks for it again: `true`
(all), `"misread"` (those with a house number before its street or a day before its month), a
list of jaunt ids, or `{ "misread": true, "jaunts": [...] }`. That is spending, so it is set
only on the owner's word. The owner chose `"misread"` (2026-12-07); it goes jaunt by jaunt as
credits allow, the Glessner jaunts first, then prairie-built-so-far, battle-of-fort-dearborn,
killing-of-jean-lalime, prairie-ghosts-at-night, prairie-architects (largest first).

Names are respelled for the voice in `data/narration/say.json` (the owner, 2026-12-07:
Ouilmette said the French way, "Wilmette", not "oily-met"). A respelled line is voiced again on
the next run without asking, since its plain performance changed.

The narration workflow checks out only what the voicer needs. Everything `narrate_jaunts.mjs`
imports must be in its sparse list (test_narration checks this). A change to the voicer or to the
workflow runs it on dev. Until #2743, a missing `sound-walls.js` failed every run at its first import.

### Street talk — T-3812 (2026-11-27)

The owner, 2026-11-27: *"Let's do great fire plus street talk"*. In 1904 the people about the
visitor say short lines aloud (`renderers/web/js/street-talk.js`, wired in main.js's days setup):
an adult out of doors within 9 m, not a jaunt's host, now and then (16-34 s between remarks,
150 s before the same person again), and a greeting fit for the hour when the visitor greets
them (the `greet` action) or passes within 3.5 m. Nobody speaks over a jaunt's voice or an open
tales or ask card, with sound or Narration off, or before their clip is voiced: an unvoiced line
is silent. The clip plays on the Narration bus (its level and mute), quieter with distance
(full to 2.5 m, a quarter at 12 m), the speaker's jaw follows it, and a caption names who said
what. Lines: `docs/RESEARCH/street-talk-3812/<scene>.txt` → `tools/build_street_talk.mjs` →
`data/narration/street/<scene>.json` (published `data/street/`), which also says which of seven
voices each person speaks in, from the tales library's tellers (children are not voiced; the
Glessner household keeps its own voices). The voicer voices each line once, after every jaunt,
in voices.json `street:<voice>` (stock ElevenLabs voices by id), keyed by the words and the
voice (`streetKey`). Liberty: L-street-talk-3812.

**Interactive speech (T-4939).** Talk resolves an original recording by the speaker’s primary street key and text hash. A matching answer needs one ElevenLabs voice ID throughout. The first audible line establishes the recorded performer for that person in this scene. A missed download before the first word can use a complete game recording. After playback begins, a missing line leaves a caption and an explicit choice where another performance exists.

The recording workflow in `.github/workflows/chicago-4d-narration.yml` runs `tools/narrate_jaunts.mjs` with the cast in `data/narration/voices.json`. The GitHub Actions job reads the ElevenLabs key, renders changed scripts, uploads audio before the index and verifies the media host. Playback uses the published index and audio files. No key goes to the player.

[Natural voices](PEOPLE-ENCOUNTERS.md#speech-in-the-browser) replace the recorded cast for player requests. Biography cards in all four resident scenes use the same voice as Talk and Free chat. A partial recording cannot replace the beginning of a biography. The browser reads all displayed paragraphs through the game’s audio bus once the visitor enables local voices. Muting, hiding the page, closing the card or changing the reading cancels the current performance. Tours and ambient conversations keep their separate playback paths.

**Conversations (2026-11-28).** The owner: *"I want to overhear their conversations ... it should
use the same distance algorithm for close up far away"*. The unprompted remarks and greetings
are gone. Two people chatting (`human-days.js` `chats()`: a two-person social standing together)
within 22 m (`STREET.hear_m`) talk one of the scene's `conversations` (`### id a+b` blocks in the
lines file, `A |` / `B |` turns) through: each turn plays from the speaker's head through an HRTF
panner (rolloff off), gain `STREET.level` (0.6) × (1 − d / 22)^1.5, the transport and hoof
falloff (`TEAM_FALLOFF`), measured from the camera as those sounds are. `voiceChat(id, s)` keeps
the chat going until the conversation ends and leaves the speaking to the voice; captions only
within 7 m. A turn in a recorded remark's words reuses that clip; two of one kind are two voices
(`street:maid2`, `street:lady2`).
Standing still to talk (owner, 2026-11-28: *"make sure that the people who are chatting are
standing together and chatting and not walking around aimlessly"*): two found at rest within
2.2 m that are not a day's chat are first stood where they are and turned to each other
(`pairUp(a, b, s)`: their work or round waits, then resumes), or are not voiced; a day's chat
still walking its last steps is not listed; and a talk stops the moment either sets off walking.

### The 1893 fair heard — T-4416 (2026-12-18)

The owner, 2026-12-18: "No sound and no night lighting for 1893 at all." `renderers/web/js/fair-audio-1893.js`, on the ambience bus beside the 1871 city, plays the following in the fair scene (`?year=1893`), each sound owned by something the scene draws: visitors' talk and feet from the people within 40 m and 15 m (silent for a pair, full in a throng); the electric launches' motor from a launch under way (a moored launch is silent, so the launches stay quiet until they move); the Street in Cairo's, Algeria and Tunis's and the Javanese village's music from their buildings and the barkers at the nearest show front on the Midway's walk, 09:00-23:00; and band concerts, one number at a time with a rest between, at the Court of Honor's two stands in turn (14:00-17:00, and 19:30-22:00 from June) and at the lake shore's stand east of Manufactures (evenings). Nine recordings: seven CC0 Freesound previews (the crowd reuses the 1871 walla's hosted bytes) and two Sousa marches of 1892 by the United States Marine Band (public domain, a US Government work, Internet Archive's Public Jukebox). Budget: seven loops, two band numbers, 18 MiB decoded, recordings no longer wanted let go past 9 MiB. Sources and the table of what plays where: [RESEARCH/worlds-fairs/1893/NIGHT.md](RESEARCH/worlds-fairs/1893/NIGHT.md). Liberty L-1893-sound-4416; test `node --test tools/test_fair_audio_1893.mjs`.

### Shared fair sounds and guided tours

The 1933 fair uses the same two CC0 recordings of visitors as 1893.
`crowd-walla-1893` and `fair-footsteps-1893` are modern reconstructions.
Their original IDs preserve the hosted files and evidence. Each recording
must list the year in both `approved_eras` and `scene_placement.scenes`.
The crowd and footsteps fade as the listener rises above the walks, including
on the Sky Ride. Downtown in 1893, the same crowd and footsteps accompany
the moving cable cars. In 1812 and 1835, the crowd alone fades in above four
distance-weighted people outdoors. It stays silent during 1812 outings.

At the 1933 fair, the electric ferry motor stands in for moving launches,
and the electric trolley for moving streetcars and electric local trains.
The scene supplies positions and speed. Moored launches, gondolas and
parked vehicles are quiet. The Midway music, calls, bands and fireworks
stay at the 1893 exposition. All of these layers quiet down under speech.

All five fair and downtown Jaunts use the project's 1904 overture and closing cue.
The 1893 walks use the Places bed and the 1933 walks use Architecture. These cues
play only during a tour. In 1893 the Midway music and the bands pause their
programme while a tour score sounds. All five walks use smooth Essayist
directions in `data/narration/direction/`. The English scripts join the normal
recording queue in `voices.json`. On opening the Jaunts menu, the app checks
these walks against the hosted index in the background. A walk gets its
Narrated badge and filter entry once every part matches the current words.

In 1812 and 1835, nearby adults can exchange a few words about the river and
their errands. Downtown in 1893, the voices move with seated cable riders.
The lines in `docs/RESEARCH/street-talk-3812/` are reconstructions under
L-street-talk-3812. Run `node tools/build_street_talk.mjs` after an edit.
A pair speaks only when every turn has a recording and speech is audible.

For the five fair and downtown walks, Listen can use an installed device
voice in the text's language when a matching recording is missing. The
player labels these readings “Device voice”. It skips remote voices and
offers text alone where a local voice is unavailable. The same narration
and master levels, speed controls, pause and ducking apply. Device reading
resumes at the current sentence after a pause or a change of speed.
A local reading does not qualify a walk for the Narrated filter.

### The 1893 bands' programmes and the fireworks — T-4428 (2026-12-19)

The owner, 2026-12-19: "The band always plays the same two marches" and "No fireworks yet (the fair had them on set nights)". Each band now plays its own programme of 4 July 1893, in its order (`bands` {band: order} on each piece; `bandProgramme` in fair-audio-1893.js): the Chicago Band and the Iowa State Band in turn at the Court of Honor, the Cincinnati Band at the lake shore stand, afternoons 13:30-16:30 and from June 20:00-22:00. Ten more pieces, early recordings (1902-1915) from the Library of Congress National Jukebox on the Internet Archive, public domain in the US since 2022: twelve in all with the two Sousa marches. The fireworks (`fireworks-1893.js`, mode `fireworks`) are one looping voice, a CC0 display recording (Freesound 136594) cut into a show and a finale excerpt; its loop is held to the show clock so each burst drawn is answered by its own report, late by distance/343 m/s, heard to 3.2 km. Budget: eight loops. Sources: the programmes and the Fourth's fireworks (worldsfairchicago1893_fourth_at_the_fair), the Report p. 254 ("at least twice a week"). Liberties L-1893-band-programmes-4428 and L-1893-fireworks-4428; tests `node --test tools/test_fair_audio_1893.mjs`, `node tools/test_fireworks_1893.mjs`.

### The 1893 bands' other days — T-4431 (2026-12-19)

The owner, 2026-12-19, "Keep going" on T-4428's leftover "programmes for days other than 4 July". The 4 July programmes are the only printed ones we hold, so on any other 1893 day each band plays a programme of the day (`dayProgramme` in fair-audio-1893.js): eight numbers in the day's own order, at least half its own, the rest the other bands' and three Sousa marches added as repertoire (`repertoire: true`, no `bands`): "Semper Fidelis" (Sousa's Band, 1904), "The Thunderer" (1902) and "The Washington Post" (1912), National Jukebox transfers on the Internet Archive, public domain in the US since 2022. Liberty L-1893-band-days-4431; tests `node --test tools/test_fair_audio_1893.mjs`.

### 1871 and the Great Fire heard — T-3865 (2026-11-29)

The owner asked for "a lot of distance based ambiance, like the sound of fire lots of background
street talk and horses noise" in 1871 before and during the fire, music of its own for each 1871
roam, and sound for the burnt district after. `renderers/web/js/city-audio.js` (on the ambience
bus, created by `recorded-audio.js`) reads `environment.city1871` from `main.js` four times a
second; every voice is owned by something the scene draws:

| Layer | Recording (CC0, Freesound) | Owned by |
|---|---|---|
| Fire roar | `fire-roar-1871` (7778, a layered house fire) | `city-fire.js` `heard`: the nearest six buildings alight plus the rest of the district, saturating; top falls with distance |
| Fire crackle | `wood-fire` (the library's campfire) | the nearest building alight, within 45 m |
| Smoulder | `wood-fire`, quieter, lowpassed at 2.5 kHz | the nearest ruin still glowing or smoking (`heard` `smoulder`) or coal heap alight (`api.postFire.coalHeaps`) |
| Street talk | `crowd-walla-1871` (craigsmith, a large outdoor picnic walla) | people drawn within 40 m (figures outdoors, `crowd.js` `heard`, `api.postFire.people`); a third of it on the fire night away from the front |
| Shouting | `crowd-panic-1871` (IENBA, a performed panic) | the fire night, within 160 m of the front |
| Court House bell | `bell-strike-1871` (craigsmith, one strike) | Box 342 from 9:28 pm, rung steadily from 10 until 1:30 am |
| Open wind | `wind-open-1871` (tbsound101, Lincolnshire farmland) | the fire night's gale and the burnt district; not before the fire |
| Teams | `horse-harness`, `wood-wagon`, `horse-walking` | the thirteen 1871 driven teams, at 1871's season dates and the fire night |
| River | the river loop | the 1871 river lines (`river_line` water zones) |
| Falls (T-3891) | `wall-fall-1871`, `frame-fall-1871`, `chimney-fall-1871`, `roof-whoosh-1871` (one-shots, not loops) | `city-fire.js` `heard().falls`: each roof, wall section and chimney drawn falling (`fire-collapse.js`), within each recording's reach (300 to 700 m), at most four at once (a near fall takes a faint one's voice), pitch varied by piece |

Five loops at most and 16 MiB decoded (`CITY_AUDIO_LIMITS`). Each roam's bed comes from the
jaunts' score by `data/music/roams.json` → `catalog.roam_score` (`recorded-audio.js`
`roamCueFor`): the city bed before the fire, the fire's rising, inferno and ruins cues by the fire
clock, the ruins cue in the burnt district; a jaunt's own cue always wins. Levels and the bell's
pattern are listening choices (liberty L-city-audio-1871-3865). Tests:
`node --test tools/test_city_audio_1871.mjs`. Falls: `node tools/test_fire_collapse.mjs`.
Not yet heard: steam fire engines (T-3830), salvage crews' tools.

## Generated music trials (T-3710)

The owner (2026-11-20) wanted to hear what generated period music might sound like, without
deciding yet whether it belongs in the app. `tools/fal_music.mjs` makes trial clips through
[fal](https://fal.ai)'s queue API from the cues and models in `data/music/fal_trials.json`;
nothing it makes is played by the app.

- **Key.** `FAL_KEY`, from the environment, or `--env-file PATH` (a `FAL_KEY='…'` line). Make
  one at <https://fal.ai/dashboard/keys> (API preset); revoke it there. It is sent only to
  `https://queue.fal.run` in an `Authorization: Key …` header, never printed, written or put in
  a URL, and never committed. CI takes it as the repository secret `FAL_KEY`.
- **The workflow (T-3811).** `.github/workflows/chicago-4d-music.yml` makes and hosts the
  score's cues, so no session needs the key: edit `data/music/make.json` (`cues`, comma ids
  from `data/music/score.json`; `max_usd`; `host`, encoded deliveries under
  `renderers/web/audio/`) and push it on any branch but main. The takes come back as the
  run's `music-takes` artifact with fal's receipt; hosted deliveries go to the media host as
  `media/<sha256>.<ext>` and are verified there. Clear `cues` after a run: every change to the
  file runs it again, including the merge into dev.
- **Keeping takes (T-3889).** A session cannot download a run's artifact, so the workflow takes
  the owner's chosen takes in itself: `make.json` `keep` (`{"run": <id>, "files": {"<take>":
  "<original name>"}}`) reads that run's `music-takes` back and commits the files, and fal's
  receipt as `receipts/run-<id>.json`, under `assets/audio/originals/score-v1/` on the pushed
  branch (never main), without making anything again. Clear `keep` after.
- **The time portal (T-3889).** The arrival's trip has five cues of its own (`portal-*`, one per
  stretch of years, `js/transit-music.js`), encoded with the jaunts' cues as seamless loops at
  -20 LUFS, since no voice sits over them.
- **Plan first.** `node tools/fal_music.mjs --plan` lists every clip and its list price
  (read from each model's `https://fal.ai/models/<id>/llms.txt` on 2026-11-20; three cues on
  four models is $2.75). `--make --out DIR` refuses a run over `--max-usd` (default $5).
  `--cue` and `--model` narrow it.
- **Models tried.** CassetteAI music-generator ($0.02/min), Stable Audio 2.5 ($0.20/clip),
  Lyria 2 ($0.10 per 30 s, always 30 s, negative prompt keeps vocals and modern kit out),
  ElevenLabs Music ($0.60 per started minute, `force_instrumental`, or a cue's `plan` sent as
  its composition plan), MiniMax Music v2 (sung, public-domain period lyrics) and v2.5
  (`is_instrumental`).
- **Queue.** Submit, poll the returned `status_url`, read `response_url`, download the audio
  (from fal's media store, without the key). Queue URLs off fal's origin are refused. A submit
  is a billable job, so one whose answer is unclear is never resent: the run stops and the
  receipt keeps the request id. A 403 is the account (credits, or a lock), not the clip.
- **Receipt.** `DIR/receipt.json`: endpoint, exact input, request id, seed, bytes, SHA-256.
- **If a clip is kept**, it goes through the ordinary intake like any recording (an original
  under `assets/audio/originals/`, a literal line in `assets/LICENSES.md` with the model's
  terms, `prepare_audio.py`), and a liberty records that the music is generated, not a period
  performance or score.
- **The score.** The owner then asked for a whole instrumental score: one main theme (the
  Portage), era overtures, shared motifs and beds for the narrated jaunts, in a cinematic
  orchestral style with period and (respectfully, mostly 1812) Native instruments. The plan is
  the "Chicago 4D Score" doc (https://claude.ai/artifact/ACXQqZ3pvHqLpofx2ZuqUP). He picked
  ElevenLabs Music over MiniMax v2.5 and Stable Audio after a main-title comparison; MiniMax
  v2 sings even when asked not to. `tools/build_music_score.py` writes `data/music/score.json`
  (the generated cues as ElevenLabs composition plans: sections with durations and styles, no
  words); make them with `--cues data/music/score.json`. The main theme is a FIXED recording the
  owner chose and is never regenerated: the title, idents, stings, jaunt opening phrases and
  closing cadences are cut from it, and the era overtures continue it through Stable Audio 2.5
  inpaint (the exact fanfare kept, only what follows generated). Regenerating a theme from words
  changes its notes every time.
- `node tools/test_fal_music.mjs` checks all of this offline against a fake fal.
- **In the jaunts.** The owner, 2026-11-20: "Ok can you go ahead and add the music to the
  jaunts correctly". The kept cues (score set v1, owner-selected) are originals under
  `assets/audio/originals/score-v1/`. `tools/build_jaunt_music.py` writes
  `data/music/jaunts.json`: the eighteen cues (file, era, role, target loudness) and, for each
  narrated jaunt and every version of it, its opening, bed, per-stop cues and closing.
  `prepare_audio.py --score-only` encodes them (beds lose their lead silence and closing fade
  and are crossfaded 3 s tail into head, so the player's loop has no seam; a closing keeps its
  last 32 s) and writes the plans into the catalogue as `jaunt_score`. Score cues are music
  with `playlist: false`, so `musicFor` keeps them out of the era playlists.
  `recorded-audio.js § scoreCueFor` picks the cue: the opening during the flight to the first
  stop, then the bed (or the stop's own cue, the battle's four movements, taken up as you set
  out for the stop); the closing once over the closing scene and Outing complete, then rest;
  the era playlist when the jaunt is over. The same gesture-unlocked element plays both; a
  change dips a fader over about a second, and a closing cue is never cut. Narration ducks it
  like any music. Deliveries go to R2 like the rest (`package_audio.py`, then
  `verify_audio_host.py`). Liberty: L-score-3710.
- **Every jaunt (T-3809, T-3811, 2026-11-27).** Every jaunt of every year has a plan. The
  owner approved thirteen more cues: 1835's opening, closing and town, river and trades beds;
  1871's opening, closing, city and inquiry beds; the Great Fire's three movements (rising,
  inferno, ruins, by stop, closing on Remembrance); the scandal bed. Their openings and closings
  carry the fixed fanfare phrase (the master's 1.2-7.2 s, crossfaded 2 s into the take) and the
  cadence (27.4-32.0 s, crossfaded 1 s), as the 1812 and 1904 ones do. `REUSE` in
  build_jaunt_music.py lists what a scene may borrow from another era: now only Remembrance
  for 1871. A rebuild keeps every unchanged cue's row and bytes, so hosted deliveries stand;
  new deliveries are hosted by the music workflow's `host` list.
- **Openings and closings that bookend a jaunt (T-3923, 2026-11-30).** The owner: "opening and
  closing music that is more engaging and cross fades into background jaunt music", music
  "coming in and then fading out towards the end of the jaunt" so it feels complete. Both come
  from score set v1's four era overtures (`10-overture-<era>.mp3`, selected 2026-11-20, never in
  the app before): each starts with the fixed Portage fanfare cut from the owner's recording
  (0-17.0 s, the same in all four) and goes on into its era's own development to a full close.
  Every jaunt, the battle and the Great Fire included, OPENS on `overture-<era>` (the first
  23 s, its last 6 s faded) and CLOSES on `finale-<era>` (17.0 s to the end, about 40 s); the
  battle, the fire and the 1871 jaunts that end at the fire keep Remembrance as their close.
  These cues are `score_statement`s (build_jaunt_music.py STATEMENTS; prepare_audio.py `cut`,
  loudness matched on the kept span, -19 LUFS against the beds' -23). The player decodes a
  statement and plays it from a buffer on the music bus beside the streamed element, so the two
  truly overlap (`recorded-audio.js § STATEMENT`): the element fades out under a statement over
  6 s, the bed rises under an opening's last 6 s, and a closing statement waits under the bed
  while the closing scene's last words are spoken, then swells in over 3 s on Outing complete
  and plays to its final chord, never cut (closing the card keeps it; the playlist waits). An
  opening still sounding ends with its outing. A statement over 24 MiB decoded, or one that
  cannot be decoded, streams on the element as cues always have. Nothing new was generated.
  Round 2, the owner the same evening: "have the music start toward the end faded under as a
  bed during the closing maybe 20 seconds ... then the closing themes can continue at full
  background volume, and when you hit end they fade instead of cutting ... music should always
  fade in and out". The closing statement now begins `STATEMENT.under_s` (20 s) before the
  closing scene's last words are done (sound.js hands the engine `jaunt.left`, from the ending's
  voice or the closing clock's reading time, main.js `jauntClosingLeft`), rising over 8 s to a
  bed's level (`under` 0.63: -4 dB, the statements' -19 LUFS against the beds' -23) while the
  bed fades out under it; it swells to its lead over 3 s when the words are done. Ending the
  jaunt while it is still under fades it away over 4 s (`end_s`); after the words it still plays
  to its close. And the element never starts or stops dead (`MUSIC_FADE`): every cue or track
  change fades out over 3 s and the next rises over 3 s; music turned off and a change of year
  fade it away over 3 s before it is released.

## Implemented foundation

The expanded catalogue now contains 34 source assets: seven era-specific music
cues, four environmental recordings (three active and the held earlier river take), and 23 additional recorded candidates.
Those candidates include wildlife/insects, horse vocalizations/hooves/harness,
woodworking, a musket, wagon, steam whistle, fire, dock/door/bell and performed
tavern chatter. Candidate previews add 5,605,876 bytes; all 41 delivery alternatives
together are 41,526,317 bytes (39.603 MiB). Eighteen candidates remain audition-only; two have dated moving-transport bindings.
Three have explicit 1835-07-01 habitat placements: the owner-approved Italian
cicada, Ontario field crickets and a distant red-wing call. Their source identity
and acoustic-proxy limitations remain visible; they are not enabled in all eras.
The library distinguishes habitat sounds, moving-team recordings and recordings still for review.

`assets/audio/intake.json` carries source evidence, proposed seasons/eras,
species uncertainties and pointers to existing 1835 fauna records. The same
fauna records may not be silently applied to 1812 or 1904. In particular, the
recorded true katydid is a late-summer candidate; the existing July record says
it is silent/not perceptible. The steam traction whistle is proposed for 1904,
not rail service in the two earlier scenes. The frog is not identified as a
bullfrog, and the tavern walla is one human performer, not Native dialogue.

The shared library is `assets/audio/catalog.json`; runtime deliveries and the
searchable Audio library are under `renderers/web/audio/`. Rebuild with
`python tools/prepare_audio.py` (ffmpeg/ffprobe). Originals remain under
`assets/audio/originals/`, outside the published tree. Keep source-specific rights:
the owner-supplied score is not licensed as an open sample collection.

Music collections are deliberately disjoint: 1812 Frontier (3), 1835 Border (2),
1904 Ragtime (10; T-3569, the owner's own set, which replaced the two waltzes on
2026-11-12). The waltzes stay catalogued with `runtime_enabled: false`. Eras listed in
the catalogue's `music_shuffle_eras` (only 1904) open at a random track and play a
shuffled order: every track once before any repeats, and a re-shuffle never reopens
with the track that just ended. The ragtime deliveries are matched to -17.5 LUFS
integrated by one static gain per track, with trailing silence cut to 0.4 s; Opus
64 kbps VBR (1.0-2.1 MB a track) with AAC-LC 112 kbps fallback. `prepare_audio.py
--ragtime-only` rebuilds just these, leaving every other verified delivery untouched. Browser selection uses Ogg/Opus first and AAC when unsupported.
Only the active cue streams. Music cycles continuously through the selected era’s
collection, wrapping to the first cue with no scheduled silence between tracks.
Period music is permitted only while exploring, inspecting, on a jaunt or touring; time travel, landing, the arrival choices and recall keep it off without changing the ambience/effects sliders. The compact loading-screen speaker retains a 44 px touch target and accessible on/off labels. Settings keep only the requested Ambience and Effects examples, grouped close to their own sliders; the additional Music/general notes were removed on owner review.
The same streaming element is retained across track endings; loading the next
file can still take a moment. There is no full-playlist preload. Music gain includes 6 dB headroom before its slider;
original decoded true peaks were -0.43 to +0.49 dBTP. Master defaults off; the
loading-screen speaker button enables it, with detailed levels in Settings.

Wind, the selected river and the lake use 22-second mono loops with a two-second edited seam. The previous river take remains held and auditionable in the library. A 48 kHz offline decoder keeps each loop at 4,224,000 bytes even when the output device runs at 96 or 192 kHz. The three eligible environmental buffers total 12,672,000 bytes within the existing 14 MiB environmental cache. River and lake play only in their own classified areas; sloughs do not borrow either recording. Music streams without full decoding into an AudioBuffer. The environmental cache is cleared on mute, hiding, context replacement, disposal and scene changes. Aborted/stale requests cannot restart playback. No network access to Freesound occurs at runtime.
The habitat scheduler shares the fixed 48 kHz decoder and adds at most one 24-second mono clip (4,608,000 bytes) in its separate bounded cache. Environment plus habitat therefore totals at most 17,280,000 decoded bytes; the environmental cache itself still remains below 14 MiB. Transport has its separate two-buffer limit described above.
Town offline downloads exclude audio media, so they do not prefetch every era or
both codecs. An explicit offline-audio option is not yet implemented; downloaded
towns therefore do not guarantee offline sound. The catalogue remains available.

The first habitat scheduler reads the existing fauna records and the actual
flora zone finder, solar hour/elevation and displayed date. It adds no habitat
geometry or second fauna fetch. Summer 1835-07-01 only: afternoon/day-dusk
cicadas in wet/mesic prairie and north timber; sparse dusk/night crickets in wet
prairie; occasional red-wing calls in sedge meadow or marsh. Other eras, viewing
seasons, alternate jaunt dates, missing habitat, and a provided freezing
temperature remain quiet. The town currently supplies no live temperature, so
weather-driven cold suppression is not active. No robin record exists here; katydids remain silent
under the actual July record.

One finite phrase plays at unchanged pitch. Each species has long cooldowns,
and a global 12–25-second gap prevents different calls filling one another's
silence. Insects attenuate with height above actual ground and stop by 32 m.
The scheduler reads surfaceHeight/groundHeight, never the 4 m walking barrier
returned by the compatibility height method over water. Bird anchors stay
1.5 m above the higher of actual ground or the Y=0 water plane. A
red-wing call originates at a fixed live-habitat point 44–84 m behind the listener,
with 3D distance attenuation; it fades out when approached within 36 m, beyond 96 m,
or brought toward view. No identifiable close bird call is emitted without an
animal body. The one pending decode stays reserved across resets until settled,
so mute/unmute cannot launch overlapping decodes or resurrect stale audio.
Master/Ambience, hidden state, disposal and speech ducking use the existing mixer.

Water type is separate from wet terrain: slough → quiet, lake → lake waves,
known river polygon → river lapping, unknown → quiet. The existing epoch vectors
and datum generate the classification catalogue. The renderer's derived lake
edge is an acoustic approximation at the mouth, recorded in LIBERTIES.md.
Water attenuation includes listener altitude above the water plane; flying above
the river does not retain the bank-level volume.

This pilot removes the old synthesized sound entirely. The Effects slider is
reserved for the next activity/transport batch; there are no replacement clicks
or hums. Music is independent of Ambience. The engine exposes setSpeechActive
for later narration ducking, without requiring any voice-service API at runtime.

Next reviewed batches: native seasonal birds and insects; slough reeds and
wetland wildlife; horse gait/hoof variants by surface; wheel/axle/harness sounds;
hand-tool activity; distant conversations; period-correct military effects;
reviewed narration and character lines. Each needs source/license and historical
placement metadata. Loading them is separate from scheduling them: visible work
and transport must drive their own events rather than an independent random loop.

Verification: unit tests cover era isolation, location classification, mute,
visibility, memory bounds and stale requests. Browser tests must decode the actual
files and exercise the loading-screen control on mobile and desktop. Technical
playback checks do not establish historical fidelity or listening quality; those
remain an audition/sign-off step before production promotion.

Activity contract (owner, 2026-11-10): identifiable sounds belong to actual scene
actors and actions. A camp conversation has two participating people, their
positions, speaking turns and reviewed language/lines. A hammer strike is emitted
by the worker's animation event. Moving hoof/wheel sounds follow the visible
assembly and its travelled distance. An offscreen or indoor source remains
attached to its real activity/location and is attenuated/occluded accordingly.
There are no free-floating conversation or hammer loops used to fake population.
Proxy recordings may supply the sound, but never invent a visible action that the
scene does not contain. This is the acceptance bar for the next activity batch.

Buildings also own sources: a tavern's indoor conversation or music follows its
era, use, occupancy and daily schedule. Doors/windows act as acoustic openings;
outside, level and high-frequency content fall with distance and obstruction.
The interior source may be hidden behind a wall without inventing visible outdoor
people. Horses need occasional snorts, breath and whinnies as well as hoofbeats;
vocalization belongs at the head, coordinated with the supported head/jaw/neck
animation, with cooldowns and variants. The architecture is entity-owned sound,
not a universal busy loop: every identifiable sound is attributable to a current
activity, animal, building or environmental process.

Wildlife contract (owner, 2026-11-10): occasional birds in spring, summer and
fall, with species-specific winter residents where supported. Use short calls
and meaningful silence, never a permanent chorus. Select candidates by Chicago
region, era, habitat, season and hour; recording location alone does not prove
historical suitability. Distant coyote calls are candidates for quieter prairie
or wetland edges at dusk/night, subject to historical review, not a default
sound in every era or built-up 1904 street. Frogs, insects and waterfowl need the
same habitat and seasonal checks. Near, identifiable calls attach to visible
animals; distant calls can originate from plausible offscreen habitat. No fauna
recordings or historical placements are approved by this design note alone.

Insects (owner, 2026-11-10): use seasonal, habitat-specific recorded layers for
grass, wooded edges and wetlands. Candidate crickets/katydids favor warm evenings;
candidate cicadas favor suitable summer daytime conditions. Species ranges,
seasonal phenology and daily activity must be checked before placement. Spring
begins sparsely, fall activity diminishes with cooling, and freezing conditions
suppress the layer. Season alone is only a fallback until actual temperature and
weather inputs exist. Periodical cicada choruses require a brood/emergence-year
check; never reuse them as a generic summer bed. Vary density gently and retain
quiet intervals; no synthetic hum or insects pasted into every habitat.

## Next implementation batches

1. **Habitat and wildlife:** author era-specific river, lakefront, slough, grass
   and tree zones; choose reviewed species; schedule short bird/fauna calls with
   randomized gaps and per-species cooldowns. Quiet hours, cold and habitat rules
   can suppress calls. A broad insect bed represents habitat, not a point animal.
2. **Visible activity:** add emitter IDs to people, horses, wagons and workplaces.
   Animation contact events trigger hoofbeats and strikes. Velocity controls
   wheel/rattle intensity; vocalization events coordinate animal animation.
   Route distance and obstruction control levels. Stop sources when their entity
   disappears, its activity ends or its layer is hidden.
3. **Occupied buildings:** link interior groups to building use and schedules.
   Door/window portals control audibility and low-pass filtering outside. Do not
   infer loud activity from a building label alone. Tavern music is a spatial
   indoor source, distinct from the visitor's non-spatial score.
4. **Speech and scoring:** separate narration and dialogue buses; recorded lines
   and captions keyed to approved scripts. Generate paid voices offline only
   after script/voice review; no visitor-side API calls or keys. Duck ambience and
   score during speech, then restore smoothly. Support interrupt/resume rules
   and avoid two intelligible conversations competing at full level.

Use one shared AudioContext. Start with a measured ceiling of eight concurrent
activity voices on mobile, reserving priority for nearby action and speech;
virtualize inaudible distant emitters instead of starting muted playback for
every object. Apply gain smoothing, per-emitter cooldowns, variant rotation and
bounded decode caches. Revisit that provisional ceiling with real scene profiling.
Spatial effects should normally be mono; music and broad ambience can be stereo.
Natural variation should primarily come from different real takes, not aggressive
pitch processing. Avoid turning every emitter up to compensate for a crowded mix.

## Library intake and quality

Keep a shared physical pool of reusable recordings with separate era eligibility
and scene placements; sharing a file does not authorize it in all three eras.
For each new item store source URL, creator, exact licence, acquisition date,
original hash, species/object/action, recording location, era eligibility,
habitat/season/hour restrictions, edit recipe, delivery hashes and audition status.
Record proxy use explicitly. Retain original licence evidence with acquisitions.

Prefer lossless real field recordings and isolated close recordings. CC0 is the
simplest reuse route; CC BY requires credits. Review each asset individually:
a site's being free does not make its whole library usable commercially, and NC,
ND or unclear terms are not automatic acceptance. Freesound is the initial source;
other field-recording and public-domain collections are candidates, not blanket
licence approvals. Purchase a small specialist pack only when free candidates
cannot meet quality or period requirements. Do not substitute synthesized effects.

Keep 44.1/48 kHz lossless masters when available. Typical audition targets are
64–96 kbps mono Opus for isolated effects and 128–160 kbps stereo Opus/AAC for
music or broad ambience; choose rates by listening, not file-size targets alone.
These are perceptual-quality goals, not a claim that lossy delivery is bit-exact
CD audio. The current environmental MP3 previews are explicitly interim sources.
Audition for modern traffic, speech, hum, wind overload, clipping, wrong surfaces,
wrong firearms, implausible fauna and audible loop seams. Check on headphones,
phone speakers and a stereo system; technical decoding is insufficient.

Deploy content-addressed/versioned media with long immutable cache headers, a
small versioned catalogue, correct MIME types, CORS and byte-range support.
Stream longer music and narration, decode only nearby short effects, prefetch at
most the next likely cue, and cancel obsolete work on scene changes. Avoid
hotlinking the free library's preview servers at runtime. Explicit optional audio
downloads should be sized per era and codec; they must not silently cache both
music formats or every era. Safari/iOS gesture and background/resume behavior
still require device verification before release.

### Overheard voices (T-4805, T-4806)

Six synthetic, fictional adults speak a single line each. Their words, delivery and placement are liberty L-overheard-4806. The [audition record](https://github.com/kevinrhaas/chicago-tickets/blob/main/T-4750-4999/T-4805-audition-voxcpm2-supplemental-character-voices-a.md#local-audition-29-december-2026) covers all 20 candidates. Only the six chosen scene takes enter the recorded catalogue. The audio credits filter “Fictional street voices” plays each on request.

| Year | Free roam start | Speaker |
|---|---|---|
| 1812 | The fort's wharf | Boatman |
| 1835 | Sauganash Hotel | Tavern keeper |
| 1871 | State Street, ordinary city | Newspaper vendor |
| 1893 | Grand Basin | Exposition guide |
| 1904 | Glessner House | Carriage driver |
| 1933 | Hall of Science | Demonstrator |

For a listening check, turn on sound and Effects, choose noon and stay outdoors at the start for a few seconds. The source is 3 m ahead and 2 m right of the start, 1.6 m above terrain. At 16 m it falls silent. Daytime hours are 09–18, with the paper call from 07. The listener must stay nearby for 1.5 seconds. One voice at a time, at least 150 seconds between starts of the same line. No speech during a jaunt, another reading, the fire or the aftermath.

The Effects layer uses the existing listener, walls, decoder and visibility controls. Only the active area's clip can load. Encoded limit 96,000 bytes, decoded limit 960,000 bytes (five seconds of mono 48 kHz), no idle cache. Audio publication replaces local paths with verified media URLs and removes the MP3s from the web mirror. Rebuild a delivery with `python3 tools/prepare_audio.py --candidates overheard-fort-boatman` or another stem from the intake, then verify its exact bytes before use.

Run `node tools/test_overheard.mjs` and `node tools/test_overheard_browser.mjs`. Add `--hosted` to the latter for live media. It uses real scene coordinates and the sound graph on a test page at desktop and phone widths.
