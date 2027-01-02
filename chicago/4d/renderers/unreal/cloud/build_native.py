#!/usr/bin/env python3
"""Build and package the native Chicago app for Linux or Windows, on that system.

The same steps as ../build_mac.py: compile the editor module, import the committed glTF,
verify the scene, cook and package, then run the packaged walk test and write a receipt.
"""
import argparse
import hashlib
import json
import os
from pathlib import Path
import shutil
import subprocess
import time

PLATFORMS = {
    'Linux': {
        'editors': ('Engine/Binaries/Linux/UnrealEditor-Cmd', 'Engine/Binaries/Linux/UnrealEditor'),
        'build': 'Engine/Build/BatchFiles/Linux/Build.sh',
        'uat': 'Engine/Build/BatchFiles/RunUAT.sh',
        'staged': 'Linux',
        'launcher': 'Chicago4D.sh',
        'binary': 'Chicago4D/Binaries/Linux/Chicago4D',
    },
    'Win64': {
        'editors': ('Engine/Binaries/Win64/UnrealEditor-Cmd.exe',),
        'build': 'Engine/Build/BatchFiles/Build.bat',
        'uat': 'Engine/Build/BatchFiles/RunUAT.bat',
        'staged': 'Windows',
        'launcher': 'Chicago4D.exe',
        'binary': 'Chicago4D/Binaries/Win64/Chicago4D.exe',
    },
}
# The shader formats the packaged app draws with; the committed config names the Mac's alone.
TARGET_CONFIG = {
    'Linux': '\n[/Script/LinuxTargetPlatform.LinuxTargetSettings]\n-TargetedRHIs=SF_VULKAN_SM5\n+TargetedRHIs=SF_VULKAN_SM6\n',
    'Win64': '\n[/Script/WindowsTargetPlatform.WindowsTargetSettings]\nDefaultGraphicsRHI=DefaultGraphicsRHI_DX12\n'
             '-D3D12TargetedShaderFormats=PCD3D_SM5\n+D3D12TargetedShaderFormats=PCD3D_SM6\n',
}
WALK_PASS = 'CHICAGO_WALK_TEST_RESULT PASS'


def streaming_plugin(engine):
    """The engine's Pixel Streaming plugin: the current one when it is there, else the older one."""
    for name in ('PixelStreaming2', 'PixelStreaming'):
        if next((engine/'Engine/Plugins').rglob(f'{name}.uplugin'), None):
            return name
    return None


def with_plugin(uproject, name):
    """The project file's data with exactly this streaming plugin on."""
    plugins = [p for p in uproject.get('Plugins', []) if not p['Name'].startswith('PixelStreaming')]
    return {**uproject, 'Plugins': plugins + [{'Name': name, 'Enabled': True}]}


def world_problems(world, ledger):
    """Why this copy of an imported year is not the one the importer wrote (web_slice/build_year_app.py asks the same)."""
    files = {**ledger['level_files'], **{f: h for u in ledger['units'].values() for f, h in u['files'].items()}}
    wrong = [f for f, h in files.items()
             if not (world/f).is_file() or hashlib.sha256((world/f).read_bytes()).hexdigest() != h]
    if wrong:
        return f'{len(wrong)} of {len(files)} files are not what the importer wrote, first {wrong[0]}'
    return '' if any(u.startswith('tiles/') and Path(u).name == 'outer' for u in ledger['units']) else 'it was imported in part only'


