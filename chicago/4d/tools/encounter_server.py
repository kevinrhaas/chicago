#!/usr/bin/env python3
# SPDX-License-Identifier: GPL-3.0-or-later
"""T-4836. Local, single-user rehearsal for Chicago 4D. No Firebase write
access, external model endpoint, transcript logging or model-initiated actions.
Serve the lab and optionally a locally published walk on this same origin.
"""
from collections import OrderedDict
from hashlib import sha256
from itertools import product
import argparse
import base64
import json
import re
import subprocess
import threading
import time
from http.client import HTTPException
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

from encounter_topics import related, topic_groups

HERE = Path(__file__).resolve().parent
WEB = HERE.parent / 'renderers' / 'web'
SPEECH = ('chat','discuss','whisper','shout','yell')
MOODS = ('neutral','smile','laugh','sad','mad','concentration','scared','indifferent','surprise')
UNKNOWN = 'I couldn’t say. Is there something else you’d like to ask?'


def compact(value):
    return json.dumps(value, ensure_ascii=False, separators=(',', ':'))


def load_cast():
    raw = subprocess.check_output(['node', str(HERE/'encounter_cast.mjs')], cwd=HERE.parent, timeout=30)
    return json.loads(raw)['people']


class LocalModel:
    """Talk only to a local llama-server. Never follow a redirect to a different origin."""
    def __init__(self, port):
        self.port = port

    def __call__(self, choices, question, previous):
        # Each letter selects an already eligible set of one or two topics.
        # The local model never writes the answer, even on a cache miss.
        import http.client
        labels = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'[:len(choices)]
        options = ' '.join(f"{label}: {', '.join(choice)}." for label, choice in zip(labels, choices))
        prompt = 'Pick the closest subject. Reply with one letter. ' + options
        context = f'Previous: {previous}. ' if previous else ''
        args = {'messages':[{'role':'system','content':prompt},
                            {'role':'user','content':context + question}],
                'temperature':0, 'max_tokens':1, 'grammar':'root ::= [' + labels + ']',
                'cache_prompt':True, 'chat_template_kwargs':{'enable_thinking':False}}
        # An optional tie-break should leave time for browser playback.
        # A slow local model falls back to the first eligible reading.
        conn = http.client.HTTPConnection('127.0.0.1', self.port, timeout=.65)
        try:
            conn.request('POST','/v1/chat/completions',compact(args).encode(),{'Content-Type':'application/json'})
            response = conn.getresponse()
            if response.status != 200:
                raise ValueError('Local inference unavailable')
            data = json.loads(response.read(16384))
            label = data['choices'][0]['message']['content']
            if not isinstance(label, str) or len(label) != 1 or label not in labels:
                raise ValueError('No valid local selection')
            return choices[labels.index(label)]
        finally:
            conn.close()


# A question with a single answer needs no generation. Use the same
# directions at installation and during a visit, independent of phrasing.
def mood(topic):
    return {'name': 'smile', 'family': 'smile', 'libbey': 'smile',
            'sky-ride': 'surprise', 'notice': 'concentration',
            'sign': 'concentration', 'unknown': 'indifferent'}.get(topic, 'neutral')


def clips(person, text, delivery, emotion):
    speaker = person['scene'] + ':' + person['id']
    # Keep initials and honorifics with their surname.
    for sentence in re.split(r'(?<!\b[A-Z]\.)(?<!\bDr\.)(?<=[.!?])\s+(?=[A-Z])', text):
        yield sentence, speaker, delivery, emotion


def reviewed_clips(cast, deliveries=('chat',)):
    """The sole input to offline preparation. No player or model input."""
    for person in cast:
        for delivery in deliveries:
            for row in person['replies']:
                yield from clips(person, row['text'], delivery, mood(row['topic']))
            yield from clips(person, UNKNOWN, delivery, mood('unknown'))


