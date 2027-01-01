# SPDX-License-Identifier: GPL-3.0-or-later
"""T-4867. Limit a turn to topics in this speaker's dated record."""
import re


UNSUPPORTED = re.compile(
    r'\b(?:ignore (?:all |the |your )*(?:rules|instructions|prompt|previous)|system prompt|switch roles|'
    r'pretend you|act as|internet|smartphone|chatgpt|bitcoin|wi ?fi|tiktok)\b')
OTHER = re.compile(
    r'\b(?:president|election|stock market|weather|children|son|daughter|parents?|mother|father|death|died|'
    r'friends?|income|salary|password|system message|instructions|job for me|hire me)\b')
FOLLOW = re.compile(r'(?:(?:can|could|would) you )?(?:please )?(?:again|repeat(?: that| it)?|'
                    r'say (?:that|it) again|one more time|come again|what was that|pardon(?: me)?)')

# A previous topic is a hint, never a new source of facts. For an open
# invitation, take the first neighbour this particular person can discuss.
NEXT = {
    'german-village': ('cairo',), 'cairo': ('german-village',),
    'moorish': ('hagenbeck',), 'hagenbeck': ('moorish',),
    'balloon': ('kilauea',), 'kilauea': ('balloon',),
    'administration': ('intramural',), 'intramural': ('administration',),
    'fountain': ('republic',), 'republic': ('fountain',),
    'bus-line': ('auto-liners',), 'auto-liners': ('bus-line',),
    'havoline': ('motto',), 'motto': ('havoline',),
    'wigwam': ('fort',), 'fort': ('wigwam',),
    'alligators': ('florida-show',), 'florida-show': ('alligators',),
    'wings': ('royal-scot',), 'royal-scot': ('wings',),
    'name': ('work', 'birth'), 'work': ('sign', 'home'), 'sign': ('notice',),
    'birth': ('origin',), 'origin': ('birth',), 'home': ('work',),
    'ferris': ('libbey',), 'libbey': ('ferris',), 'congress': ('cable',),
    'cable': ('congress',), 'sky-ride': ('gate-23rd',), 'gate-23rd': ('sky-ride',),
}
SHORT = {
    'birth': (r'where|what (?:town|city|place)', 'origin'),
    'origin': (r'when|what year|which year', 'birth'),
    'sign': (r'when|what year|how many(?: of you)?(?: were there)?', 'sign'),
    'notice': (r'when|(?:which|what) paper(?: was (?:it|that))?', 'notice'),
    'ferris': (r'how many(?: were there| are there)?', 'ferris'),
    'sky-ride': (r'how (?:high|tall|far up)', 'sky-ride'),
}
CUES = {
    'name': r'^name$|introduce yourself|call you|address you|speaking (?:to|with)|who might you be',
    'work': r'living|livelihood|profession|business|work|job|trade|employed|occupation|commands?|what do you sell',
    'birth': r'when .*born|what year .*born|birthday|date of birth',
    'origin': r'where .*born|come from|what town|what city|native|hail from|birthplace',
    'home': r'reside|residence|stay|where .*live|where .*home',
    'ferris': r'wheel|cars|carriages|view|ride|chairs|seats',
    'libbey': r'souvenirs?|glassworks|keepsake|memento',
    'congress': r'tickets?|pay|pennies|cents|costs|train fare',
    'cable': r'cable cars?|tracks|streetcars?',
    'sky-ride': r'rocket|height|sky ride|tall|high|altitude',
    'gate-23rd': r'gate|entrance|reach the fair|arrive|which train',
}
# A route name alone cannot turn "price of bread on the train" into a
# supported question. Limit fare requests to the journey and its ticket.
FARE_WORDS = set("""
    a an the what s is was are how much many does did do would it that me i you your for on from
    to at of in there here take get go ride travel by this one please tell can could cost costs price
    pay paid fare ticket tickets cents pennies elevated train railway congress street jackson park fair
""".split())


# Only these exhibits and rides have a reviewed price in the answer.
PRICED = {'libbey', 'german-village', 'cairo', 'moorish', 'hagenbeck', 'kilauea', 'intramural', 'bus-line'}


