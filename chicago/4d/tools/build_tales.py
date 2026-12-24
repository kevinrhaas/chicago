#!/usr/bin/env python3
"""build_tales.py — the "Tell me a story" library, one file per scene (T-3553).

The owner, 2026-11-16 (thread "Add 'Tell me a story' to every character"): *"For all
characters in all years, add to interactions a tell me a story action, pick a random story
from a personal and if no personal one exisists, pull a story from the story library. The
story library should have hundreds of unique stories so you can interact with lots of people
and not hear the same story twice, it should be relevant to them as a person and their role
and life and maybe even give you some guidance to meet or connect with another person to find
them ... make sure you have enough stories so you can interact say with lots of soldiers and
not hear the same story"*.

Reads the hand-written tales in docs/RESEARCH/tales-3553/<scene>/*.txt and writes
data/tales/<scene>.json, which renderers/web/js/tales.js fetches the first time a visitor
asks someone for a story:

  tales     the library: [{id, roles, sex?, age?, origin?, from?, to?, title, text[], meet?}]
  personal  {person id: [tale]}: a named person's own tales, told first
  tellers   {person id: "role,role/sex[/c][/a<age>][/o<origin>]"}: every figure the town can
            draw (the scene's instances and the residents its days call out of their doors),
            with the roles whose tales suit them, their sex (from the figure they are drawn as,
            else their record), /c for a child, their age and where they come from, where the
            record says
  roles     {role: count of tales}, for the gate
  asks      "Ask a question" (the owner, 2026-11-16: "add ask a question to everyone and give 5
            different options for everyone ... allow one or two follow on questions"):
            [{id, roles, sex?, q, a[], more: [{q, a[]}], meet?}], from docs/RESEARCH/asks-3553
  personal_asks  {person id: [ask]}: what only that person is asked, offered first
  ask_wider {role: {m: [role], f: [role]}}: kindred roles whose questions also suit a person
            whose own roles hold few
  ask_roles {role: count of asks}
  tempers   {code: {name, lines[]}} from docs/RESEARCH/asks-3553/tempers.txt: how a temperament
            comes to an answer ("{He} looks you over before {he} answers.")
  persona   {person id: "temper|topic.topic.topic|who"}: every figure's temperament and what
            they talk about, weighted by their record (the owner, 2026-11-16: "Give everyone a
            unique personality as well their words and perspectives are driven from their
            history"), and a line of who they are from that record; named people's are written
            by hand in asks-3553/<scene>/personas.txt
  Every tale and question carries `k`, its topics (TOPICS below), so a person's temperament and
  history steer which questions they offer and which stories they tell.

A tale is a reconstruction told in the teller's voice, not a source; the liberty is
L-tales-3553 in docs/LIBERTIES.md. Nothing in a tale may postdate its scene's date.

Who may tell what (the owner, 2026-11-26: Louis Ream, a boy of sixteen, "recounts his World's
Fair experience from a female perspective ... Check all ... and grade each story to age and
gender and situation"; and an 1871 woman who shoved lumber). A tale or question is told by a
teller one of whose roles it names, AND who fits all of:
  sex:     m or f. Given, or read from how the teller speaks of themselves ("my husband", "when
           I was a girl": SELF_F / SELF_M), or else from its roles when every role that only one
           sex holds in the town is the same sex (an "irish" lumber shover is a workman).
           `sex: any` keeps a tale whose roles lean one way open to both.
  age:     low-high in years at the scene date, either end open ("40-", "-19").
  origin:  where the teller comes from, as ORIGIN codes (or a group: scandinavian, british,
           american, foreign): a Swedish maid's Thursday is a Swedish maid's.
The build refuses a tale that speaks as one sex and is open to the other, and one that speaks of
a husband or wife while a child may tell it.

  python3 tools/build_tales.py            write data/tales/*.json
  python3 tools/build_tales.py --check    exit 1 if a written file differs from a rebuild
"""
from __future__ import annotations

import hashlib
import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SRC = ROOT / 'docs/RESEARCH/tales-3553'
ASKS = ROOT / 'docs/RESEARCH/asks-3553'
LIFE = ROOT / 'docs/RESEARCH/life-3553'
OUT = ROOT / 'data/tales'
SCENES = ('1812', '1835', '1871', '1904')
FIELDS = {'roles', 'for', 'sex', 'age', 'origin', 'title', 'meet', 'from', 'to', 'voice', 'slot', 'fits', 'with', 'bare'}
# `voice: later` keeps an item text only: tools/narrate_jaunts.mjs talesToVoice leaves it out of the
# recordings until the owner approves voicing it (T-3553, the owner 2026-12-09: nothing new is voiced
# before he approves a budget).

# The figure a person is drawn as says what the visitor sees: a woman's figure tells a
# woman's tale. Asset ids from data/humans/inside_<scene>.json.
FEMALE_ASSET = re.compile(r'woman|girl|flynn_mary|frances|christine|reynolds_mary|ryan_kate|mattie')
CHILD_ASSET = re.compile(r'(^|_)(boy|girl|toddler|child|teen)(_|$)')


def parse(path: Path) -> list[dict]:
    """A file of tales: `## id`, then `key: value` lines, a blank line, then paragraphs."""
    out, cur, body = [], None, []
    def close():
        if cur is None:
            return
        paras = [re.sub(r'\s+', ' ', p).strip() for p in '\n'.join(body).split('\n\n')]
        cur['text'] = [p for p in paras if p]
        out.append(cur)
    lines = path.read_text(encoding='utf-8').splitlines()
    head = False
    for i, line in enumerate(lines, 1):
        if line.startswith('## '):
            close()
            cur, body, head = {'id': line[3:].strip(), '_at': f'{path.name}:{i}'}, [], True
            continue
        if cur is None:
            continue  # the file's own comment lines
        if head:
            m = re.match(r'^([a-z]+):\s*(.*)$', line)
            if m and m.group(1) in FIELDS:
                cur[m.group(1)] = m.group(2).strip()
                continue
            if line.strip():
                raise SystemExit(f'{path.name}:{i}: {cur["id"]}: unknown field line {line!r}')
            head = False
            continue
        body.append(line)
    close()
    return out


ASK_FIELDS = {'roles', 'for', 'sex', 'age', 'origin', 'meet', 'q', 'voice'}

# What a tale or a question is about, read from its words: (code, pattern). An item carries the
# (at most three) codes its text matches most.
TOPICS = [
    ('trade', r'\b(lots?|land|dollars?|cents|price|prices|sell|sold|buy|bought|money|rich|store|goods|trade|trader|business|pay|paid|credit|debt|bank|furs?)\b'),
    ('kin', r'\b(child|children|baby|babies|wife|husband|son|daughter|mother|father|brother|sister|family|married|marry|boy|girl)\b'),
    ('home', r'\b(home|miss|missed|letters?|left behind|Ireland|Cork|Kentucky|Vermont|Connecticut|garden|grave|old country)\b'),
    ('faith', r'\b(church|Mass|God|pray|prayers?|priest|minister|Bible|hymns?|sacred|spirits?|blessing|Sunday)\b'),
    ('war', r'\b(soldiers?|fight|fought|war|battle|musket|guns?|army|captain|warriors?|march|garrison|officers?|sentry|powder)\b'),
    ('wild', r'\b(lake|river|prairie|wolf|wolves|fish|fishing|hunt|hunting|deer|ducks|geese|birds?|horses?|corn|marsh|canoe|woods|trees)\b'),
    ('work', r'\b(work|worked|working|trade|wages|hammer|forge|cook|cooking|wash|washing|scrub|build|built|carry|carried|job|shift|tools?)\b'),
    ('fun', r'\b(dance|dancing|danced|fiddle|songs?|sing|singing|game|games|play|played|laugh|laughed|joke|music|party|ball|fun)\b'),
    ('talk', r'\b(news|newspapers?|politics|President|says?|said|told|gossip|talk|talking|everybody|opinion|vote|election)\b'),
    ('past', r'\b(remember|years ago|used to|before the|long ago|old days|when I was|in those days|once)\b'),
    ('dread', r'\b(afraid|fear|frightened|danger|sick|sickness|fever|died|dead|killed|fire|cholera|grave|worst|scared)\b'),
]
TOPIC_RE = [(c, re.compile(p, re.I)) for c, p in TOPICS]


def topics_of(text: str) -> list[str]:
    counts = [(len(r.findall(text)), i, c) for i, (c, r) in enumerate(TOPIC_RE)]
    counts = sorted((x for x in counts if x[0]), key=lambda x: (-x[0], x[1]))
    return [c for _, _, c in counts[:3]]


def parse_tempers(path: Path) -> dict:
    out, cur = {}, None
    for i, line in enumerate(path.read_text(encoding='utf-8').splitlines(), 1):
        if line.startswith('## '):
            cur = out.setdefault(line[3:].strip(), {'lines': []})
        elif cur is None or not line.strip():
            continue
        elif m := re.match(r'^(name|topics):\s*(.*)$', line):
            cur[m.group(1)] = m.group(2).strip()
        else:
            cur['lines'].append(line.strip())
    for code, t in out.items():
        if not t.get('name') or len(t['lines']) < 3:
            raise SystemExit(f'build_tales: temper {code} needs a name and three lines')
        t['topics'] = [x.strip() for x in t.get('topics', '').split(',') if x.strip()]
        bad = [x for x in t['topics'] if x not in dict(TOPICS)]
        if bad:
            raise SystemExit(f'build_tales: temper {code}: unknown topics {bad}')
    return out


