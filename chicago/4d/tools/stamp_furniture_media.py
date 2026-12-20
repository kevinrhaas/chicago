#!/usr/bin/env python3
"""Stamp the period-furniture collection's media-host names into interiors/furniture/models.json.

The collection's GLBs (interiors/furniture/generated, about 65 MB) are fetched by the published page
from the media host the audio already uses (tools/audio-hosting.json, an R2 bucket), not from the
site, so they stay out of the site's size budget (docs/SITE-BUDGET.md). Each piece's object is named
by its content, media/<sha256>.glb, so a hosted file never changes under a page that cached it.

  python3 tools/stamp_furniture_media.py          write glb.media + glb.bytes and the kit's hosting
  python3 tools/stamp_furniture_media.py --check  exit 1 if any is missing or stale
  python3 tools/stamp_furniture_media.py --list   print "<file> <media>" for every piece (the upload list)

.github/workflows/chicago-4d-furniture-host.yml uploads the listed objects and checks them from the
public address; tools/test_interiors_models.mjs holds models.json to its files.
"""
import hashlib, json, os, sys

HERE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
MODELS = os.path.join(HERE, 'interiors/furniture/models.json')
GENERATED = os.path.join(HERE, 'interiors/furniture/generated')
HOSTING = os.path.join(HERE, 'tools/audio-hosting.json')


def stamp(kit):
    base = json.load(open(HOSTING))['public_base']
    want_hosting = {'public_base': base,
                    'note': 'The generated pieces (glb) are fetched from here as glb.media (content-addressed); '
                            'tools/stamp_furniture_media.py, chicago-4d-furniture-host.yml.'}
    stale = []
    if kit.get('hosting') != want_hosting:
        stale.append('hosting')
        kit['hosting'] = want_hosting
    for mid, m in kit['models'].items():
        g = m.get('glb')
        if not g:
            continue
        data = open(os.path.join(GENERATED, g['file']), 'rb').read()
        media, size = f"media/{hashlib.sha256(data).hexdigest()}.glb", len(data)
        if g.get('media') != media or g.get('bytes') != size:
            stale.append(mid)
            g['media'], g['bytes'] = media, size
    return stale


def main():
    kit = json.load(open(MODELS))
    if '--list' in sys.argv:
        stamp(kit)
        seen = set()
        for m in kit['models'].values():
            g = m.get('glb')
            if g and g['media'] not in seen:
                seen.add(g['media'])
                print(g['file'], g['media'])
        return 0
    stale = stamp(kit)
    if '--check' in sys.argv:
        if stale:
            print(f"{len(stale)} stale media names in models.json ({', '.join(stale[:5])}...): "
                  'run python3 tools/stamp_furniture_media.py', file=sys.stderr)
            return 1
        print('models.json media names match the generated pieces')
        return 0
    open(MODELS, 'w').write(json.dumps(kit, indent=1, ensure_ascii=False) + '\n')
    print(f'stamped {len(stale)}')
    return 0


if __name__ == '__main__':
    sys.exit(main())
