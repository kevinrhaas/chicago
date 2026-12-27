"""Editor-side structural checks. These do not substitute for a packaged play test."""
import json
import os
import sys
from pathlib import Path
import unreal

ROOT = Path(os.environ['CHICAGO_SOURCE']).resolve()
sys.path[:0] = [str(ROOT/'renderers/unreal/Scripts')]
import ground_contact

out = Path(os.environ['CHICAGO_PROJECT']) / 'Scripts'
report = json.loads((out/'import_report.json').read_text())
levels = unreal.get_editor_subsystem(unreal.LevelEditorSubsystem)
assert levels.load_level(report['level']), 'Map did not load'
actors = unreal.get_editor_subsystem(unreal.EditorActorSubsystem).get_all_level_actors()
owned = [actor for actor in actors if unreal.Name('Chicago4D') in actor.tags]
expected = sum(row['mesh_count'] for row in report['imported'])
assert len(owned) == expected, (len(owned), expected)
placements = {row['id']: row for row in report['imported']}
rotation_checks = []
for actor in owned:
    rotation = actor.get_actor_rotation()
    expected_yaw = placements[actor.get_actor_label()]['yaw_deg']
    assert abs(rotation.pitch) < 0.001 and abs(rotation.roll) < 0.001, (actor.get_actor_label(), rotation)
    assert abs((rotation.yaw - expected_yaw + 180) % 360 - 180) < 0.001, (actor.get_actor_label(), rotation, expected_yaw)
    if actor.get_actor_label() == 'fort_dearborn_garrison_garden':
        center, extent = actor.get_actor_bounds(False)
        assert extent.z * 2 < 150, ('Garden fence tilted above its 1.2m height', extent)
        rotation_checks.append({'id': actor.get_actor_label(), 'yaw_deg': rotation.yaw, 'world_height_cm': extent.z * 2})
    component = actor.static_mesh_component
    if actor.get_actor_label() == 'water':
        assert str(component.get_collision_profile_name()) == 'NoCollision'
    else:
        body = component.static_mesh.get_editor_property('body_setup')
        assert body.get_editor_property('collision_trace_flag') == unreal.CollisionTraceFlag.CTF_USE_COMPLEX_AS_SIMPLE
        assert str(component.get_collision_profile_name()) == 'BlockAll'
world = unreal.EditorLevelLibrary.get_editor_world()

# T-1473: where each structure really stands on the terrain that was really imported. The base
# is the actor's own height, the ground a trace against the imported ground mesh (the triangles
# a walker stands on), and the walls and doors come from the record, not from the placement rule.
by_id = {}
for actor in owned:
    by_id.setdefault(actor.get_actor_label(), []).append(actor)
not_ground = [actor for actor in owned if actor.get_actor_label() != 'ground']
CHANNEL = unreal.TraceTypeQuery.TRACE_TYPE_QUERY1


def traced(e, n):
    hit = unreal.SystemLibrary.line_trace_single(
        world, unreal.Vector(e*100, -n*100, 5000), unreal.Vector(e*100, -n*100, -3000),
        CHANNEL, True, not_ground, unreal.DrawDebugTrace.NONE, True)
    assert hit is not None, ('No terrain under', e, n)
    return hit.to_tuple()[4].z / 100


