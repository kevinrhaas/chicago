#!/usr/bin/env python3
# SPDX-License-Identifier: GPL-3.0-or-later
"""The loopback-only six-view intake for photo_template.py --serve.

There is no hosted processing endpoint. A session token, exact Origin check and
bounded upload keep other web pages from asking this local process to fit files.
"""
import base64
import binascii
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import json
from pathlib import Path
import re
import secrets
import tempfile
import threading
from urllib.parse import urlparse

import photo_template as T


def make_server(model, *, port=0, processor=None):
    if type(port) is not int or not 0 <= port <= 65535:
        raise T.TemplateError('local intake port must be 0–65535')
    token = secrets.token_hex(24)
    busy = threading.Lock()
    process = processor or T.fit_reference
    jobs = {}  # One bounded local result; originals are released after fitting.

    class Handler(BaseHTTPRequestHandler):
        def log_message(self, fmt, *args):
            # No source names, photos, tokens or private source metadata in logs.
            pass

        def send(self, status, data, content='application/json; charset=utf-8'):
            self.send_response(status)
            self.send_header('Content-Type', content)
            self.send_header('Content-Length', str(len(data)))
            self.send_header('Cache-Control', 'no-store')
            self.send_header('X-Content-Type-Options', 'nosniff')
            self.send_header('X-Frame-Options', 'DENY')
            self.send_header('Referrer-Policy', 'no-referrer')
            self.end_headers()
            self.wfile.write(data)

        def error(self, status, message):
            self.send(status, json.dumps({'error': str(message)}, ensure_ascii=False).encode())

        def origin_ok(self):
            origin = self.headers.get('Origin')
            expected = f'http://127.0.0.1:{self.server.server_port}'
            return origin in (None, expected) and self.headers.get('Host') == f'127.0.0.1:{self.server.server_port}'

        def do_GET(self):
            parsed = urlparse(self.path)
            if re.fullmatch(r'/job/[0-9a-f]{32}', parsed.path):
                if (not self.origin_ok()
                        or not secrets.compare_digest(self.headers.get('X-Chicago-Photo-Token', ''), token)):
                    self.error(403, 'Use this local intake page to review the fitting result.')
                    return
                job = jobs.get(parsed.path.rsplit('/', 1)[-1])
                if job is None:
                    self.error(404, 'This local fitting result is no longer available.')
                elif job['status'] == 'ready':
                    self.send(200, job['output'])
                elif job['status'] == 'failed':
                    self.error(400, job['error'])
                else:
                    self.send(202, b'{"status":"running"}')
                return
            if parsed.path != '/' or not self.origin_ok():
                self.error(404, 'Open the local intake address printed by the command.')
                return
            html = (Path(__file__).with_name('photo_template.html')).read_text()
            html = html.replace('/* PHOTO_TEMPLATE_TOKEN */null', json.dumps(token))
            self.send(200, html.encode(), 'text/html; charset=utf-8')

        def do_POST(self):
            if (urlparse(self.path).path != '/fit' or not self.origin_ok()
                    or not secrets.compare_digest(self.headers.get('X-Chicago-Photo-Token', ''), token)):
                self.error(403, 'Use this local intake page to process the reference.')
                return
            if self.headers.get('Transfer-Encoding') or self.headers.get('Content-Type', '').split(';')[0] != 'application/json':
                self.error(400, 'Upload a bounded JSON reference packet.')
                return
            try:
                size = int(self.headers.get('Content-Length', '0'))
                if not 0 < size <= T.MAX_INPUT_BYTES:
                    self.error(413, 'The reference upload is larger than 64 MiB.')
                    return
            except ValueError:
                self.error(400, 'The reference has no valid content length.')
                return
            if not busy.acquire(blocking=False):
                self.error(409, 'A reference is already being fitted. Let it finish first.')
                return
            transferred = False
            try:
                self.connection.settimeout(30)
                packet = json.loads(self.rfile.read(size))
                if not isinstance(packet, dict) or set(packet) != {'reference', 'files'}:
                    raise T.TemplateError('The reference packet needs reference and files.')
                reference, files = packet['reference'], packet['files']
                if not isinstance(reference, dict) or not isinstance(files, dict) or not 1 <= len(files) <= 6:
                    raise T.TemplateError('Supply one sheet or six view files.')
                entries = reference.get('views')
                if (not isinstance(entries, list) or any(not isinstance(v, dict) for v in entries)
                        or {v.get('file') for v in entries} != set(files)):
                    raise T.TemplateError('Every view must use one of these uploaded files.')
                with tempfile.TemporaryDirectory(prefix='chicago-photo-upload-') as folder:
                    folder = Path(folder)
                    total = 0
                    for name, encoded in files.items():
                        if not re.fullmatch(r'input-[0-5]\.(png|jpe?g|webp)', name) or not isinstance(encoded, str):
                            raise T.TemplateError('Invalid uploaded filename; use the page file controls.')
                        try:
                            data = base64.b64decode(encoded, validate=True)
                        except (binascii.Error, ValueError) as exc:
                            raise T.TemplateError('Invalid uploaded image bytes.') from exc
                        total += len(data)
                        if total > 32 * 1024 * 1024:
                            raise T.TemplateError('The original files together exceed 32 MiB.')
                        (folder / name).write_bytes(data)
                    path = folder / 'reference.json'
                    path.write_text(json.dumps(reference, ensure_ascii=False, allow_nan=False))
                    validated = T.read_reference(path)
                job_id = secrets.token_hex(16)
                job = {'status': 'running'}
                jobs.clear()
                jobs[job_id] = job
                def fit_job():
                    try:
                        (_, output), _ = process(validated, model)
                        job['output'] = output
                        job['status'] = 'ready'
                    except (Exception, SystemExit) as exc:
                        job['error'] = str(exc) or 'The reference could not be fitted; check all six views.'
                        job['status'] = 'failed'
                    finally:
                        busy.release()
                worker = threading.Thread(target=fit_job, daemon=True)
                worker.start()
                transferred = True
                self.send(202, json.dumps({'job': job_id, 'status': 'running'}).encode())
            except (ValueError, OSError, KeyError, SystemExit) as exc:
                self.error(400, str(exc) or 'The reference could not be fitted; check all six views.')
            finally:
                if not transferred:
                    busy.release()

    server = ThreadingHTTPServer(('127.0.0.1', port), Handler)
    server.daemon_threads = True
    return server, token


def serve(model, *, port=0):
    server, _ = make_server(model, port=port)
    address = f'http://127.0.0.1:{server.server_port}/'
    print('LOCAL PHOTO INTAKE ' + address, flush=True)
    print('Photos and processing stay on this computer. Stop with Ctrl+C when finished.', flush=True)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        server.server_close()
