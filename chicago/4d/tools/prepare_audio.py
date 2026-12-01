#!/usr/bin/env python3
"""T-3532: reproducible, offline audio deliveries. Requires ffmpeg/ffprobe.

Originals never enter the web payload. Music Opus packets are remuxed losslessly;
AAC is an alternative for clients that cannot play Ogg/Opus, never a second fetch
on the happy path. Effects are explicitly derived from Freesound HQ MP3 previews,
not mislabelled as lossless masters. Run from any directory.
"""
import hashlib
import json
from pathlib import Path
import subprocess
import sys
import tempfile
import numpy as np

ROOT = Path(__file__).resolve().parents[1]
ORIGINALS = ROOT / 'assets/audio/originals'
OUT = ROOT / 'renderers/web/audio'


def run(*args):
    subprocess.run(['ffmpeg', '-nostdin', '-v', 'error', '-y', *map(str, args)], check=True)


def fingerprint(path):
    return {'bytes': path.stat().st_size, 'sha256': hashlib.sha256(path.read_bytes()).hexdigest()}


def encode_pinned_river(loop, mp3):
    # Never replace the owner-accepted bytes until the new encoding is identical.
    with tempfile.NamedTemporaryFile(dir=mp3.parent, prefix='.river-', suffix='.mp3', delete=False) as tmp:
        candidate = Path(tmp.name)
    try:
        subprocess.run(['ffmpeg', '-nostdin', '-hide_banner', '-loglevel', 'error', '-threads', '1',
            '-filter_threads', '1', '-f', 'f32le', '-ar', '48000', '-ac', '1', '-i', 'pipe:0',
            '-c:a', 'libmp3lame', '-b:a', '128k', '-y', str(candidate)], input=loop.astype('<f4').tobytes(), check=True)
        if fingerprint(candidate) != {'bytes': 352940, 'sha256': '6831b7ad102ec023194c4040776c5245b6cb47451d652a94a07dc742e28362af'}:
            raise ValueError('river: delivery differs from the owner-accepted loop; accepted destination unchanged')
        candidate.replace(mp3)  # Atomic same-filesystem rename after verification.
    finally:
        candidate.unlink(missing_ok=True)


RAGTIME = ORIGINALS / '1904-ragtime'
RAGTIME_LUFS = -17.5     # one listening level across the shuffled set (sources span -15.0..-17.9)
RAGTIME_TAIL_S = .4      # trailing silence kept before the next shuffled track
RAGTIME_OPUS = '64k'     # stereo Opus VBR; one streamed cue at a time, never decoded whole
RAGTIME_AAC = '112k'     # AAC-LC fallback for browsers without Ogg/Opus (older iPhone Safari)


def integrated_lufs(path):
    log = subprocess.run(['ffmpeg', '-nostdin', '-hide_banner', '-i', str(path), '-map', '0:a', '-af', 'ebur128',
        '-f', 'null', '-'], capture_output=True, text=True, check=True).stderr
    summary = log[log.rindex('Summary:'):]
    return float(summary.split('I:', 1)[1].split('LUFS', 1)[0])


def span_lufs(path, start_s=0, end_s=None):
    """Integrated loudness of the part of a file a cue keeps (a cut overture's head or finale)."""
    span = ['-ss', str(start_s)] + (['-t', str(end_s - start_s)] if end_s else [])
    log = subprocess.run(['ffmpeg', '-nostdin', '-hide_banner', *span, '-i', str(path), '-map', '0:a', '-af', 'ebur128',
        '-f', 'null', '-'], capture_output=True, text=True, check=True).stderr
    summary = log[log.rindex('Summary:'):]
    return float(summary.split('I:', 1)[1].split('LUFS', 1)[0])