def parse_personas(path: Path) -> dict:
    out, cur = {}, None
    if not path.exists():
        return out
    for line in path.read_text(encoding='utf-8').splitlines():
        if line.startswith('## '):
            cur = out.setdefault(line[3:].strip(), {})
        elif cur is not None and (m := re.match(r'^(temper|topics|who):\s*(.*)$', line)):
            cur[m.group(1)] = m.group(2).strip()
    return out


# A figure's temperament leans the way their life leans: {role: [temper, ...]}, picked from by a
# hash of their id, so it is the same on every visit and two neighbours seldom share one.
TEMPER_BY_ROLE = {
    # T-3690: 1871's.
    'tradesman': ['shrewd', 'talkative', 'wry', 'earnest', 'cheerful'], 'workman': ['earnest', 'wry', 'gloomy', 'cheerful', 'wary'],
    'driver': ['wry', 'cheerful', 'earnest'], 'servant': ['shy', 'cheerful', 'earnest', 'talkative'],
    'soldier': ['wary', 'wry', 'gloomy', 'earnest', 'fiery', 'cheerful', 'proud'],
    'officer': ['proud', 'earnest', 'wary', 'shrewd'],
    'militia': ['earnest', 'wary', 'gloomy', 'proud'],
    'settler_man': ['earnest', 'wary', 'wry', 'gloomy', 'proud'],
    'settler_woman': ['earnest', 'wary', 'devout', 'talkative', 'gloomy'],
    'woman': ['earnest', 'wary', 'devout', 'talkative', 'cheerful'],
    'engage': ['cheerful', 'wry', 'dreamy', 'talkative'],
    'household_servant': ['wary', 'shy', 'earnest', 'wry'],
    'miami': ['wary', 'proud', 'earnest', 'gloomy'],
    'potawatomi_man': ['wary', 'proud', 'fiery', 'earnest', 'shrewd', 'wry', 'gloomy', 'dreamy'],
    'potawatomi_woman': ['wary', 'earnest', 'shy', 'proud', 'talkative', 'gloomy', 'devout'],
    'potawatomi_elder': ['gloomy', 'proud', 'earnest', 'devout', 'wry'],
    'potawatomi_child': ['shy', 'cheerful', 'dreamy', 'talkative'],
    'child': ['cheerful', 'shy', 'talkative', 'dreamy', 'fiery'],
    'toddler': ['cheerful', 'shy', 'dreamy'],
    'townsman': ['shrewd', 'cheerful', 'wry', 'talkative', 'proud', 'earnest', 'fiery'],
    'labourer': ['wry', 'cheerful', 'gloomy', 'earnest', 'fiery', 'talkative'],
    'townswoman': ['cheerful', 'earnest', 'talkative', 'wry', 'devout', 'shy', 'proud'],
    'irish': ['wry', 'cheerful', 'devout', 'talkative', 'fiery'],
    'canadien': ['cheerful', 'dreamy', 'talkative', 'proud', 'wry'],
    'metis': ['wary', 'shrewd', 'proud', 'gloomy'],
    'black_resident': ['wary', 'proud', 'earnest', 'wry', 'devout'],
    'mechanic': ['proud', 'earnest', 'wry', 'cheerful', 'shrewd'],
    'merchant': ['shrewd', 'proud', 'talkative', 'cheerful'],
    'professional': ['shrewd', 'proud', 'earnest', 'wry', 'talkative'],
    'clerk': ['shrewd', 'cheerful', 'shy', 'earnest'],
    'innkeeper': ['cheerful', 'talkative', 'shrewd'],
    'boarding_keeper': ['shrewd', 'talkative', 'wry', 'earnest'],
    'domestic': ['wry', 'shy', 'earnest', 'cheerful', 'devout'],
    'laundress': ['wry', 'earnest', 'gloomy', 'cheerful'],
    'needlewoman': ['shrewd', 'talkative', 'earnest', 'proud'],
    'teacher': ['earnest', 'cheerful', 'proud'],
    'youth': ['cheerful', 'dreamy', 'fiery', 'shy', 'talkative'],
    'lady': ['proud', 'earnest', 'talkative', 'shy', 'devout', 'wry'],
    'gentleman': ['shrewd', 'proud', 'earnest', 'wry', 'talkative', 'gloomy'],
    'young_man': ['cheerful', 'fiery', 'dreamy', 'wry', 'proud'],
    'young_lady': ['cheerful', 'dreamy', 'fiery', 'shy', 'wry', 'talkative'],
    'maid': ['shy', 'wry', 'cheerful', 'talkative', 'devout', 'earnest'],
    'cook': ['proud', 'wry', 'talkative', 'fiery', 'earnest'],
    'coachman': ['proud', 'wry', 'earnest', 'gloomy', 'talkative'],
    'laundress_1904': ['wry', 'earnest', 'gloomy'],
    'manservant': ['proud', 'wry', 'earnest', 'shy'],
    'nurse': ['earnest', 'cheerful', 'devout', 'talkative'],
    'housekeeper': ['proud', 'shrewd', 'earnest'],
}
# What a life's work gives a person to talk about, before their temperament adds its own.
TOPICS_BY_ROLE = {
    'soldier': ['war', 'dread'], 'officer': ['war', 'work'], 'militia': ['kin', 'war'],
    'settler_man': ['work', 'kin'], 'settler_woman': ['kin', 'home'], 'woman': ['kin', 'home'],
    'engage': ['wild', 'work'], 'household_servant': ['work', 'kin'], 'miami': ['war', 'past'],
    'potawatomi_man': ['wild', 'war'], 'potawatomi_woman': ['kin', 'wild'], 'potawatomi_elder': ['past', 'faith'],
    'potawatomi_child': ['wild', 'fun'], 'child': ['fun', 'kin'], 'toddler': ['fun', 'kin'],
    'townsman': ['trade', 'talk'], 'labourer': ['work', 'home'], 'townswoman': ['kin', 'home'],
    'irish': ['home', 'faith'], 'canadien': ['past', 'fun'], 'metis': ['past', 'kin'],
    'black_resident': ['work', 'home'], 'mechanic': ['work', 'trade'], 'merchant': ['trade', 'talk'],
    'professional': ['talk', 'trade'], 'clerk': ['trade', 'work'], 'innkeeper': ['fun', 'talk'],
    'boarding_keeper': ['work', 'talk'], 'domestic': ['work', 'kin'], 'laundress': ['work', 'kin'],
    'needlewoman': ['work', 'talk'], 'teacher': ['kin', 'work'], 'youth': ['fun', 'trade'],
    'lady': ['kin', 'talk'], 'gentleman': ['trade', 'talk'], 'young_man': ['fun', 'talk'],
    'young_lady': ['fun', 'kin'], 'maid': ['work', 'home'], 'cook': ['work', 'talk'],
    'coachman': ['wild', 'work'], 'manservant': ['work', 'talk'], 'nurse': ['kin', 'work'],
    'housekeeper': ['work', 'talk'],
    # T-3690: 1871's.
    'tradesman': ['trade', 'talk'], 'workman': ['work', 'home'], 'driver': ['work', 'wild'], 'servant': ['work', 'kin'],
    'german': ['home', 'fun'], 'scandinavian': ['home', 'work'], 'bohemian': ['home', 'kin'],
}
ORIGIN_1835 = {'yankee': 'A Yankee from New England', 'new_york': 'From New York', 'irish': 'From Ireland',
               'british': 'From Britain', 'french_canadian': 'Of the old French families', 'native': 'Potawatomi',
               'southern': 'From the South', 'metis': 'Of French and Potawatomi family'}


def seeded(pid: str, salt: str) -> int:
    return int(hashlib.md5(f'{pid}:{salt}'.encode()).hexdigest()[:8], 16)


