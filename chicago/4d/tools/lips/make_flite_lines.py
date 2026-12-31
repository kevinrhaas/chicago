#!/usr/bin/env python3
# SPDX-License-Identifier: GPL-3.0-or-later
"""
T-4301 (People H15): reproducible speech with known sound timings, for the lip aligner's gate.

No recorded host line lives in this repository (the clips are on the media host, docs/AUDIO.md
§ Narration), so tools/test_lip_alignment.mjs needs speech whose every sound's start and end is
known from outside the aligner. Flite (CMU's speech synthesiser, BSD-style licence) speaks a
line and reports the time of every segment it put in the waveform; those times are the truth
the aligner is scored against. This writes, for sentences of three voiced
Glessner-tour stops in two Flite voices:

  tools/fixtures/lips-h15/<stop>-<voice>.wav   16 kHz mono, 8-bit mu-law (the test decodes it)
  tools/fixtures/lips-h15/truth.json           each clip's words and Flite's segments

and, with --lexicon, tools/lips/lexicon_en.txt: the pronunciation Flite's CMU lexicon (CMUdict
with its letter-to-sound rules for words not in it) gives every word of the English jaunt texts,
so tools/align_line.mjs can turn a line's words into sounds without Flite.

Needs libflite (Debian/Ubuntu: libflite1); run from chicago/4d. It is not run by check.sh: its
outputs are committed, and the test reads them.
"""
import ctypes as C, json, os, re, struct, sys, glob

LIB = '/usr/lib/x86_64-linux-gnu/'
for n in ['libflite.so.1', 'libflite_usenglish.so.1', 'libflite_cmulex.so.1']:
    C.CDLL(LIB + n, mode=C.RTLD_GLOBAL)
fl = C.CDLL(LIB + 'libflite.so.1')
lexlib = C.CDLL(LIB + 'libflite_cmulex.so.1')
fl.flite_init()

def fn(lib, name, res, args):
    f = getattr(lib, name); f.restype = res; f.argtypes = args; return f

synth = fn(fl, 'flite_synth_text', C.c_void_p, [C.c_char_p, C.c_void_p])
relation = fn(fl, 'utt_relation', C.c_void_p, [C.c_void_p, C.c_char_p])
head = fn(fl, 'relation_head', C.c_void_p, [C.c_void_p])
nxt = fn(fl, 'item_next', C.c_void_p, [C.c_void_p])
fstr = fn(fl, 'item_feat_string', C.c_char_p, [C.c_void_p, C.c_char_p])
fflt = fn(fl, 'item_feat_float', C.c_float, [C.c_void_p, C.c_char_p])
delete_utt = fn(fl, 'delete_utterance', None, [C.c_void_p])
class Wave(C.Structure):
    _fields_ = [('type', C.c_char_p), ('sample_rate', C.c_int), ('num_samples', C.c_int), ('num_channels', C.c_int), ('samples', C.POINTER(C.c_short))]
wave_of = fn(fl, 'utt_wave', C.POINTER(Wave), [C.c_void_p])
lex_init = fn(lexlib, 'cmu_lex_init', C.c_void_p, [])
lex_lookup = fn(fl, 'lex_lookup', C.c_void_p, [C.c_void_p, C.c_char_p, C.c_char_p, C.c_void_p])
val_car = fn(fl, 'val_car', C.c_void_p, [C.c_void_p])
val_cdr = fn(fl, 'val_cdr', C.c_void_p, [C.c_void_p])
val_string = fn(fl, 'val_string', C.c_char_p, [C.c_void_p])

VOICES = {'kal16': 'libflite_cmu_us_kal16.so.1', 'slt': 'libflite_cmu_us_slt.so.1'}
# The three voiced stops (data/jaunts/glessner-household-tour.json) and which of their sentences
# are spoken (counted from 0): the ones richest in p, b and m, about ten seconds a stop.
STOPS = [('glessner-household-tour', 'john', [0, 6]), ('glessner-household-tour', 'frances', [4, 5]), ('glessner-household-tour', 'mattie', [1, 2, 9])]
# Flite's symbols as ARPAbet (tools/align_line.mjs and renderers/web/js/human-visemes.js read ARPAbet).
SYM = {'pau': 'SIL', 'ax': 'AH'}
def arpa(p):
    m = re.match(r'^([a-z]+)([012]?)$', p)
    base, stress = (m.group(1), m.group(2)) if m else (p, '')
    if base == 'ax' and not stress: stress = '0'
    return SYM.get(base, base.upper()) + ('' if base == 'pau' else stress)

def voice(name):
    lib = C.CDLL(LIB + VOICES[name])
    reg = getattr(lib, 'register_cmu_us_' + name); reg.restype = C.c_void_p; reg.argtypes = [C.c_char_p]
    return reg(None)