def ragtime_1904(encode=True):
    """T-3569: the owner's ten ragtime MP3s are the whole 1904 playlist, played shuffled.

    Each is decoded once, given one static gain to a shared integrated loudness (no
    compression or limiting), trimmed of trailing silence beyond RAGTIME_TAIL_S, and
    encoded to a small Opus stream with an AAC fallback. Cover art and tags are dropped.
    """
    sr, out = 48000, []
    folder = OUT / '1904'
    folder.mkdir(parents=True, exist_ok=True)
    for file in sorted(RAGTIME.glob('*.mp3')):
        key = 'ragtime-' + file.stem.lower()
        title = file.stem.replace('-', ' ')
        opus, aac = folder / (key + '.ogg'), folder / (key + '.m4a')
        source_lufs = integrated_lufs(file)
        gain_db = round(RAGTIME_LUFS - source_lufs, 2)
        raw = subprocess.check_output(['ffmpeg', '-nostdin', '-v', 'error', '-i', str(file), '-map', '0:a',
            '-ac', '2', '-ar', str(sr), '-f', 'f32le', '-'])
        pcm = np.frombuffer(raw, dtype='<f4').reshape(-1, 2) * np.float32(10 ** (gain_db / 20))
        loud = np.flatnonzero(np.max(np.abs(pcm), axis=1) > 10 ** (-50 / 20))
        end = min(len(pcm), int(loud[-1]) + 1 + int(RAGTIME_TAIL_S * sr))
        pcm = pcm[:end].copy()
        fade = int(.25 * sr)
        pcm[-fade:] *= np.linspace(1, 0, fade, dtype=np.float32)[:, None]
        peak = float(np.max(np.abs(pcm)))
        if peak > .99: raise ValueError(f'{file.name}: loudness match would clip ({peak:.3f})')
        if encode:
            pipe = ['ffmpeg', '-nostdin', '-v', 'error', '-y', '-threads', '1', '-f', 'f32le', '-ar', str(sr), '-ac', '2',
                '-i', '-', '-map_metadata', '-1', '-metadata', f'title={title}']
            subprocess.run([*pipe, '-c:a', 'libopus', '-b:a', RAGTIME_OPUS, '-vbr', 'on', '-application', 'audio',
                str(opus)], input=pcm.tobytes(), check=True)
            subprocess.run([*pipe, '-c:a', 'aac', '-b:a', RAGTIME_AAC, '-movflags', '+faststart',
                str(aac)], input=pcm.tobytes(), check=True)
        out.append({'id': key, 'kind': 'music', 'era': '1904', 'title': title,
            'duration_s': round(len(pcm) / sr, 3), 'original': str(file.relative_to(ROOT)),
            'original_integrity': fingerprint(file),
            'provenance': 'Owner-supplied MP3 (artist tag Kevin R Haas; album tag "Made with Mozart"). Period-style ragtime written for the app, not an archival performance or recording.',
            'rights': 'Owner authorized use and distribution in the app, 2026-11-12; no open asset licence asserted.',
            'processing': f'MP3 decoded to 48 kHz stereo; static gain {gain_db:+.2f} dB from {source_lufs:.1f} to {RAGTIME_LUFS} LUFS integrated; trailing silence trimmed to {RAGTIME_TAIL_S} s with 250 ms fade; Opus {RAGTIME_OPUS} VBR, AAC-LC {RAGTIME_AAC} fallback. No compression, limiting or EQ.',
            'opus': str(opus.relative_to(OUT)), 'aac': str(aac.relative_to(OUT)),
            'delivery': {'opus': fingerprint(opus), 'aac': fingerprint(aac)}})
    if len(out) != 10: raise ValueError(f'1904 ragtime: expected the owner\'s ten tracks, found {len(out)}')
    return out


SCORE = ROOT / 'data/music/jaunts.json'
SCORE_SEAM_S = 3.0      # a looped bed's tail crossfades into its own head, equal power
SCORE_TAIL_S = .4       # a one-shot cue keeps this much after its last sound