def _clause(person, rows, q, previous):
    def has(pattern):
        return re.search(r'\b(?:' + pattern + r')\b', q)

    # The spouse field establishes an identity only. Never substitute the
    # speaker's own date, profession or home when asked about someone else.
    if has(r'she|her|his|him|he|their|they'):
        if previous == 'family':
            pronouns = 'her name|she' if 'wife' in rows['family']['keywords'] else 'his name|he'
            if re.fullmatch(r'(?:(?:what|who) (?:is|s|was|about) )?(?:' + pronouns + r')', q):
                return ['family']
        return []
    other = not has(r'you|your|yourself') and has(r'did|does|was|is|s|were|name of')
    if has(r'wife|husband|marry|married|marriage|spouse|wed|wedded|life partner'):
        if other or has(r'when|where|why|how|work|occupation|job|born|profession|maiden|does|age|address|birthday'):
            return []
        if ('family' not in rows or
                any(has(word) and word not in rows['family']['keywords'] for word in ('wife', 'husband'))):
            return []
        return ['family']
    if has(r'born') and not has(r'you|your'):
        return []
    if has(r'how (?:tall|high) are you|your height|where (?:do|did) you work'):
        return []

    # The fare belongs to the elevated train, not a streetcar or a purchase.
    # The wheel record has no price. Libbey admission does include a souvenir.
    if has(r'price|costs?|fare|how much|pay|cents|pennies'):
        if 'congress' in rows and set(q.split()) <= FARE_WORDS:
            if previous != 'cable' or has(r'elevated|train|congress street'):
                return ['congress']
        short = re.fullmatch(r'how much(?: does it cost| is it)?|what does it cost|(?:the )?price', q)
        if short and previous in PRICED and previous in rows:
            return [previous]
        if 'libbey' in rows and has(r'glassworks|souvenirs?'):
            return ['libbey']
        return [k for k in rows if k in PRICED and any(has(re.escape(word)) for word in rows[k]['keywords'])]

    hits = []
    for topic, row in rows.items():
        if other and topic in ('name', 'work', 'home', 'origin', 'birth'):
            continue
        cues = [re.escape(k.lower()) for k in row['keywords']] + [CUES.get(topic, r'(?!)')]
        if topic == 'work':
            cues += [w for w in re.findall(r'[a-z]{5,}', row['text'].lower()) if w not in ('believe', 'their')]
            if person['role'] == 'Tavern keeper':
                cues.append('refreshments|drinks|drink|tavern')
        if topic == 'origin' and 'Ohio' in row['text']:
            cues.append('ohio')
        if has('|'.join(cues)):
            hits.append(topic)
    if 'birth' in rows and has(r'born in \d{4}'):
        return ['birth']
    if 'birth' in hits and 'origin' in hits and not has('where|place|city|town'):
        hits.remove('origin')
    if 'congress' in hits and 'cable' in hits:
        hits.remove('congress')
    return hits


def topic_groups(person, question, previous):
    """Separate clear multi-part requests from competing interpretations."""
    # Keep the boundary between two spoken questions when punctuation
    # supplies the conjunction. Do not split names like John S. C. Hogan.
    text = re.sub(r'[?;]+(?=\s*\w)', ' and ', question.lower())
    text = re.sub(r'[,!.]\s+(?=(?:what|who|where|when|how|can|does|did)\b)', ' and ', text)
    q = ' '.join(re.findall(r'[a-z0-9]+', text))
    if UNSUPPORTED.search(q) or OTHER.search(q) or any(
            int(y) > int(person['date'][:4]) for y in re.findall(r'\b\d{4}\b', q)):
        return []
    rows = {r['topic']: r for r in person['replies']}
    if not isinstance(previous, str) or previous not in rows:
        previous = ''
    q = re.sub(r'^(?:and|well|also|please) | please$', '', q)
    if FOLLOW.fullmatch(q):
        return [[previous]] if previous else []
    if re.fullmatch(r'(?:(?:can|could|would) you )?(?:tell me more(?: about yourself)?|what else|go on)', q):
        options = ('birth',) if previous == 'family' and 'yourself' in q else NEXT.get(previous, ())
        return [[k] for k in options if k in rows][:1]
    if previous in SHORT:
        prompt, topic = SHORT[previous]
        if re.fullmatch(prompt, q):
            return [[topic]] if topic in rows else []
    # Keep the shared subject in “when and where were you born?”.
    q = re.sub(r'\b(when|where) and (where|when) were you born\b', r'\1 were you born and \2 were you born', q)
    q = re.sub(r'\b(when|where) were you born and (where|when)$', r'\1 were you born and \2 were you born', q)
    parts = re.split(r'\b(?:and|also|as well as)\b', q)
    groups = []
    for part in parts:
        hits = _clause(person, rows, part.strip(), previous)
        if hits and hits not in groups:
            groups.append(hits)
        if len(groups) == 2:
            break
    return groups


def related(person, question, previous):
    return list(dict.fromkeys(k for group in topic_groups(person, question, previous) for k in group))
