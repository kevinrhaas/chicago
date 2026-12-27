#!/usr/bin/env python3
"""The files a native build reads, and no others: the 1835 scene, its models and this project.

  pack_source.py --list          asset paths (from the repository root), for a sparse checkout
  pack_source.py --out FILE.tgz  pack them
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
    args = parser.parse_args()
    models, epoch = assets()
    if args.list:
        print('\n'.join(f'/chicago/4d/assets/{m}' for m in models))
        return
    if not args.out:
        parser.error('--list or --out')
    paths = ['data/scenes/1835.json', f'data/terrain/epochs/{epoch}', 'data/sidecars/1835', 'renderers/unreal']
    with tarfile.open(args.out, 'w:gz', compresslevel=1) as tar:
        for path in paths + [f'assets/{m}' for m in models]:
            tar.add(ROOT/path, arcname=f'4d/{path}')
    print(f'{len(models)} models, {args.out.stat().st_size/1e6:.0f} MB')


if __name__ == '__main__':
    main()