def who_line(scene: str, pid: str, row: dict, person: dict, roles: list, sex: str, age, child: bool) -> str:
    """One line of who this person is, from their record alone."""
    bits = []
    occ = row.get('occupation') or ''
    occ = occ.get('value') if isinstance(occ, dict) else occ
    if scene == '1812':
        facts = {f.get('label'): f.get('value') for f in person.get('card_facts') or [] if isinstance(f, dict)}
        if facts.get('People'):
            band = facts.get('Band')
            band = re.sub(r'^The ', 'the ', band or '')
            bits.append(f"{facts['People']}{', of ' + band if band else ''}")
            if facts.get('Gens'):
                bits.append(f"of the {facts['Gens'].split(' (')[0]} clan")
        elif occ:
            bits.append(occ[0].upper() + occ[1:])
        elif row.get('household_name') and not row['household_name'].startswith('The people of'):
            bits.append(row['household_name'].replace('The ', 'Of the ', 1) if row['household_name'].startswith('The ') else row['household_name'])
    elif scene == '1835':
        origin = next((f.get('value') for f in person.get('profile_facts') or [] if f.get('field') == 'origin'), None)
        com = row.get('community') or ''
        if com == 'free_black':
            bits.append('A free woman of colour' if sex == 'f' else 'A free man of colour')
        elif origin:
            bits.append(f'From {origin}')
        elif ORIGIN_1835.get(com):
            bits.append(ORIGIN_1835[com])
        if occ and occ not in ('none_recorded',):
            bits.append(occ.replace('_', ' '))
        y = row.get('arrival_year')
        if y and not child:
            bits.append('come this year' if y >= 1835 else f'in Chicago since {y}')
        m = re.match(r'The (.+?) household\b', row.get('household_name') or '')
        rel = row.get('relationship') or ''
        if m and not m.group(1).startswith('Reconstructed'):
            name = m.group(1)
            bits.append({'head': f'head of the {name} household', 'wife': f'wife in the {name} household',
                         'son': f'a son of the {name} household', 'daughter': f'a daughter of the {name} household'}
                        .get(rel, f'of the {name} household'))
        elif rel in ('lodger', 'boarder') or 'lodgers' in (row.get('household_name') or ''):
            bits.append('a boarder')
    elif scene == '1871':
        facts = {f.get('label'): f.get('value') for f in person.get('card_facts') or [] if isinstance(f, dict)}
        if facts.get('Born'):
            bits.append(f"Born in {facts['Born']}")
        if facts.get('Work') and not child:
            bits.append(facts['Work'].lower())
        hm = re.match(r'The (.+?) household (.+)$', row.get('household_name') or '')
        if hm:
            bits.append({'head': f'head of the {hm.group(1)} household', 'wife': f'wife in the {hm.group(1)} household'}
                        .get(row.get('relationship') or '', f'of the {hm.group(1)} household'))
    else:
        note = person.get('note') or ''
        m = re.search(r'born [A-Z][a-z]+ \d{4}[^,.;]*, in ([^,(.;]+?)\s*[,(.;]', note)
        if m:
            bits.append(f'Born in {m.group(1).strip()}')
        hm = re.match(r'The (.+?) household at (.+)$', row.get('household_name') or '')
        house = f'the {hm.group(1)} house at {hm.group(2)}' if hm else ''
        rel = row.get('relationship') or ''
        if occ and rel == 'servant':
            bits.append(f'{occ} in {house}' if house else occ)
        elif occ:
            bits.append(occ)
        if house and rel != 'servant':
            bits.append({'head': f'master of {house}', 'wife': f'mistress of {house}', 'son': f'a son of {house}',
                         'daughter': f'a daughter of {house}'}.get(rel, f'of {house}'))
    if age is not None and child and age >= 1:
        bits.append(f'about {int(round(age))}')
    line = ', '.join(b for b in bits if b)
    return (line[0].upper() + line[1:] + '.') if line else ''


def persona_of(scene, pid, roles, sex, child, age, row, person, tempers, hand):
    if pid in hand:
        h = hand[pid]
        t = h.get('temper') if h.get('temper') in tempers else None
        tops = [x.strip() for x in h.get('topics', '').split(',') if x.strip() in dict(TOPICS)]
        if t and tops:
            return f"{t}|{'.'.join(tops[:3])}|{h.get('who', '')}"
    pool = []
    for r in roles:
        pool += TEMPER_BY_ROLE.get(r, [])
    if (row.get('community') or '') == 'irish':
        pool += TEMPER_BY_ROLE['irish']
    pool = [t for t in pool if t in tempers] or list(tempers)
    temper = pool[seeded(pid, 'temper') % len(pool)]
    other = [t for t in dict.fromkeys(pool + list(tempers)) if t != temper]
    temper = f"{temper}+{other[seeded(pid, 'second') % len(other)]}"
    tops = []
    for r in roles:
        tops += [x for x in TOPICS_BY_ROLE.get(r, []) if x not in tops]
    if scene == '1835' and (row.get('arrival_year') or 0) >= 1835 and 'home' not in tops:
        tops.insert(0, 'home')      # a newcomer talks of where they came from
    if age is not None and age >= 55 and 'past' not in tops:
        tops.insert(0, 'past')      # the old talk of the old days
    lean = [x for x in tempers[temper.split('+')[0]]['topics'] if x not in tops]
    pick = tops[:2]
    if lean:
        pick.append(lean[seeded(pid, 'lean') % len(lean)])
    elif len(tops) > 2:
        pick.append(tops[2])
    return f"{temper}|{'.'.join(pick[:3])}|{who_line(scene, pid, row, person, roles, sex, age, child)}"



def parse_asks(path: Path) -> list[dict]:
    """A file of questions: `## id`, `key: value` lines (q: the question), a blank line, the
    answer's paragraphs, then one or two follow-ups, each a `?? question` line and its answer."""
    out, cur, parts = [], None, []
    def paras(lines):
        return [p for p in (re.sub(r'\s+', ' ', x).strip() for x in '\n'.join(lines).split('\n\n')) if p]
    def close():
        if cur is None:
            return
        cur['a'] = paras(parts[0][1])
        cur['more'] = [{'q': q, 'a': paras(body)} for q, body in parts[1:]]
        out.append(cur)
    head = False
    for i, line in enumerate(path.read_text(encoding='utf-8').splitlines(), 1):
        if line.startswith('## '):
            close()
            cur, parts, head = {'id': line[3:].strip(), '_at': f'{path.name}:{i}'}, [(None, [])], True
            continue
        if cur is None:
            continue
        if head:
            m = re.match(r'^([a-z]+):\s*(.*)$', line)
            if m and m.group(1) in ASK_FIELDS:
                cur[m.group(1)] = m.group(2).strip()
                continue
            if line.strip():
                raise SystemExit(f'{path.name}:{i}: {cur["id"]}: unknown field line {line!r}')
            head = False
            continue
        if line.startswith('?? '):
            parts.append((line[3:].strip(), []))
            continue
        parts[-1][1].append(line)
    close()
    return out


def age_of(person: dict, year: int) -> float | None:
    band = person.get('age_band')
    if isinstance(band, dict) and band.get('low') is not None:
        high = band.get('high')
        return (band['low'] + (band['low'] if high is None else high)) / 2
    born = person.get('born')
    born = born.get('value') if isinstance(born, dict) else born
    m = re.match(r'(\d{4})', str(born or ''))
    return year - int(m.group(1)) if m else None


def sex_of(person: dict) -> str | None:
    s = person.get('sex')
    s = s.get('value') if isinstance(s, dict) else s
    return {'male': 'm', 'female': 'f'}.get(s)


def households(scene: str) -> dict:
    root = ROOT / ('data/residents/households' if scene == '1835' else f'data/residents_{scene}/households')
    persons = {}
    for f in sorted(root.glob('*.json')):
        doc = json.loads(f.read_text(encoding='utf-8'))
        for p in doc.get('persons', []):
            persons[p['id']] = p
    return persons


def drawable(scene: str) -> dict:
    """Everyone the town can draw: {person id: asset id or None}."""
    out = {}
    for f in sorted((ROOT / f'data/humans/instances/{scene}').glob('hi_*.json')):
        d = json.loads(f.read_text(encoding='utf-8'))
        if d.get('person_id'):
            out[d['person_id']] = (d.get('appearance') or {}).get('asset_id')
    inside = json.loads((ROOT / f'data/humans/inside_{scene}.json').read_text(encoding='utf-8'))
    for x in inside.get('people', []):
        out.setdefault(x['person'], x.get('asset_id'))
    return out, {x['person']: x for x in inside.get('people', [])}


# ---- who may tell it ------------------------------------------------------------------ #

# How a teller speaks of themselves as one sex. Read across a whole tale or question (with its
# follow-ups), so "my husband says" in any paragraph makes it a woman's.
SELF_F = re.compile(r"\bI was (?:a |only a )?(?:little |young |small )?girl\b|\bas a (?:little )?girl\b|\bwhen I was a girl\b"
                    r"|\bmy (?:late )?husband\b|\bI am (?:a |an )?(?:widow|woman|girl|wife|old woman)\b|\bwhen I am (?:a |an )?(?:old )?woman\b"
                    r"|\b(?:we|us) (?:women|girls)\b|\bmy young man\b|\bmy beau\b|\bI came out\b|\bmy coming out\b"
                    r"|\bmy (?:corset|stays|petticoats?|bonnet)\b|\ba (?:girl|woman) like me\b|\bI married him\b|\bI was a bride\b", re.I)
SELF_M = re.compile(r"\bI was (?:a |only a )?(?:little |young |small )?(?:boy|lad)\b|\bas a (?:little )?(?:boy|lad)\b|\bwhen I was a (?:boy|lad)\b"
                    r"|\bmy (?:late )?wife\b|\bthe wife\b|\bI am (?:a |an )?(?:man|widower|bachelor|husband|old man)\b|\bwhen I am (?:a )?man\b"
                    r"|\b(?:we|us) men\b|\ba (?:man|fellow|boy) like me\b|\bI married her\b|\bmy (?:beard|whiskers|razor|moustache)\b"
                    r"|\bI was a young man\b|\bI enlisted\b", re.I)
