# SPDX-License-Identifier: GPL-3.0-or-later
"""T-4867. Offline performances of the reviewed cast. Only the explicit
builder writes. The game has a read-only lookup and synthesizes on a miss.
"""
import hashlib
import json
import os
from pathlib import Path
import struct
import tempfile


_MAGIC = b'Chicago4D-voice-1\0'
_ENTRY = struct.Struct('<32sI32s')  # performance key, WAV length, checksum
# An optional build keeps all five deliveries. Only offsets and checksums
# live in memory. Lookup reads at most one 20-second clip.
_LIMIT = 192 * 1024 * 1024
_COUNT = 2048
_RATE = 22050
_MAX_WAV = 44 + 20 * _RATE * 2
_RENDERER = Path(__file__).with_name('encounter_audio.py')


def _namespace(model_path):
    digest = hashlib.sha256(_MAGIC)
    for source in (model_path, str(model_path) + '.json', _RENDERER):
        with open(source, 'rb') as stream:
            digest.update(hashlib.file_digest(stream, 'sha256').digest())
    return digest.digest()


def _key(namespace, clip):
    # Only digests and waveforms are persisted, never the question or transcript.
    return hashlib.sha256(namespace + json.dumps(clip, separators=(',', ':')).encode()).digest()


def _valid(wav):
    # Require exactly the canonical mono PCM16 WAV written by EncounterAudio.
    size = len(wav) - 44
    return 0 < size and len(wav) <= _MAX_WAV and size % 2 == 0 and wav[:44] == struct.pack(
        '<4sI4s4sIHHIIHH4sI', b'RIFF', size + 36, b'WAVE', b'fmt ', 16, 1, 1,
        _RATE, _RATE * 2, 2, 16, b'data', size)


def _stamp(path):
    try:
        info = path.lstat()
        return info.st_dev, info.st_ino, info.st_mtime_ns
    except FileNotFoundError:
        return None


def build_bank(path, audio, model_path, clips):
    """Render a fixed iterable of (text, speaker, delivery, emotion) tuples.
    Publish atomically and return the distinct performance count.
    """
    path = Path(path)
    original = _stamp(path)
    if path.is_symlink() or (original and not path.is_file()):
        raise ValueError('Choose a regular voice bank file')
    if original:
        with path.open('rb') as current:
            if current.read(len(_MAGIC)) != _MAGIC:
                raise ValueError('Refusing to overwrite an unrelated file')
    namespace = _namespace(model_path)
    lookup = _index(path, namespace)
    seen = set()
    with tempfile.TemporaryDirectory(dir=path.parent) as stage:
        temp = Path(stage) / 'voices'
        with temp.open('wb') as out:
            os.fchmod(out.fileno(), 0o600)
            out.write(_MAGIC + namespace)
            for clip in clips:
                key = _key(namespace, clip)
                if key in seen:
                    continue
                if len(seen) >= _COUNT:
                    raise ValueError('Too many voice performances')
                wav = lookup(*clip) or audio.synthesize(*clip)
                if not _valid(wav) or out.tell() + _ENTRY.size + len(wav) > _LIMIT:
                    raise ValueError('Invalid or oversized voice bank')
                out.write(_ENTRY.pack(key, len(wav), hashlib.sha256(key + wav).digest()))
                out.write(wav)
                seen.add(key)
        if not seen:
            raise ValueError('Empty voice bank')
        if _stamp(path) != original:
            raise ValueError('The voice bank changed during rendering')
        temp.replace(path)
    return len(seen)


def load_bank(path, model_path):
    """Index the small fixed-size headers once. Verify only the requested WAV
    at playback, even if the file was replaced since the server started.
    """
    try:
        if path and not Path(path).is_symlink() and Path(path).is_file():
            return _index(path, _namespace(model_path))
    except (OSError, ValueError):
        pass
    return _miss


def _miss(*args):
    return None


def _index(path, namespace):
    index = {}
    try:
        with open(path, 'rb') as stream:
            size = os.fstat(stream.fileno()).st_size
            if not 0 < size <= _LIMIT:
                return _miss
            if stream.read(len(_MAGIC) + 32) != _MAGIC + namespace:
                return _miss
            while stream.tell() < size:
                key, length, digest = _ENTRY.unpack(stream.read(_ENTRY.size))
                if (key in index or len(index) >= _COUNT or not 44 < length <= _MAX_WAV
                        or stream.tell() + length > size):
                    return _miss
                index[key] = (stream.tell(), length, digest)
                stream.seek(length, os.SEEK_CUR)
    except (OSError, ValueError, struct.error):
        return _miss

    def lookup(text, speaker, delivery, emotion):
        key = _key(namespace, (text, speaker, delivery, emotion))
        entry = index.get(key)
        if not entry:
            return None
        offset, length, digest = entry
        try:
            with open(path, 'rb') as stream:
                stream.seek(offset - _ENTRY.size)
                if stream.read(_ENTRY.size) != _ENTRY.pack(key, length, digest):
                    return None
                wav = stream.read(length)
        except OSError:
            return None
        return wav if _valid(wav) and hashlib.sha256(key + wav).digest() == digest else None

    return lookup
