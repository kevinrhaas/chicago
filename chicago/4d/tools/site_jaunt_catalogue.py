#!/usr/bin/env python3
"""site_jaunt_catalogue.py [--check] — write the public site's jaunt catalogue from data/jaunts (T-4104).

The cards in site/jaunts/index.html (between `<div class="cards" id="jcat">` and its `</div>`) are
written from each jaunt's own file: one card per jaunt, never one per telling (every jaunt is
retold for each reading age in Settings, so the page says that once), with its stop count. Jaunts held for review are left
out, and so are jaunts in a year the site does not open yet (the 1893 and 1933 fairs): the owner
asked for those to be a quiet "coming next" line, 2026-12-07, so they join the catalogue only when
their year is added to YEARS. --check exits 1 when the page's catalogue is not what the data says, without writing.

The jaunt group the app calls "Places" is shown as "Walks" here: the public site does not use the
word for anything, so it is never confused with the Places interiors (the owner, 2026-12-07)."""
import glob, html, json, os, re, sys

HERE = os.path.dirname(os.path.abspath(__file__))
DATA = os.path.join(HERE, '..', 'data', 'jaunts')
PAGE = os.path.join(HERE, '..', '..', '..', 'site', 'jaunts', 'index.html')
AGE = {'K-2': 8, '3-5': 8, '6-8': 11, '9-10': 14, '11-12': 16}
GROUP = {'Places': 'Walks', 'Build log': 'Walks'}
YEARS = ['1812', '1835', '1871', '1904']

def jaunts():
    out = []
    for f in sorted(glob.glob(os.path.join(DATA, '*.json'))):
        b = os.path.basename(f)[:-5]
        if '-grades-' in b or b.endswith('-adults') or b in ('schema', 'daybook'):
            continue
        d = json.load(open(f))
        if d.get('review_required') or str(d.get('scene')) not in YEARS:
            continue
        ages = {AGE.get(d.get('grade_band'), 11)}
        for g, a in AGE.items():
            if os.path.exists(os.path.join(DATA, f'{b}-grades-{g}.json')):
                ages.add(a)
        adult = os.path.exists(os.path.join(DATA, f'{b}-adults.json'))
        premise = re.sub(r'\s*(?:In )?[A-Z][a-z-]+ stops\.\s*$', '', d['premise'].strip())
        out.append(dict(id=b, year=str(d['scene']), group=GROUP.get(d['menu_group'], d['menu_group']),
                        title=d['title'], premise=premise, stops=len(d['stops']), min_age=min(ages),
                        adult=adult, featured=bool(d.get('featured')), rank=d.get('menu_rank', 99)))
    out.sort(key=lambda j: (not j['featured'], j['group'] != 'Stories', j['rank'],
                            YEARS.index(j['year']) if j['year'] in YEARS else 9, j['title']))
    return out

def card(j):
    e = lambda s: html.escape(s, quote=True)
    tags = f"y{j['year']} {j['group'].lower().replace(' ', '-')}"
    return (f'<article class="card" data-tags="{tags}"><span class="mono"><span>{j["year"]} · {e(j["group"])}</span>'
            f'<b>{j["stops"]} STOPS</b></span><h4>{e(j["title"])}</h4><p>{e(j["premise"])}</p></article>')

def main():
    page = open(PAGE, encoding='utf-8').read()
    m = re.search(r'(<div class="cards" id="jcat">)(.*?)(</div>\n  </div>\n</section>)', page, re.S)
    if not m:
        sys.exit('site_jaunt_catalogue: the #jcat block was not found')
    body = '\n'.join(card(j) for j in jaunts()) + '\n'
    new = page[:m.start(2)] + body + page[m.end(2):]
    if '--check' in sys.argv:
        if new != page:
            print('site_jaunt_catalogue: site/jaunts/index.html is behind data/jaunts; run tools/site_jaunt_catalogue.py')
            sys.exit(1)
        print(f'site_jaunt_catalogue: {len(jaunts())} jaunts, page up to date')
        return
    open(PAGE, 'w', encoding='utf-8').write(new)
    print(f'site_jaunt_catalogue: wrote {len(jaunts())} jaunts')

if __name__ == '__main__':
    main()