# A grown person's life: never told by a child.
WED = re.compile(r"\bmy (?:late )?(?:husband|wife)\b|\bthe wife\b|\bmy youngest\b|\bmy (?:eldest|own) (?:boy|girl|son|daughter)\b", re.I)
KID_ROLES = {'child', 'toddler', 'potawatomi_child', 'fire_child', 'after_child'}
# The youngest who tells of a husband or a wife of their own (fit): a bride of the period could be
# sixteen; a boy of fourteen has no wife.
WED_AGE = 16

# Where a teller comes from, as a code: 1835 by community, 1871 by community and birthplace,
# 1904 by birthplace.
ORIGIN_GROUPS = {
    'scandinavian': ['swedish', 'norwegian', 'danish'],
    'british': ['english', 'scottish', 'welsh', 'canadian', 'british'],
    'american': ['american', 'yankee', 'new_york', 'southern'],
}
ORIGINS = {'irish', 'german', 'swedish', 'norwegian', 'danish', 'bohemian', 'english', 'scottish', 'welsh', 'canadian',
           'british', 'french', 'austrian', 'american', 'yankee', 'new_york', 'southern', 'french_canadian', 'metis',
           'native', 'black'}
ORIGIN_GROUPS['foreign'] = sorted(ORIGINS - set(ORIGIN_GROUPS['american']) - {'black', 'native'})
US_STATES = {'Illinois', 'Ohio', 'New York', 'Iowa', 'Massachusetts', 'Pennsylvania', 'Wisconsin', 'Indiana', 'Maine',
             'Michigan', 'Maryland', 'Connecticut', 'United States', 'Vermont', 'Louisiana', 'South Dakota',
             'New Hampshire', 'Kentucky', 'Missouri', 'Minnesota', 'New Jersey', 'Virginia', 'Rhode Island',
             'Tennessee', 'California', 'Kansas', 'Nebraska', 'Georgia', 'Delaware', 'Alabama', 'Mississippi'}
BORN_ORIGIN = {'Ireland': 'irish', 'Sweden': 'swedish', 'Norway': 'norwegian', 'Denmark': 'danish', 'Germany': 'german',
               'England': 'english', 'Scotland': 'scottish', 'Wales': 'welsh', 'Canada': 'canadian', 'France': 'french',
               'Austria': 'austrian', 'Bohemia': 'bohemian', 'Prussia': 'german', 'Bavaria': 'german', 'Saxony': 'german'}
COMMUNITY_ORIGIN_1871 = {'American-born': 'american', 'German': 'german', 'Irish': 'irish', 'Bohemian': 'bohemian',
                         'Black Chicagoan': 'black'}
ORIGIN_1835_CODES = {'yankee', 'new_york', 'irish', 'british', 'french_canadian', 'native', 'southern', 'metis'}


def origin_of(scene: str, row: dict, person: dict) -> str | None:
    if scene == '1835':
        com = row.get('community') or ''
        return 'black' if com == 'free_black' else (com if com in ORIGIN_1835_CODES else None)
    if scene == '1871':
        facts = {f.get('label'): f.get('value') for f in person.get('card_facts') or [] if isinstance(f, dict)}
        com, born = facts.get('Community') or '', facts.get('Born') or ''
        place = born.split(',')[-1].strip()
        if com == 'Scandinavian':
            return BORN_ORIGIN.get(place, 'swedish' if 'Swed' in born else 'norwegian' if 'Norw' in born else 'danish' if 'Den' in born else None)
        if com == 'British and Canadian':
            return {'Scotland': 'scottish', 'England': 'english', 'Wales': 'welsh', 'Canada': 'canadian'}.get(place, 'british')
        return COMMUNITY_ORIGIN_1871.get(com)
    if scene == '1904':
        m = re.search(r'born [A-Z][a-z]+ \d{4}[^,.;]*, in ([^,(.;]+?)\s*[,(.;]', person.get('note') or '')
        place = m.group(1).strip() if m else ''
        return 'american' if place in US_STATES else BORN_ORIGIN.get(place)
    return None


def parse_age(text: str, at: str, problems: list) -> list | None:
    m = re.fullmatch(r'\s*(\d+)?\s*-\s*(\d+)?\s*', text or '')
    if not m or not (m.group(1) or m.group(2)):
        problems.append(f'{at}: age {text!r} is not low-high, low- or -high')
        return None
    return [int(m.group(1)) if m.group(1) else None, int(m.group(2)) if m.group(2) else None]


def parse_origin(text: str, at: str, problems: list) -> list:
    out = []
    for code in (x.strip() for x in (text or '').split(',') if x.strip()):
        if code in ORIGIN_GROUPS:
            out += ORIGIN_GROUPS[code]
        elif code in ORIGINS:
            out.append(code)
        else:
            problems.append(f'{at}: origin {code!r} is not one of {sorted(ORIGINS | set(ORIGIN_GROUPS))}')
    return sorted(set(out))


def read_key(key: str) -> dict:
    roles, sex, *rest = key.split('/')
    who = {'roles': roles.split(','), 'sex': sex, 'child': False, 'age': None, 'origin': None}
    for r in rest:
        if r == 'c':
            who['child'] = True
        elif re.fullmatch(r'a\d+', r):
            who['age'] = int(r[1:])
        elif r.startswith('o'):
            who['origin'] = r[1:]
    return who


def suits(item: dict, who: dict) -> bool:
    """renderers/web/js/tales.js `suits`, the same rule: sex, age and origin beyond the roles."""
    if item.get('sex') and item['sex'] != who['sex']:
        return False
    low, high = item.get('age') or [None, None]
    if who['age'] is not None and ((low is not None and who['age'] < low) or (high is not None and who['age'] > high)):
        return False
    if item.get('origin') and who['origin'] and who['origin'] not in item['origin']:
        return False
    return True


def fit(item: dict, body: str, at: str, role_sex: dict, problems: list) -> None:
    """Settle who may tell `item` (a parsed tale or question, its words in `body`): its sex,
    age and origin, as the module's head says; and refuse what can reach the wrong teller."""
    roles = set(item.get('roles') or [])
    f, m = SELF_F.search(body), SELF_M.search(body)
    sex = item.get('sex')
    if sex == 'any':
        sex = None
    elif not sex:
        if f and not m:
            sex = 'f'
        elif m and not f:
            sex = 'm'
        elif roles:
            lean = {next(iter(role_sex[r])) for r in roles if len(role_sex.get(r, ())) == 1}
            if len(lean) == 1:
                sex = lean.pop()
    if sex in ('m', 'f'):
        item['sex'] = sex
    else:
        item.pop('sex', None)
    if f and sex != 'f' and not item.get('for'):
        problems.append(f'{at}: {item["id"]} speaks as a woman ({f.group(0)!r}) but a man may tell it; give it sex: f or reword it')
    if m and sex != 'm' and not item.get('for'):
        problems.append(f'{at}: {item["id"]} speaks as a man ({m.group(0)!r}) but a woman may tell it; give it sex: m or reword it')
    if roles & KID_ROLES and (w := WED.search(body)) and not (item.get('age') and (item['age'][0] or 0) >= 16):
        problems.append(f'{at}: {item["id"]} speaks of {w.group(0)!r} but a child may tell it')
    # Kevin 2026-12-11 (Nils Ward, a newsboy of 14, told "My wife makes him leave his boots on the
    # step"): a grown life (a husband or wife, one's own eldest) is never told by anyone younger than
    # WED_AGE, whatever their roles, so an item that speaks of one and names no older age gets it.
    if WED.search(body) and not (item.get('age') and (item['age'][0] or 0) >= WED_AGE):
        item['age'] = [WED_AGE, (item.get('age') or [None, None])[1]]


# ---- who tells which tales ----------------------------------------------------------- #

def roles_1812(row, person, sex, age, child):
    occ = (row.get('occupation') or '').lower()
    rel = row.get('relationship') or ''
    hh = row.get('household') or ''
    if re.search(r'captain|lieutenant|ensign|surgeon', occ):
        return ['officer', 'soldier']
    if rel == 'soldier' or "heald's company" in occ:
        return ['soldier']
    if rel == 'militiaman' or 'militia' in occ:
        return ['militia', 'settler_man']
    if rel in ('enslaved', 'servant'):
        return ['child', 'household_servant'] if child else ['household_servant']
    if 'miami' in hh:
        return ['miami']
    if rel in ('employee', 'clerk'):
        return ['engage', 'settler_man']
    native = row.get('division') == 'camp' or (row.get('grade') == 'attested' and not row.get('occupation')
                                                and hh.replace('hh_', '').replace('_1812', '') in NATIVE_1812)
    if native:
        if child:
            return ['potawatomi_child']
        if age is not None and age >= 55:
            return ['potawatomi_elder', 'potawatomi_woman' if sex == 'f' else 'potawatomi_man']
        return ['potawatomi_woman'] if sex == 'f' else ['potawatomi_man']
    if child:
        return ['child']
    if sex == 'f':
        return ['woman', 'settler_woman']
    return ['settler_man']


