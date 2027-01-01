# SPDX-License-Identifier: GPL-3.0-or-later
"""T-4836. Optional CPU voice renderer for short, authored encounter replies.

Load once per server process. The HTTP layer supplies a public line, never
a raw user question. No downloads, disk cache, voice samples or API keys.

Tested with Python 3.12, piper-tts==1.4.2 (GPL-3.0), onnxruntime==1.23.2,
numpy==2.3.5, and the en_US-libritts-high ONNX and adjacent ONNX.json from
https://huggingface.co/rhasspy/piper-voices/tree/main/en/en_US/libritts/high
(MIT repository). This model was trained from scratch on LibriTTS by
Heiga Zen et al., https://openslr.org/60/ (CC BY 4.0,
https://creativecommons.org/licenses/by/4.0/). Output is synthetic speech
with variations in timing, prosody, gain and timbre. It is not historical audio.
"""
from collections import OrderedDict
from hashlib import sha256
from io import BytesIO
import json
from pathlib import Path
import re
from threading import Lock
import wave

# Selected by ear from this particular voice bank. These are original
# performances for the scene's roles, not impersonations of real speakers.
_LIBRITTS_CAST = {
    "1812:heald_nathan": 499,
    "1812:kinzie_john_elder": 678,
    "1835:beaubien_mark": 550,
    "1835:hogan_john_s_c": 2,
    "1835:fullerton_alexander": 749,
    "1871:hh_1871_state_madison_070_1": 328,
    "1871:hh_1871_north_clark_023_1": 890,
    "1904:glessner_john_j": 225,
    "1904:glessner_frances_m": 612,
    "1904:glessner_williamson_martha_l": 872,
    "1893:fair1893-ferris-south": 48,
    "1893_downtown:passenger_f": 29,
    "1933:fair1933-gate_1933_wait_0_0": 240,
}

# Duration and volume relative to neutral conversation.
_DELIVERY = {
    "chat": (1.00, .78), "discuss": (1.05, .77), "whisper": (1.19, .28),
    "shout": (.92, .93), "yell": (.87, .98),
}
# Duration, phoneme variation and rhythm.
_EMOTION = {
    "neutral": (1.00, .56, .62), "smile": (.97, .61, .63),
    "laugh": (.93, .69, .73), "surprise": (.95, .64, .75),
    "mad": (.92, .65, .54), "scared": (.89, .67, .76),
    "sad": (1.13, .48, .51), "indifferent": (1.03, .43, .42),
    "concentration": (1.09, .51, .56),
}