def import_scene(run, editor, uproject, project, headless):
    """The plain 1835 scene from the record's own models, and what the checks of it said."""
    run('import', [editor, uproject, '-run=pythonscript', f'-script={project}/Scripts/import_scene.py', *headless])
    report = json.loads((project/'Scripts/import_report.json').read_text())
    if report['errors'] or not report.get('level'):
        raise SystemExit('Import did not complete; no app will be packaged.')
    run('verify', [editor, uproject, '-run=pythonscript', f'-script={project}/Scripts/verify_scene.py', *headless])
    verification = project/'Scripts/verification.json'
    if not verification.exists():
        raise SystemExit('Scene verification did not finish.')
    return {'scene_verification': json.loads(verification.read_text()), 'imported': len(report['imported']), 'skipped': len(report['skipped'])}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--platform', choices=PLATFORMS, required=True)
    parser.add_argument('--engine', type=Path, required=True)
    parser.add_argument('--engine-version', default='5.8.2')
    parser.add_argument('--commit', required=True, help='source revision the files came from')
    parser.add_argument('--project-dir', type=Path, required=True, help='NEW generated project directory')
    parser.add_argument('--archive-dir', type=Path, required=True, help='NEW packaged output directory')
    parser.add_argument('--streaming', action='store_true', help='package with Pixel Streaming')
    parser.add_argument('--world', type=Path, help='a whole imported year: its Content folders; packages that year as it is')
    parser.add_argument('--year', default='1835')
    args = parser.parse_args()
    target = PLATFORMS[args.platform]
    template = Path(__file__).resolve().parent.parent
    source = template.parent.parent
    engine, project, archive = args.engine.resolve(), args.project_dir.resolve(), args.archive_dir.resolve()
    if project.exists() or archive.exists():
        parser.error('Use new project and archive directories; existing work is never overwritten.')
    # An engine from source has no editor until the first step compiles one.
    from_source = not (engine/'Engine/Build/InstalledBuild.txt').exists()
    editor = next((engine/e for e in target['editors'] if (engine/e).exists()), None)
    if editor is None and from_source:
        editor = engine/target['editors'][0]
    build, uat = engine/target['build'], engine/target['uat']
    if editor is None:
        parser.error(f"No Unreal Editor for {args.platform} in {engine}")
    for required in (build, uat, source/'data/scenes/1835.json', source/f'places/places_{args.year}.json'):
        if not required.exists():
            parser.error(f'Missing prerequisite: {required}')
    version = json.loads((engine/'Engine/Build/Build.version').read_text())
    found = '{MajorVersion}.{MinorVersion}.{PatchVersion}'.format(**version)
    if found != args.engine_version:
        parser.error(f'The engine is {found}, not {args.engine_version}.')
    plugin = streaming_plugin(engine) if args.streaming else None
    if args.streaming and not plugin:
        parser.error('This engine has no Pixel Streaming plugin.')

    project.mkdir(parents=True)
    for name in ('Source', 'Config', 'Scripts'):
        shutil.copytree(source/'world/Config' if args.world and name == 'Config' else template/name, project/name)
    if args.world:
        ledger = json.loads((source/'world/ledger.json').read_text())
        said = world_problems(args.world, ledger)
        if said:
            raise SystemExit(f'The copied {args.year}: {said}')
        shutil.move(args.world/'Content', project/'Content')
    # The map and place cards read this year file; Chicago4D.Build.cs stages it.
    shutil.copytree(source/'places', project/'Content/ChicagoData', dirs_exist_ok=True)
    uproject = project/'Chicago4D.uproject'
    data = json.loads((template/'Chicago4D.uproject').read_text())
    uproject.write_text(json.dumps(with_plugin(data, plugin) if plugin else data, indent=2)+'\n')
    game_config = project/'Config/DefaultGame.ini'
    game_config.write_text(game_config.read_text().replace('0.1.0-dev.253f02657', f'0.1.0-dev.{args.commit[:9]}'))
    with (project/'Config/DefaultEngine.ini').open('a') as config:
        config.write(TARGET_CONFIG[args.platform])
    environment = dict(os.environ, CHICAGO_SOURCE=str(source), CHICAGO_PROJECT=str(project), CHICAGO_COMMIT=args.commit)
    minutes = {}

    def run(label, command, check=True, timeout=None):
        log = project/'Scripts'/f'{label}.log'
        print(f'STEP {label}', flush=True)
        began = time.time()
        with log.open('w') as output:
            try:
                code = subprocess.run([str(x) for x in command], env=environment, stdout=output,
                                      stderr=subprocess.STDOUT, timeout=timeout).returncode
            except subprocess.TimeoutExpired:
                code = f'none: stopped after {timeout} s'
        minutes[label] = round((time.time()-began)/60, 1)
        if check and code:
            print('\n'.join(log.read_text(errors='replace').splitlines()[-60:]), flush=True)
            raise SystemExit(f'{label} failed with code {code}')
        return log.read_text(errors='replace')

    # A crashed unattended editor otherwise sends its logs to Epic.
    no_crash_reports = '-ini:EditorSettings:[/Script/UnrealEd.CrashReportsPrivacySettings]:bSendUnattendedBugReports=False'
    headless = ['-unattended', '-nullrhi', '-nosplash', '-stdout', no_crash_reports]
    if from_source:
        for tool in ('ShaderCompileWorker', 'UnrealPak'):
            run(tool, [build, tool, args.platform, 'Development', '-waitmutex'])
    run('editor-build', [build, 'Chicago4DEditor', args.platform, 'Development', f'-project={uproject}', '-waitmutex'])
    imported = {}
    if not args.world:
        imported = import_scene(run, editor, uproject, project, headless)
    run('package', [uat, 'BuildCookRun', f'-project={uproject}', '-noP4', f'-platform={args.platform}',
                    '-clientconfig=Development', '-build', '-cook', '-stage', '-pak', '-package', '-archive',
                    f'-archivedirectory={archive}', '-unattended', '-utf8output',
                    f'-AdditionalCookerOptions={no_crash_reports}'])
    app = archive/target['staged']
    launcher, binary = app/target['launcher'], app/target['binary']
    for made in (launcher, binary):
        if not made.exists():
            raise SystemExit(f'The package has no {made}')
    # No graphics card on a build machine: this proves the packaged app loads the town and walks,
    # not that it draws.
    # A Windows app need not write to the console that started it, so its own log file is read too.
    own_log = project/'Scripts/walk-app.log'
    starter = binary if args.platform == 'Win64' else launcher
    route = [f"-ChicagoWalkRoute={source/'world/route.txt'}"] if args.world else []
    walked = run('walk', [starter, '-ChicagoWalkTest', *route, f'-abslog={own_log}', '-nullrhi', '-unattended', '-nosound', '-stdout',
                          '-FullStdOutLogOutput'], check=False, timeout=2400)
    if own_log.exists():
        walked += own_log.read_text(errors='replace')
    said = {name: next((line.split('Display: ')[-1].strip() for line in reversed(walked.splitlines()) if mark in line), None)
            for name, mark in (('map', 'CHICAGO_PLACES level='), ('walk', 'CHICAGO_WALK_ROUTE_SUMMARY '))}
    passed = WALK_PASS in walked and (not args.world or f' scene={args.year} ' in f"{said['map']} ")
    if args.world:
        imported = {'level': ledger['level'], 'export_payload_digest': ledger['payload_digest'],
                    'exported_from_commit': ledger['source_commit'], 'walk_said': said}
    receipt = {
        'source_commit': args.commit, 'platform': args.platform, 'engine': found, 'configuration': 'Development',
        'pixel_streaming': plugin, 'binary_sha256': hashlib.sha256(binary.read_bytes()).hexdigest(),
        'year': args.year, 'walk_test': 'PASS' if passed else 'FAIL',
        'walk_test_mode': 'no graphics card (-nullrhi); drawing is not checked',
        'minutes': minutes, **imported,
    }
    (archive/'build-receipt.json').write_text(json.dumps(receipt, indent=2)+'\n')
    print(json.dumps(receipt, indent=2), flush=True)
    if receipt['walk_test'] != 'PASS':
        raise SystemExit('The packaged app did not pass its walk test.')


if __name__ == '__main__':
    main()
