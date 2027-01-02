# Chicago 4D · Local voice rehearsal

T-4836, T-4867 and T-4875 • Mac handoff

## Try it

Use an Apple silicon Mac running macOS 13.3 or later, or Linux x86-64, with Python 3.12, curl and tar. A source checkout also needs Node 22. The standalone kit contains an exported cast and needs no Node installation. Use the extracted kit directory or the checkout's `chicago/4d` directory as your working folder.

1. Run `bash tools/setup_encounter_voice.sh` in Terminal. Set `PYTHON` to the path to Python 3.12 if necessary. Allow about 2 GB of disk space for setup. It downloads pinned public models, a llama.cpp release and Python packages to a user cache. It checks release and model hashes, creates a virtual environment and speaks a test line to memory. Setup then prepares a small local library for the reviewed cast. To skip preparation run `bash tools/setup_encounter_voice.sh --no-library`.
2. Run each of the two commands it prints in a separate terminal. Wait for the local model and the lab to start. Leave both running.
3. Open [the listening room](http://127.0.0.1:8312/) in Safari or Chrome on this machine. Pick a character, type up to 160 characters and send. Try “What’s the view like from the wheel?” with the 1893 attendant and “Where were you born and who did you marry?” with Frances M. Glessner. Try “Who won the election in 2008?” The speaker should decline. Ask “Come again?” after an in-scope answer.
4. Close with Control-C in both terminals. The model cache defaults to `~/.cache/chicago-4d/encounters`. The installer accepts `ENCOUNTER_HOME` for another directory outside the project.

## Keep a conversation going

Ask Alexander N. Fullerton “What do you do?” and choose **Tell me more** twice. He can go from his profession to his 1833 sign to the newspaper notice. Ask “Which paper?” Ask Frances M. Glessner “Where were you born?” then “And when?” The previous topic can disambiguate a follow-up. Switching speakers, clearing the conversation or getting an unsupported answer resets that context. **Hear again** replays the last question in its original context. Try a different delivery before replaying. You can stop a reply without losing the words you already typed.

For two questions together, try “What is your name and your profession?” with John S. C. Hogan. **Ask both** or **Ask first two** fills in two examples. Each answer keeps its natural delivery and the last subject carries into the next turn. Swap the order of the questions to check both the speech and the follow-up. A manual emotion applies to the whole answer.

## Choose how much speech to prepare

| Setup command | Saved locally |
| --- | --- |
| `bash tools/setup_encounter_voice.sh` | Chat in the speaker’s natural direction, 266 clips |
| `bash tools/setup_encounter_voice.sh --all-deliveries` | Chat, Discuss, Whisper, Shout and Yell in the natural direction, 1,330 clips |
| `bash tools/setup_encounter_voice.sh --no-library` | Skip the build and use live synthesis |

On the test Linux CPU with weights already downloaded, a fresh Chat build took 4 minutes and 21 MiB. Extending that to all five deliveries took another 17 minutes and brought the file to 105 MiB.

Each build includes a short reply to unsupported questions. The file is `reviewed-speech.bank` in the model cache. The printed lab command uses `--library` to read it. Rerun the same build command after an update. A default build replaces the expanded set with Chat only. Setup reuses matching clips, repairs corrupt ones and needs temporary space for a second copy. Stop the server before rebuilding and restart it afterward. Delete the file to remove the library.

Library matches require the same voice weights and configuration, rendering code, speaker, words, delivery and emotion. A changed voice renderer requires a new build. With an old or missing clip, or a custom emotion, Piper may have to render speech while you wait. Leave emotion at **Natural** for the fastest playback. The transcript identifies library hits and live synthesis.

## In the game

Use **Nearby → Talk** with someone within reach. The normal **Ask** button, stories, directions, objects and errands use [the street conversation system](PEOPLE-ENCOUNTERS.md). Its recorded library, device reader and optional local VoxCPM reader continue to work independently of this pilot. You do not need either server for ordinary play. **Free chat** separately improvises with an on-device browser model and reads screened sentences with a device voice. **Ask live** explicitly sends one question to this lab for a reviewed reply in the selected character’s Piper voice. Starting one stops the other. Turn off Free chat for ordinary Ask.

For a **source checkout**, run `bash tools/publish.sh`, append `--walk` to the second server command, then open [the Sauganash meeting](http://127.0.0.1:8312/4d/walk/?year=1835&anchor=sauganash&meet=fullerton_alexander&voice-lab=1). Choose Free roam. Ask Alexander N. Fullerton “When did you put out your sign?” with **Ask live**. The ordinary Ask button remains available for scene dialogue. The separate live action sends only the question and a small set of identifiers to the loopback lab. It cannot trigger orders, change the journal or give out items. The standalone kit includes the listening room only.

The extra button appears only for selected adults on a reviewed day. Try [the 1893 wheel](http://127.0.0.1:8312/4d/1893/?voice-lab=1) on the default 8 July visit or on 1 July. The [passengers at Congress Street](http://127.0.0.1:8312/4d/walk/?year=1893_downtown&day=1893-07-01&voice-lab=1) use 1 July only. Riders on the elevated share two seated passenger roles. This leaves their individual game identities intact. If Narration is muted, read the reply or enable sound to listen. In the stands a seated person can turn to listen. Instanced spectators do not have individual facial rigs.

## What is proved

The lab offers 52 distinct synthetic voices with 133 reviewed question and answer pairs. Use **Time and place** to narrow the list.

| Scene | Voices | Try asking |
| --- | ---: | --- |
| 1812 Fort Dearborn | 8 | Rebekah Wells Heald about her family |
| 1835 Early Chicago | 9 | John S. C. Hogan about his name and occupation |
| 1871 Before the fire | 8 | A watchmaker where he lives |
| 1893 World’s Fair | 6 | The cider server about the balloon or the volcano |
| 1893 Downtown | 5 | A seated passenger about the fare or the cable cars |
| 1904 Prairie Avenue | 9 | Frances M. Glessner about her birthplace and husband |
| 1933 Century of Progress | 7 | The Midway vendor about the alligators |

The server accepts typed questions, checks the speaker and date, then looks for subjects in that speaker’s record. It plays up to two clear answers in question order. Only competing readings of a question go to local Qwen3-0.6B Q4_K_M via llama.cpp. A one-letter selection chooses among eligible answers. A slow, invalid or unavailable model falls back to the first eligible reading. The pilot can misunderstand a question and may answer only the supported part. It retains one topic of conversational context. Free chat in the game is a separate improvisation mode.

**First text** and **Audio ready** are server times. **Play start** measures from submitting a question until the browser schedules the first audible sentence to begin playback. Output hardware can add delay. Measure a fresh question first, then repeat. Stop and restart the lab for a fresh session. A first use of live synthesis may take several seconds.

With the default library, the two formerly slow questions above went from 3,865 and 3,264 ms to 6.2 and 3.5 ms to the first complete audio packet on Linux loopback. In a separate run, Chromium detected the first speech signal after 290 and 186 ms from submission. Across 11 browser cases covering all seven scenes, the median was 96 ms. The five-delivery library took a median 2.9 ms to first packet on the previous 12-question mixed-delivery sample. These measurements used running services and prepared audio. They exclude installation and hardware output latency. They do not measure the Mac, improvised dialogue or GPU frame times.

Piper speaks one sentence at a time, enabling playback while the next sentence is prepared. Each character has a stable casting. Delivery and emotion use timing, energy, phoneme variation and signal processing. They approximate acting. The voices and accents are creative choices. All dialogue is dramatized. No cloning or claim of historical authenticity is intended.

Listen with headphones in both browsers. Check date and speaker switching, two-sentence order, lip movement in the walk, stop mid-sentence, reopen, change voice style, mute, switch tabs and try a different character. Time first sound and gaps on cold and repeat questions. Compare the game frame time while listening to its idle frame time. Keep Apple GPU performance and voice quality as separate sign-offs.

## Cost and boundaries

There are no paid model calls, hosting or Firebase writes in this pilot. The first install needs network access. Local inference uses the machine's CPU or GPU and electricity. Both services bind to loopback. The HTTP gateway serves a single active turn, validates origin and host and rejects other speakers and dates. It keeps up to 128 replies keyed by a digest and 8 MiB of audio in RAM. During conversations the server only reads the prepared library. It does not save player questions, conversation history or on-demand synthesis to disk. The browser holds the current dialogue and the model can retain context in RAM. Use a trusted, single-user machine. Do not expose these development servers to a network.

For a shared pilot, first measure listener-hours, unique speech seconds, concurrent turns, first-sound latency and cache reuse. Keep reviewed reusable performances in object storage with keys for actor, wording, model, version and direction. Keep the game authoritative. Only a reviewed action can change a quest or grant an object. Use an authenticated gateway, limited requests, explicit consent and short-lived session context. Only add Firebase identity or persistence if appropriate for the audience. Require an application-side hard spending limit and a stop switch before paying for hosted inference. Billing alerts alone cannot enforce a cap. Re-evaluate cost with measured use before moving beyond a small pilot.

## Reproduce and credit

Run `python3 tools/test_encounter_server.py`, `node tools/test_voice_lab.mjs`, `node tools/test_stand_audience.mjs` and the [street conversation checks](PEOPLE-ENCOUNTERS.md#verification) from the checkout. The stream test uses simulated audio and split packets. The server test exercises the contract without downloading a model. To export the cast run `node tools/encounter_cast.mjs > /tmp/cast.json`.

[Qwen3-0.6B](https://huggingface.co/Qwen/Qwen3-0.6B) (Apache 2.0), [Unsloth GGUF](https://huggingface.co/unsloth/Qwen3-0.6B-GGUF), [llama.cpp](https://github.com/ggml-org/llama.cpp) (MIT), [Piper](https://github.com/OHF-Voice/piper1-gpl) (GPL 3.0), [LibriTTS high voice](https://huggingface.co/rhasspy/piper-voices/tree/main/en/en_US/libritts/high) trained on [LibriTTS](https://openslr.org/60/) by Heiga Zen, Viet Dang, Rob Clark, Yu Zhang, Ron J. Weiss, Ye Jia, Zhifeng Chen and Yonghui Wu ([CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)). Audio examples use synthetic performances with altered timing, prosody, level and delivery. Voice selection also used speaker categories from [LibriSpeech](https://openslr.org/12/) by Vassil Panayotov, Guoguo Chen, Daniel Povey and Sanjeev Khudanpur ([CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)). The categories guided casting alongside pace and pitch. They do not establish period, age or accent. Review model, source and performance rights before distribution.