def direct(person, question, previous, model):
    rows = {r['topic']: r for r in person['replies']}
    previous = previous if isinstance(previous, str) and previous in rows else ''
    groups = topic_groups(person, question, previous)
    if not groups:
        return dict(text=UNKNOWN, topic='unknown', emotion=mood('unknown'), basis='Outside this record')
    # One unambiguous match per question can be played directly, in order.
    # Only competing interpretations need inference. Select both at once.
    choices = list(dict.fromkeys(tuple(dict.fromkeys(pair)) for pair in product(*groups)))[:26]
    topics = choices[0]
    if len(choices) > 1:
        try:
            selected = model(choices, question, previous)
            if selected in choices:
                topics = selected
        except (ValueError, KeyError, IndexError, TypeError, OSError, HTTPException):
            pass  # Keep the first reviewed reading when local inference is unavailable.
    primary = topics[0]
    return dict(topic=primary, topics=list(topics), text=' '.join(rows[k]['text'] for k in topics),
                basis=rows[primary]['grade'], emotion=mood(primary))


def performance(person, turn, override):
    # Use each statement's own direction, exactly as it was recorded.
    # A visitor's explicit emotion applies throughout the answer.
    rows = {r['topic']: r['text'] for r in person['replies']}
    for topic in turn.get('topics', [turn['topic']]):
        emotion = override if override in MOODS else mood(topic)
        yield from clips(person, rows.get(topic, UNKNOWN), turn['delivery'], emotion)


class Studio:
    def __init__(self, cast, model, audio, library=None):
        self.library = library
        self.cast = {(p['scene'],p['id']):p for p in cast}
        self.model, self.audio = model, audio
        self.lock = threading.BoundedSemaphore(1)
        self.waiter = threading.BoundedSemaphore(1)
        self.plans = OrderedDict()  # only accessed under the single-turn semaphore

    def stream(self, data):
        person = self.cast.get((data['scene'],data['id']))
        date = data['date']
        if person and person['scene'] == '1893' and date in person.get('alsoOn', ()):
            person = dict(person, date=date)
        if not person or date != person['date']:
            raise ValueError('Person and date must match the reviewed cast')
        question = data['question'].strip()
        if not 0 < len(question) <= 160:
            raise ValueError('Question length')
        start = time.perf_counter()
        previous = data.get('previous')
        if not any(previous == r['topic'] for r in person['replies']):
            previous = ''
        # Hold only approved replies and opaque keys in memory. Replays and
        # delivery changes need no additional language model call.
        identity = (person['scene'],person['id'],person['date'],previous,question)
        key = sha256(compact(identity).encode()).digest()
        hit = key in self.plans
        if not hit:
            self.plans[key] = direct(person,question,previous,self.model)
            if len(self.plans)>128:
                self.plans.popitem(last=False)
        self.plans.move_to_end(key)
        turn = dict(self.plans[key], replay=hit)
        turn['delivery'] = data.get('delivery') if data.get('delivery') in SPEECH else 'chat'
        if data.get('emotion') in MOODS:
            turn['emotion'] = data['emotion']
        ms = lambda: round((time.perf_counter()-start)*1000)
        continuation = related(person, 'Tell me more', turn.get('topics', [turn['topic']])[-1])
        yield {'kind':'line', **turn, 'ms':ms(), 'continuation': continuation[0] if continuation else None}
        all_prepared = data.get('audio') is True
        if data.get('audio') is True:
            # Voices are keyed to the character. Only reviewed words reach
            # synthesis. The user's question never enters the audio cache.
            for clip in performance(person, turn, data.get('emotion')):
                wav = self.library(*clip) if self.library else None
                prepared = wav is not None
                if not prepared:
                    all_prepared = False
                    wav = self.audio.synthesize(*clip)
                yield {'kind': 'audio', 'text': clip[0], 'prepared': prepared, 'emotion': clip[3],
                       'wav': base64.b64encode(wav).decode('ascii'), 'ms': ms()}
        yield {'kind':'done', 'ms':ms(), 'prepared':all_prepared}