NATIVE_1812 = {'black_partridge', 'blackbird', 'keepotah', 'naunongee', 'nuscotnemeg', 'peesotum', 'shabbona',
               'topenebe', 'waubansee', 'waubeeneemah', 'winnemeg', 'main_poc_runner', 'caldwell_billy', 'robinson_alexander'}

TRADE_1835 = {'carpenter', 'builder', 'mason', 'brickmaker', 'blacksmith', 'tailor', 'shoemaker', 'cooper', 'sawyer',
              'cabinetmaker', 'painter', 'wheelwright', 'joiner', 'saddler', 'harness_maker', 'tinsmith', 'gunsmith',
              'plasterer', 'chairmaker', 'watchmaker', 'silversmith', 'bricklayer', 'stonecutter', 'millwright', 'hatter'}
MERCHANT_1835 = {'merchant', 'grocer', 'hardware_merchant', 'dry_goods_merchant', 'forwarding_and_commission',
                 'lumber_merchant', 'clothier', 'druggist', 'auctioneer', 'trader', 'baker', 'butcher', 'packer',
                 'commission_merchant', 'jeweller', 'bookseller', 'confectioner', 'storekeeper'}
LEARNED_1835 = {'attorney', 'land_agent', 'justice_of_the_peace', 'county_clerk', 'surveyor', 'postmaster', 'editor',
                'printer', 'insurance_agent', 'physician', 'banker', 'clergyman', 'minister', 'interpreter', 'army_officer'}


def roles_1835(row, person, sex, age, child, routine):
    occ = row.get('occupation') or ''
    com = row.get('community') or ''
    if com == 'native':
        if child:
            return ['potawatomi_child']
        return ['potawatomi_woman'] if sex == 'f' else ['potawatomi_man']
    if child:
        return ['child']
    if occ == 'army_officer':
        return ['officer', 'gentleman']
    if occ == 'soldier':
        return ['soldier']
    if com == 'metis' or occ == 'interpreter':
        return ['metis', 'canadien']
    out = []
    if com == 'free_black':
        out.append('black_resident')
    if occ in ('domestic',):
        out.append('domestic')
    elif occ == 'laundress':
        out += ['laundress', 'domestic']
    elif occ in ('dressmaker', 'milliner', 'seamstress'):
        out.append('needlewoman')
    elif occ == 'boarding_house_keeper':
        out.append('boarding_keeper')
    elif occ in ('hotel_keeper', 'tavern_keeper', 'refectory_keeper'):
        out.append('innkeeper')
    elif occ == 'clerk':
        out.append('clerk')
    elif occ in MERCHANT_1835:
        out.append('merchant')
    elif occ in LEARNED_1835:
        out.append('professional')
    elif occ in TRADE_1835:
        out.append('mechanic')
    elif occ in ('labourer', 'teamster', 'boatman', 'farmer'):
        out.append('labourer')
    elif occ == 'schoolteacher':
        out.append('teacher')
    elif occ:
        out.append('mechanic' if sex != 'f' else 'townswoman')
    if com == 'irish':
        out.append('irish')
    if com == 'french_canadian':
        out.append('canadien')
    if not out or out == ['irish'] or out == ['canadien'] or out == ['black_resident']:
        out += {'gentleman': ['gentleman'], 'lady': ['lady', 'townswoman'], 'woman': ['townswoman'],
                'woman_trade': ['needlewoman', 'townswoman'], 'laundress': ['laundress'], 'domestic': ['domestic'],
                'keeper': ['innkeeper', 'boarding_keeper'] if sex == 'f' else ['innkeeper'],
                'tradesman': ['mechanic'], 'lad': ['youth', 'townsman'], 'girl': ['youth', 'townswoman'],
                'soldier': ['soldier']}.get(routine, ['townswoman'] if sex == 'f' else ['townsman', 'labourer'])
    if sex == 'f':
        out = [r for r in out if r not in ('labourer', 'townsman', 'mechanic', 'gentleman')] or ['townswoman']
    else:
        out = [r for r in out if r not in ('townswoman', 'lady', 'needlewoman', 'domestic', 'laundress', 'boarding_keeper')] or ['townsman']
    return list(dict.fromkeys(out))


# T-3690: the 1871 city's people (tools/town_people_1871.py): their day's routine says their place
# in the city, their card's Community fact their people.
COMMUNITY_1871 = {'Irish': 'irish', 'German': 'german', 'Scandinavian': 'scandinavian', 'Bohemian': 'bohemian',
                  'Black Chicagoan': 'black_resident'}


def roles_1871(person, sex, child, routine, age=None):
    if child:
        return ['child']
    # T-3553 (Kevin 2026-12-11, Nils Ward, a newsboy of 14, telling of the yards and his wife): a
    # newsboy is a youth, and so is anyone under YOUTH_AGE whatever their routine: no grown trade's
    # or household's stories. One who goes down town on a working day (`<role>_town`) is of the
    # same role.
    base = str(routine or '').removesuffix('_town')
    head = 'lad' if base == 'lad_newsboy' else base
    out = {'gentleman': ['gentleman'], 'lady': ['lady'], 'tradesman': ['tradesman'], 'workman': ['workman'],
           'woman': ['woman'], 'woman_trade': ['needlewoman', 'woman'], 'servant': ['servant'],
           'lad': ['youth'], 'girl': ['youth'], 'driver': ['driver', 'workman']}.get(
        head, ['woman'] if sex == 'f' else ['tradesman'])
    if age is not None and age < YOUTH_AGE:
        out = ['youth']
    facts = {f.get('label'): f.get('value') for f in person.get('card_facts') or [] if isinstance(f, dict)}
    com = COMMUNITY_1871.get(facts.get('Community'))
    # A youth takes no role of their people: those are their elders' stories (the lumber shover's,
    # the yards'), and through WIDER they would widen into a grown trade's.
    if com and 'youth' not in out:
        out.append(com)
    if sex == 'f':
        out = [r for r in out if r not in ('gentleman', 'tradesman', 'workman', 'driver')] or ['woman']
    return list(dict.fromkeys(out))


# Under this age a carded 1871 person who is not a child is a youth (roles_1871).
YOUTH_AGE = 17


# A servant's own place in the house (2026-11-26): a butler does not say "I am a footman", nor a
# coachman "one day I will be a coachman". The job role comes first, the house's wider one after.
JOBS_1904 = [(r'governess', 'governess'), (r'companion', 'companion'), (r'nurse', 'nursemaid'),
             (r'ladies maid|lady.s maid', 'ladies_maid'), (r'groom|stable|horseman', 'groom'), (r'butler', 'butler'),
             (r'footman', 'footman'), (r'valet', 'valet'), (r'steward', 'steward'), (r'helper', 'houseman')]


def roles_1904(row, person, sex, age, child):
    occ = (row.get('occupation') or '').lower()
    rel = row.get('relationship') or ''
    if child:
        return ['child']
    job = [r for pat, r in JOBS_1904 if re.search(pat, occ)][:1]
    if re.search(r'nurse|governess|companion', occ):
        return job + ['nurse']
    if re.search(r'cook', occ):
        return ['cook', 'maid'] if 'waitress' in occ else ['cook']
    if re.search(r'coachman|groom|horse|stable', occ):
        return job + ['coachman']
    if 'laundress' in occ:
        return ['laundress', 'maid']
    if 'housekeeper' in occ:
        return ['housekeeper', 'maid']
    if re.search(r'maid|waitress', occ):
        return job + ['maid']
    if re.search(r'butler|footman|valet|steward|helper', occ):
        return job + ['manservant']
    if rel == 'servant':
        return ['maid'] if sex == 'f' else ['manservant']
    if rel in ('son', 'daughter'):
        # A son or daughter of the house speaks as their age: a boy of thirteen still half a child,
        # a daughter of forty a lady (2026-11-26).
        young = ['young_lady'] if sex == 'f' else ['young_man']
        if age is not None and age >= 30:
            return ['lady'] if sex == 'f' else ['gentleman']
        return young + ['child'] if age is not None and age < 16 else young
    if sex == 'f':
        # A wife speaks of her husband now; a lady at the head of her own house, of him gone.
        return {'wife': ['wife', 'lady'], 'head': ['widow', 'lady']}.get(rel, ['lady'])
    return ['gentleman']


