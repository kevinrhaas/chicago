#!/usr/bin/env python3
# SPDX-License-Identifier: GPL-3.0-or-later
"""Reference intake and exact-year coverage regression checks (T-3861)."""
import hashlib
import json
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest
from unittest.mock import patch

from PIL import Image
import photo_face as intake
import photo_people

ROOT = Path(__file__).resolve().parents[1]
PERSON = 'pa1904_stirling_william_r_c1900_dorothy_sterling'
SOURCE = 'owner_stirling_dorothy_turnaround_2026_11_28'
SHEET = ROOT / 'assets/authored/humans/stirling_turnarounds_3848/dorothy_period.png'


class PhotoPeople(unittest.TestCase):
    def command(self, *extra):
        return subprocess.run([sys.executable, str(ROOT / 'tools/photo_face.py'), PERSON,
                               '--sheet', str(SHEET), '--layout', 'six', '--source', SOURCE,
                               '--age', '19', '--reuse-marks', '--dry-run', *extra],
                              cwd=ROOT, capture_output=True, text=True)

    def test_reviewed_six_views_are_read_only(self):
        paths = [ROOT / f'data/humans/variation/{kind}/{PERSON}.json' for kind in ['portraits', 'fits', 'skins']]
        paths += list((ROOT / 'assets/humans/web/likeness').glob(PERSON + '*.jpg'))
        before = {str(p): hashlib.sha256(p.read_bytes()).hexdigest() for p in paths}
        result = self.command()
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertIn('INPUT VALIDATION PASS', result.stdout)
        self.assertIn('"year": "1904"', result.stdout)
        self.assertIn('"left45"', result.stdout)
        self.assertEqual(before, {str(p): hashlib.sha256(p.read_bytes()).hexdigest() for p in paths})

    def test_wrong_source_cannot_replace_a_reviewed_person(self):
        result = self.command('--source', 'owner_stirling_alice_turnaround_2026_11_28')
        self.assertNotEqual(result.returncode, 0)
        self.assertIn('changed reference needs a reviewed record update', result.stderr)

    def test_four_view_layout_cannot_consume_six_views(self):
        result = self.command('--layout', 'four')
        self.assertNotEqual(result.returncode, 0)
        self.assertIn('square picture', result.stderr)

    def test_six_separate_views_preserve_input_hashes(self):
        with tempfile.TemporaryDirectory() as folder:
            for i, (_, name) in enumerate(intake.SIX_VIEWS):
                Image.new('RGB', (320, 480), (20 + 20 * i, 80, 110)).save(Path(folder) / name)
            sheet, crops, inputs = intake.read_views(folder)
            self.assertEqual(sheet.size, (3072, 2048))
            self.assertEqual(len(crops), 6)
            self.assertEqual(len(inputs), 6)
            for item in inputs:
                self.assertEqual(item['sha256'], intake.sha256(Path(folder) / item['file']))
            (Path(folder) / 'rear.jpg').unlink()
            with self.assertRaisesRegex(SystemExit, 'missing back view'):
                intake.read_views(folder)

    def test_unchanged_four_view_path(self):
        with tempfile.TemporaryDirectory() as folder:
            path = Path(folder) / 'four.png'
            Image.new('RGB', (800, 800), 'white').save(path)
            _, crops = intake.read_sheet(path)
            self.assertEqual(crops, {'front': [0, 0, 400, 400], 'left': [400, 0, 800, 400],
                                     'right': [0, 400, 400, 800], 'back': [400, 400, 800, 800]})

    def test_uncleared_source_cannot_derive_a_skin(self):
        with tempfile.TemporaryDirectory() as folder, patch.object(intake, 'SOURCES', Path(folder)):
            (Path(folder) / 'uncleared.json').write_text(json.dumps({'rights_status': 'check_required', 'asset_use': 'texture', 'url': 'https://example.org/photo'}))
            with self.assertRaisesRegex(SystemExit, 'rights are not cleared'):
                intake.check_source('uncleared')

    def test_coverage_does_not_promote_generic_faces_or_aliases(self):
        report = photo_people.audit()
        rows = {(p['year'], p['id']): p for p in report['people']}
        self.assertEqual(rows['1904', PERSON]['kind'], 'owner_reference')
        self.assertTrue(rows['1904', PERSON]['archived_atlas'])
        self.assertEqual(rows['1904', 'glessner_john_j']['kind'], 'own_portrait')
        self.assertEqual(rows['1904', 'pa1904_glessner_john_j_c1900_august_billings']['kind'], 'stand_in')
        for year in ['1812', '1835', '1871']:
            self.assertEqual(report['summary'][year]['active_mapped'], 0)
        for key in ['robinson_alexander', 'shabbona']:
            row = rows['1812', key]
            self.assertFalse(row['mapped'])
            self.assertFalse(row['compiled'])
            self.assertTrue(row['stored_portrait'])
        self.assertEqual(rows['1904', 'pa1904_walker_henry_h_at_1720']['alias_of'], 'pa1904_walker_henry_h')
        self.assertEqual(rows['1904', 'pa1904_walker_henry_h_at_1720']['kind'], 'linked_card')
        self.assertEqual(report['summary']['1904']['stored_unmapped'], 0)
        self.assertTrue(rows['1835', 'robinson_alexander']['available_portrait_references'])
        self.assertFalse(rows['1835', 'robinson_alexander']['mapped'])


if __name__ == '__main__':
    unittest.main()