def _direct_pcm(pcm, delivery, rate, speaker):
    """Approximate projection or breathiness for the local rehearsal."""
    if delivery in ("chat", "discuss"):
        return pcm
    import numpy as np

    dry = np.frombuffer(pcm, dtype="<i2") / 32768
    if delivery in ("shout", "yell"):
        # Emphasize consonants and round off peaks instead of clipping.
        body = np.convolve(dry, np.ones(8) / 8, mode="same")
        mix = np.tanh((dry + .85 * (dry - body)) * 1.53)
    else:
        # Preserve the short-time speech envelope, replacing pitched
        # harmonics with air noise. Overlap-add avoids clicks at boundaries.
        width = 1024
        window = np.hanning(width)
        padded = np.pad(dry, width)
        air = np.zeros_like(padded)
        rng = np.random.default_rng(speaker)
        emphasis = np.interp(np.fft.rfftfreq(width, 1 / rate),
                             [0, 200, 500, 1550, 4700, 11000], [.02, .18, .5, 1.5, 2, 1.3])
        for i in range(0, len(padded) - width + 1, width // 4):
            power = abs(np.fft.rfft(padded[i:i+width] * window)) ** 2
            energy = np.pad(power, 6).cumsum()
            envelope = np.sqrt((energy[12:] - energy[:-12]) / 12)
            phase = rng.uniform(-np.pi, np.pi, size=envelope.shape)
            air[i:i+width] += np.fft.irfft(envelope * emphasis * np.exp(1j * phase)) * window
        air = air[width:width+len(dry)]
        gain = np.sqrt(np.sum(dry * dry) / max(1e-12, np.sum(air * air)))
        mix = .13 * dry + .87 * gain * air
    return (np.clip(mix, -.99, .99) * 32767).astype("<i2").tobytes()


class EncounterAudio:
    """A bounded in-memory cache and one CPU inference session.

    Pass the stable person key for the same casting over multiple years.
    Prefix scene-local crowd IDs with their scene to avoid collisions.
    """

    def __init__(self, model_path, *, max_cache_bytes=8 * 1024 * 1024):
        import onnxruntime as ort
        from piper import PiperConfig, PiperVoice

        model = Path(model_path)
        metadata = json.loads(Path(f"{model}.json").read_text(encoding="utf-8"))
        config = PiperConfig.from_dict(metadata)
        self.sample_rate = config.sample_rate
        self.num_speakers = max(1, config.num_speakers)
        self._cast = _LIBRITTS_CAST if metadata.get("dataset") == "libritts" and self.num_speakers == 904 else {}
        options = ort.SessionOptions()
        options.intra_op_num_threads = 1
        options.inter_op_num_threads = 1
        # Leave idle cycles to the renderer when the visitor is listening.
        options.add_session_config_entry("session.intra_op.allow_spinning", "0")
        session = ort.InferenceSession(str(model), sess_options=options, providers=["CPUExecutionProvider"])
        self._voice = PiperVoice(session=session, config=config)
        self._lock = Lock()
        self._max_bytes = max(0, int(max_cache_bytes))
        self._cache = OrderedDict()
        self._bytes = self._hits = self._misses = 0

    def speaker_id(self, person_id):
        """Stable over restarts and independent of crowd enumeration order."""
        if person_id in self._cast:
            return self._cast[person_id]
        seed = sha256(str(person_id).encode("utf-8")).digest()
        return int.from_bytes(seed[:8], "big") % self.num_speakers

    def cache_info(self):
        with self._lock:
            return dict(hits=self._hits, misses=self._misses, entries=len(self._cache),
                        bytes=self._bytes, max_bytes=self._max_bytes)

    def synthesize(self, text, person_id, delivery="chat", emotion="neutral"):
        """Return one complete WAV of signed 16-bit mono PCM."""
        from piper import SynthesisConfig

        if not isinstance(text, str) or not text.strip() or len(text) > 1200 or "\0" in text:
            raise ValueError("Expected 1–1200 characters of authored dialogue")
        if delivery not in _DELIVERY or emotion not in _EMOTION:
            raise ValueError("Unknown delivery or emotion")
        speaker = self.speaker_id(person_id)
        key = (speaker, text, delivery, emotion)
        # Serialize the phonemizer and model. A simultaneous request for
        # the same line then reuses the first completed result.
        with self._lock:
            if key in self._cache:
                self._hits += 1
                self._cache.move_to_end(key)
                return self._cache[key]
            self._misses += 1
            duration, volume = _DELIVERY[delivery]
            tempo, variation, rhythm = _EMOTION[emotion]
            config = SynthesisConfig(speaker_id=speaker, length_scale=duration * tempo,
                                     noise_scale=variation, noise_w_scale=rhythm, volume=volume)
            buf = BytesIO()
            with wave.open(buf, "wb") as out:
                out.setnchannels(1)
                out.setsampwidth(2)
                out.setframerate(self.sample_rate)
                # Keep the authored transcript and cache key intact. The
                # phonemizer joins "twenty-eight" and can swallow "eight".
                spoken = re.sub(r"\b(twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety)-(?=\w)",
                                r"\1 ", text, flags=re.I)
                for chunk in self._voice.synthesize(spoken, syn_config=config):
                    out.writeframes(_direct_pcm(chunk.audio_int16_bytes, delivery, self.sample_rate, speaker))
            wav = buf.getvalue()
            if len(wav) <= 44:
                raise ValueError("The line did not produce audible speech")
            if len(wav) <= self._max_bytes:
                while self._bytes + len(wav) > self._max_bytes or len(self._cache) >= 128:
                    self._bytes -= len(self._cache.popitem(last=False)[1])
                self._cache[key] = wav
                self._bytes += len(wav)
            return wav