def tellers(scene: str) -> dict:
    year = int(scene)
    rows = {p['id']: p for p in json.loads((ROOT / f'data/sidecars/{scene}/people.json').read_text(encoding='utf-8'))['people']}
    persons = households(scene)
    figures, inside = drawable(scene)
    out, facts = {}, {}
    for pid in sorted(figures):
        row, person, asset = rows.get(pid, {}), persons.get(pid, {}), figures[pid] or ''
        neutral = bool(asset) and not FEMALE_ASSET.search(asset) and re.search(r'(^|_)(child|toddler)(_|$)', asset)
        sex = ('f' if FEMALE_ASSET.search(asset) else 'm') if asset and not neutral else sex_of(person)
        if sex is None:
            name, rel = row.get('name', ''), row.get('relationship', '')
            sex = 'f' if re.match(r'(Mrs\.|Miss)', name) or rel in ('wife', 'daughter') else 'm'
        age = age_of(person, year)
        child = bool(asset and CHILD_ASSET.search(asset) and 'teen' not in asset) if asset else (
            age is not None and age < 14 or row.get('relationship') in ('child', 'children') and (age is None or age < 14))
        if scene == '1812':
            roles = roles_1812(row, person, sex, age, child)
        elif scene == '1835':
            roles = roles_1835(row, person, sex, age, child, inside.get(pid, {}).get('routine'))
        elif scene == '1871':
            roles = roles_1871(person, sex, child, inside.get(pid, {}).get('routine'), age)
        else:
            roles = roles_1904(row, person, sex, age, child)
        if age is not None and age < 4:
            roles, child = ['toddler'], True  # a little one tells a little story
        origin = origin_of(scene, row, person)
        out[pid] = (f"{','.join(roles)}/{sex}{'/c' if child else ''}"
                    f"{f'/a{int(round(age))}' if age is not None else ''}{f'/o{origin}' if origin else ''}")
        facts[pid] = (roles, sex, child, age, row, person)
    return out, rows, facts


# A teller whose roles hold fewer than POOL_MIN tales also draws on a wider role of their
# town, so that a man in a small trade still has many stories to tell (m, f).
POOL_MIN = 12
# A figure the builder did not know tells the town's common stories.
FALLBACK = {'1812': {'m': 'settler_man', 'f': 'woman'}, '1835': {'m': 'townsman', 'f': 'townswoman'},
            '1871': {'m': 'tradesman', 'f': 'woman'}, '1904': {'m': 'gentleman', 'f': 'lady'}}
WIDER = {
    'household_servant': ('settler_man', 'woman'), 'teacher': ('townsman', 'townswoman'),
    'innkeeper': ('townsman', 'townswoman'), 'boarding_keeper': ('townsman', 'townswoman'),
    'needlewoman': ('townsman', 'townswoman'), 'domestic': ('labourer', 'townswoman'),
    'laundress': ('labourer', 'townswoman'), 'officer': ('gentleman', 'lady'),
    'nurse': ('manservant', 'maid'), 'cook': ('manservant', 'maid'), 'coachman': ('manservant', 'maid'),
    'housekeeper': ('manservant', 'maid'), 'professional': ('townsman', 'townswoman'),
    'clerk': ('townsman', 'townswoman'), 'merchant': ('townsman', 'townswoman'),
    # T-3690: 1871's (roles no other scene has).
    'german': ('tradesman', 'woman'), 'scandinavian': ('workman', 'woman'), 'bohemian': ('workman', 'woman'),
    'driver': ('workman', None), 'servant': (None, 'woman'),
    # 1904's own places in the house (2026-11-26).
    'nursemaid': (None, 'maid'), 'governess': (None, 'maid'), 'companion': (None, 'lady'),
}


# Where a person's own roles hold few questions, the questions of these roles also suit them
# (m, f): kin in life and voice, never another people's.
ASK_WIDER = {
    'settler_man': (['militia', 'engage'], []), 'woman': ([], ['household_servant']),
    'settler_woman': ([], ['household_servant']), 'officer': (['soldier', 'professional'], []),
    'gentleman': (['professional', 'merchant', 'townsman'], ['townswoman']),
    'irish': (['labourer', 'townsman'], ['domestic', 'townswoman']),
    'boarding_keeper': (['townsman'], ['townswoman']), 'needlewoman': ([], ['townswoman', 'lady']),
    'clerk': (['townsman', 'youth'], ['townswoman']), 'innkeeper': (['townsman'], ['townswoman', 'boarding_keeper']),
    'teacher': (['townsman'], ['townswoman']), 'merchant': (['townsman'], ['townswoman']),
    'laundress': (['labourer'], ['domestic', 'townswoman']), 'domestic': ([], ['townswoman']),
    'black_resident': (['labourer', 'townsman'], ['domestic', 'townswoman']),
    'potawatomi_woman': ([], ['potawatomi_elder']), 'young_man': (['gentleman'], []),
    'young_lady': ([], ['lady']), 'manservant': (['coachman'], ['maid']), 'nurse': ([], ['maid']),
    'housekeeper': ([], ['maid', 'cook']), 'cook': ([], ['maid']), 'coachman': (['manservant'], []),
    'metis': (['canadien'], ['canadien']), 'canadien': (['townsman'], ['townswoman']),
    'youth': (['townsman'], ['townswoman']), 'engage': (['settler_man'], []), 'militia': (['settler_man'], []),
}


# T-3690: 1871's roles, kept to that scene's file (another scene's `ask_wider` lists only its own).
ASK_WIDER_1871 = {
    'workman': (['tradesman', 'driver'], ['woman']), 'tradesman': (['gentleman', 'workman'], ['woman']),
    'driver': (['workman'], []), 'servant': ([], ['woman']), 'german': (['tradesman', 'workman'], ['woman']),
    'scandinavian': (['workman'], ['woman']), 'bohemian': (['workman'], ['woman']),
    'irish': (['workman', 'tradesman'], ['woman', 'servant']), 'black_resident': (['workman'], ['woman']),
    'youth': (['tradesman'], ['woman']), 'needlewoman': ([], ['woman', 'lady']), 'gentleman': (['tradesman'], ['lady']),
}


# Kevin 2026-12-09 ("one of these guys you could interact with and one you could not"): a figure
# of the crowd no record names (crowd-walkers.js, identity 'extra') borrows the roles, sex, age and
# origin of one of the town's own tellers of their class: adult man (m), woman (f), boy (mc), girl
# (fc). STAND_INS of each class are taken evenly through the class sorted by a hash of their ids,
# so the crowd talks in the town's own proportions. The figure keeps a temperament of its own and
# never the stand-in's record (stand-ins.js standInOf picks one by a hash of the figure's id).
STAND_INS = 96
# And what the crowd talks about is the hour it walks in (Kevin 2026-12-09): the crowds of 1871 are
# the fire night's and the burnt district's, so between these dates (the scene date, inclusive) a
# figure of the crowd tells these roles' stories and answers these roles' questions, never the
# Sunday afternoon's (docs/RESEARCH/tales-3553/1871/fire.txt, asks-3553/1871/fire.txt).
CROWD_ROLES = {
    '1871': [{'from': '1871-10-08', 'to': '1871-10-10', 'adult': ['fire_night'], 'child': ['fire_child']},
             {'from': '1871-10-11', 'to': None, 'adult': ['after_fire'], 'child': ['after_child']}],
}


def stand_ins(tell: dict) -> dict:
    classes = {}
    for pid, key in tell.items():
        roles, sex, *rest = key.split('/')
        if roles == 'toddler':
            continue
        # A youth (12-15, not a child) never stands in for a grown man's or woman's body: the
        # stand-ins of 'm' and 'f' dress grown figures, and a twelve-year-old's record told
        # from a woman in a shawl is the wrong person (and has too few questions to answer).
        if 'youth' in roles.split(',') and 'c' not in rest:
            continue
        classes.setdefault(sex + ('c' if 'c' in rest else ''), []).append(pid)
    def fnv(text: str) -> int:
        h = 0x811c9dc5
        for ch in text.encode('utf-8'):
            h = ((h ^ ch) * 0x01000193) & 0xffffffff
        return h
    out = {}
    for cls, ids in sorted(classes.items()):
        ids.sort(key=lambda i: (fnv(i), i))
        step = max(1, len(ids) / STAND_INS)
        out[cls] = [ids[int(k * step)] for k in range(min(STAND_INS, len(ids)))]
    return out


def widen(tell: dict, tales: list) -> dict:
    def pool(roles, who):
        return sum(1 for t in tales if set(t['roles']) & roles and suits(t, who))
    out = {}
    for pid, key in tell.items():
        roles, sex, *rest = key.split('/')
        have = roles.split(',')
        if pool(set(have), read_key(key)) < POOL_MIN:
            for r in list(have):
                extra = WIDER.get(r, (None, None))[0 if sex == 'm' else 1]
                if extra and extra not in have and any(extra in t['roles'] for t in tales):
                    have.append(extra)
        out[pid] = '/'.join([','.join(have), sex, *rest])
    return out


def prepare(t: dict, body: str, at: str, role_sex: dict, problems: list) -> None:
    """A parsed tale's or question's roles, age and origin read, then who may tell it settled."""
    if not t.get('for'):
        t['roles'] = [r.strip() for r in t.get('roles', '').split(',') if r.strip()]
    if t.get('age'):
        t['age'] = parse_age(t['age'], at, problems)
    if t.get('origin'):
        t['origin'] = parse_origin(t['origin'], at, problems)
    fit(t, body, at, role_sex, problems)


