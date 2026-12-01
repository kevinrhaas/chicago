#!/usr/bin/env python3
# SPDX-License-Identifier: GPL-3.0-or-later
"""Portable photo intake: source rights, crop lineage, actual derivatives and safe output."""
import base64
import copy
from contextlib import redirect_stdout
import hashlib
import http.client
import io
import json
from pathlib import Path
import tempfile
import threading
import time
from types import SimpleNamespace
import unittest
from unittest.mock import patch

import jsonschema
from PIL import Image

import photo_template as T
import photo_template_server as S


PERSON = 'pa1904_grey_mrs_w_l'


class PhotoTemplate(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.package, cls.encoded = T.export_person(PERSON)
        cls.manifest = json.loads(cls.package['manifest'])

    def reference(self, folder, *, reconstructed=False):
        path = Path(folder) / 'original.jpg'
        Image.new('RGB', (320, 480), (190, 150, 130)).save(path)
        source_hash = T.digest(path.read_bytes())
        spec = {'label': '私の顔 · My face', 'sex': 'female', 'reference_age': 30,
                'source': {'source_id': 'private-own-photos', 'citation': 'My six own photographs.', 'url': '', 'rights': 'own_photos'},
                'views': [{'view': name, 'file': path.name, 'crop_px': [0, 0, 320, 400],
                           'kind': 'reconstructed' if reconstructed else 'observed',
                           'derived_from': [source_hash] if reconstructed else []} for name in T.VIEW_NAMES]}
        ref = Path(folder) / 'reference.json'
        ref.write_text(json.dumps(spec, ensure_ascii=False))
        return ref, spec

    def test_real_reviewed_export_preserves_fit_and_proves_all_image_bytes(self):
        record = T.read_json(T.ROOT / f'data/humans/variation/skins/{PERSON}.json')
        fit = T.read_json(T.ROOT / f'data/humans/variation/fits/{PERSON}.json')
        self.assertEqual(self.manifest['face']['values'], fit['values'])
        portrait = T.read_json(T.ROOT / f'data/humans/variation/portraits/{PERSON}.json')
        self.assertEqual(self.manifest['face']['build'], {k: v for k, v in portrait['likeness']['build'].items() if k in T.BUILD_KEYS})
        self.assertEqual(self.manifest['quality']['fit_mode'], 'reviewed_export')
        self.assertEqual(self.manifest['provenance']['source_id'], record['source'])
        self.assertEqual(self.package['sha256'], T.digest(self.package['manifest'].encode()))
        self.assertLess(len(self.encoded), T.MAX_PACKAGE_BYTES)
        self.assertEqual(set(self.package['files']), set(self.manifest['files']))
        for name, encoded in self.package['files'].items():
            data = base64.b64decode(encoded, validate=True)
            meta = self.manifest['files'][name]
            self.assertEqual(T.digest(data), meta['sha256'])
            with Image.open(io.BytesIO(data)) as image:
                self.assertEqual(list(image.size), meta['size_px'])
                self.assertLessEqual(max(image.size), T.TIERS[name.rsplit('-', 1)[-1]])
                self.assertLessEqual(image.width * image.height * 4, 4 * 1024 * 1024)

    def export_from_registry_rows(self, rows):
        """Exercise the real reviewed exporter without editing any registry."""
        read_json = T.read_json
        registries = {T.WEB / f'hm08_variation_persons{suffix}.json':
                      {'persons': {PERSON: row} if row is not None else {}}
                      for suffix, row in zip(('', '_1835', '_1871'), rows)}

        def read(path):
            return registries[path] if path in registries else read_json(path)

        with patch.object(T, 'read_json', side_effect=read):
            return T.export_person(PERSON)

    def test_reviewed_export_accepts_identical_same_year_registry_replicas(self):
        row = T.read_json(T.WEB / 'hm08_variation_persons.json')['persons'][PERSON]
        # Different object/key order must not turn the same JSON row into a conflict.
        replica = dict(reversed(list(copy.deepcopy(row).items())))
        for rows in ((row, replica, None), (row, replica, copy.deepcopy(row))):
            with self.subTest(replicas=sum(r is not None for r in rows)):
                package, encoded = self.export_from_registry_rows(rows)
                self.assertEqual(package, self.package)
                self.assertEqual(encoded, self.encoded)

    def test_reviewed_export_refuses_missing_conflicting_or_other_year_rows(self):
        row = T.read_json(T.WEB / 'hm08_variation_persons.json')['persons'][PERSON]
        conflicting = copy.deepcopy(row)
        axis = next(iter(conflicting['face']['values']))
        conflicting['face']['values'][axis] += .01
        other_year = copy.deepcopy(row)
        other_year['scene'] = '1835'
        for name, rows in (('missing', (None, None, None)),
                           ('conflicting appearance', (row, conflicting, None)),
                           ('multiple years', (row, other_year, None))):
            with self.subTest(binding=name):
                with self.assertRaisesRegex(T.TemplateError, 'one exact reviewed person/year binding'):
                    self.export_from_registry_rows(rows)

    def test_schema_covers_envelope_and_decoded_manifest(self):
        schema = T.read_json(T.ROOT / 'data/humans/photo_template.schema.json')
        jsonschema.Draft202012Validator.check_schema(schema)
        jsonschema.validate(self.package, schema)
        jsonschema.validate(self.manifest, {'$schema': schema['$schema'], '$defs': schema['$defs'], '$ref': '#/$defs/manifest'})

    def test_tiers_keep_identical_uv_mask_eye_and_front_mapping(self):
        skins = self.manifest['skins']
        main = skins['full']
        for name in T.TIERS:
            skin = skins[name]
            w, h = skin['size_px']
            fw, fh = main['size_px']
            self.assertEqual(skin['tint'], main['tint'])
            self.assertEqual(skin['grow']['from_m'], main['grow']['from_m'])
            self.assertEqual(skin['grow']['reach_m'], main['grow']['reach_m'])
            self.assertNotIn('fine', skin['grow'])
            for a, b in zip(skin['rects'], main['rects']):
                self.assertEqual(a['uv'], b['uv'])
                for k in range(4):
                    self.assertAlmostEqual(a['px'][k] / [w, h][k % 2], b['px'][k] / [fw, fh][k % 2])
            for field in ('mask', 'eyes'):
                for k in range(2):
                    self.assertAlmostEqual(skin[field]['px'][k] / [w, h][k], main[field]['px'][k] / [fw, fh][k])
            self.assertAlmostEqual(skin['eyes']['size'] / w, main['eyes']['size'] / fw)
            for key in ('colour_px', 'shown_px', 'kind_px'):
                for k in range(4):
                    self.assertAlmostEqual(skin['front'][key][k] / skin['front']['size_px'][k % 2],
                                           main['front'][key][k] / main['front']['size_px'][k % 2])
            for key in ('u', 'v', 'toward'):
                self.assertEqual(skin['front'][key], main['front'][key])
            self.assertEqual(skin['teeth'], main['teeth'])
            self.assertEqual(skin['smile'], main['smile'])

    def test_labelled_sheet_crops_exclude_headings_and_record_original_hash(self):
        with tempfile.TemporaryDirectory() as folder:
            ref, spec = self.reference(folder, reconstructed=True)
            reference = T.read_reference(ref)
            self.assertEqual(reference['images']['front'].size, (320, 400))
            for view in reference['provenance']['views']:
                self.assertEqual(view['sha256'], T.digest((Path(folder) / 'original.jpg').read_bytes()))
                self.assertEqual(view['crop_px'], [0, 0, 320, 400])
                self.assertEqual(view['kind'], 'reconstructed')
                self.assertTrue(view['derived_from'])
            sheet, views = T.pack_sheet(reference, cell=512)
            self.assertEqual(sheet.size, (1536, 1024))
            self.assertEqual({v['name'] for v in views}, set(T.VIEW_NAMES))
            # Artificial packing margins must stay outside a photograph's crop;
            # otherwise pale studio edges are misread as foreground/clothing.
            x0, y0, x1, y1 = views[0]['crop_px']
            self.assertLess(x1 - x0, 512)
            self.assertEqual((x1 - x0, y1 - y0), (320, 400))
            self.assertEqual(sheet.getpixel((x0, y0)), reference['images']['front'].getpixel((0, 0)))
            spec['views'][0]['crop_px'] = [0, -20, 320, 400]
            ref.write_text(json.dumps(spec))
            with self.assertRaisesRegex(T.TemplateError, 'outside'):
                T.read_reference(ref)

    def test_no_new_rights_or_generated_lineage_are_invented(self):
        with tempfile.TemporaryDirectory() as folder:
            ref, spec = self.reference(folder)
            spec['source']['rights'] = 'check_required'
            ref.write_text(json.dumps(spec))
            with self.assertRaisesRegex(T.TemplateError, 'authorize'):
                T.read_reference(ref)
            spec['source']['rights'] = 'own_photos'
            spec['views'][1]['kind'] = 'reconstructed'
            ref.write_text(json.dumps(spec))
            with self.assertRaisesRegex(T.TemplateError, 'source-image hash'):
                T.read_reference(ref)
            spec['views'][1]['derived_from'] = ['a' * 64]
            spec['views'][0]['sha256'] = 'f' * 64
            ref.write_text(json.dumps(spec))
            with self.assertRaisesRegex(T.TemplateError, 'differs'):
                T.read_reference(ref)

    def test_detector_crop_returns_same_source_coordinates_without_reflection(self):
        crops = T.detector_crops((1024, 1024), 'right')
        self.assertEqual(crops[0], [0, 0, 1024, 1024])
        self.assertEqual(len(crops), 3)
        crop = crops[1]
        points = [SimpleNamespace(x=.2, y=.7) for _ in range(478)]
        mapped = T.original_points(points, crop, (1024, 1024))
        x, y = mapped[0]
        self.assertAlmostEqual((x - 1024 - crop[0]) / (crop[2] - crop[0]), .2, places=3)
        self.assertAlmostEqual((y - 1024 - crop[1]) / (crop[3] - crop[1]), .7, places=3)
        self.assertLess(x, 1024 + crop[0] + (crop[2] - crop[0]) / 2)

    def test_open_smile_cannot_be_silently_baked_onto_resting_lips(self):
        points = [[0., 0.] for _ in range(478)]
        points[61], points[291] = [0., 0.], [100., 0.]
        points[13], points[14] = [50., 10.], [50., 20.]
        with self.assertRaisesRegex(T.TemplateError, 'open mouth'):
            T.check_front_expression(points, 'shut')
        T.check_front_expression(points, 'open')
        points[14] = [50., 11.]
        T.check_front_expression(points, 'shut')

    def test_historical_rights_are_read_from_the_real_source(self):
        record = T.read_json(T.ROOT / f'data/humans/variation/skins/{PERSON}.json')
        source = T.read_json(T.ROOT / f'data/sources/{record["source"]}.json')
        result = T.source_metadata({'source_id': record['source'], 'rights': source['rights_status'],
                                    'citation': 'An operator typed something different.', 'url': 'https://example.org/'})
        self.assertEqual(result['citation'], source['citation'])
        self.assertEqual(result['url'], source['url'])
        with self.assertRaisesRegex(T.TemplateError, 'does not exist'):
            T.source_metadata({'source_id': 'a_source_that_does_not_exist', 'rights': 'cleared', 'citation': 'Unknown', 'url': 'https://example.org/'})

    def test_all_six_distinct_views_are_required(self):
        with tempfile.TemporaryDirectory() as folder:
            ref, spec = self.reference(folder)
            spec['views'][1] = copy.deepcopy(spec['views'][0])
            ref.write_text(json.dumps(spec))
            with self.assertRaisesRegex(T.TemplateError, 'six named views'):
                T.read_reference(ref)

    def test_output_is_atomic_and_cannot_target_historical_records(self):
        with tempfile.TemporaryDirectory() as folder:
            path = Path(folder) / 'face.chicagoface.json'
            T.write_output(path, b'original')
            with self.assertRaises(T.TemplateError):
                T.write_output(path, b'changed')
            self.assertEqual(path.read_bytes(), b'original')
            T.write_output(path, b'changed', overwrite=True)
            self.assertEqual(path.read_bytes(), b'changed')
        with self.assertRaisesRegex(T.TemplateError, 'historical/project records'):
            T.output_preflight(T.ROOT / 'data/humans/variation/skins/should-never-be-written.json', True)

    def test_dry_run_writes_nothing_and_does_not_require_detector(self):
        with tempfile.TemporaryDirectory() as folder:
            ref, _ = self.reference(folder)
            before = {p.name: hashlib.sha256(p.read_bytes()).hexdigest() for p in Path(folder).iterdir()}
            output = io.StringIO()
            with redirect_stdout(output):
                self.assertEqual(T.main(['--reference', str(ref), '--dry-run', '--out', str(Path(folder) / 'not-created.json')]), 0)
            self.assertIn('INPUT VALIDATION PASS', output.getvalue())
            self.assertEqual(before, {p.name: hashlib.sha256(p.read_bytes()).hexdigest() for p in Path(folder).iterdir()})

    def test_shared_baker_in_memory_adapter_preserves_default_head(self):
        import bake_likeness_skin as B
        import numpy as np
        portrait = T.read_json(T.ROOT / f'data/humans/variation/portraits/{PERSON}.json')
        fit = T.read_json(T.ROOT / f'data/humans/variation/fits/{PERSON}.json')
        before = {p: T.digest(p.read_bytes()) for p in [T.ROOT / f'data/humans/variation/{kind}/{PERSON}.json' for kind in ('portraits', 'fits', 'skins')]}
        private = B.fitted_head('private-not-a-resident', portrait=portrait, fit=fit)
        reviewed = B.fitted_head(PERSON)
        np.testing.assert_array_equal(private['X'], reviewed['X'])
        np.testing.assert_array_equal(private['uv'], reviewed['uv'])
        self.assertEqual(before, {p: T.digest(p.read_bytes()) for p in before})
        self.assertFalse((T.ROOT / 'data/humans/variation/portraits/private-not-a-resident.json').exists())

    def test_local_page_upload_is_token_guarded_and_uses_only_uploaded_files(self):
        calls = []
        def processor(reference, model):
            calls.append(reference)
            return (self.package, self.encoded), {}
        server, token = S.make_server('not-used-in-this-boundary-test', processor=processor)
        thread = threading.Thread(target=server.serve_forever, daemon=True)
        thread.start()
        try:
            with tempfile.TemporaryDirectory() as folder:
                ref, spec = self.reference(folder)
                for view in spec['views']:
                    view['file'] = 'input-0.jpg'
                packet = {'reference': spec, 'files': {'input-0.jpg': base64.b64encode((Path(folder) / 'original.jpg').read_bytes()).decode()}}
                def post(packet, *, csrf=token, origin=None):
                    conn = http.client.HTTPConnection('127.0.0.1', server.server_port, timeout=5)
                    headers = {'Content-Type': 'application/json', 'X-Chicago-Photo-Token': csrf}
                    if origin is not None:
                        headers['Origin'] = origin
                    conn.request('POST', '/fit', json.dumps(packet), headers)
                    response = conn.getresponse()
                    result = response.status, response.read()
                    conn.close()
                    return result
                self.assertEqual(post(packet, csrf='wrong')[0], 403)
                self.assertEqual(post(packet, origin='https://another-origin.example')[0], 403)
                self.assertFalse(calls)
                bad = copy.deepcopy(packet)
                bad['reference']['views'][0]['file'] = '../../outside.jpg'
                self.assertEqual(post(bad)[0], 400)
                self.assertFalse(calls)
                status, output = post(packet, origin=f'http://127.0.0.1:{server.server_port}')
                self.assertEqual(status, 202, output)
                job = json.loads(output)['job']
                deadline = time.monotonic() + 5
                while time.monotonic() < deadline:
                    conn = http.client.HTTPConnection('127.0.0.1', server.server_port, timeout=5)
                    conn.request('GET', '/job/' + job, headers={'X-Chicago-Photo-Token': token})
                    response = conn.getresponse()
                    status, output = response.status, response.read()
                    conn.close()
                    if status != 202:
                        break
                    time.sleep(.01)
                self.assertEqual(status, 200, output)
                self.assertEqual(output, self.encoded)
                self.assertEqual(calls[0]['images']['front'].size, (320, 400))
        finally:
            server.shutdown()
            server.server_close()
            thread.join(timeout=5)


if __name__ == '__main__':
    unittest.main()
