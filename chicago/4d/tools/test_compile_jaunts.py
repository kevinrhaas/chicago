#!/usr/bin/env python3
"""T-1253: executable refusal cases, reachable-state safety and JSON-only expansion."""
import copy
import json
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch
import audit_confidence
from compile_jaunts import Compiler, ROOT, packed
from compile_source_use import Compiler as SourceCompiler

class JauntTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.compiler = Compiler()
        cls.fixtures = ROOT / 'data/jaunts/_fixtures'

    def setUp(self):
        self.doc = json.loads((self.fixtures / 'fixture-branch.json').read_text())

    def bad(self, text):
        with self.assertRaisesRegex(ValueError, text): self.compiler.validate(self.doc)

    def test_real_pilot_available_and_deterministic(self):
        a, errors = self.compiler.compile()
        self.assertFalse(errors)
        self.assertEqual(a, self.compiler.compile()[0])
        row = next(r for r in json.loads(a['catalog.json'])['jaunts'] if r['id'] == 'new-in-chicago')
        self.assertEqual((row['id'], row['availability'], row['stop_count']), ('new-in-chicago', 'available', 5))
        self.assertEqual(row['destinations'][1]['id'], 'hogan_store')
        self.assertEqual(row['featured'], json.loads((ROOT / 'data/jaunts/new-in-chicago.json').read_text()).get('featured', False))
        content = json.loads(a['new-in-chicago.json'])
        self.assertTrue(all(c['citation'] and 'note' not in c for c in content['citations']))

    def test_fair_plates_do_not_depend_on_published_galleries(self):
        from compile_jaunts import read
        def before_publish(path, *args, **kwargs):
            self.assertNotEqual(Path(path).parent, ROOT / 'data/pictures')
            return read(path, *args, **kwargs)
        with patch('compile_jaunts.read', side_effect=before_publish):
            for year, story in [('1893', 'midway-meeting'), ('1933', 'flags-to-the-lagoon')]:
                doc = read(ROOT / f'data/jaunts/{story}.json')
                self.assertFalse(Compiler(scene_id=year).validate(doc))

    def test_fair_plates_need_a_held_picture_at_the_right_site(self):
        for year, story in [('1893', 'midway-meeting'), ('1933', 'flags-to-the-lagoon')]:
            compiler = Compiler(scene_id=year)
            doc = json.loads((ROOT / f'data/jaunts/{story}.json').read_text())
            self.assertFalse(compiler.validate(doc))
            for bad in [{'picture': 'missing'}, {'structure': 'missing'}]:
                broken = copy.deepcopy(doc)
                broken['plate'].update(bad)
                with self.assertRaisesRegex(ValueError, 'unknown structure'):
                    compiler.validate(broken)
            del doc['plate']['picture']
            with self.assertRaisesRegex(ValueError, 'unknown structure'):
                compiler.validate(doc)

    def test_leg_evidence_and_endpoints(self):
        self.doc['legs'] = [{'from': self.doc['stops'][0]['id'], 'to': 'missing',
                             'note': 'A bounded road note.', 'evidence': [self.doc['evidence'][0]['id']]}]
        self.bad('leg needs valid stops')
        self.doc['legs'][0]['to'] = self.doc['stops'][1]['id']
        self.doc['legs'][0]['evidence'] = ['missing']
        self.bad('dangling leg evidence')

    def test_story_evidence_required(self):
        self.doc['legs'] = [{'story': 'Invented connective narrative.', 'evidence': [self.doc['evidence'][0]['id']]}]
        self.bad('schema')

    def test_fixtures_add_without_code_and_malformed_isolated(self):
        with tempfile.TemporaryDirectory() as tmp:
            for source in self.fixtures.iterdir():
                if source.name.startswith('catalog-'): continue  # Browser manifests, not story documents.
                name = source.name.removesuffix('.invalid')
                (Path(tmp) / name).write_bytes(source.read_bytes())
            files, errors = self.compiler.compile(tmp)
            self.assertEqual(len(errors), 1)
            self.assertIn('malformed.json', errors[0])
            self.assertEqual(len(json.loads(files['catalog.json'])['jaunts']), 4)
        with tempfile.TemporaryDirectory() as tmp:
            out = Path(tmp)
            walk = (self.fixtures / 'fixture-walk.json').read_text()
            (out / 'fixture-walk.json').write_text(walk)
            before, _ = self.compiler.compile(out)
            (out / 'fixture-branch.json').write_text(json.dumps(self.doc))
            after, errors = self.compiler.compile(out)
            self.assertFalse(errors)
            self.assertEqual(before['fixture-walk.json'], after['fixture-walk.json'])
            self.assertEqual(set(after) - set(before), {'fixture-branch.json'})
            self.assertEqual(len(json.loads(after['catalog.json'])['jaunts']), 2)

    def test_27_entry_catalog_budget(self):
        pilot = json.loads((ROOT / 'data/jaunts/new-in-chicago.json').read_text())
        with tempfile.TemporaryDirectory() as tmp:
            for i in range(27):
                row = copy.deepcopy(pilot); row['id'] = f'new-in-chicago-{i:02}'
                (Path(tmp) / (row['id'] + '.json')).write_text(json.dumps(row))
            files, errors = self.compiler.compile(Path(tmp))
            self.assertFalse(errors)
            self.assertLessEqual(len(files['catalog.json'].encode()), 30000)

    def test_stop_hour(self):
        """T-3328: a stop's hour is a time the setting knows, resting on the stop's own claims."""
        stop = self.doc['stops'][0]
        stop.update(hour='sunset', date='1812-06-17', hour_evidence=[stop['evidence'][0]])
        self.compiler.validate(self.doc)
        stop['hour'] = '18:40'
        self.compiler.validate(self.doc)
        stop['hour'] = 'teatime'
        self.bad('schema')
        stop['hour'] = 'sunset'
        stop['hour_evidence'] = ['missing']
        self.bad("among the stop's own evidence")
        del stop['hour_evidence']
        self.bad('an hour needs hour_evidence')
        stop['hour_evidence'] = [stop['evidence'][0]]
        stop['date'] = '1812-02-30'
        self.bad('is not a day')
        del stop['hour']
        self.bad('a date or hour_evidence needs an hour')
        with patch('compile_jaunts.time_names', return_value=frozenset({'morning'})):
            stop.update(hour='sunset', date='1812-06-17')
            self.bad('neither HH:MM nor a named time')

    def test_stop_since(self):
        """T-3406: a stop's "Four hours later" says the gap its date and hour already show."""
        doc = json.loads((ROOT / 'data/jaunts/killing-of-jean-lalime.json').read_text())
        compiler = Compiler(scene_id='1812')
        compiler.validate(doc)
        gate, flight = doc['stops'][6], doc['stops'][7]
        self.assertEqual((gate['hour'], flight['hour'], flight['since']), ('sunset', '23:20', 'Four hours later'))
        def bad(text):
            with self.assertRaisesRegex(ValueError, text): compiler.validate(doc)
        # A stop's hour moves and its lead does not: refused, naming the real gap.
        flight['hour'] = '21:20'; doc['stops'][8]['since'] = 'Eleven hours later'
        bad(r"since 'Four hours later' does not say the 2\.0 hours from the-gate")
        for said in ('Two hours later', 'A few hours later', 'That night', '2 hours later'):
            flight['since'] = said; compiler.validate(doc)
        for said in ('Two hour later', 'An hours later', 'Six months later', 'The next morning', 'Soon after'):
            flight['since'] = said; bad('does not say')
        flight['hour'] = '23:20'; flight['since'] = 'Four hours later'; doc['stops'][8]['since'] = 'Nine hours later'
        # Sunset is solved on the stop's own day: 17 June 1812 at Chicago is 19:20 on the grid,
        # eighty minutes after the quarrel's 18:00.
        gate['since'] = 'Eighty minutes later'; compiler.validate(doc)
        gate['since'] = 'Twenty minutes later'; bad('does not say the 1.3 hours')
        gate['since'] = 'An hour later'
        # T-3459: the cold open (the killing at sunset) goes back to 1804 'earlier', truly.
        back = doc['stops'][1]
        self.assertEqual((doc['stops'][0]['id'], back['since']), ('cold-open', 'Eight years earlier'))
        for said in ('Two years earlier', 'Eight years later', 'Eight year earlier', 'Eight hours earlier'):
            back['since'] = said; bad('does not say')
        back['since'] = 'Eight years earlier'
        # Every stop after the first carries one, the first none; both ends need a clock.
        del doc['stops'][3]['since']; bad('every stop after the first needs a since')
        doc['stops'][3]['since'] = 'Nine months later'
        doc['stops'][0]['since'] = 'Long before'; bad('the first stop has no stop before it')
        del doc['stops'][0]['since']
        doc['stops'][4]['hour'] = 'daytime'; bad('cannot count from or to "daytime"')
        doc['stops'][4]['hour'] = 'afternoon'
        doc['stops'][4]['since'] = 'five weeks later!'; bad('schema')

    def test_long_form_and_leg_mode(self):
        """T-3355: long-form stops run to 150 words; a leg's own mode is one the jaunt allows."""
        stop = self.doc['stops'][0]
        stop['text'] = ' '.join(['word'] * 120)
        self.bad('text needs 25–60 words')
        self.doc['long_form'] = True
        self.compiler.validate(self.doc)
        stop['text'] = ' '.join(['word'] * 151)
        self.bad('text needs 25–150 words')
        stop['text'] = ' '.join(['word'] * 30)
        self.doc['legs'] = [{'note': 'A long ride.', 'evidence': [self.doc['evidence'][0]['id']], 'mode': 'teleport'}]
        self.bad('schema')
        self.doc['legs'][0]['mode'] = 'instantly'
        self.compiler.validate(self.doc)
        self.doc['allowed_modes'] = [self.doc['default_mode']]
        self.bad('leg mode not allowed')

    def test_stop_people(self):
        # T-3495: the people a stop calls for are people of the scene, named once each.
        self.doc['stops'][0]['people'] = ['peck_philip']
        self.compiler.validate(self.doc)
        self.doc['stops'][0]['people'] = ['nobody_of_this_town']; self.bad('dangling person')
        self.doc['stops'][0]['people'] = ['peck_philip', 'peck_philip']; self.bad('schema')

    def test_ending_names_the_next_part(self):
        # T-4955: a story told in two places names a jaunt that stands in the scene it says.
        compiler = Compiler(scene_id='1893')
        doc = json.loads((ROOT / 'data/jaunts/last-days-of-the-fair.json').read_text())
        part = doc['endings'][0]['then']
        self.assertEqual(json.loads((ROOT / f"data/jaunts/{part['jaunt']}.json").read_text())['scene'], part['scene'])
        self.assertEqual(json.loads(compiler.compile()[0]['last-days-of-the-fair.json'])['endings'][0]['then'], part)
        for bad in [{'jaunt': 'missing'}, {'scene': '1835'}]:
            broken = copy.deepcopy(doc)
            broken['endings'][0]['then'].update(bad)
            with self.assertRaisesRegex(ValueError, 'its next part'):
                compiler.validate(broken)

    def test_dangling_id(self):
        self.doc['stops'][0]['destination']['id'] = 'missing'; self.bad('dangling')

    def test_excluded_date(self):
        self.doc['stops'][0]['destination']['id'] = 'cook_county_courthouse_1835'; self.bad('excluded date')

    def test_missing_source(self):
        self.doc['evidence'][0]['sources'] = ['missing']; self.bad('dangling source')

    def test_missing_locator(self):
        self.doc['evidence'][0].pop('locator'); self.bad('locator')

    def test_missing_reasoning_or_liberty(self):
        self.doc['evidence'][-2].pop('reasoning'); self.bad('reasoning')
        self.setUp();self.doc['evidence'][-1].pop('liberty');self.bad('liberty')

    def test_unknown_liberty(self):
        self.doc['liberties'] = ['L-missing-jaunt']; self.bad('unknown liberty')

    def test_duplicate_ids(self):
        self.doc['stops'].append(copy.deepcopy(self.doc['stops'][0])); self.bad('duplicate stop')
        self.setUp();self.doc['evidence'].append(copy.deepcopy(self.doc['evidence'][0]));self.bad('duplicate evidence')

    def test_bounds_checked_across_branch_states(self):
        self.doc['stops'][1]['choices'] = [{'id': 'spend', 'label': 'Spend again', 'consequence': 'Too much.', 'effects': [{'op':'inc','var':'money','value':-90}]}]
        self.bad('unbounded effect')  # second spend exceeds the 75 remaining, not the initial 100

    def test_static_set_and_undeclared_effect(self):
        effect = self.doc['stops'][0]['choices'][0]['effects'][0]
        effect.update(op='set', value=101);self.bad('unbounded set')
        effect.update(var='absent');self.bad('undeclared effect')

    def test_money_integer_and_cents(self):
        self.doc['variables']['money']['unit'] = 'count';self.bad('integer cents')
        self.setUp();self.doc['variables']['money']['initial'] = 1.5;self.bad('schema')

    def test_no_viable_choice(self):
        for choice in self.doc['stops'][0]['choices']:
            choice['when'] = {'var':'money','op':'<','value':0}
        self.bad('no viable choice')

    def test_unreachable_ending(self):
        self.doc['endings'][0]['when'] = {'var':'money','op':'<','value':0};self.bad('unreachable ending')

    def test_cycle_including_false_branch(self):
        self.doc['stops'][1]['next'] = 'arrival';self.bad('cycle')

    def test_explicit_previous_is_navigation_not_completion(self):
        self.doc['stops'][1]['choices'] = [{'id':'back','label':'Previous','consequence':'Return without reapplying effects.','next':'Previous'}]
        self.compiler.validate(self.doc)
        self.doc['stops'][1].pop('next');self.bad('no viable choice')

    def test_inventory_capacity_and_conditions(self):
        self.doc['inventory']['capacity'] = 0;self.bad('capacity')
        self.setUp();self.doc['stops'][0]['choices'][0]['when'] = {'all':[{'any':[{'var':'money','op':'>=','value':25}]},{'not':{'has':'receipt'}}]}
        self.compiler.validate(self.doc)
        self.doc['stops'][0]['choices'][0]['when'] = {'has':'unknown'};self.bad('undeclared item')

    def test_dangling_links_and_next(self):
        self.doc['stops'][0]['links'][0]['id'] = 'missing';self.bad('dangling')
        self.setUp();self.doc['stops'][0]['choices'][0]['next'] = 'missing';self.bad('dangling next')

    def test_plain_text_and_word_count(self):
        self.doc['stops'][0]['text'] = '<script>alert(1)</script>';self.bad('schema')
        self.doc['stops'][0]['text'] = 'Too short.';self.bad('25–60')
        self.setUp();self.doc['onEnter'] = 'run()';self.bad('schema')

    def test_review_unavailable_with_reason(self):
        self.doc.update(review_required=True);self.bad('needs reason')
        self.doc['review_reason'] = 'Awaiting consultation on this narrative.'
        with tempfile.TemporaryDirectory() as tmp:
            (Path(tmp) / (self.doc['id'] + '.json')).write_text(json.dumps(self.doc))
            files, errors = self.compiler.compile(tmp)
            self.assertFalse(errors)
            row = json.loads(files['catalog.json'])['jaunts'][0]
            self.assertEqual(row['availability'], 'unavailable')
            self.assertIn('consultation', row['reason'])

    def test_person_business_location_and_date(self):
        c = copy.deepcopy(self.compiler)
        c.refs['person']['fixture-person'] = {'lives_at':'sauganash_hotel'}
        c.refs['business']['fixture-business'] = {'present_at_scene_date':True,'where':{'kind':'premises','structure_id':'hogan_store','from':'1834-01-01'}}
        for kind in ('person','business'):
            self.doc['stops'][0]['destination'] = {'kind':kind,'id':f'fixture-{kind}'}
            c.validate(self.doc)
        c.refs['business']['fixture-business']['where']['from'] = '1835-08-01'
        with self.assertRaisesRegex(ValueError, 'excluded date'):c.validate(self.doc)
        self.doc['stops'][0]['destination'] = {'kind':'person','id':'fixture-person'}
        c.refs['person']['fixture-person']['lives_at'] = None
        with self.assertRaisesRegex(ValueError, 'unlocated'):c.validate(self.doc)

    def test_anchor_intersection_topic_and_review_inheritance(self):
        c = copy.deepcopy(self.compiler)
        for kind in ('anchor', 'intersection'):
            self.doc['stops'][0]['destination'] = {'kind':kind,'id':next(iter(c.refs[kind]))}
            self.doc['stops'][0]['links'] = [{'kind':'topic','id':'sources','label':'Sources'}]
            c.validate(self.doc)
        c.refs['person']['held-person'] = {'lives_at':'sauganash_hotel'}
        c.refs['structure']['sauganash_hotel']['review_required'] = True
        self.doc['stops'][0]['destination'] = {'kind':'person','id':'held-person'}
        self.assertIn('sauganash_hotel requires review', c.validate(self.doc))

    def test_confidence_audit_reads_jaunt_reasoning(self):
        pilot = json.loads((ROOT / 'data/jaunts/new-in-chicago.json').read_text())
        path = ROOT / 'data/sidecars/1835/jaunts/new-in-chicago.json'
        with patch.object(audit_confidence, 'load_sidecars', return_value=[(path,pilot)]):
            self.assertFalse(audit_confidence.audit()[0])
            pilot['evidence'][-2].pop('reasoning')
            self.assertTrue(any('no reasoning' in e for e in audit_confidence.audit()[0]))

    def test_every_sourced_claim_registered(self):
        pilot = json.loads((ROOT / 'data/jaunts/new-in-chicago.json').read_text())
        c = SourceCompiler(ROOT)
        c.record('jaunt claims','jaunt',pilot['id'],pilot['evidence'],'scene','evidence')
        edges = [e for rows in c.edges.values() for e in rows.values()]
        expected = {f'evidence[{e["id"]}]' for e in pilot['evidence'] if e['sources']}
        self.assertEqual({e['claim'] for e in edges}, expected)
        self.assertTrue(all(e['entity_type']=='jaunt' and e['entity_id']==pilot['id'] for e in edges))

    def test_stage_figures_are_assets_recipes_build(self):
        # T-3606: an unnamed staged figure wears a figure by its asset id: a recipe's own name
        # (1812's, 1904's children) or the asset a 1904 adult recipe builds; anything else is no figure.
        figures = self.compiler.figures()
        for a in ('potawatomi_man_1812', 'child_boy_1904', 'glessner_frances_m_1904', 'anonymous_working_driver_1904', 'reynolds_mary_1904_maid'):
            self.assertIn(a, figures)
        self.assertNotIn('no_such_dress_1904', figures)

if __name__ == '__main__': unittest.main()