def score_jaunts(encode=True):
    """T-3710: the jaunts' score (data/music/jaunts.json, tools/build_jaunt_music.py).

    Each cue is the owner-selected MP3 of score set v1, decoded once and given one static
    gain to its own integrated loudness (beds lower, to sit under a voice); no compression,
    limiting or EQ. A bed loops: its leading silence and closing fade are cut and its tail is
    crossfaded into its head so the player's loop has no seam. A one-shot cue keeps its fade;
    a closing cue keeps only its last seconds, so its cadence lands over the closing scene.
    Encoded like the ragtime: Opus 64k with an AAC fallback. Returns (assets, jaunt_score)."""
    spec = json.loads(SCORE.read_text())
    sr, out = 48000, []
    folder = OUT / 'score'
    folder.mkdir(parents=True, exist_ok=True)
    # Not re-encoding: a committed row whose original and deliveries are unchanged stands
    # as it is, so a rebuild does not decode the whole score again, and a delivery already on
    # the media host keeps its bytes (T-3811: new cues are encoded beside them).
    before = OUT / 'catalog.json'
    kept = {a['id']: a for a in json.loads(before.read_text())['assets']} if before.exists() else {}
    for cid, cue in spec['cues'].items():
        file = ROOT / cue['file']
        key = 'score-' + cid
        opus, aac = folder / (key + '.ogg'), folder / (key + '.m4a')
        row = kept.get(key)
        cut = cue.get('cut') or {}
        if row and row['original'] == cue['file'] and row['original_integrity'] == fingerprint(file) \
                and opus.exists() and aac.exists() and row['delivery'] == {'opus': fingerprint(opus), 'aac': fingerprint(aac)} \
                and row.get('cut') == (cut or None):
            row = {k: v for k, v in row.items() if k != 'score_statement'}
            out.append({**row, **({'score_statement': True} if cue.get('statement') else {})}); continue
        source_lufs = span_lufs(file, cut.get('start_s', 0), cut.get('end_s')) if cut else integrated_lufs(file)
        gain_db = round(cue['lufs'] - source_lufs, 2)
        raw = subprocess.check_output(['ffmpeg', '-nostdin', '-v', 'error', '-i', str(file), '-map', '0:a',
            '-ac', '2', '-ar', str(sr), '-f', 'f32le', '-'])
        pcm = np.frombuffer(raw, dtype='<f4').reshape(-1, 2) * np.float32(10 ** (gain_db / 20))
        # The owner, 2026-11-30: a jaunt's opening and closing are cut from one era overture, its
        # head and its finale (tools/build_jaunt_music.py STATEMENTS), at times in the original.
        if cut.get('end_s'): pcm = pcm[:int(cut['end_s'] * sr)]
        if cut.get('start_s'): pcm = pcm[int(cut['start_s'] * sr):]
        loud = np.flatnonzero(np.max(np.abs(pcm), axis=1) > 10 ** (-50 / 20))
        pcm = pcm[int(loud[0]):int(loud[-1]) + 1]
        if cue['loop']:
            # The body ends where the closing fade begins: the last whole second within 8 dB
            # of the cue's median second.
            secs = np.sqrt(np.mean(pcm[:len(pcm) // sr * sr].reshape(-1, sr, 2) ** 2, axis=(1, 2))) + 1e-9
            level = 20 * np.log10(secs)
            body_end = (int(np.flatnonzero(level >= np.median(level) - 8)[-1]) + 1) * sr
            # T-3889: a cue that leads rather than sits under a voice can open on a quiet build;
            # looped, that build would be a lull every pass, so it starts at its first whole
            # second within 8 dB of the median, as its end is cut.
            body_start = int(np.flatnonzero(level >= np.median(level) - 8)[0]) * sr if cue.get('loop_from_full') else 0
            body = pcm[body_start:body_end]
            seam = int(SCORE_SEAM_S * sr)
            t = np.linspace(0, np.pi / 2, seam, dtype=np.float32)[:, None]
            pcm = body[seam:].copy()
            pcm[-seam:] = body[-seam:] * np.cos(t) + body[:seam] * np.sin(t)
            shape = f'leading silence{" and quiet opening build" if body_start else ""} and closing fade cut ({len(body) / sr:.1f} s body); tail crossfaded {SCORE_SEAM_S:.0f} s equal-power into the head for a seamless loop'
        else:
            pcm = pcm[:min(len(pcm), int(loud[-1] - loud[0]) + 1 + int(SCORE_TAIL_S * sr))].copy()
            fade = int(.25 * sr)
            pcm[-fade:] *= np.linspace(1, 0, fade, dtype=np.float32)[:, None]
            shape = f'trailing silence trimmed to {SCORE_TAIL_S} s with 250 ms fade'
            if cut.get('start_s'):
                rise = int(.03 * sr)
                pcm[:rise] *= np.linspace(0, 1, rise, dtype=np.float32)[:, None]
                shape += f'; from {cut["start_s"]} s of the original on, faded in over 30 ms'
            if cut.get('end_s'):
                fall = int(cut.get('fade_out_s', 0) * sr)
                if fall: pcm[-fall:] *= np.cos(np.linspace(0, np.pi / 2, fall, dtype=np.float32))[:, None]
                shape += f'; only its first {cut["end_s"]} s kept, faded out over the last {cut.get("fade_out_s", 0)} s'
            if cue.get('keep_last_s'):
                pcm = pcm[-int(cue['keep_last_s'] * sr):].copy()
                rise = 2 * sr
                pcm[:rise] *= np.linspace(0, 1, rise, dtype=np.float32)[:, None]
                shape += f'; only its last {cue["keep_last_s"]} s kept, faded in over 2 s'
        peak = float(np.max(np.abs(pcm)))
        if peak > .99: raise ValueError(f'{file.name}: loudness match would clip ({peak:.3f})')
        if encode:
            pipe = ['ffmpeg', '-nostdin', '-v', 'error', '-y', '-threads', '1', '-f', 'f32le', '-ar', str(sr), '-ac', '2',
                '-i', '-', '-map_metadata', '-1', '-metadata', f'title={cue["title"]}']
            subprocess.run([*pipe, '-c:a', 'libopus', '-b:a', RAGTIME_OPUS, '-vbr', 'on', '-application', 'audio',
                str(opus)], input=pcm.tobytes(), check=True)
            subprocess.run([*pipe, '-c:a', 'aac', '-b:a', RAGTIME_AAC, '-movflags', '+faststart',
                str(aac)], input=pcm.tobytes(), check=True)
        out.append({'id': key, 'kind': 'music', 'era': cue['era'], 'title': cue['title'], 'playlist': False,
            'score_role': cue['role'], 'loop': cue['loop'], **({'score_statement': True} if cue.get('statement') else {}),
            **({'cut': cut} if cut else {}),
            'duration_s': round(len(pcm) / sr, 3), 'original': cue['file'], 'original_integrity': fingerprint(file),
            'provenance': cue.get('provenance') or 'Generated for the app through fal (ElevenLabs Music; Stable Audio 2.5 inpainting for joins), from the cue plans in data/music/score.json, and selected by the owner, ' + cue.get('selected', '2026-11-20 (T-3710)') + '. The main theme\'s phrases are cut from the owner\'s fixed recording, never regenerated. Instrumental; a modern score in period colours, not a period composition or performance.',
            'rights': 'Generated on the owner\'s fal account for use in the app, ' + cue.get('selected', '2026-11-20 (T-3710)')[:10] + '; owner authorized use and distribution in the app. No open asset licence asserted.',
            'processing': f'MP3 decoded to 48 kHz stereo; static gain {gain_db:+.2f} dB from {source_lufs:.1f} to {cue["lufs"]} LUFS integrated; {shape}; Opus {RAGTIME_OPUS} VBR, AAC-LC {RAGTIME_AAC} fallback. No compression, limiting or EQ.',
            'opus': str(opus.relative_to(OUT)), 'aac': str(aac.relative_to(OUT)),
            'delivery': {'opus': fingerprint(opus), 'aac': fingerprint(aac)}})
    plans = {}
    for row in spec['jaunts']:
        plans[row['id']] = {k: 'score-' + row[k] for k in ('opening', 'bed', 'closing')}
        if row.get('stops'): plans[row['id']]['stops'] = {s: 'score-' + c for s, c in row['stops'].items()}
    return out, {'source': 'data/music/jaunts.json', 'jaunts': plans}


def roam_score(assets):
    """T-3865: each roam's bed from the jaunts' score (data/music/roams.json), by year and roam
    kind; recorded-audio.js plays it while no jaunt plays its own cue."""
    data = json.loads((ROOT / 'data/music/roams.json').read_text())
    ids = {a['id'] for a in assets if a['kind'] == 'music'}
    out = {}
    for year, roams in data['roams'].items():
        for kind, row in roams.items():
            phases = row.get('phases') or [{'cue': row['cue']}]
            for ph in phases:
                if 'score-' + ph['cue'] not in ids: raise SystemExit(f'roams.json: {year} {kind}: no score cue {ph["cue"]}')
            out.setdefault(year, {})[kind] = [{**({'until': ph['until']} if 'until' in ph else {}), 'cue': 'score-' + ph['cue']} for ph in phases]
    return {'source': 'data/music/roams.json', 'roams': out}


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    assets = []
    for file in sorted(ORIGINALS.glob('*.m4a')):
        era = '1904' if 'Waltz' in file.name else '1812' if 'Frontier' in file.name else '1835'
        key = file.stem.lower()
        folder = OUT / era
        folder.mkdir(exist_ok=True)
        opus, aac = folder / (key + '.ogg'), folder / (key + '.m4a')
        if '--effects-only' not in sys.argv and '--library-only' not in sys.argv:
            run('-i', file, '-c:a', 'copy', opus)
            run('-i', file, '-c:a', 'aac', '-b:a', '160k', '-movflags', '+faststart', aac)
        info = json.loads(subprocess.check_output(['ffprobe', '-v', 'quiet', '-show_format', '-of', 'json', str(file)]))['format']
        assets.append({'id': key, 'kind': 'music', 'era': era,
            'title': file.stem.split('-', 1)[1].replace('-', ' '),
            'duration_s': float(info['duration']), 'original': str(file.relative_to(ROOT)),
            'original_integrity': fingerprint(file),
            'provenance': 'Owner-supplied; file metadata identifies Suno-generated music. Not an archival performance.',
            'rights': 'Owner authorized use and distribution in the app, 2026-11-10; no open asset licence asserted.',
            'opus': str(opus.relative_to(OUT)), 'aac': str(aac.relative_to(OUT)),
            'delivery': {'opus': fingerprint(opus), 'aac': fingerprint(aac)}})
        if era == '1904':
            # T-3569: the owner replaced the 1904 waltzes with his ragtime set.
            assets[-1].update(runtime_enabled=False,
                review_note='Retired from 1904 playback by the owner, 2026-11-12, for the ten-track ragtime playlist. Original and verified deliveries retained.')
    assets += ragtime_1904('--effects-only' not in sys.argv and '--library-only' not in sys.argv)
    score_assets, jaunt_score = score_jaunts('--effects-only' not in sys.argv and '--library-only' not in sys.argv)
    assets += score_assets
    for key, name, creator, source, start in [
        ('wind', '475448_7009965-hq.mp3', 'o_ciz', 'https://freesound.org/people/o_ciz/sounds/475448/', 15),
        ('river-held', '577323_97550-hq.mp3', 'TRP', 'https://freesound.org/people/TRP/sounds/577323/', 10),
        ('river', '575244_97550-hq.mp3', 'TRP', 'https://freesound.org/people/TRP/sounds/575244/', 121),
        ('lake', '442543_5902878-hq.mp3', 'BonnyOrbit', 'https://freesound.org/people/BonnyOrbit/sounds/442543/', 20),
    ]:
        file = ORIGINALS / name
        if key == 'river' and fingerprint(file) != {'bytes': 4995639, 'sha256': '8ab476464f7d1280514f6a405988550f423b572e9fe3900b29b776cfba77ab48'}:
            raise ValueError('river: source preview differs from the approved source; destination unchanged')
        # Sample-exact seam: middle 2..22, then end 22..24 crossfaded to start 0..2.
        # Working in PCM avoids filter-graph time-base/EOF ambiguity.
        if key == 'river':
            # Preserve the owner's accepted sample-index crop; input seeking can
            # change resampling alignment. Hash-pinned below to the heard MP3.
            raw = subprocess.check_output(['ffmpeg', '-nostdin', '-hide_banner', '-loglevel', 'error',
                '-threads', '1', '-filter_threads', '1', '-i', str(file), '-ac', '1', '-ar', '48000',
                '-f', 'f32le', 'pipe:1'])
            pcm = np.frombuffer(raw, dtype='<f4')[121*48000:145*48000].copy()
        else:
            raw = subprocess.check_output(['ffmpeg', '-nostdin', '-v', 'error', '-ss', str(start), '-i', str(file),
                '-t', '24', '-ac', '1', '-ar', '48000', '-f', 'f32le', '-'])
            pcm = np.frombuffer(raw, dtype='<f4')
        sr = 48000
        if len(pcm) < 24 * sr:
            raise ValueError(f'{file.name}: incomplete 24-second source excerpt')
        fade = np.linspace(0, 1, 2 * sr, dtype=np.float32)
        seam = pcm[22*sr:24*sr] * (1-fade) + pcm[:2*sr] * fade
        loop = np.concatenate([pcm[2*sr:22*sr], seam])
        if key == 'wind': loop *= 10
        if np.max(np.abs(loop)) > .99: raise ValueError(f'{key}: processing would clip')
        mp3 = OUT / (key + '.mp3')
        if key == 'river':
            encode_pinned_river(loop, mp3)
        else:
            subprocess.run(['ffmpeg', '-nostdin', '-v', 'error', '-y', '-f', 'f32le', '-ar', '48000', '-ac', '1',
                '-i', '-', '-c:a', 'libmp3lame', '-b:a', '128k', str(mp3)], input=loop.astype('<f4').tobytes(), check=True)
        assets.append({'id': key, 'kind': 'environment', 'title': 'Wind through leaves' if key == 'wind' else 'Light water on rocks' if key == 'river' else 'Previous river recording (held)' if key == 'river-held' else 'Lake Maggiore shore waves',
            'creator': creator, 'source_url': source, 'license': 'CC0-1.0',
            'license_url': 'https://creativecommons.org/publicdomain/zero/1.0/',
            'acquired': '2026-11-11' if key == 'river' else '2026-11-10', 'original': str(file.relative_to(ROOT)), 'original_integrity': fingerprint(file),
            'provenance': 'Real-world recording per creator; HQ MP3 preview, not the lossless original. Chicago placement is reconstructed.',
            'processing': f'24-second excerpt from {start}s; mono; 2-second crossfade seam; wind gain +20 dB only; 48 kHz MP3 128 kbps.',
            'duration_s': 22, 'url': mp3.name, 'delivery': fingerprint(mp3)})
        if key == 'river':
            assets[-1].update(runtime_enabled=True,
                provenance='Real lake-water field recording on rocks at Manitoulin, summer 2008, per creator; Freesound HQ MP3 preview, not the original download. Used as a reconstructed acoustic proxy for the nearly still Chicago River; rocky lake substrate is not evidence of the historical river bank.',
                processing='Full preview decoded to mono 48 kHz before sample-index crop 121–145 s; 2-second linear end-to-start overlap; 22-second loop; unity gain; MP3 128 kbps. No EQ, normalization, denoising, gating, stretching or synthesis.',
                review_note='Owner selected "Light water on rocks" from the three audition samples, 2026-11-11 (TRP575244). Exact accepted loop bytes retained. Lake waves, slough treatment and insects remain separate and unchanged.')
        if key == 'river-held':
            assets[-1].update(runtime_enabled=False,
                review_note='Held from scene playback after owner listening review, 2026-11-11: too much moving/babbling water for the nearly still river. Retained for audition; replaced in the scene by the owner-selected calmer water recording. Lake waves and slough classification remain separate.')
    # Reviewable library additions stay opt-in to scene authoring. The runtime
    # only requests explicitly scheduled IDs; catalogue membership is not a cue.
    intake = ROOT / 'assets/audio/intake.json'
    if intake.exists():
        folder = OUT / 'candidates'
        folder.mkdir(exist_ok=True)
        for candidate in json.loads(intake.read_text())['assets']:
            assets.append(encode_candidate(candidate, folder))
    # Ship a small engine-neutral classification sidecar derived from the existing
    # epoch vectors. Unknown wetlands are quiet, never silently classified as river.
    zones = water_zones()
    catalog = {'version': 1, 'music_eras_separate': True, 'music_shuffle_eras': ['1904'], 'water_zones': zones, 'assets': assets, 'jaunt_score': jaunt_score, 'roam_score': roam_score(assets)}
    (OUT / 'catalog.json').write_text(json.dumps(catalog, indent=2) + '\n')
    (ROOT / 'assets/audio/catalog.json').write_text(json.dumps(catalog, indent=2) + '\n')
    print(f'Audio: {len(assets)} catalogued assets; alternatives are fetched only when needed.')


def encode_candidate(candidate, folder):
    """One intake row's mono 48 kHz MP3 and catalogue row. `loop_seam_s` (T-3865) makes the
    excerpt a seamless loop by crossfading its last seconds into its first; `fade_out_s` ends a
    single struck sound on its decay rather than a 10 ms edge."""
    file = ROOT / candidate['original']
    proof = json.loads((ROOT / candidate['evidence']).read_text())
    if fingerprint(file)['sha256'] != proof['file_sha256']:
        raise ValueError(f'{file}: acquired source hash changed')
    # T-3865: `highpass_hz` takes off a recording's low rumble (traffic, wind on the microphone).
    shape = ['-af', f"highpass=f={candidate['highpass_hz']}"] if candidate.get('highpass_hz') else []
    raw = subprocess.check_output(['ffmpeg', '-nostdin', '-v', 'error', '-ss', str(candidate['excerpt_start_s']),
        '-i', str(file), '-t', str(candidate['excerpt_duration_s']), *shape, '-ac', '1', '-ar', '48000', '-f', 'f32le', '-'])
    pcm = np.frombuffer(raw, dtype='<f4').copy()
    sr = 48000
    seam = candidate.get('loop_seam_s')
    loop = candidate['category'] == 'insects' and len(pcm) >= 24 * sr
    if loop:
        fade = np.linspace(0, 1, 96000, dtype=np.float32)
        pcm = np.concatenate([pcm[96000:22*48000], pcm[22*48000:24*48000]*(1-fade)+pcm[:96000]*fade])
    elif seam:
        k = int(seam * sr)
        if len(pcm) < 3 * k:
            raise ValueError(f"{candidate['id']}: excerpt too short for its loop seam")
        fade = np.linspace(0, 1, k, dtype=np.float32)
        pcm = np.concatenate([pcm[k:len(pcm)-k], pcm[len(pcm)-k:]*(1-fade)+pcm[:k]*fade])
        loop = True
    else:
        edge = min(480, len(pcm)//2)
        pcm[:edge] *= np.linspace(0, 1, edge)
        tail = min(len(pcm)//2, int(candidate.get('fade_out_s', 0) * sr)) or edge
        pcm[-tail:] *= np.linspace(1, 0, tail) ** (2 if tail > edge else 1)
    peak = float(np.max(np.abs(pcm)))
    gain = min(1, .85 / max(peak, .000001))
    pcm *= gain
    delivery = folder / (candidate['id'] + '.mp3')
    subprocess.run(['ffmpeg', '-nostdin', '-v', 'error', '-y', '-f', 'f32le', '-ar', '48000', '-ac', '1',
        '-i', '-', '-c:a', 'libmp3lame', '-b:a', '128k', str(delivery)], input=pcm.astype('<f4').tobytes(), check=True)
    seam_note = f'{seam}-second crossfade seam.' if seam else '2-second crossfade seam.'
    return {**candidate, 'original_integrity': fingerprint(file),
        'duration_s': len(pcm)/48000, 'url': str(delivery.relative_to(OUT)), 'delivery': fingerprint(delivery),
        'loop': loop, 'gain_applied': gain,
        'processing': 'Mono 48 kHz MP3 128 kbps; '+(f"{candidate['highpass_hz']} Hz high-pass; " if candidate.get('highpass_hz') else '')+(seam_note if loop else (f"10 ms fade in, {candidate['fade_out_s']} s fade out on the decay." if candidate.get('fade_out_s') else '10 ms edge fades; excerpt requires event editing.')),
        'provenance': candidate['source_format']+'. '+candidate['placement_note']}


def water_zones():
    """A small engine-neutral classification sidecar derived from the existing epoch vectors.
    Unknown wetlands are quiet, never silently classified as river. T-3865: 1871 too."""
    datum = json.loads((ROOT / 'data/datum.json').read_text())
    zones = {}
    for year in ['1812', '1835', '1871', '1904']:
        scene = json.loads((ROOT / f'data/scenes/{year}.json').read_text())
        epoch = scene['terrain_epoch']; rows = []
        for name in ['river', 'branches', 'shoreline', 'hydrology']:
            path = ROOT / f'data/terrain/epochs/{epoch}/{name}.geojson'
            if not path.exists(): continue
            for feature in json.loads(path.read_text())['features']:
                g, props = feature['geometry'], feature['properties']
                if g['type'] == 'Polygon' and props.get('kind') == 'water':
                    rows.append({'id': feature.get('id'), 'kind': 'river', 'polygon': [
                        [[round(e-datum['origin_utm_e'],2), round(n-datum['origin_utm_n'],2)] for e,n,*_ in ring]
                        for ring in g['coordinates']], 'source_path': str(path.relative_to(ROOT))})
                elif name == 'river' and g['type'] == 'LineString' and props.get('width_m'):
                    # T-3865: 1871's river is its centre lines with widths, already in local metres.
                    local = props.get('coordinate_system') == 'local_enu_m'
                    oe, on = (0, 0) if local else (datum['origin_utm_e'], datum['origin_utm_n'])
                    rows.append({'id': feature.get('id'), 'kind': 'river_line', 'width_m': props['width_m'],
                        'line': [[round(e-oe,2), round(n-on,2)] for e,n,*_ in g['coordinates']],
                        'source_path': str(path.relative_to(ROOT))})
                elif name == 'hydrology' and g['type'] == 'LineString':
                    rows.append({'id': feature.get('id'), 'kind': 'slough', 'width_m': props.get('drafted_width_m', 8),
                        'line': [[round(e-datum['origin_utm_e'],2),round(n-datum['origin_utm_n'],2)] for e,n,*_ in g['coordinates']],
                        'source_path': str(path.relative_to(ROOT))})
        zones[year] = {'epoch': epoch, 'features': rows}
    return zones


def candidates_only(ids):
    """T-3865: encode only the named intake rows; every other candidate keeps its verified
    delivery byte-for-byte and takes its intake row's placement and review fields (see
    ragtime_only). Also refreshes the water zones."""
    paths = [OUT / 'catalog.json', ROOT / 'assets/audio/catalog.json']
    catalog = json.loads(paths[0].read_text())
    intake = json.loads((ROOT / 'assets/audio/intake.json').read_text())['assets']
    computed = ('original_integrity', 'duration_s', 'url', 'delivery', 'loop', 'gain_applied', 'processing')
    old = {a['id']: a for a in catalog['assets'] if a['kind'] == 'candidate'}
    rows = []
    for candidate in intake:
        if candidate['id'] in ids:
            rows.append(encode_candidate(candidate, OUT / 'candidates'))
        else:
            prior = old[candidate['id']]
            rows.append({**candidate, **{k: prior[k] for k in computed if k in prior},
                'provenance': candidate['source_format']+'. '+candidate['placement_note']})
    catalog['assets'] = [a for a in catalog['assets'] if a['kind'] != 'candidate'] + rows
    catalog['water_zones'] = water_zones()
    catalog['roam_score'] = roam_score(catalog['assets'])
    for path in paths: path.write_text(json.dumps(catalog, indent=2) + '\n')
    print(f'Audio: {len(ids)} candidates encoded; {len(rows) - len(ids)} kept byte-for-byte; water zones refreshed.')


def ragtime_only():
    """T-3569: rebuild only the 1904 playlist inside the committed catalogue.

    Every other delivery is hash-pinned to verified R2 objects and stays byte-for-byte;
    a full regeneration on a different ffmpeg build would re-encode them."""
    paths = [OUT / 'catalog.json', ROOT / 'assets/audio/catalog.json']
    catalog = json.loads(paths[0].read_text())
    rows = [a for a in catalog['assets'] if not a['id'].startswith('ragtime-')]
    for a in rows:
        if a['kind'] == 'music' and a['era'] == '1904':
            a.update(runtime_enabled=False,
                review_note='Retired from 1904 playback by the owner, 2026-11-12, for the ten-track ragtime playlist. Original and verified deliveries retained.')
    at = max(i for i, a in enumerate(rows) if a['kind'] == 'music') + 1
    catalog['assets'] = rows[:at] + ragtime_1904() + rows[at:]
    catalog = {'version': catalog['version'], 'music_eras_separate': True, 'music_shuffle_eras': ['1904'],
        **{k: v for k, v in catalog.items() if k not in ('version', 'music_eras_separate', 'music_shuffle_eras')}}
    for path in paths: path.write_text(json.dumps(catalog, indent=2) + '\n')
    print('Audio: 1904 ragtime playlist rebuilt; other deliveries untouched.')


def score_only():
    """T-3710: rebuild only the jaunts' score inside the committed catalogue; every other
    delivery stays byte-for-byte (see ragtime_only)."""
    paths = [OUT / 'catalog.json', ROOT / 'assets/audio/catalog.json']
    catalog = json.loads(paths[0].read_text())
    rows = [a for a in catalog['assets'] if not a['id'].startswith('score-')]
    assets, jaunt_score = score_jaunts()
    at = max(i for i, a in enumerate(rows) if a['kind'] == 'music') + 1
    catalog['assets'] = rows[:at] + assets + rows[at:]
    catalog['jaunt_score'] = jaunt_score
    catalog['roam_score'] = roam_score(catalog['assets'])
    for path in paths: path.write_text(json.dumps(catalog, indent=2) + '\n')
    print(f'Audio: the jaunts\' score rebuilt ({len(assets)} cues under {len(jaunt_score["jaunts"])} jaunts); other deliveries untouched.')


if __name__ == '__main__':
    if '--candidates' in sys.argv:
        candidates_only(set(sys.argv[sys.argv.index('--candidates') + 1].split(',')))
    else:
        ragtime_only() if '--ragtime-only' in sys.argv else score_only() if '--score-only' in sys.argv else main()
