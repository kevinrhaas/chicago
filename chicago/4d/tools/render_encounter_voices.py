#!/usr/bin/env python3
# SPDX-License-Identifier: GPL-3.0-or-later
"""Render a compact speech pack from local VoxCPM weights. No external recordings.

Requires Python 3.10–3.12, voxcpm 2.0.3, soundfile, Node and ffmpeg for rendering.
Use --check to verify an existing pack without loading weights.
Use --resume with an expanded script to retain existing, validated takes.
"""
import argparse
import hashlib
import json
import math
import os
from pathlib import Path
import random
import re
import subprocess
import tempfile


PROVENANCE = ('Reconstructed speech designed locally with VoxCPM 2. Each synthetic speaker uses its '
              'own generated signature. No human voice references. A null seed denotes an unseeded take. '
              'Phoneme timings are estimates.')


def checksum(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def jobs(script):
    seen = set()
    for profile, person in script['profiles'].items():
        if profile not in ('f1', 'f2', 'm1', 'm2', 'c1', 'c2'):
            raise ValueError(f'Unknown profile {profile}')
        for i, row in enumerate(script['lines']):
            if profile not in row.get('profiles', script['profiles']):
                continue
            if not re.fullmatch(r'[a-z0-9-]+', row['id']) or row['delivery'] not in ('talk', 'whisper', 'shout', 'yell'):
                raise ValueError(f'Bad line {row}')
            text = row['text'].strip()
            key = (profile, text, row['delivery'], row.get('emotion'))
            file = f"{profile}-{row['id']}.mp3"
            if not text or key in seen or file in seen:
                raise ValueError(f'Empty or duplicate line {row}')
            seen.update((key, file))
            seed = person['seed'] * 100 + i + 1 + row.get('retakes', {}).get(profile, 0) * 10000
            # Imported performances from the optional local reader have no seed.
            if row.get('unseeded'):
                seed = None
            if row.get('kbps', 96) not in (64, 96):
                raise ValueError(f'Unsupported voice bitrate {row["id"]}')
            yield dict(profile=profile, text=text, delivery=row['delivery'], file=file, seed=seed,
                       direction=row['direction'], **({'kbps': row['kbps']} if 'kbps' in row else {}),
                       **({'emotion': row['emotion']} if row.get('emotion') else {}))


def ffmpeg(path, *args):
    return subprocess.run(['ffmpeg', '-nostdin', '-hide_banner', '-i', str(path), *args],
                          check=True, stderr=subprocess.PIPE, text=True).stderr


def levels(path, seconds=None):
    log = ffmpeg(path, '-af', 'loudnorm=print_format=json', '-f', 'null', '-')
    if seconds is not None:
        stamp = re.search(r'Duration: (\d+):(\d+):([0-9.]+)', log)
        if not stamp or abs(sum(float(t) * f for t, f in zip(stamp.groups(), (3600, 60, 1))) - seconds) > .1:
            raise ValueError(f'Duration does not match audio {path}')
    data = json.loads(log[log.rindex('{'):log.rindex('}') + 1])
    loud, peak = float(data['input_i']), float(data['input_tp'])
    if not (math.isfinite(loud) and math.isfinite(peak)):
        raise ValueError(f'Empty or silent take {path}')
    return loud, peak


def encode(src, path, kbps):
    loud, peak = levels(src)
    gain = min(-20.7 - loud, -3 - peak)
    # Keep the consonants of a quiet whisper from suppressing the entire
    # reading. A short limiter catches only the loudest transients.
    if loud + gain < -26:
        filters = f'volume={-24 - loud}dB,alimiter=limit=0.63:level=0:latency=1'
    else:
        filters = f'volume={gain}dB'
    ffmpeg(src, '-af', filters, '-ar', '48000', '-ac', '1', '-b:a', f'{kbps}k', str(path))


def write_index(output, pack):
    # A clip per line keeps batched additions readable. Compact timing arrays
    # reduce the download for the first spoken reply on a static site.
    head = json.dumps({k: v for k, v in pack.items() if k != 'clips'}, indent=2, ensure_ascii=False)
    rows = (json.dumps(c, ensure_ascii=False, separators=(',', ':')) for c in pack['clips'])
    text = head[:-2] + ',\n  "clips": [\n    ' + ',\n    '.join(rows) + '\n  ]\n}\n'
    partial = output / 'index.json.tmp'
    partial.write_text(text)
    partial.replace(output / 'index.json')


def check(output, planned, *, partial=False, catalogue_only=False):
    pack = json.loads((output / 'index.json').read_text())
    if pack['version'] != 1:
        raise ValueError('Unexpected pack version')
    if pack.get('provenance') != PROVENANCE:
        raise ValueError('Unexpected provenance')
    # Live additions can be appended without reordering earlier performances.
    clips = {clip['file']: clip for clip in pack['clips']}
    expected = {job['file'] for job in planned}
    if len(clips) != len(pack['clips']) or not clips.keys() <= expected or (not partial and set(clips) != expected):
        raise ValueError('Missing, duplicate or unexpected voice entry')
    if {p.name for p in output.glob('*.mp3')} != set(clips):
        raise ValueError('Missing or unindexed voice file')
    for job in planned:
        if job['file'] not in clips:
            continue
        clip = clips[job['file']]
        if any(k not in clip or clip[k] != v for k, v in job.items()):
            raise ValueError(f'Stale line {job["file"]}')
        path = output / job['file']
        if not .35 <= clip['seconds'] <= min(30, max(4, len(job['text']) / 5)):
            raise ValueError(f'Check duration for {path}')
        if not path.stat().st_size or checksum(path) != clip['sha256']:
            raise ValueError(f'Empty or changed recording {path}')
        if catalogue_only:
            continue
        loud, peak = levels(path, clip['seconds'])
        if peak > -1 or not -28 <= loud <= -17:
            raise ValueError(f'Take needs review {path} ({loud} LUFS, {peak} dBTP)')
    print(f'Checked {len(clips)} voice clips in {output}')
    return pack


def alignment(path, text):
    # Same minimum score as build_lip_timings.mjs. Weak fits stay on measured loudness.
    align = Path(__file__).with_name('align_line.mjs')
    result = json.loads(subprocess.check_output(['node', str(align), '--audio', str(path), '--text', text]))
    return result['timing'] if result['score'] >= -9.5 else None


def render(weights, device, script, planned, output, keep, pack):
    os.environ.update(HF_HUB_OFFLINE='1', TOKENIZERS_PARALLELISM='false')
    import numpy as np
    import soundfile as sf
    import torch
    from voxcpm import VoxCPM
    model = VoxCPM.from_pretrained(str(weights.resolve()), local_files_only=True,
                                   device=device, load_denoiser=False, optimize=False)
    rate = model.tts_model.sample_rate
    if rate != 48000:
        raise ValueError('Expected 48 kHz weights with voice design')
    with tempfile.TemporaryDirectory() as tmp:
        def make(path, seed, direction, text, signature=None):
            if seed is not None:
                random.seed(seed)
                np.random.seed(seed)
                torch.manual_seed(seed)
                if torch.backends.mps.is_available():
                    torch.mps.manual_seed(seed)
            values = model.generate(text=f'({direction}){text}', reference_wav_path=signature,
                                    cfg_value=2.0, inference_timesteps=10, min_len=2,
                                    max_len=max(100, len(text) * 3), retry_badcase=False,
                                    normalize=False, denoise=False)
            sec = len(values) / rate
            if values.ndim != 1 or not np.isfinite(values).all() or not 0.4 <= sec <= max(4, len(text) / 5):
                raise ValueError(f'Check original take for {text!r} ({sec} seconds)')
            sf.write(path, values, rate, subtype='FLOAT')
            return sec

        signatures = {}
        for job in planned:
            profile = job['profile']
            if profile not in signatures:
                # Use only the newly designed synthetic character as its own timbre reference.
                voice = script['profiles'][profile]
                signatures[profile] = str((keep or Path(tmp)) / f'{profile}.wav')
                make(signatures[profile], voice['seed'], voice['voice'] + ', American English, clean studio recording',
                     script['signature'])
            src = Path(tmp) / 'take.wav'
            seconds = make(src, job['seed'], job['direction'], job['text'], signatures[profile])
            path = Path(tmp) / job['file']
            encode(src, path, job.get('kbps', 96))
            clip = dict(**job, seconds=seconds, sha256=checksum(path), alignment=alignment(path, job['text']))
            # Validate and stage each clip before committing it to the resumable index.
            loud, peak = levels(path)
            if peak > -1 or not -28 <= loud <= -17:
                raise ValueError(f'Take needs review {job["file"]} ({loud} LUFS, {peak} dBTP)')
            target = output / path.name
            if target.exists():
                raise FileExistsError(target)
            target.write_bytes(path.read_bytes())
            pack['clips'].append(clip)
            write_index(output, pack)
            print(path.name, seconds, flush=True)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--script', type=Path, default=Path(__file__).with_name('encounter_voices.json'))
    parser.add_argument('--output', required=True, type=Path)
    parser.add_argument('--weights', type=Path)
    parser.add_argument('--signatures', type=Path, help='Keep generated synthetic timbres separately for local playback')
    parser.add_argument('--device', default='auto')
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument('--check', action='store_true')
    mode.add_argument('--resume', action='store_true',
                      help='Validate and keep earlier clips, generating only missing lines')
    parser.add_argument('--catalogue-only', action='store_true',
                        help='With --check, verify the full script, cast, duration bounds and every audio digest without FFmpeg')
    args = parser.parse_args()
    if args.catalogue_only and not args.check:
        parser.error('--catalogue-only requires --check')
    script = json.loads(args.script.read_text())
    planned = list(jobs(script))
    if not args.check:
        if not args.weights or not args.weights.is_dir():
            parser.error('Supply a directory of local --weights')
        args.output.mkdir(parents=True, exist_ok=True)
        pack = dict(version=1, provenance=PROVENANCE, clips=[])
        if args.resume and (args.output / 'index.json').exists():
            pack = check(args.output, planned, partial=True)
        elif any(args.output.iterdir()):
            parser.error('Render into an empty directory or use --resume with a validated pack')
        present = {c['file'] for c in pack['clips']}
        pending = [job for job in planned if job['file'] not in present]
        if not pending:
            return
        if args.signatures:
            args.signatures.mkdir(parents=True, exist_ok=True)
            if any(args.signatures.iterdir()) or args.output.resolve() == args.signatures.resolve():
                parser.error('Use a separate, empty directory for the generated timbres')
        render(args.weights, args.device, script, pending, args.output, args.signatures, pack)
    check(args.output, planned, catalogue_only=args.catalogue_only)


if __name__ == '__main__':
    main()
