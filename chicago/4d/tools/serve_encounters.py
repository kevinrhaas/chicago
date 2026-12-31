#!/usr/bin/env python3
# SPDX-License-Identifier: GPL-3.0-or-later
"""Local 4D mirror with optional on-demand speech. No downloads or persisted text.

Run tools/publish.sh first. With --weights and --signatures, open the printed
?voices=local link. Only the game on this loopback origin may request a reading.
The regular static walk still works without a Python speech runtime.
"""
import argparse
from collections import OrderedDict
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import io
import json
import os
from pathlib import Path
import re
import subprocess
import threading

PROFILES = ('f1', 'f2', 'm1', 'm2', 'c1', 'c2')
DELIVERY = {'talk': 'Conversational', 'whisper': 'Very quiet breathy whisper',
            'shout': 'Loud clear call across a street', 'yell': 'Urgent warning yell'}
EMOTION = {'neutral': 'relaxed', 'smile': 'warm and pleased', 'laugh': 'amused',
           'surprise': 'surprised', 'mad': 'angry', 'scared': 'frightened',
           'sad': 'sorrowful', 'indifferent': 'matter of fact', 'concentration': 'thoughtful'}
MAX_CHARS = 240
CACHE_BYTES = 32 * 1024 * 1024


def request_key(data):
    if not isinstance(data, dict) or not isinstance(data.get('text'), str):
        raise ValueError('Missing line')
    text = ' '.join(data['text'].split())
    profile = data.get('profile')
    delivery, emotion = data.get('delivery'), data.get('emotion')
    if profile not in PROFILES or not 1 <= len(text) <= MAX_CHARS or not re.search(r'\w', text):
        raise ValueError('Invalid line')
    if delivery not in DELIVERY or emotion not in EMOTION:
        raise ValueError('Unknown direction')
    return profile, text, delivery, emotion


def mouth_timing(wav, text):
    '''Keep the same fit threshold as the clip library. Audio alone still works.'''
    try:
        tool = Path(__file__).with_name('encounter_lips.mjs')
        fitted = subprocess.run(['node', str(tool)], check=True, timeout=2, capture_output=True,
                                input=json.dumps(text).encode() + b'\n' + wav).stdout
        if 0 < len(fitted) < 7000 and b'\n' not in fitted and b'\r' not in fitted:
            return fitted.decode('ascii')
    except (OSError, subprocess.SubprocessError, UnicodeError):
        pass
    return None


class Reader:
    def __init__(self, weights, signatures, device):
        os.environ.update(HF_HUB_OFFLINE='1', TOKENIZERS_PARALLELISM='false')
        from voxcpm import VoxCPM
        self.signatures = signatures
        self.model = VoxCPM.from_pretrained(str(weights.resolve()), local_files_only=True,
                                            device=device, load_denoiser=False, optimize=False)
        self.cache = OrderedDict()
        self.lock = threading.Lock()
        self.newest = None

    def __call__(self, key):
        # One active render, one latest request. Discard intervening turns
        # when the visitor interrupts a line or switches speakers quickly.
        ticket = self.newest = object()
        if not self.lock.acquire(timeout=7):
            return None
        try:
            if ticket is not self.newest:
                return None
            if key not in self.cache:
                self.cache[key] = self.render(*key)
                while sum(len(entry[0]) for entry in self.cache.values()) > CACHE_BYTES:
                    self.cache.popitem(last=False)
            self.cache.move_to_end(key)
            return self.cache[key]
        finally:
            self.lock.release()

    def render(self, profile, text, delivery, emotion):
        import numpy as np
        import soundfile as sf
        direction = DELIVERY[delivery] + ', ' + EMOTION[emotion] + ', American English'
        # The caller can only choose a designed game voice, never a reference path.
        signature = self.signatures / (profile + '.wav')
        audio = self.model.generate(text=f'({direction}){text}', reference_wav_path=str(signature),
                                    cfg_value=2., inference_timesteps=10, min_len=2,
                                    max_len=min(340, max(70, len(text) * 2)),
                                    retry_badcase=False, normalize=False, denoise=False)
        rate = self.model.tts_model.sample_rate
        seconds = len(audio) / rate
        if audio.ndim != 1 or not np.isfinite(audio).all() or not 0.35 <= seconds <= min(30, max(4, len(text) / 5)):
            raise ValueError('Unusable take')
        peak, rms = float(np.max(np.abs(audio))), float(np.mean(audio**2)**.5)
        if rms < 0.0001:
            raise ValueError('Silent take')
        output = io.BytesIO()
        sf.write(output, audio * min(.8 / peak, .08 / rms), rate, format='WAV', subtype='PCM_16')
        wav = output.getvalue()
        return wav, seconds, mouth_timing(wav, text)