def triangles(prims):
    return sum(len(index) // 3 for _, index in prims)


def kept(group):
    return sum(actor.static_mesh_component.static_mesh.get_num_triangles(0) for actor in group)


# The mesh that is drawn and walked on is the mesh that was authored, not a coarse stand-in: the
# builder may drop a few degenerate triangles, and nothing else.
terrain = json.loads((ROOT/'data/scenes/1835.json').read_text())['terrain_epoch']
glb = json.loads((ROOT/'data/terrain/epochs'/terrain/'heightfield.json').read_text())['glb']
want_ground = triangles(ground_contact.read_mesh(ROOT/'assets'/glb['ground'])[0])
assert kept(by_id['ground']) > 0.99 * want_ground, ('Ground mesh was coarsened', kept(by_id['ground']), want_ground)

doors = ground_contact.load_doors(ROOT)
contacts, mesh_faults, decks = {}, [], {}
for sid, group in by_id.items():
    if sid in ('ground', 'water'):
        continue
    side = json.loads((ROOT/'data/sidecars/1835'/f'{sid}.json').read_text())
    prims, (lo, hi) = ground_contact.read_mesh(ROOT/'assets'/side['asset'])
    # The import must keep the GLB's origin, units and axes: (x, y, z) m is (x, z, y) cm.
    boxes = [actor.static_mesh_component.static_mesh.get_bounding_box() for actor in group]
    got = [f(getattr(getattr(b, end), axis) for b in boxes)
           for f, end in ((min, 'min'), (max, 'max')) for axis in 'xyz']
    want = [v*100 for v in (lo[0], lo[2], lo[1], hi[0], hi[2], hi[1])]
    if max(abs(a - b) for a, b in zip(got, want)) > 1.0:
        mesh_faults.append((sid, got, want))
    if kept(group) < 0.9 * triangles(prims):
        mesh_faults.append((sid, 'coarsened', kept(group), triangles(prims)))
    # A default import pipeline without materials still brings the shapes in, and passed here once.
    if ground_contact.has_materials(ROOT/'assets'/side['asset']):
        slots = [slot.get_editor_property('material_interface') for actor in group
                 for slot in actor.static_mesh_component.static_mesh.get_editor_property('static_materials')]
        if not slots or any(m is None or not m.get_path_name().startswith('/Game/Chicago4D/') for m in slots):
            mesh_faults.append((sid, 'has lost its materials'))
    base = group[0].get_actor_location().z / 100
    if ground_contact.STANDS_ON[side['archetype']] == 'water':
        assert abs(base) < 0.001, (sid, 'left the water plane', base)
        at = side['placement']
        # A deck holds a walker from above, at the height it is drawn.
        spots = [(lo[0]+(hi[0]-lo[0])*i/6, lo[2]+(hi[2]-lo[2])*j/6) for i in range(1, 6) for j in range(1, 6)]
        others = [actor for actor in owned if actor not in group]
        held = 0
        for (x, z), top in zip(spots, ground_contact.tops(prims, spots)):
            if top is None:
                continue
            e, n = ground_contact.to_enu(at['local_e'], at['local_n'], at.get('rotation_deg') or 0.0, x, z)
            hit = unreal.SystemLibrary.line_trace_single(
                world, unreal.Vector(e*100, -n*100, 5000), unreal.Vector(e*100, -n*100, -3000),
                CHANNEL, True, others, unreal.DrawDebugTrace.NONE, True)
            assert hit is not None and abs(hit.to_tuple()[4].z/100 - top) < 0.01, ('Deck does not hold', sid, x, z, top)
            # The engine's walker stands only on a face that points up; over any other it slides.
            assert hit.to_tuple()[7].z > 0.5, ('Deck faces down', sid, x, z)
            held += 1
        assert held, ('No deck found', sid)
        decks[sid] = held
        continue
    contacts[sid] = ground_contact.contact(
        base, ground_contact.wall_points(side, ground_contact.feet_of(prims)), doors.get(sid, []), traced)
(out/'ground_contact.json').write_text(json.dumps(contacts, indent=1)+'\n')
assert not mesh_faults, ('Imported meshes differ from their GLBs', len(mesh_faults), mesh_faults[:5])
contact_faults = ground_contact.failures(contacts, drawn=True)
for fault in contact_faults:
    unreal.log_error('CHICAGO_CONTACT ' + fault)
assert not contact_faults, (len(contact_faults), contact_faults[:5])
mode = world.get_world_settings().get_editor_property('default_game_mode')
assert mode == unreal.load_class(None, '/Script/Chicago4D.ChicagoGameMode')
pawn = unreal.get_default_object(mode).get_editor_property('default_pawn_class')
assert pawn == unreal.load_class(None, '/Script/Chicago4D.ChicagoWalker')
starts = [a for a in actors if isinstance(a, unreal.PlayerStart)]
assert len(starts) == 1
assert abs(starts[0].get_actor_rotation().pitch) < 0.001
assert abs(starts[0].get_actor_rotation().roll) < 0.001
assert len(rotation_checks) == 1
assert not report['errors']
(out/'verification.json').write_text(json.dumps({
    'imported_mesh_actors': len(owned), 'solid_and_water_collision_profiles': 'pass',
    'native_body_free_pawn': 'pass', 'player_start_count': len(starts),
    'upright_structure_rotations': 'pass',
    'ground_triangles': kept(by_id['ground']), 'deck_points_that_hold': decks,
    'ground_contact': {'structures': len(contacts), 'known_faults_shared_with_web': len(ground_contact.KNOWN),
                       'worst_uphill_bedding_m': max(row['buried'] for row in contacts.values())}, 'garden_fence': rotation_checks,
    'source_commit': report['source_commit'], 'play_test': 'Required separately'
}, indent=2)+'\n')
unreal.log('CHICAGO_VERIFY_PASS')