# ---- "Tell me your story" (Kevin 2026-12-09, Chicago App Next pp. 20-21) ----------------------- #
# A person's own story is cut together from reusable segments, one for each slot in this order, each
# chosen by the class the person's own card facts file them under (life_1871). Facts first; where a
# class holds two segments, the app's seed picks (tales.js lifeOf). A person some slot has no class
# or no segment for gets no story of their own yet (they tell a story of their times instead).
LIFE_SLOTS = ('roots', 'work', 'family', 'hopes')
LIFE_EAST = {'New York', 'Connecticut', 'New Hampshire', 'Pennsylvania', 'Massachusetts', 'Maine', 'Vermont',
             'Rhode Island', 'New Jersey', 'Delaware', 'Maryland'}
LIFE_WEST = {'Ohio', 'Indiana', 'Illinois', 'Michigan', 'Wisconsin', 'Iowa', 'Minnesota', 'Missouri'}
LIFE_COMMUNITY = {'German': 'german', 'Irish': 'irish', 'British and Canadian': 'british', 'Black Chicagoan': 'black'}
LIFE_WORK = {
    'labor': {'laborer', 'freight handler', 'lumber shover', 'teamster', 'porter', 'longshoreman', 'bartender',
              'drayman', 'expressman', 'hod carrier', 'coal heaver', 'stevedore', 'helper', 'watchman', 'hostler'},
    'lake': {'sailor', 'mate on a lake vessel', 'tug captain', 'tugman', 'canal boatman', 'bridge tender',
             'captain', 'vessel owner', 'ship carpenter', 'caulker'},
    'trade': {'carpenter', 'tailor', 'machinist', 'blacksmith', 'shoemaker', 'butcher', 'printer', 'barber',
              'stonecutter', 'painter', 'baker', 'mason', 'plumber', 'tinner', 'bricklayer', 'cabinetmaker',
              'locksmith', 'tinsmith', 'roofer', 'cooper', 'mechanic', 'upholsterer', 'foreman', 'miller',
              'harness maker', 'wagon maker', 'cigar maker', 'moulder', 'engineer', 'plasterer', 'joiner',
              'gas fitter', 'jeweler', 'watchmaker', 'bookbinder', 'saddler', 'turner', 'carver', 'glazier'},
    'office': {'clerk', 'salesman', 'bookkeeper', 'agent', 'canvasser', 'conductor', 'manager', 'cashier',
               'collector', 'telegrapher', 'copyist', 'insurance agent', 'commission merchant'},
    'shop': {'saloon', 'grocer', 'druggist', 'pedlar', 'builder', 'contractor', 'capitalist', 'merchant',
             'dealer', 'shopkeeper', 'hotel keeper', 'boarding house', 'dry goods', 'confectioner'},
}
LIFE_WORK_OF = {o: k for k, v in LIFE_WORK.items() for o in v}
# Kevin 2026-12-11 (Dr. William Dunne and Delia Drew told a town story): everyone's own story is told
# from their record in the app (renderers/web/js/life-story.js), which files them with these tables
# (`life_classes` in the scene's file) for the colour each slot adds after its facts. A class no
# segment fits leaves that slot to its facts alone; nobody goes without a story.
LIFE_ROOTS_ALL = {**LIFE_COMMUNITY, 'Scandinavian': 'scandinavian', 'Bohemian': 'bohemian', 'French Canadian': 'french'}
LIFE_WORK_ALL = {
    **LIFE_WORK,
    'labor': LIFE_WORK['labor'] | {'packer', 'packing house hand', 'planing mill hand', 'janitor', 'milkman', 'drover',
                                   'stableman', 'coachman', 'driver', 'livery driver', "grocer's driver", 'brewery driver',
                                   'baggage man', 'gardener', 'waiter', 'coal heaver'},
    'lake': LIFE_WORK['lake'] | {'longshoreman', 'shipcarpenter', 'mate'},
    'trade': LIFE_WORK['trade'] | {'cabinet maker', 'boilermaker', 'engraver', 'lithographer', 'brewer', 'tinsmith', 'pressman',
                                   'bookbinder', 'cutter', 'brassfinisher', 'brass finisher', 'cigarmaker', 'harnessmaker',
                                   'paperhanger', 'varnisher', 'gilder', 'horseshoer', 'shoemaker', 'bootmkr', 'shocmkr'},
    'office': LIFE_WORK['office'] | {'commission clerk', 'traveling agent', 'ticket agent', 'entry clerk', 'shippingclk', 'broker',
                                     'architect', 'editor', 'surveyor', 'realestate', 'real estate', 'cashier', 'canvasser'},
    'shop': LIFE_WORK['shop'] | {'saloon', 'restaurant', 'furniture', 'hardware', 'confectionery', 'lumber', 'merchant'},
    'doctor': {'physician', 'surgeon', 'dentist'},
    'law': {'lawyer', 'attorney'},
    'teach': {'teacher'},
    'rail': {'conductor', 'brakeman', 'switchman'},
    'police': {'policeman', 'constable'},
    'study': {'student'},
    'apprentice': {'apprentice'},
    'newsboy': {'newsboy'},
    'errand': {'errand boy'},
    'house': {'keeping house', 'widow'},
    'servant': {'servant'},
    'needle': {'dressmaker', 'seamstress', 'milliner', 'tailoress'},
    'wash': {'washerwoman', 'laundress', 'laundry'},
    'board': {'boarding house keeper'},
    'school': {'at school'},
    'little': {'at home'},
}
LIFE_WORK_ALL_OF = {o: k for k, v in LIFE_WORK_ALL.items() for o in v}


def life_classes() -> dict:
    """The tables the app files a person's story by (life-story.js lifeClasses)."""
    return {'roots': dict(sorted(LIFE_ROOTS_ALL.items())), 'east': sorted(LIFE_EAST), 'west': sorted(LIFE_WEST),
            'work': dict(sorted(LIFE_WORK_ALL_OF.items()))}


def life_1871(facts: dict, persons: dict) -> dict:
    """1871's people filed under each slot's class, from their card facts (L-life-stories-3553)."""
    house = {}
    for pid, p in persons.items():
        house.setdefault(re.sub(r'_\d+$', '', pid), []).append(p.get('relationship'))
    out = {}
    for pid, (roles, sex, child, age, row, person) in sorted(facts.items()):
        if child or age is None or age < 16 or not person:
            continue
        card = {f.get('label'): f.get('value') for f in person.get('card_facts') or []}
        community = str(card.get('Community') or '').split(' (')[0]
        born = str(card.get('Born') or '')
        roots = (LIFE_COMMUNITY.get(community) or ('east' if born in LIFE_EAST else 'west' if born in LIFE_WEST else None)
                 if community != 'American-born' else 'east' if born in LIFE_EAST else 'west' if born in LIFE_WEST else None)
        calling = (person.get('occupation') or {}).get('value')
        work = LIFE_WORK_OF.get(calling) if calling else 'odd'
        rel, kin = person.get('relationship'), house.get(re.sub(r'_\d+$', '', pid), [])
        wife, kids = 'wife' in kin, any(r in ('son', 'daughter', 'child') for r in kin)
        if rel == 'head':
            family = ('older' if kids else 'grown') if age >= 50 and wife else ('kids' if kids else 'couple') if wife else 'alone'
        else:
            family = {'boarder': 'boarder', 'son': 'son'}.get(rel)
        hopes = 'young' if age < 30 else 'mid' if age < 50 else 'old'
        classes = [roots, work, family, hopes]
        if all(classes):
            out[pid] = (sex, age, classes)
    return out


def life(scene: str, facts: dict, problems: list) -> tuple[list, dict]:
    """The scene's story segments and, for each person all four slots can be filled for, their
    classes ("roots,work,family,hopes"). A segment whose sex or age refuses someone filed under its
    class is never given them: that person goes without (and test_tales.mjs proves none slips)."""
    src = LIFE / scene
    if not src.is_dir():
        return [], {}
    segs = []
    for f in sorted(src.glob('*.txt')):
        for t in parse(f):
            at = t.pop('_at')
            if t.get('slot') not in LIFE_SLOTS:
                problems.append(f'{at}: {t["id"]}: slot must be one of {LIFE_SLOTS}')
            if not t.get('fits') or not t.get('text'):
                problems.append(f'{at}: {t["id"]} needs fits: and its words')
            seg = {'id': t['id'], 'slot': t.get('slot'), 'fits': t.get('fits'), 'text': t.get('text', [])}
            if t.get('sex'):
                seg['sex'] = t['sex']
            if t.get('age'):
                seg['age'] = parse_age(t['age'], at, problems)
            if t.get('with'):
                seg['with'] = [x.strip() for x in t['with'].split(',') if x.strip()]
            if t.get('bare'):
                if t['bare'] != 'yes':
                    problems.append(f'{at}: {t["id"]}: bare: may only say yes')
                seg['bare'] = True
            for k in ('from', 'to', 'voice'):
                if t.get(k):
                    seg[k] = t[k]
            if t.get('voice', 'later') != 'later':
                problems.append(f'{at}: {t["id"]}: voice: may only say later')
            # Who may say it (Kevin 2026-12-10, "I doubt a lot of old women lumberers"): words that speak
            # as one sex are that sex's alone, and a husband or a wife is never a child's.
            words = ' '.join(seg['text'])
            if SELF_F.search(words) and seg.get('sex') != 'f':
                problems.append(f'{at}: {t["id"]} speaks as a woman, so needs sex: f')
            if SELF_M.search(words) and seg.get('sex') != 'm':
                problems.append(f'{at}: {t["id"]} speaks as a man, so needs sex: m')
            low = (seg.get('age') or [None])[0]
            if WED.search(words) and (low is None or low < 16):
                problems.append(f'{at}: {t["id"]} speaks of a husband or wife, so needs age: 16- or older')
            segs.append(seg)
    filed = life_1871(facts, households(scene)) if scene == '1871' else {}
    fit = lambda s, sex, age: (not s.get('sex') or s['sex'] == sex) and (
        not s.get('age') or ((s['age'][0] is None or age >= s['age'][0]) and (s['age'][1] is None or age <= s['age'][1])))
    told = {}
    for pid, (sex, age, classes) in filed.items():
        if all(any(s['slot'] == slot and s['fits'] == c and fit(s, sex, age) for s in segs) for slot, c in zip(LIFE_SLOTS, classes)):
            told[pid] = ','.join(classes)
    return segs, told



