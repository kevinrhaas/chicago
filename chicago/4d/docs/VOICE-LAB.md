# Chicago 4D · Local voice rehearsal

T-4836 and T-4867 • Mac handoff

## Try it

Use an Apple silicon Mac running macOS 13.3 or later, or Linux x86-64, with Python 3.12, curl and tar. A source checkout also needs Node 22. The standalone kit contains an exported cast and needs no Node installation. Use the extracted kit directory or the checkout's `chicago/4d` directory as your working folder.

1. Run `bash tools/setup_encounter_voice.sh` in Terminal. Set `PYTHON` to the path to Python 3.12 if necessary. Allow about 2 GB of disk space for setup. It downloads pinned public models, a llama.cpp release and Python packages to a user cache. It checks release and model hashes, creates a virtual environment and speaks a test line to memory. Setup then prepares a small local library for the reviewed cast. To skip preparation run `bash tools/setup_encounter_voice.sh --no-library`.
2. Run each of the two commands it prints in a separate terminal. Wait for the local model and the lab to start. Leave both running.
3. Open [the listening room](http://127.0.0.1:8312/) in Safari or Chrome on this machine. Pick a character, type up to 160 characters and send. Try “What’s the view like from the wheel?” with the 1893 attendant and “Where were you born and who did you marry?” with Frances M. Glessner. Try “Who won the election in 2008?” The speaker should decline. Ask “Come again?” after an in-scope answer.
4. Close with Control-C in both terminals. The model cache defaults to `~/.cache/chicago-4d/encounters`. The installer accepts `ENCOUNTER_HOME` for another directory outside the project.

## Keep a conversation going

Ask Alexander N. Fullerton “What do you do?” and choose **Tell me more** twice. He can go from his profession to his 1833 sign to the newspaper notice. Ask “Which paper?” Ask Frances M. Glessner “Where were you born?” then “And when?” The previous topic can disambiguate a follow-up. Switching speakers, clearing the conversation or getting an unsupported answer resets that context. **Hear again** replays the last question in its original context. Try a different delivery before replaying. You can stop a reply without losing the words you already typed.

Setup saves default conversational performances and a short response to unsupported questions in `reviewed-speech.bank` in the model cache. On the first Linux run, preparing 70 clips took about 75 seconds and used 5.9 MiB. Repeating setup with the downloads present took about six seconds. It reuses unchanged clips and replaces damaged audio. Delete the file to remove the library. The printed lab command uses `--library` to read it. If a clip is missing, corrupt, out of date, or requested in a different style, Piper renders it locally. Library matches require the same voice weights and configuration, rendering code, speaker, words, delivery and emotion.

## In the game

Use **Nearby → Talk** with someone within reach. The normal **Ask** button, stories, directions, objects and errands use [the street conversation system](PEOPLE-ENCOUNTERS.md). Its recorded library, device reader and optional local VoxCPM reader continue to work independently of this pilot. You do not need either server for ordinary play. **Free chat** separately improvises with an on-device browser model and reads screened sentences with a device voice. **Ask live** explicitly sends one question to this lab for a reviewed reply in the selected character’s Piper voice. Starting one stops the other. Turn off Free chat for ordinary Ask.

For a **source checkout**, run `bash tools/publish.sh`, append `--walk` to the second server command, then open [the Sauganash meeting](http://127.0.0.1:8312/4d/walk/?year=1835&anchor=sauganash&meet=fullerton_alexander&voice-lab=1). Choose Free roam. Ask Alexander N. Fullerton “When did you put out your sign?” with **Ask live**. The ordinary Ask button remains available for scene dialogue. The separate live action sends only the question and a small set of identifiers to the loopback lab. It cannot trigger orders, change the journal or give out items. The standalone kit includes the listening room only.

The extra button appears only for the selected adult speakers on their reviewed day. For [the 1893 wheel](http://127.0.0.1:8312/4d/1893/?voice-lab=1&day=1893-07-01) use 1 July. The ordinary fair opens on 8 July. The [passenger at Congress Street](http://127.0.0.1:8312/4d/walk/?year=1893_downtown&day=1893-07-01&voice-lab=1) uses the same reviewed date. If Narration is muted, read the reply or enable sound to listen. In the stands a seated person can turn to listen. Instanced spectators do not have individual facial rigs.

## What is proved

Thirteen synthetic voices cover seven scenes from 1812 to 1933. The cast export contains 39 reviewed topics, including jobs, family connections, directions, fares and attractions. The server first checks the speaker, date and relevant topics. With one clear match it can play the approved line immediately. With several matches a local Qwen3-0.6B Q4_K_M model through llama.cpp helps select up to two topics, phrasing and emotion. If the director is unavailable, the service falls back to reviewed wording. It can still misunderstand questions. The lab has one topic of conversational context and accepts typed questions. The game’s separate Free chat mode can improvise.

On a shared Linux CPU the same 12 questions across chat, discussion, whisper and shout went from 4.57 s to 0.46 s median time to the first complete audio packet on loopback. Six used prepared audio (2–7 ms), four used live synthesis (0.91–1.77 s) and two combined questions used the model and synthesis (3.26–3.87 s). This is a small mixed sample. The median for the 39 default prompts with the library was 2.2 ms. These numbers exclude installation, browser decoding, audio startup and frame delays. They do not measure Mac performance.

Piper speaks one sentence at a time, enabling playback while the next sentence is prepared. Each character has a stable casting. Delivery and emotion use timing, energy, phoneme variation and signal processing. They approximate acting. The voices and accents are creative choices. All dialogue is dramatized. No cloning or claim of historical authenticity is intended.

Listen with headphones in both browsers. Check date and speaker switching, two-sentence order, lip movement in the walk, stop mid-sentence, reopen, change voice style, mute, switch tabs and try a different character. Time first sound and gaps on cold and repeat questions. Compare the game frame time while listening to its idle frame time. Keep Apple GPU performance and voice quality as separate sign-offs.

## Cost and boundaries

There are no paid model calls, hosting or Firebase writes in this pilot. The first install needs network access. Local inference uses the machine's CPU or GPU and electricity. Both services bind to loopback. The HTTP gateway serves a single active turn, validates origin and host and rejects other speakers and dates. It keeps up to 128 replies keyed by a digest and 8 MiB of audio in RAM. During conversations the server only reads the prepared library. It does not save player questions, conversation history or on-demand synthesis to disk. The browser holds the current dialogue and the model can retain context in RAM. Use a trusted, single-user machine. Do not expose these development servers to a network.

For a shared pilot, first measure listener-hours, unique speech seconds, concurrent turns, first-sound latency and cache reuse. Keep reviewed reusable performances in object storage with keys for actor, wording, model, version and direction. Keep the game authoritative. Only a reviewed action can change a quest or grant an object. Use an authenticated gateway, limited requests, explicit consent and short-lived session context. Only add Firebase identity or persistence if appropriate for the audience. Require an application-side hard spending limit and a stop switch before paying for hosted inference. Billing alerts alone cannot enforce a cap. Re-evaluate cost with measured use before moving beyond a small pilot.

## Reproduce and credit

Run `python3 tools/test_encounter_server.py`, `node tools/test_voice_lab.mjs`, `node tools/test_stand_audience.mjs` and the [street conversation checks](PEOPLE-ENCOUNTERS.md#verification) from the checkout. The stream test uses simulated audio and split packets. The server test exercises the contract without downloading a model. To export the cast run `node tools/encounter_cast.mjs > /tmp/cast.json`.

[Qwen3-0.6B](https://huggingface.co/Qwen/Qwen3-0.6B) (Apache 2.0), [Unsloth GGUF](https://huggingface.co/unsloth/Qwen3-0.6B-GGUF), [llama.cpp](https://github.com/ggml-org/llama.cpp) (MIT), [Piper](https://github.com/OHF-Voice/piper1-gpl) (GPL 3.0), [LibriTTS high voice](https://huggingface.co/rhasspy/piper-voices/tree/main/en/en_US/libritts/high) trained on [LibriTTS](https://openslr.org/60/) by Heiga Zen, Viet Dang, Rob Clark, Yu Zhang, Ron J. Weiss, Ye Jia, Zhifeng Chen and Yonghui Wu ([CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)). Audio examples use synthetic performances with altered timing, prosody, level and delivery. Review model, source and performance rights before distribution.