class Server(ThreadingHTTPServer):
    request_queue_size = 128


class Walk(SimpleHTTPRequestHandler):
    def copyfile(self, source, outputfile):
        try:
            super().copyfile(source, outputfile)
        except (BrokenPipeError, ConnectionResetError):
            pass  # Requests may be cancelled on a change of scene.

    def log_message(self, *args):
        pass

    def list_directory(self, path):
        self.send_error(404)

    def send_head(self):
        if self.headers.get('Host') != self.server.authority:
            return self.send_error(403)
        path = Path(self.translate_path(self.path))
        if not path.resolve().is_relative_to(Path(self.directory).resolve()):
            return self.send_error(403)
        return super().send_head()

    def do_POST(self):
        host = self.server.authority
        if self.path != '/encounter-speech' or not self.server.reader:
            return self.send_error(404)
        if self.headers.get('Host') != host or self.headers.get('Origin') != 'http://' + host:
            return self.send_error(403)
        if self.headers.get_content_type() != 'application/json':
            return self.send_error(415)
        try:
            size = int(self.headers.get('Content-Length', '0'))
            if not 0 < size <= 2048:
                return self.send_error(413)
            key = request_key(json.loads(self.rfile.read(size)))
        except (ValueError, TypeError):
            return self.send_error(400)
        try:
            result = self.server.reader(key)
        except Exception as err:
            print('Local reading unavailable:', type(err).__name__, flush=True)
            result = None
        if result is None:
            self.send_response(204)
            self.end_headers()
            return
        data, seconds, timing = result
        self.send_response(200)
        self.send_header('Content-Type', 'audio/wav')
        self.send_header('Content-Length', str(len(data)))
        self.send_header('Cache-Control', 'no-store')
        self.send_header('X-Duration', str(seconds))
        if timing:
            self.send_header('X-Lip-Timing', timing)
        self.end_headers()
        try:
            self.wfile.write(data)
        except (BrokenPipeError, ConnectionResetError):
            pass  # The visitor changed turns.


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--site', type=Path, default=Path(__file__).resolve().parents[3] / 'site' / '4d')
    parser.add_argument('--port', type=int, default=4836)
    parser.add_argument('--weights', type=Path)
    parser.add_argument('--signatures', type=Path)
    parser.add_argument('--device', default='mps')
    opts = parser.parse_args()
    if not (opts.site / 'walk/index.html').is_file():
        parser.error('Missing local mirror. Run tools/publish.sh first.')
    if opts.weights and (not opts.weights.is_dir() or not opts.signatures or
                         not all((opts.signatures / (p + '.wav')).is_file() for p in PROFILES)):
        parser.error('Provide local weights and the six designed game voice signatures.')
    with Server(('127.0.0.1', opts.port), partial(Walk, directory=str(opts.site.resolve()))) as server:
        server.authority = f'127.0.0.1:{server.server_port}'
        server.reader = Reader(opts.weights, opts.signatures, opts.device) if opts.weights else None
        mode = '&voices=local' if server.reader else ''
        print(f'http://{server.authority}/walk/?year=1835{mode}', flush=True)
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            pass


if __name__ == '__main__':
    main()
