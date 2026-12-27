"""Local Unreal preview adapter: consumes existing glTF and scene sidecars read-only."""
import unreal, json, os, sys
from pathlib import Path
ROOT=Path(os.environ['CHICAGO_SOURCE']).resolve()
OUT=Path(os.environ['CHICAGO_PROJECT']).resolve()/'Scripts'
sys.path[:0]=[str(ROOT/'tools'),str(ROOT/'renderers/unreal/Scripts')]
from heightfield import Heightfield
import ground_contact
OUT.mkdir(parents=True, exist_ok=True)
TURNED=OUT.parent/'Turned';TURNED.mkdir(exist_ok=True)
report={'source_commit':os.environ['CHICAGO_COMMIT'],'imported':[], 'skipped':[], 'errors':[], 'limitations':['Preview imports generated glTF terrain and structures. Web-renderer procedural streets, flora, props, and research UI are not ported.','Custom per-vertex confidence visualization is not implemented; source sidecars remain the provenance record.']}
def read(p): return json.loads(p.read_text())
scene=read(ROOT/'data/scenes/1835.json')
epoch=ROOT/'data/terrain/epochs'/scene['terrain_epoch']
meta=read(epoch/'heightfield.json')
field=Heightfield.load(epoch)
def height(e,n):
    if not field.covers(e,n): raise ValueError('Placement outside heightfield')
    return field.height(e,n)
# Build each mesh as it comes in: queued builds made each building wait behind the last ones,
# up to 50 s apiece on this Mac, against under a second.
for name in ('AsyncAssetCompilation','AsyncStaticMeshCompilation'):
    unreal.SystemLibrary.execute_console_command(None,f'Editor.{name} 0')
levels=unreal.get_editor_subsystem(unreal.LevelEditorSubsystem)
actors=unreal.get_editor_subsystem(unreal.EditorActorSubsystem)
meshes=unreal.get_editor_subsystem(unreal.StaticMeshEditorSubsystem)
if not levels.new_level('/Game/Chicago4D/Maps/Chicago1835_Preview'): raise RuntimeError('Cannot create level')
world=unreal.EditorLevelLibrary.get_editor_world()
world.get_world_settings().set_editor_property('default_game_mode',unreal.load_class(None,'/Script/Chicago4D.ChicagoGameMode'))
def place(asset,id,loc,rotation=0,collision=True):
    dest='/Game/Chicago4D/Imported/'+id
    existing=unreal.EditorAssetLibrary.list_assets(dest,recursive=True,include_folder=False)
    objects=[unreal.load_asset(p) for p in existing] if existing else []
    if not objects:
        # Floors that face down are turned up in a copy, or a walker slides over a bridge and never
        # lands on it (ground_contact.floors_up). The committed master is not touched.
        data,turned=ground_contact.floors_up(ROOT/'assets'/asset);source=TURNED/Path(asset).name
        source.write_bytes(data);report['floors_turned_up']=report.get('floors_turned_up',0)+turned
        t=unreal.AssetImportTask();t.filename=str(source);t.destination_path=dest;t.automated=True;t.save=True
        unreal.AssetToolsHelpers.get_asset_tools().import_asset_tasks([t]);objects=list(t.get_objects())
    imported=[o for o in objects if isinstance(o,unreal.StaticMesh)]
    if not imported: raise RuntimeError('No static mesh imported: '+asset)
    for mesh in imported:
        # T-1473: Interchange turns Nanite on, and collision (and any draw without Nanite) then uses
        # its fallback mesh. The ground's kept 251 of 1,303,760 triangles, so the town, stood on the
        # true surface, sank into a coarse one. Ordinary meshes keep every triangle.
        nanite=mesh.get_editor_property('nanite_settings')
        if nanite.get_editor_property('enabled'):
            nanite.set_editor_property('enabled',False);mesh.set_editor_property('nanite_settings',nanite)
        if collision:
            body=mesh.get_editor_property('body_setup')
            body.set_editor_property('collision_trace_flag',unreal.CollisionTraceFlag.CTF_USE_COMPLEX_AS_SIMPLE)
            # The masters' materials draw both sides of a face; collision holds both too.
            body.set_editor_property('double_sided_geometry',True)
        unreal.EditorAssetLibrary.save_loaded_asset(mesh,only_if_is_dirty=False)
        # Python Rotator positional order differs from C++; name each axis.
        actor=actors.spawn_actor_from_class(unreal.StaticMeshActor,unreal.Vector(*loc),unreal.Rotator(pitch=0, yaw=rotation, roll=0))
        actor.set_actor_label(id)
        comp=actor.static_mesh_component;comp.set_static_mesh(mesh)
        comp.set_collision_profile_name('BlockAll' if collision else 'NoCollision')
        actor.set_editor_property('tags',[unreal.Name('Chicago4D'),unreal.Name(id)])
    report['imported'].append({'id':id,'asset':asset,'mesh_count':len(imported),'location_cm':loc,'yaw_deg':rotation})