def mulaw(x):
    # G.711 mu-law encode of a 16-bit sample
    BIAS, CLIP = 0x84, 32635
    sign = 0x80 if x < 0 else 0
    x = min(CLIP, abs(x)) + BIAS
    exp = 7
    for e in range(7, -1, -1):
        if x & (0x4000 >> (7 - e)): exp = e; break
    mant = (x >> (exp + 3)) & 0x0F
    return (~(sign | (exp << 4) | mant)) & 0xFF

def write_mulaw_wav(path, rate, samples):
    data = bytes(mulaw(s) for s in samples)
    fmt = struct.pack('<HHIIHHHH', 7, 1, rate, rate, 1, 8, 0, 0)   # WAVE_FORMAT_MULAW, cbSize 0
    with open(path, 'wb') as f:
        f.write(b'RIFF' + struct.pack('<I', 4 + 8 + len(fmt) + 8 + len(data) + (len(data) & 1)) + b'WAVE')
        f.write(b'fmt ' + struct.pack('<I', len(fmt)) + fmt)
        f.write(b'data' + struct.pack('<I', len(data)) + data + (b'\0' if len(data) & 1 else b''))

def sentences(text, which):
    parts = re.findall(r'[^.!?]+[.!?]+', text.replace('\n', ' '))
    return ' '.join(parts[i].strip() for i in which)

def fixtures(out):
    os.makedirs(out, exist_ok=True)
    truth = {'$comment': 'T-4301: Flite-spoken sentences of three voiced Glessner-tour stops; phones are Flite\'s own segment times (seconds, ARPAbet). Made by tools/lips/make_flite_lines.py; read by tools/test_lip_alignment.mjs.', 'rate': 16000, 'clips': {}}
    for vname in VOICES:
        v = voice(vname)
        for jaunt, stop, n in STOPS:
            j = json.load(open(f'data/jaunts/{jaunt}.json'))
            text = sentences(next(s for s in j['stops'] if s['id'] == stop)['text'], n)
            u = synth(text.encode(), v)
            it, start, phones = head(relation(u, b'Segment')), 0.0, []
            while it:
                end = round(float(fflt(it, b'end')), 4)
                phones.append([round(start, 4), end, arpa(fstr(it, b'name').decode())]); start = end; it = nxt(it)
            w = wave_of(u).contents
            assert w.sample_rate == 16000 and w.num_channels == 1, (w.sample_rate, w.num_channels)
            name = f'{stop}-{vname}'
            write_mulaw_wav(os.path.join(out, name + '.wav'), w.sample_rate, w.samples[:w.num_samples])
            truth['clips'][name] = {'jaunt': jaunt, 'stop': stop, 'voice': f'flite cmu_us_{vname}', 'text': text, 'seconds': round(w.num_samples / w.sample_rate, 4), 'phones': phones}
            delete_utt(u)
    with open(os.path.join(out, 'truth.json'), 'w') as f:
        json.dump(truth, f, indent=1); f.write('\n')

def words_of(o, acc):
    if isinstance(o, str):
        if len(o) > 20:
            for m in re.finditer(r"[a-z][a-z']*", o.lower()): acc.add(m.group(0).strip("'"))
    elif isinstance(o, list):
        for x in o: words_of(x, acc)
    elif isinstance(o, dict):
        for k, x in o.items():
            if k in ('text', 'title') or isinstance(x, (dict, list)): words_of(x, acc)

def lexicon(path):
    sys.path.insert(0, 'tools')
    acc = set()
    for f in sorted(glob.glob('data/jaunts/*.json')):
        words_of(json.load(open(f)), acc)
    # the numbers' own words (tools/speak_numbers.mjs says years and dates in words)
    acc |= set('zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen twenty thirty forty fifty sixty seventy eighty ninety hundred thousand million first second third fourth fifth sixth seventh eighth ninth tenth eleventh twelfth thirteenth fourteenth fifteenth sixteenth seventeenth eighteenth nineteenth twentieth thirtieth oh and'.split())
    lex = lex_init()
    rows = []
    for w in sorted(x for x in acc if x):
        v = lex_lookup(lex, w.encode(), None, None)
        ps = []
        while v:
            ps.append(arpa(val_string(val_car(v)).decode())); v = val_cdr(v)
        if ps: rows.append(w + '\t' + ' '.join(ps))
    with open(path, 'w') as f:
        f.write('# T-4301: pronunciations (ARPAbet, stress digits) of every word in the English jaunt texts, from Flite\'s CMU lexicon\n')
        f.write('# (CMUdict, BSD-style licence, with Flite\'s letter-to-sound rules for words it lacks). Made by tools/lips/make_flite_lines.py --lexicon.\n')
        f.write('\n'.join(rows) + '\n')
    print(f'{len(rows)} words -> {path}')

if __name__ == '__main__':
    if '--lexicon' in sys.argv: lexicon('tools/lips/lexicon_en.txt')
    if '--fixtures' in sys.argv: fixtures('tools/fixtures/lips-h15')
