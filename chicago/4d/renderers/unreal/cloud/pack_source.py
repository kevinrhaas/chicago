#!/usr/bin/env python3
"""The files a native build reads, and no others: the 1835 scene, its models and this project.

  pack_source.py --list                       paths from the repository root, for a sparse checkout
  pack_source.py --out FILE.tgz --places DIR  pack them, with what places/build_places.mjs wrote
"""
import argparse
import json
from pathlib import Path
import tarfile

ROOT = Path(__file__).resolve().parents[3]


def assets(root=ROOT):
    scene = json.loads((root/'data/scenes/1835.json').read_text())
    field = json.loads((root/'data/terrain/epochs'/scene['terrain_epoch']/'heightfield.json').read_text())
    found = set(field['glb'].values())
    for row in json.loads((root/'data/sidecars/1835/index.json').read_text())['structures']:
        name = row if isinstance(row, str) else row['id']
        asset = json.loads((root/'data/sidecars/1835'/f'{name}.json').read_text()).get('asset')
        if asset:
            found.add(asset)
    return sorted(found), scene['terrain_epoch']


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument('--list', action='store_true')
    parser.add_argument('--out', type=Path)
    parser.add_argument('--places', type=Path)
    args = parser.parse_args()
    models, epoch = assets()
    if args.list:
        # The place cards are written from the whole record by the web's own modules.
        print('\n'.join([f'/chicago/4d/{d}/' for d in ('data', 'tools', 'renderers/web/js')]
                        + [f'/chicago/4d/assets/{m}' for m in models]))
        return
    if not args.out or not args.places or not (args.places/'places_1835.json').exists():
        parser.error('--list, or --out with --places holding places_1835.json')
    paths = ['data/scenes/1835.json', f'data/terrain/epochs/{epoch}', 'data/sidecars/1835', 'renderers/unreal',
             'tools/heightfield.py']
    with tarfile.open(args.out, 'w:gz', compresslevel=1) as tar:
        for path in paths + [f'assets/{m}' for m in models]:
            tar.add(ROOT/path, arcname=f'4d/{path}')
        tar.add(args.places, arcname='4d/places')
    print(f'{len(models)} models, {args.out.stat().st_size/1e6:.0f} MB')


if __name__ == '__main__':
    main()
