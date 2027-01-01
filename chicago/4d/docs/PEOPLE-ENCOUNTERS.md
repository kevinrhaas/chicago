# Street conversations

Enter Free roam on foot. Come within eight metres of a person and open **Nearby** with **R** or the touch control. Pick the person, then **Talk**. The speaker stays in the street. **Escape** or the close button releases them. **More requests** shows deliveries, directions and the jobs their day permits. The sound key can enable the game’s master and narration channels. It leaves the computer’s volume alone.

For a reproducible introduction, open the [Sauganash Hotel meeting](http://127.0.0.1:4836/walk/?year=1835&anchor=sauganash&meet=fullerton_alexander) on a running local mirror and choose Free roam. A first-entry meeting uses the ordinary Find stand for someone present in town. Resumes and selected destinations keep their own arrivals.

1. Ask Alexander N. Fullerton for his story. Ask “Where are the Forks?” to start walking directions.
2. Choose **Can you help me?** and take the folded paper. Read its clue in **Pack**.
3. Try “What was the clue again?” or “What should I do next?” Select **Choose a witness nearby** and choose Orrin Sheldon if he is still there. Show him the paper. Ask “What did you say?” to hear the explanation again.
4. Choose **Return to Alexander N. Fullerton**, or use the matching entry in the Pack. Choose **Bring back word** to report what Sheldon said. Check **Log book** and **Pack**. The return can be credited once.
5. Try “Would you carry this box for me?” and accept the offered job. A change of day or activity can change the response.

You can leave at any stage. Open **Pack** to see unfinished errands first. Expand **People met** to revisit a speaker and continue a story. The list belongs to this district. Selecting a nearby person starts a meeting without sharing the object. If they leave, pick someone else or approach a speaker in the street. A named resident can also be found through the directory when available. Crowd visitors might no longer be present.

## Speak to a neighbour

In **Talk**, turn on **Enable sound & listen** for audible replies. Choose **Speak**, allow microphone access and wait for **Listening on this device**. Ask one short question in English. Pause to send or press **Finish**. **Cancel** discards the turn. Starting a new turn interrupts playback. Closing Talk or hiding the tab stops capture. The text box and choices work without a microphone.

For a short hands-free exchange, choose **More requests → Keep talking → Start**. If sound is off, use **Enable sound & start**. After each reply wait for **Listening** before asking your next question. Each question uses a fresh microphone session. The mic is off while the other person answers. There is a short pause before it opens again. The resident can lean in and acknowledge a pause as you speak. Reduced motion keeps the pose still.

Press **Stop listening** at any time or say “stop listening” when the mic is open. Silence, switching windows, typing, changing speakers or missing audio also ends the exchange. Five questions end it automatically. The choice applies to this exchange only. Use **Speak** for one question at a time when reading captions. For improvised answers, turn on **Free chat** before starting the exchange.

Try this route in 1835 at the Sauganash with Alexander Fullerton.

1. Ask “Tell me your story” and “Can you help me?”
2. Ask “May I have the folded paper?” and “Why does that matter?” Fullerton explains what puzzles him about the two ink spots. Ask “Who should I show it to?” Pick another available person.
3. Ask the witness “What do you make of this folded paper?” Try “Can I see it again?” to repeat their reading. Return to Fullerton and say “I brought word back.” If you chose Orrin Sheldon, try “I heard back from Sheldon.” The object stays in your Pack.
4. For directions try “Where are the Forks?” or “Where is my next stop?” during a trek. For a job, ask “Would you carry this box for me?” if **Carry goods** is available in **More requests**. Confirm the proposal with the **Yes** button or “Yes, start now.”

The game checks spoken and typed requests against what the speaker can do, the current errand and your Pack, even in **Free chat**. Choose the specific object on screen when a request is ambiguous. Only the game can perform actions. An improvised promise cannot change a mission.

Use HTTPS or localhost. The game checks for an installed English recognizer that supports [local processing](https://developer.mozilla.org/en-US/docs/Web/API/SpeechRecognition/processLocally). Otherwise it offers a **67 MB** download of [Whisper Tiny English](https://huggingface.co/onnx-community/whisper-tiny.en/tree/794207fec2761281fe63a23a94b7e9f53a4efbc1) and [Transformers.js](https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.8.1/) with its WebAssembly runtime. Press **Speak** again after setup. Audio is processed on the device and discarded after the turn. The game keeps the transcript in the open conversation. The file hosts receive ordinary download requests. **More requests → Remove speech recognition download** clears this model separately from Free chat and your saved errands. Storage, memory and browser support vary.

## Free chat in the browser

In **Talk**, choose **Free chat** to improvise a conversation. Try “What do you notice by the river?” and then “How does that make you feel?” If sound is off, choose **Enable sound & listen**. Switch **Free chat** off to return to **Ask**. Ordinary choices always use the written dialogue. A written answer starts a new topic. For short follow-ups like “Why does that matter?”, the browser can use that topic or a clue you have already heard in this visit. Very young children keep their short scripted exchanges.

The browser first checks for an already available English [Prompt API](https://developer.chrome.com/docs/ai/prompt-api) model. Otherwise it offers an optional **502 MB** download. This includes the [Qwen2.5 0.5B Instruct Q4_K_M](https://huggingface.co/Qwen/Qwen2.5-0.5B-Instruct-GGUF) weights (Apache 2.0) and the [wllama](https://github.com/ngxson/wllama) 4.1.0 WebAssembly runtime (MIT). The game's HTML and assets still need static hosting. Model files come from Hugging Face and jsDelivr, which see ordinary file requests. The game sends neither a prompt nor a generated reply to an inference service. No separate speech server, secret, cloud API subscription or open Mac is needed.

The browser can reuse these files through Cache Storage on the same origin. **More requests → Remove downloaded model** removes this game's copy after Free chat has been opened. Clearing site data can also clear saved errands. Private browsing, low disk space and browser eviction can prevent reuse. The model is separate from the six year packs. A secure context, WebAssembly support and sufficient memory are required for the download path. It can be slow on a phone, especially with the 3D scene open. Use **Cancel** to keep the written game.

The game keeps up to two pairs of free-form turns in memory for this visit. It supplies the year, local context and selected details about the speaker. The model has no tools or access to inventory, journal, waypoints or job controls. Only written interactions can grant credit or issue orders. Generated lines are labelled in the panel. They can contain errors and must not be used as historical evidence.

For spoken Free chat use **More requests → Natural voices** in Talk. The game sends the first screened sentence to the local speech worker and prepares the next while the first plays. A slow device can pause between sentences. **Stop voice**, a new question or leaving the conversation interrupts playback. The VoxCPM option below handles only scripted material.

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

Open [the local walk](http://127.0.0.1:4836/walk/?year=1835) and turn on sound. Talk offers two ways to listen.

- **Recordings only** starts with the original ElevenLabs cast when a matching performance exists. Talk checks the speaker, voice ID and words for the entire reply. For a simple introduction, it can choose an original greeting appropriate for that hour and show its actual words. The speaker’s name stays in the heading. A prepared game recording can start a conversation if the original is missing. Talk remembers the performer when you come back during the same scene. If the other cast has a reply, you can choose to switch. Otherwise the caption remains and **Get natural voices** offers a complete reading.
- **More requests → Natural voices → Download · 120 MB** selects one browser voice per person across written dialogue, Free chat, replay, greetings, questions and stories in every year. It replaces the recorded cast. The six shared profiles have a stable pitch and pace adjustment per person. Two lighter profiles represent young speakers. This mode cannot generate the original ElevenLabs performances. No interactive reply uses the operating system reader. On some devices the first sentence can take several seconds. If playback fails, choose **Try voice again**.

**Nearby → Tell me your story** uses the paragraphs on the card. With sound off, choose **Enable sound & listen**. Where recordings are incomplete, the card offers the same natural voices download or **Use saved voices**. This changes the voice setting for Talk too. The card reads from the beginning, including a missing introduction. **Stop voice** cancels an active reading. **Hear again** restarts it. This separate card is available in 1812, 1835, 1871 and 1904. The fair and downtown roles use Talk.

The game pack contains 1,062 performances of 254 lines. The original media archive is separate. Tours and ambient conversations retain their recorded performances.

The browser may save the downloaded models on this origin. **Recordings only** switches back without deleting them. **Remove voices** clears the voice files separately from Free chat and dictation. The last four spoken pieces can be replayed from memory during a conversation. Closing it clears those pieces. The game never uploads dialogue for speech generation.

The voice worker loads verified files only after consent. It uses the [Kokoro v1 ONNX model](https://huggingface.co/onnx-community/Kokoro-82M-v1.0-ONNX/tree/1939ad2a8e416c0acfeecc08a694d14ef25f2231) (Apache 2.0) with Transformers.js 3.8.1 and its WebAssembly runtime. [Phonemizer.js](https://github.com/xenova/phonemizer.js) 1.2.1 with eSpeak NG supplies pronunciation. The six presets are af_heart, af_bella, am_fenrir, am_michael, af_sarah and am_puck. See the [upstream model credits](https://huggingface.co/hexgrad/Kokoro-82M#creative-commons-attribution) for Koniwa tnc (CC BY 3.0) and SIWIS (CC BY 4.0).

Nelson’s introductory recording reads 1848 as “eighteen forty-eight” and his home address uses “eighteen hundred”. His return as a visitor follows the household tour reconstruction. The Glessner household record dates his employment through 1902. The conversation keeps the 1904 date and the original degree of uncertainty about his birth.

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

Each of the seven districts uses the same voice library. The two 1893 districts share a year and have different story records. The opening varies with the hour, person and events. The first conversation, later visits, speaking modes, moods, clues, handovers, witnesses, returns and common fair exchanges are exercised against the authored scripts. Names, household details, directions and infrequent replies may need Natural voices. The pack downloads its index on demand and plays individual recordings as needed.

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
node tools/test_encounter_neural.mjs
node tools/test_encounter_voice_settings.mjs
node tools/test_encounter_walk.mjs --prairie
python3 tools/render_encounter_voices.py --check --output renderers/web/encounter-voices
node tools/test_encounter_voice_browser.mjs
node tools/test_encounter_walk.mjs --static
node tools/test_encounter_walk.mjs --visits
node tools/test_encounter_walk.mjs --scenes
node tools/test_encounter_improv.mjs
node tools/test_encounter_native.mjs
node tools/test_encounter_model.mjs
node tools/test_encounter_stream.mjs
node tools/test_encounter_free_walk.mjs
node tools/test_encounter_requests.mjs
node tools/test_encounter_mic.mjs
node tools/test_encounter_asr.mjs
node tools/test_encounter_spoken_walk.mjs
node tools/test_encounter_keep_talking.mjs
```

For a real download and a second, cached visit in a temporary browser profile, run `node tools/test_encounter_free_walk.mjs --download`. The normal gate exercises the model and speech adapters with isolated test doubles, without fetching weights.

The spoken walk simulates local recognition on desktop and phone layouts. To check actual audio processing in Chromium, run `node tools/test_encounter_voice_walk.mjs --download` on a Mac with Playwright, say and ffmpeg. It downloads the speech, recognition and chat models in a temporary profile, switches offline and feeds synthesized questions through the capture pipeline without opening a physical microphone.

Add `--keep` to the download test for five microphone sessions. The last one ends the exchange by voice. Use `--clue` in place of `--keep` to hear why the object matters, then ask an unrelated open question before the automatic stop. The separate Keep talking walk uses simulated native recognition and actual recordings to check interruption, stale callbacks, natural endings and loss of focus on desktop and phone layouts.
