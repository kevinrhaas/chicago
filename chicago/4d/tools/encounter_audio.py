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

# Stock voice indices for this specific bank. The additional roles use
# LibriSpeech corpus categories and a range of measured paces and registers.
# These choices are dramatic casting, never recordings of the residents.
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
    "1812:heald_rebekah": 87,
    "1812:kinzie_eleanor": 251,
    "1812:ouilmette_archange": 389,
    "1812:burnett_george": 308,
    "1812:hamilton_john": 436,
    "1812:van_voorhis_isaac": 670,
    "1835:egan_emeline": 14,
    "1835:robinson_catherine": 694,
    "1835:egan_william_b": 578,
    "1835:calhoun_john": 489,
    "1835:blodgett_tyler_k": 201,
    "1835:carpenter_philo": 521,
    "1871:hh_1871_city_09_006_1": 239,
    "1871:hh_1871_north_clark_076_1": 638,
    "1871:hh_1871_south_wabash_067_1": 568,
    "1871:hh_1871_north_clark_066_1": 763,
    "1871:hh_1871_court_house_016_1": 459,
    "1871:hh_1871_south_wabash_017_1": 485,
    "1904:pa1904_kimball_william_w": 684,
    "1904:pa1904_lowden_frank_orren": 878,
    "1904:pa1904_lee_blewett": 770,
    "1904:pa1904_lee_frances_glessner": 764,
    "1904:pa1904_pullman_mrs_george_m": 567,
    "1904:pa1904_pike_mrs_eugene_s": 558,
    "1893:fair1893-german-gate": 592,
    "1893:fair1893-moorish-door": 490,
    "1893:fair1893-cider-press": 440,
    "1893:fair1893-popcorn": 39,
    "1893:fair1893-party-0": 761,
    "1893_downtown:downtown1893-congress-leiter": 690,
    "1893_downtown:downtown1893-congress-stairs-east": 186,
    "1893_downtown:seated_passenger_f": 62,
    "1893_downtown:seated_passenger_m": 797,
    "1933:fair1933-post_north_entrance_booths_cash_1": 385,
    "1933:fair1933-post_gate_23rd_1933_patrol": 902,
    "1933:fair1933-post_sky_1": 837,
    "1933:fair1933-fair_lincoln_drive_booths_2_0": 699,
    "1933:fair1933-fair_stand_1277": 618,
    "1933:fair1933-fair_stand_1901": 312,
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


def _spoken(text):
    """Piper pronunciation hints only. Leave transcripts and cache keys intact."""
    # A full stop after a middle initial can end the sentence. A bare A
    # sounds like the article. Give it the vowel of "eight".
    text = re.sub(r"\b([A-Z])\.(?=\s+[A-Z])", lambda m: "Eigh" if m[1] == "A" else m[1], text)
    text = text.replace("John Calhoun", "John Calhoon")

    def birthday(match):
        day = int(match[1])
        suffix = "th" if 11 <= day <= 13 else {1: "st", 2: "nd", 3: "rd"}.get(day % 10, "th")
        return f"born on {match[2]} {day}{suffix}, "

    text = re.sub(r"born on (\d{1,2}) ([A-Z][a-z]+) (?=\d{4}\b)", birthday, text)
    text = re.sub(r"\b(17|18|19)([1-9]\d)\b", r"\1 \2", text)
    # The phonemizer joins "twenty-eight" and can swallow "eight".
    return re.sub(r"\b(twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety)-(?=\w)", r"\1 ", text, flags=re.I)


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
                spoken = _spoken(text)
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