for layer,asset in meta['glb'].items(): place(asset,layer,(0,0,0),collision=layer=='ground')
for i,row in enumerate(read(ROOT/'data/sidecars/1835/index.json')['structures']):
    sid=row if isinstance(row,str) else row['id']
    side=read(ROOT/'data/sidecars/1835'/f'{sid}.json')
    if not side.get('asset'):
        report['skipped'].append({'id':sid,'reason':'No glTF asset; '+str(side.get('drawn_by'))});continue
    try:
        # The structure type's own ground rule (ground_contact.py STANDS_ON): the lowest ground
        # under its walls' feet, as the web stands it, or the water plane for a bridge or pier.
        p=side['placement'];e=p['local_e'];n=p['local_n']
        prims,box=ground_contact.read_mesh(ROOT/'assets'/side['asset']);feet=ground_contact.feet_of(prims)
        h=ground_contact.stand(side['archetype'],p,feet,box,height)
        place(side['asset'],sid,(e*100,-n*100,h*100),p.get('rotation_deg',0))
        rule=ground_contact.STANDS_ON[side['archetype']]
        report.setdefault('ground_contact',[]).append({'id':sid,'archetype':side['archetype'],'stands_on':rule,'height_m':h,
            **({} if rule=='water' else {'origin_height_m':height(e,n),'feet':len(feet)})})
        if side.get('review_required'): report.setdefault('review_required',[]).append(sid)
    except Exception as exc:
        report['errors'].append({'id':sid,'error':str(exc)});unreal.log_error(str(exc))
    if i%25==0:
        OUT.joinpath('import_report.json').write_text(json.dumps(report,indent=2));unreal.log('CHICAGO_PROGRESS '+str(i))
s=scene['spawn'];e=s['local_e'];n=s['local_n'];h=height(e,n)
spawn=actors.spawn_actor_from_class(unreal.PlayerStart,unreal.Vector(e*100,-n*100,h*100+110),unreal.Rotator(pitch=0, yaw=s['yaw_deg']-90, roll=0));spawn.set_actor_label('Chicago1835_Start')
sun=actors.spawn_actor_from_class(unreal.DirectionalLight,unreal.Vector(0,0,10000),unreal.Rotator(pitch=-55, yaw=-35, roll=0));sun.set_actor_label('Chicago_Sun')
sun.light_component.set_mobility(unreal.ComponentMobility.MOVABLE);sun.light_component.set_intensity(5)
sun.light_component.set_editor_property('atmosphere_sun_light',True)
sky=actors.spawn_actor_from_class(unreal.SkyAtmosphere,unreal.Vector(0,0,0))
fill=actors.spawn_actor_from_class(unreal.SkyLight,unreal.Vector(0,0,1000));fill.light_component.set_mobility(unreal.ComponentMobility.MOVABLE);fill.light_component.set_editor_property('real_time_capture',True)
if report['errors']: raise RuntimeError('Import incomplete: '+str(report['errors']))
levels.save_current_level()
report['level']='/Game/Chicago4D/Maps/Chicago1835_Preview';report['spawn_cm']=[e*100,-n*100,h*100+110]
OUT.joinpath('import_report.json').write_text(json.dumps(report,indent=2))
unreal.log('CHICAGO_COMPLETE '+str(len(report['imported'])))
