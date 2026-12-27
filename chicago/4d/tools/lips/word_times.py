#!/usr/bin/env python3
# SPDX-License-Identifier: GPL-3.0-or-later
"""word_times.py: when each word of a recorded line begins, by a second, independent listener
(T-4301, People H15).

tools/align_line.mjs times a line's sounds by ear for loudness and hiss alone, and does not
recognise speech: on a few lines in a hundred it slips by a word. This asks a speech recogniser
(torchaudio's WAV2VEC2_ASR_BASE_960H, public, English) where the same words are, and
tools/build_lip_timings.mjs holds the timing to those times (--words) and measures it against them.

  python3 -m venv v && v/bin/pip install torch==2.8.0 torchaudio==2.8.0 numpy \\
      --index-url https://download.pytorch.org/whl/cpu
  node tools/build_lip_timings.mjs --index index.json --clips DIR --list lines.json
  v/bin/python tools/lips/word_times.py lines.json words.json [--jobs 4]

lines.json is [{ sha, file, words: [word, ...] }]; words.json is { sha: [[start_s, end_s, score] or null, ...] },
one for each word (null: a word with no letters). A time is where the word's first letter is
heard, about 0.05 s after its sound begins. Needs ffmpeg; run on a build machine, never by the app.
"""
import json, multiprocessing, re, subprocess, sys

HOP_S, RATE, CHUNK_S, PAD_S = 0.02, 16000, 30, 1


def work(lines):
    import numpy as np, torch, torchaudio
    torch.set_num_threads(1)
    bundle = torchaudio.pipelines.WAV2VEC2_ASR_BASE_960H
    model, at = bundle.get_model(dl_kwargs={'progress': False}).eval(), {c: k for k, c in enumerate(bundle.get_labels())}
    out, hop = {}, int(HOP_S * RATE)
    for line in lines:
        raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', line['file'], '-ac', '1', '-ar', str(RATE), '-f', 'f32le', '-'],
                             capture_output=True, check=True).stdout
        pcm, tokens, spans = np.frombuffer(raw, np.float32), [], []
        for word in line['words']:
            letters = re.sub(r"[^A-Z']", '', word.upper())
            if not letters:
                spans.append(None)
                continue
            if tokens:
                tokens.append(at['|'])
            spans.append((len(tokens), len(tokens) + len(letters)))
            tokens += [at[c] for c in letters]
        heard = []
        with torch.inference_mode():
            for s in range(0, len(pcm), CHUNK_S * RATE):
                a, z = max(0, s - PAD_S * RATE), min(len(pcm), s + (CHUNK_S + PAD_S) * RATE)
                x = torch.from_numpy(pcm[a:z].copy())[None]
                x = torch.nn.functional.pad(x, (0, max(0, 800 - x.shape[1])))
                p, first = torch.log_softmax(model(x)[0][0], -1), (s - a) // hop
                heard.append(p[first:first + (min(len(pcm), s + CHUNK_S * RATE) - s + hop - 1) // hop])
        try:
            path, score = torchaudio.functional.forced_align(torch.cat(heard)[None], torch.tensor([tokens]), blank=0)
        except RuntimeError as e:   # more letters than the recording has room for
            print(f"{line['sha'][:12]}: {e}", file=sys.stderr)
            continue
        letters = torchaudio.functional.merge_tokens(path[0], score[0].exp())
        out[line['sha']] = [None if not s else [round(letters[s[0]].start * HOP_S, 2), round(letters[s[1] - 1].end * HOP_S, 2),
                            round(sum(t.score for t in letters[s[0]:s[1]]) / (s[1] - s[0]), 2)] for s in spans]
    return out


if __name__ == '__main__':
    jobs = int(sys.argv[sys.argv.index('--jobs') + 1]) if '--jobs' in sys.argv else 4
    todo, found = json.load(open(sys.argv[1])), {}
    with multiprocessing.get_context('spawn').Pool(jobs) as pool:
        for part in pool.imap_unordered(work, [todo[k::jobs * 4] for k in range(jobs * 4)]):
            found.update(part)
    json.dump(found, open(sys.argv[2], 'w'))
    print(f'{len(found)} of {len(todo)} lines heard')