def build(scene: str) -> dict:
    src = SRC / scene
    tales, personal, problems = [], {}, []
    tell, rows, facts = tellers(scene)
    role_sex = {}
    for key in tell.values():
        roles, sex, *_ = key.split('/')
        for r in roles.split(','):
            role_sex.setdefault(r, set()).add(sex)
    for f in sorted(src.glob('*.txt')):
        for t in parse(f):
            at = t.pop('_at')
            if not t.get('title') or not t.get('text'):
                problems.append(f'{at}: {t["id"]} needs a title and a story')
            prepare(t, ' '.join([t.get('title', ''), *t.get('text', [])]), at, role_sex, problems)
            if t.get('voice', 'later') != 'later':
                problems.append(f'{at}: {t["id"]}: voice: may only say later')
            tale = {'id': t['id'], 'title': t['title'], 'text': t['text']}
            for k in ('sex', 'age', 'origin', 'from', 'to', 'voice'):
                if t.get(k):
                    tale[k] = t[k]
            if t.get('meet'):
                tale['meet'] = t['meet']
            if t.get('for'):
                personal.setdefault(t['for'], []).append(tale)
            else:
                tale['roles'] = t['roles']
                if not tale['roles']:
                    problems.append(f'{at}: {t["id"]} names no roles')
                tales.append({'id': tale['id'], 'roles': tale.pop('roles'), **tale})
    asks, personal_asks, seen = [], {}, set()
    for f in [x for x in sorted((ASKS / scene).glob('*.txt')) if x.name != 'personas.txt'] if (ASKS / scene).is_dir() else []:
        for t in parse_asks(f):
            at = t.pop('_at')
            if t['id'] in seen:
                problems.append(f'{at}: {t["id"]} is asked twice')
            seen.add(t['id'])
            if not t.get('q') or not t['a']:
                problems.append(f'{at}: {t["id"]} needs a question (q:) and an answer')
            if not 1 <= len(t['more']) <= 2 or any(not m['q'] or not m['a'] for m in t['more']):
                problems.append(f'{at}: {t["id"]} needs one or two follow-ups, each a ?? question and its answer')
            prepare(t, ' '.join([*t['a'], *(' '.join(m['a']) for m in t['more'])]), at, role_sex, problems)
            if t.get('voice', 'later') != 'later':
                problems.append(f'{at}: {t["id"]}: voice: may only say later')
            ask = {'id': t['id'], 'q': t.get('q', ''), 'a': t['a'], 'more': t['more']}
            for k in ('sex', 'age', 'origin', 'meet', 'voice'):
                if t.get(k):
                    ask[k] = t[k]
            if t.get('for'):
                personal_asks.setdefault(t['for'], []).append(ask)
            else:
                roles = t['roles']
                if not roles:
                    problems.append(f'{at}: {t["id"]} names no roles')
                asks.append({'id': ask['id'], 'roles': roles, **ask})
    # A teller's age and origin ride on their row only where some tale or question asks for them.
    items = [*tales, *asks]
    use_age, use_origin = any(t.get('age') for t in items), any(t.get('origin') for t in items)
    def trim(key):
        head, rest = key.split('/')[:2], key.split('/')[2:]
        return '/'.join(head + [x for x in rest if not ((x[:1] == 'a' and not use_age) or (x[:1] == 'o' and not use_origin))])
    tell = {pid: trim(key) for pid, key in tell.items()}
    tell = widen(tell, tales)
    tempers = parse_tempers(ASKS / 'tempers.txt')
    hand = parse_personas(ASKS / scene / 'personas.txt')
    for pid in hand:
        if pid not in rows:
            problems.append(f'personas.txt: {pid} is no one in the {scene} directory')
        h = hand[pid]
        if h.get('temper') not in tempers or not h.get('who'):
            problems.append(f'personas.txt: {pid} needs a known temper and a who line')
    persona = {pid: persona_of(scene, pid, *facts[pid][:2], facts[pid][2], facts[pid][3], *facts[pid][4:], tempers, hand)
               for pid in tell}
    for t in [*tales, *(x for v in personal.values() for x in v)]:
        t['k'] = topics_of(' '.join([t['title'], *t['text']]))
    for t in [*asks, *(x for v in personal_asks.values() for x in v)]:
        t['k'] = topics_of(' '.join([t['q'], *t['a'], *(m['q'] + ' ' + ' '.join(m['a']) for m in t['more'])]))
    for t in [*tales, *(x for v in personal.values() for x in v), *asks,
              *(x for v in personal_asks.values() for x in v)]:
        if t.get('meet'):
            r = rows.get(t['meet'])
            if not r:
                problems.append(f'{t["id"]}: meet {t["meet"]} is no one in the {scene} directory')
            else:
                t['meet'] = {'person': t['meet'], 'name': r['name']}
    for pid in [*personal, *personal_asks]:
        if pid not in rows:
            problems.append(f'personal tales or questions for {pid}, who is no one in the {scene} directory')
    life_segs, life_of = life(scene, facts, problems)
    if problems:
        raise SystemExit('build_tales: ' + '\n  '.join(problems))
    roles, ask_roles = {}, {}
    for t in tales:
        for r in t['roles']:
            roles[r] = roles.get(r, 0) + 1
    for t in asks:
        for r in t['roles']:
            ask_roles[r] = ask_roles.get(r, 0) + 1
    return {
        '_doc': ('The "Tell me a story" library for this scene (T-3553): tales told in the voice of the person asked, '
                 'their own first (personal), else from the library by their roles (tellers). Written by '
                 'tools/build_tales.py from docs/RESEARCH/tales-3553; a reconstruction, liberty L-tales-3553.'),
        'scene': scene,
        'liberty': 'L-tales-3553',
        'roles': dict(sorted(roles.items())),
        'tales': tales,
        'personal': dict(sorted(personal.items())),
        'tellers': tell,
        'stand_ins': stand_ins(tell),
        'crowd_roles': CROWD_ROLES.get(scene, []),
        'life_slots': list(LIFE_SLOTS),
        'life': life_segs,
        'life_of': life_of,
        **({'life_classes': life_classes()} if scene == '1871' else {}),
        'fallback': FALLBACK[scene],
        'ask_roles': dict(sorted(ask_roles.items())),
        'asks': asks,
        'personal_asks': dict(sorted(personal_asks.items())),
        'ask_wider': {r: {'m': m, 'f': f} for r, (m, f) in sorted({**ASK_WIDER, **(ASK_WIDER_1871 if scene == '1871' else {})}.items())
                      if any(r in a['roles'] for a in asks) or any(x in a['roles'] for x in m + f for a in asks)},
        'tempers': {k: {'name': v['name'], 'lines': v['lines']} for k, v in sorted(tempers.items())},
        'persona': persona,
    }


def main(argv):
    check = '--check' in argv
    bad = 0
    OUT.mkdir(parents=True, exist_ok=True)
    for scene in SCENES:
        if not (SRC / scene).is_dir():
            continue
        doc = build(scene)
        text = json.dumps(doc, ensure_ascii=False, separators=(',', ':')) + '\n'
        path = OUT / f'{scene}.json'
        if check:
            if not path.exists() or path.read_text(encoding='utf-8') != text:
                print(f'build_tales: {path.relative_to(ROOT)} differs from a rebuild; run python3 tools/build_tales.py')
                bad = 1
            continue
        path.write_text(text, encoding='utf-8')
        n_personal = sum(len(v) for v in doc['personal'].values())
        print(f'{scene}: {len(doc["tales"])} library tales, {n_personal} personal for {len(doc["personal"])} people, '
              f'{len(doc["tellers"])} tellers; {len(doc["asks"])} questions, '
              f'{sum(len(v) for v in doc["personal_asks"].values())} personal for {len(doc["personal_asks"])} people; '
              f'{len(doc["life"])} life segments, {len(doc["life_of"])} with a story of their own; '
              f'{len(text) / 1024:.0f} KiB')
    return bad


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