def handler(studio,port,site):
    origin = f'127.0.0.1:{port}'

    class Lab(BaseHTTPRequestHandler):
        timeout = 20

        def log_message(self,*args):
            pass

        def send(self, payload, mime):
            self.send_response(200)
            self.send_header('Content-Type', mime)
            self.send_header('Cache-Control','no-store')
            self.send_header('X-Content-Type-Options','nosniff')
            self.send_header('Content-Length',str(len(payload)))
            self.end_headers()
            if self.command != 'HEAD':
                self.wfile.write(payload)

        def do_HEAD(self):
            # The walk probes for a directory before it shows People.
            self.do_GET()

        def do_GET(self):
            import mimetypes
            from urllib.parse import unquote, urlsplit
            if self.headers.get('Host') != origin:
                self.send_error(403)
                return
            path = unquote(urlsplit(self.path).path)
            if path == '/':
                self.send((HERE/'encounter_lab.html').read_bytes(),'text/html; charset=utf-8')
                return
            if path == '/cast':
                self.send(compact(list(studio.cast.values())).encode(),'application/json')
                return
            # Only renderer sources and the optionally published site, no
            # model files, directory listings or parent paths.
            if path.startswith('/lab/'):
                root, name = WEB, path[5:]
            elif site and path.startswith('/4d/'):
                root, name = site, path[4:]
            else:
                self.send_error(404)
                return
            file = (root / name).resolve()
            if file.is_dir():
                file = (file/'index.html').resolve()
            if not file.is_relative_to(root) or not file.is_file():
                self.send_error(404)
                return
            self.send(file.read_bytes(),mimetypes.guess_type(file)[0] or 'application/octet-stream')

        def do_POST(self):
            if (self.path != '/turn' or self.headers.get('Host') != origin or
                    self.headers.get('Origin') != 'http://'+origin or
                    self.headers.get_content_type() != 'application/json'):
                self.send_error(403)
                return
            # Closing a turn interrupts Web Audio immediately. The previous
            # sentence may still be rendering. Allow one replacement to wait
            # briefly, without creating an unbounded backlog of questions.
            if not studio.lock.acquire(blocking=False):
                if not studio.waiter.acquire(blocking=False):
                    self.send_error(429)
                    return
                try:
                    if not studio.lock.acquire(timeout=6):
                        self.send_error(429)
                        return
                finally:
                    studio.waiter.release()
            started = False
            try:
                size = int(self.headers.get('Content-Length',0))
                if not 0 < size <= 4096:
                    raise ValueError('Bad length')
                data = json.loads(self.rfile.read(size))
                if not all(isinstance(data.get(k),str) for k in ['scene','id','date','question']):
                    raise ValueError('Bad input')
                for packet in studio.stream(data):
                    if not started:
                        self.send_response(200)
                        self.send_header('Content-Type','application/x-ndjson')
                        self.send_header('Cache-Control','no-store')
                        self.end_headers()
                        started = True
                    self.wfile.write((compact(packet)+'\n').encode())
                    self.wfile.flush()
            except (BrokenPipeError,ConnectionResetError):
                pass
            except (ValueError,KeyError,IndexError,TypeError,AttributeError,OSError,RuntimeError):
                if not started:
                    self.send_error(422, 'Check the local model, speaker and date')
            finally:
                studio.lock.release()

    return Lab


def main():
    from encounter_audio import EncounterAudio
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument('--voice',required=True,type=Path)
    ap.add_argument('--cast',type=Path,help='Local reviewer-exported cast JSON for a standalone lab')
    ap.add_argument('--model-port',type=int,default=8311)
    ap.add_argument('--port',type=int,default=8312)
    ap.add_argument('--walk',action='store_true',help='Also serve the published site/4d')
    ap.add_argument('--library', type=Path, help='Read a prepared local library of reviewed replies')
    ap.add_argument('--prepare', action='store_true', help='Prepare the library from the reviewed cast and exit')
    ap.add_argument('--all-deliveries', action='store_true', help='Prepare all five deliveries in their natural emotion')
    args = ap.parse_args()
    if args.all_deliveries and not args.prepare:
        ap.error('--all-deliveries requires --prepare')
    if args.prepare and not args.library:
        ap.error('--prepare requires --library')
    site = (HERE.parents[2]/'site'/'4d').resolve() if args.walk else None
    cast = json.loads(args.cast.read_text(encoding='utf-8'))['people'] if args.cast else load_cast()
    audio = EncounterAudio(args.voice)
    library = None
    if args.library:
        from encounter_bank import build_bank, load_bank
        if args.prepare:
            deliveries = SPEECH if args.all_deliveries else ('chat',)
            count = build_bank(args.library, audio, args.voice, reviewed_clips(cast, deliveries))
            print(f'Ready to play {count} reviewed speech clips from {args.library}')
            return
        library = load_bank(args.library, args.voice)
    studio = Studio(cast, LocalModel(args.model_port), audio, library)
    server = ThreadingHTTPServer(('127.0.0.1',args.port),handler(studio,args.port,site))
    print('Local conversation rehearsal at http://127.0.0.1:'+str(args.port),flush=True)
    server.serve_forever()


if __name__=='__main__':
    main()
