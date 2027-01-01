# Street conversations

Enter Free roam on foot. Come within eight metres of a person and open **Nearby** with **R** or the touch control. Pick the person, then **Talk**. The speaker stays in the street. **Escape** or the close button releases them. **More requests** shows deliveries, directions and the jobs their day permits. The sound key can enable the game’s master and narration channels. It leaves the computer’s volume alone.

For a reproducible introduction, open the [Sauganash Hotel meeting](http://127.0.0.1:4836/walk/?year=1835&anchor=sauganash&meet=fullerton_alexander) on a running local mirror and choose Free roam. A first-entry meeting uses the ordinary Find stand for someone present in town. Resumes and selected destinations keep their own arrivals.

1. Ask Alexander N. Fullerton for his story. Ask “Where are the Forks?” to start walking directions.
2. Choose **Can you help me?** and take the folded paper. Read its clue in **Pack**.
3. Try “What was the clue again?” or “What should I do next?” Select **Choose a witness nearby** and choose Orrin Sheldon if he is still there. Show him the paper. Ask “What did you say?” to hear the explanation again.
4. Choose **Return to Alexander N. Fullerton**, or use the matching entry in the Pack. Choose **Bring back word** to report what Sheldon said. Check **Log book** and **Pack**. The return can be credited once.
5. Try “Would you carry this box for me?” and accept the offered job. A change of day or activity can change the response.

You can leave at any stage. Open **Pack** to see unfinished errands first. Expand **People met** to revisit a speaker and continue a story. The list belongs to this district. Selecting a nearby person starts a meeting without sharing the object. If they leave, pick someone else or approach a speaker in the street. A named resident can also be found through the directory when available. Crowd visitors might no longer be present.

## How to extend a conversation

- The entry point in `renderers/web/js/main.js` extends a greeting, pauses eligible routes and restores the camera and attention on close. The existing inspection, story and question readers remain available. `encounter.js` owns the visit, controls, transcript and audio callbacks.
- `encounter-dialogue.js` exposes the pure function `dialogueTurn(context, previousState, input)`. Give it the exact district, person ID, date and the person's card and tale library where available. Pass the active waypoint and current position for direction questions. The return includes caption lines, choices, a new state, acting directions and effects. Matching uses scripted English and the available record. Unrecognized questions can be declined. Never pass player text to a speech reader.
- `encounter-repertoire.js` holds the district lines, trade cues and ten object puzzles. Add a matching mesh in `human-offer.js` for each new object. Story and clue precede collection. Very young speakers have short exchanges without errands. The state distinguishes the fair from downtown in 1893.
- `encounter-journal.js` saves flags, item, witness and completion by scene in the browser. Typed questions and the transcript live only in the open conversation. If storage fails the visit can continue in memory. An unreadable save is left intact. Changes in multiple tabs are not transactional.
- Pass the preceding reply as `context.previous` for a follow-up in the current conversation. For example, a witness can repeat their reading without awarding a second credit. Only the active visit holds this reply. Saved story and place identifiers are resolved against the current scene and date. A trek keeps its own waypoint.
- `encounter-visits.js` shares the four progress indicators and witness list between **Talk** and **Pack**. `streetVisits` looks up visible speakers again on selection. Choosing a name, including **Meet again**, cannot create a clue, witness or return. Only the selected exchange does that. The closest five eligible contacts appear within eight metres.
- For trek scripts, listen on window for `chicago4d:encounter`. Its detail includes `scene`, `personId`, `intent`, `effects` and, where applicable, `item`. Effects include `clue`, `collect`, `guide`, `witness`, `returned` and `order`. A request is a proposal. Only an accepted order emits the order effect. That signals the start of a task. The day engine controls its outcome. An existing trek keeps its waypoint.

```js
window.addEventListener('chicago4d:encounter', ({ detail }) => {
  if (detail.scene !== '1835') return;
  for (const effect of detail.effects) {
    if (effect.type === 'returned' && effect.from === 'fullerton_alexander') {
      console.log('The paper was explained by', effect.by);
    }
  }
});
```

## Performance

`human-performance.js` scores ten gestures, four deliveries and nine facial states on existing rigs. It uses the audio clock when present. Silent caption timing is approximate. Existing grips, seated poses and locomotion take priority. A free hand can present a prop. A worker with a load can point with eyes and chin while keeping the load steady. Baskets hang upright at the hand. Woodcutters follow an arc above the block. The exchange still works without one. Reduced motion suppresses the optical push and the prop display. Distant crowd cards and seated instances do not acquire a new rig. The shader warm-up path reuses a previously drawn skin while a facial expression program links.

The people, voices, movements, dialogue and objects are reconstructions. See L-people-encounters in [LIBERTIES](LIBERTIES.md). The recorded arrivals, existing cards, tales and scene dates constrain the dialogue. A sampled origin or inferred motive on a household card is omitted from the generated arrival story. The historical card remains available for provenance. A successful data test cannot authenticate a line, an accent or a gesture.

The question and listening poses use the existing facial controls. Phrase boundaries and gestures are estimates timed to the performance. The speaker marker follows the current rig’s head and the voice level. Reduced motion keeps the level display still.

## Speech in the browser

Run from `chicago/4d`. The standard mirror serves static files. Players need no speech server, account, API key or model download. To preview locally, run the following commands.

```sh
bash tools/publish.sh
python3 tools/serve_encounters.py --port 4836
```

Open [the local walk](http://127.0.0.1:4836/walk/?year=1835). Exact available recordings take priority. The static walk includes 1,004 performances across six original synthetic voices. Ten of them cover the afternoon meeting above from Fullerton’s introduction to the offer to carry goods. That exchange can play entirely in the browser with the game’s sound enabled. A different hour, route or conversation history can change a reply. A speaker has a stable casting and small pitch and pace variation. Other lines can use the optional local reader or a local English device voice. Captions remain when playback fails. A device voice may approximate the intended delivery. The browser does not capture a microphone.

The optional reader uses [VoxCPM](https://github.com/OpenBMB/VoxCPM), local weights, the six separately saved synthetic signatures and Node for estimated phoneme timing. No reference from a real speaker is needed. Use the Python environment containing voxcpm, numpy and soundfile.

```sh
python3 tools/serve_encounters.py --weights "$WEIGHTS" --signatures "$SIGNATURES" --device mps
```

For the optional reader, add `voices=local` on 127.0.0.1. The reader accepts the authored reply and performance directions only from the same loopback origin. The server stores a limited in-memory audio cache. It does not download weights, store submitted text on disk or allow a caller to choose a reference file. A long answer is split after exact recording lookup. Slow or interrupted requests can fall back. Existing hosted recordings and some interior models still depend on the configured media origin.

To audition a new set, start with two empty directories and the editable script in `tools/encounter_voices.json`. Rendering also needs ffmpeg. Keep signatures outside the published tree. Takes from the local reader have a null seed. A new render of those lines will differ. Listen to the takes and check the alignments before replacing the pack.

```sh
python3 tools/render_encounter_voices.py --weights "$WEIGHTS" --device mps --output "$TAKES" --signatures "$SIGNATURES"
python3 tools/render_encounter_voices.py --check --output "$TAKES"
```

## Keeping common replies recorded

Each of the seven districts uses the same voice library. The two 1893 districts share a year and have different story records. The opening varies with the hour, person and events. The first conversation, later visits, speaking modes, moods, clues, handovers, witnesses, returns and common fair exchanges are exercised against the authored scripts. Names, household details, directions and long or infrequent replies can still require the installed reader. The pack downloads its index on demand and plays individual recordings as needed.

Run `node tools/encounter_coverage.mjs --complete` with the source data present. It checks 8,676 teller records, 64 additional cards for children under five, two further street entries and 224 sampled roles and passersby. A case is one person or example in one scene. This is a check of the exercised paths, not every possible activity or choice of words. First meetings are tested at three hours and with an unknown hour. The coverage tool also checks the 1871 fire.

To identify missing performances for a changed script, choose new file names outside the project and run the survey before recording.

```sh
node tools/encounter_coverage.mjs --common --reach "$MISSING" --batch "$SCRIPT"
python3 tools/render_encounter_voices.py --script "$SCRIPT" --resume --weights "$WEIGHTS" --device mps --output "$TAKES"
python3 tools/render_encounter_voices.py --script "$SCRIPT" --check --output "$TAKES"
node tools/encounter_coverage.mjs --complete --pack "$TAKES/index.json"
```

Start `$TAKES` as a copy of the current pack for that workflow. Existing recordings are validated and retained. Review the new takes and their timings. Update both the script and the pack together. The automated build verifies the script, file list, duration bounds and audio digests without FFmpeg. The full authoring check decodes each file and measures its duration and levels.

## Verification

Use the project's Node 22 environment. Browser checks need Playwright and an installed Chromium. Set PW_EXECUTABLE if it is outside Playwright's normal location. The last two checks use the running mirror at port 4836 and an isolated browser profile.

```sh
node tools/test_encounter_dialogue.mjs --cards
node tools/test_encounter_journal.mjs
node tools/test_human_performance.mjs
node tools/test_encounter_voices.mjs
python3 tools/render_encounter_voices.py --check --output renderers/web/encounter-voices
node tools/test_encounter_voice_browser.mjs
node tools/test_encounter_walk.mjs --static
node tools/test_encounter_walk.mjs --visits
node tools/test_encounter_walk.mjs --scenes
```
