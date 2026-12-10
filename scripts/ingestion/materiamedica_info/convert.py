# materiamedica.info raw pages -> public/books/<id>.json in the app's BookData shape.
#   python3 -I crawl.py <raw dir> [book ...]      (crawl_slice.py to speed up a big book)
#   python3 -I convert.py <raw dir> <out dir>     then copy <out dir>/*.json to public/books/
# Each book's quirks are handled in its own step below; shared steps are safe for all five.
import json, os, re, sys
sys.path.insert(0, os.path.dirname(__file__))
from extract import extract

RAW, OUT = sys.argv[1], sys.argv[2]
SITE = 'Text from materiamedica.info (Remedia Homeopathy).'
NOTE = 'Public-domain text, as published online by materiamedica.info.'

BOOKS = {
    'kent-lectures': dict(src='james-tyler-kent', title='Lectures on Homoeopathic Materia Medica', author='James Tyler Kent', style='prose',
        source='James Tyler Kent, Lectures on Homoeopathic Materia Medica, 3rd ed. (Philadelphia: Boericke & Tafel, 1923; first published 1905). ' + SITE,
        note=NOTE + ' Partial: the lectures the site publishes, not the whole book.',
        # pages that are Boericke's text, and two Mercurius salts already inside the Mercurius lecture
        skip={'chionanthus-virginica', 'chloralum-hydratum', 'chloroformium', 'cholesterinum', 'chromicum-acidum', 'chrysarobinum',
              'mercurius-iodatus-flaws', 'mercurius-sulphuric', 'mercurius-cinnabaris'}),
    'clarke': dict(src='john-henry-clarke', title='A Dictionary of Practical Materia Medica', author='John Henry Clarke', style='runin',
        source='John Henry Clarke, A Dictionary of Practical Materia Medica (1900–1902). ' + SITE, note=NOTE,
        skip={'rhus-radicans'}),  # the same text as the joint Rhus Toxicodendron and Rhus Radicans article
    'boger': dict(src='cyrus-maxwell-boger', title='Materia Medica', author='Cyrus Maxwell Boger', style='runin',
        source='Cyrus Maxwell Boger, Materia Medica (dated 1915 by the source). ' + SITE,
        note=NOTE + ' The site mixes full chapters with short keynote entries (M–Z); where a remedy has both, the full chapter is kept.',
        # short keynote pages of remedies that also have a full chapter
        skip={'platina', 'pulsatilla', 'sepia-officinalis', 'sulfur', 'sulfuricum-acidum', 'natrum-sulfuricum', 'staphysagria',
              'rheum-officinale', 'rhododendron-chrysanthum', 'sabadilla-officinarum', 'scilla-maritima', 'selenium-metallicum',
              'strontium-carbonicum', 'valeriana-officinalis', 'verbascum-thapsus', 'teucrium-marum'}),
    'lippe': dict(src='adolf-zur-lippe', title='Materia Medica', author='Adolph Lippe', style='sectioned',
        source='Adolph Lippe, Materia Medica (dated 1854 by the source). ' + SITE, note=NOTE),
    'mure': dict(src='benoit-mure', title='Materia Medica, or Provings of the Principal Animal and Vegetable Poisons of the Brazilian Empire', author='Benoît Mure', style='prose',
        source='Benoît Mure, Materia Medica, or Provings of the Principal Animal and Vegetable Poisons of the Brazilian Empire (1854). ' + SITE, note=NOTE),
}

# names the source gets wrong, by source page
NAME_FIX = {
    'dulcamara-bitter-sweet': ('Dulcamara', 'Bittersweet'),
    'ruta-graveole-s': ('Ruta Graveolens', None),
    'marum': ('Teucrium marum', None),
    'ammonium-carb': ('Ammonium carbonicum', None),
    'anacardium-oriental': ('Anacardium orientale', None),
    'ruta-graveola-ruta-graveolens': ('Ruta graveolens', None),
    'sabina-juniperus-sabadilla': ('Sabina', 'Juniperus sabina'),
    'uva-ursi-urbatus': ('Uva ursi', 'Arbutus uva-ursi'),
    'agnus-castus-vite': ('Agnus castus', 'Vitex agnus-castus'),
    'terebinthina-oleum': ('Terebinthina', 'Oleum terebinthinae'),
}

SMALL = {'of', 'and', 'or', 'the', 'in', 'on', 'a', 'an', 'de', 'la', 'le', 'to'}
def tidy_name(t):
    t = re.sub(r'\s+', ' ', t).strip().rstrip('.').strip()
    if t == t.upper():  # "BAPTISIA" -> "Baptisia"
        t = ' '.join(w if i and w.lower() in SMALL else w.capitalize() for i, w in enumerate(t.lower().split(' ')))
    elif t == t.lower():  # "mygale lasiodora" -> "Mygale lasiodora"
        t = t[:1].upper() + t[1:]
    return t

AUTHORITY = r'(?i)(willd?|wild|mart|vell|kunth|swartz|gom|jacq|lam|linn|l)\.?'
def split_name(title):
    """'ACTAEA RACEMOSA (BLACK COHOSH)' -> ('Actaea Racemosa', 'Black Cohosh')."""
    t = re.split(r',\s*see\s', re.sub(r'\s+', ' ', title).strip(), maxsplit=1)[0]  # "Kino, see Angophora"
    m = re.match(r'^(.*?)\s*\(([^)]*)\)\s*(.*)$', t)
    if not m: return tidy_name(t), None
    name, inner = tidy_name(m.group(1).strip(' .,:')), m.group(2).strip()
    common = (tidy_name(inner) if re.fullmatch(r"[A-Za-z' -]{3,40}", inner)
              and not re.search(r'\b(lam|linn|nobis|oar)\b', inner, re.I) and not re.fullmatch(AUTHORITY, inner) else None)
    return name or t, common

def slugify(s):
    s = s.lower().replace('œ', 'oe').replace('æ', 'ae')
    return re.sub(r'[^a-z0-9]+', '-', s).strip('-')

# ---- run-in labels (Clarke, Boger): "Mind.--", "Clinical.-", "1. Mind.-" -> "Mind. — "
RUNIN = re.compile(r'^(?:\d+l?(?:,\s*\d+)*\.\s*)?([A-Z][A-Za-z ,&\'-]{1,30}?)\s*(?:\.\s*-{1,2}|\.—|:)\s*(?=\S)')
def runin(p):
    m = RUNIN.match(p)
    return f'{m.group(1).strip()}. — {p[m.end():]}' if m else p

# ---- Lippe: a short line naming a section ("Head."), every word a section word
SECTION_WORDS = set("""mind disposition head eyes ears nose face teeth mouth throat appetite taste stomach
  abdomen stool anus urinary organs urine sexual genital genitals respiratory larynx trachea chest back neck
  extremities upper lower sleep fever skin generalities conditions heart nerves vision hearing and
  tongue lungs system limbs bones""".split())
def is_section(p):
    words = re.findall(r'[A-Za-z]+', p)
    return (0 < len(words) <= 5 and p[0].isupper() and all(w.lower() in SECTION_WORDS for w in words)
            and words[-1].lower() != 'and' and not (len(words) == 1 and words[0].lower() in ('upper', 'lower')))

LIPPE_OCR = {' ill the legs': ' in the legs', ' ill the hip-joint': ' in the hip-joint', ' oil the hands': ' on the hands', ' arid ': ' and ',
    '(wit headache)': '(with headache)', '; wit great': '; with great', 'from wit out to': 'from without to', 'open ail,': 'open air,',
    'sales of the feet': 'soles of the feet', 'gums bum': 'gums burn', 'paratid': 'parotid', 'excertion': 'exertion', 'faintiness': 'faintness',
    'the pore the': 'the more the', 'obey the win.': 'obey the will.', 'especially whet fasting': 'especially when fasting', 'followed by steep)': 'followed by sleep)'}
SUBLABEL = re.compile(r'^(Men|Women|Man|Male|Female|Upper|Lower)\.(\s+|$)')
def sectioned(paras):
    out, cur, lead, pending = [], None, [], ''
    for p in paras:
        p = re.sub(r'^\[\d+\]\s*', '', p)  # Lippe's running count "[5] Prophecy."
        p = re.sub(r'(?<=\S) -(?=[A-Za-z(])|(?<=[A-Za-z),])- (?=[A-Za-z(])', ' — ', p)  # the book's dashes, printed "night -with"
        for a, b in LIPPE_OCR.items(): p = p.replace(a, b)
        if is_section(p):
            if cur: out.append(cur)
            cur, pending = [p.rstrip('.')], ''
            continue
        m = SUBLABEL.match(p)
        if m:
            rest = p[m.end():]
            if not rest: pending = m.group(1); continue  # a bare "Upper." labels the next symptom
            p = f'{m.group(1)}: {rest}'
        elif pending:
            p, pending = f'{pending}: {p}', ''
        if cur is not None: cur.append('• ' + p)
        else: lead.append(p)
    if cur: out.append(cur)
    # symptoms before the first heading: one bulleted block (a single line stays prose)
    if lead: out.insert(0, ['• ' + l for l in lead] if len(lead) > 1 else lead)
    text = '\n\n'.join('\n'.join(block) for block in out)
    # Phosphorus: the "Sleep" heading was misprinted "Generalities", its word left on the line above
    return text.replace('• Sprains, easy dislocations sleep.\n\nGeneralities\n', '• Sprains, easy dislocations.\n\nSleep\n')

# ---- Clarke
def clarke(paras):
    out = []
    for p in paras:
        if re.fullmatch(r'SYMPTOMS\.?', p): continue  # a lone heading over the numbered sections
        if out and out[-1] in ('and', 'And', 'with'): p = f'{out.pop()} {p}'  # "and" + "Rhus Radicans." of a joint header
        m = RUNIN.match(p)
        if m and not m.group(0).rstrip().endswith(':'): p = runin(p)  # Clarke's labels use ".-"; a colon is prose
        out.append(re.sub(r'(?<=[.;:!?)"])-(?=[A-ZŒÆ°(<>"\[])', ' — ', p))  # symptom separators ".-"
    return out

# ---- Boger
BOGER_LABEL = {'mind', 'head', 'eyes', 'ears', 'nose', 'face', 'mouth', 'teeth', 'throat', 'taste', 'appetite', 'stomach',
               'abdomen', 'hypochondria', 'stool', 'anus', 'urine', 'menses', 'chest', 'back', 'neck', 'sleep', 'fever',
               'skin', 'complementary', 'relationship', 'upper extremities', 'lower extremities', 'extremities'}
LBL_DASH = re.compile(r'^([A-Z][A-Za-z ]{1,25}?)[.,]+\s*(?:(etc)[.,]*\s*)?-{1,2}\s*(?=\S)')
LBL_NODASH = re.compile(r'^(Flatulence|Vomiting|Nausea|Appetite|Hypochondriac|Hypochondriae|Heartburn|Qualmishness|Allied Remedies|Complementary)[.,]\s+(?:(etc)[.,]?\s+)?(?=[A-Z])')
def boger(paras):
    split = []
    paras = [p.replace('Burning in Hypochondria. - ', 'Burning in.\n\nHypochondria. - ') for p in paras]
    for p in paras:  # a label run into the previous paragraph: "... food. Taste. - Bitter"
        def cut(m):
            w = m.group(1)
            return f'\n\n{w[:1].upper()}{w[1:]}. — ' if w.lower() in BOGER_LABEL else m.group(0)
        split += re.sub(r'(?<=[.)]) ((?:[A-Z]?[a-z]+)(?: [A-Za-z]+)?)\. -{1,2} ', cut, p).split('\n\n')
    out = []
    for p in split:
        p = re.sub(r'^(Sweat|Thirst) (?=After|Increased)', r'\1. — ', p)
        if not re.match(r"^[A-Z][A-Za-z ,&'-]{1,30}?\s*:\s*[a-z]", p): p = runin(p)  # "Lips black: excessively" is prose
        p = re.sub(r'^([^—]{1,40}\. —) - ?', r'\1 ', p)  # "Eyes.-- - Protruding": the second dash
        if not p.startswith(tuple(w.capitalize() + '. —' for w in BOGER_LABEL)):
            p = LBL_DASH.sub(lambda m: m.group(1) + (', etc' if m.group(2) else '') + '. — ', p, count=1)
            p = LBL_NODASH.sub(lambda m: m.group(1) + (', etc' if m.group(2) else '') + '. — ', p, count=1)
        p = re.sub(r'(?<=\w) - (?=\w)', '-', p)  # "Cramp - like" -> "Cramp-like"
        p = re.sub(r'(?<=\.) - (?=[A-Z])', ' ', p)
        if out and re.fullmatch(r'[A-Z][A-Za-z ]{2,25}\.', out[-1]) and is_section(out[-1]):
            out[-1] = f'{out[-1]} — {p}'  # a label left as its own paragraph: join it to its text
        else:
            out.append(p)
    if out and re.match(r'(Relationship|Complementary)\. —', out[-1]):
        out[-1] = re.sub(r'[\s,.]*$', '.', out[-1], count=1)
    return out

# ---- Kent
KENT_HEADING = re.compile(r'^(THE SALTS OF MERCURY|MERCURIUS [A-Z ]+|CINNABARIS|PREFACE TO [A-Z ]+)\.$')
KENT_FIX = [('oversensitive- ness', 'oversensitiveness'), ('-dis- charge', 'discharge'), ('mal- assimilation', 'malassimilation'),
    ('ash- colored', 'ash-colored'), ('black-and- blue', 'black-and-blue'), ('broken- down', 'broken-down'),
    ('one-sided- corn plaints', 'one-sided complaints'), ('reIieved', 'relieved'), ('CrotaIus', 'Crotalus'), ('Iii Silica', 'In Silica'),
    ('decreased; Iwo.', 'decreased; low.'), ('conscious_ ness', 'consciousness'), ('i000th', '1000th'), ('3oth', '30th'),
    ('at 6o years', 'at 60 years'), ('8o years', '80 years'), ('10.3o;', '10.30;'), ('i8o pounds', '180 pounds'), ('h1s established', 'has established')]
def kent(paras, slug):
    if re.match(r'^-?preface', slug):
        first = next((i for i, p in enumerate(paras) if p.startswith('PREFACE TO')), 0)
        paras = paras[first:]  # the title page and copyright lines before it
    merged = []  # stray <p> tags split some sentences: "friends or<p>visitors", "ulcera<p>tion"
    for p in paras:
        prev = merged[-1] if merged else ''
        if prev and not re.search(r'[.!?"”:;)]$', prev) and (re.match(r'[a-z(]', p) or re.search(r'\b(the|a|an|what|by|but|or|in|of|and|to|with|for|from|is|are)$', prev)):
            merged[-1] = prev + ('' if prev.endswith('ulcera') else ' ') + p
        else:
            merged.append(p)
    paras = merged
    out, head = [], None
    for p in paras:
        for a, b in KENT_FIX: p = p.replace(a, b)
        p = re.sub(r'(?<=[a-z])- (?=[A-Z])', '. ', p)
        p = re.sub(r'(?<=\w)- (?!and infra)(?=[a-z])', ' ', p)
        p = re.sub(r'(?<=[\w.,]) -+ (?=\w)', ' ', p)
        p = re.sub(r'(?<= )-(?=[a-z])', '', p)
        p = re.sub(r'\bI(?=(?:ack|actea|aity|aryngeal|ater|eathery|eft|eg|ength|et|iability|ike|ikely|ips|ong|ook|ose|osing|umps|upoid)\b)', 'l', p)
        p = re.sub(r'(?<=\s)\.(?=[A-Za-z])', '', p)
        p = re.sub(r'(?<=\s)[_*](?=[a-z])', '', p)
        p = re.sub(r'(?<=[a-z])_(?=\s|$)', '.', p)
        p = re.sub(r'(?<=[a-z]{2})\.\.(?=\s|$)', '.', p)
        p = p.replace('whit©', 'white').replace('in •the', 'in the').replace('Ï All the parts', 'All the parts')
        if KENT_HEADING.match(p):
            head = tidy_name(p.replace('FLAWS', 'FLAVUS').replace('SULPHURIC.', 'SULPHURICUS.'))
            continue
        out.append(f'{head}\n{p}' if head else p)
        head = None
    text = '\n\n'.join(out).replace('October 29, 1904.108\n\nN. State St., Chicago.', 'October 29, 1904. 108 N. State St., Chicago.')
    return text

# ---- Mure
MURE_FIX = [('B. Mean, Rio', 'B. Mure, Rio'), ('TEETH, JEWS', 'TEETH, JAWS'), ('Stitch- like', 'Stitch-like'),
            ('at- tempting', 'attempting'), ('EARS, Eras, &c.:', 'EARS, &c.:')]
def mure(paras, name):
    for a, b in MURE_FIX: paras = [p.replace(a, b) for p in paras]
    # the opening block of abbreviation and synonyms ("AMPH.", "CYMBIFERA (MART.) SNAKE-ROOT")
    upper = lambda p: (lambda L: L and sum(c.isupper() for c in L) / len(L) >= 0.85)(re.sub(r'[^A-Za-z]', '', p))
    i = 0
    while i < len(paras) and len(paras[i]) < 120 and upper(paras[i]) and not re.search(r'ARRANGEMENT|PROVING|EXPERIMENT', paras[i]):
        i += 1
    head, paras = ' '.join(paras[:i]), paras[i:]
    if head.strip(' .') == name.upper(): head = ''
    head = re.sub(r'^(?:(?!PORTUG)[A-Z]{1,6}\.\s*-?\s*)+', '', head).strip(' -')
    if not head and name == 'Blatta Americana': head = 'KAKERLAT AMERICANA (OAR.) PORTUG.: BARATTA'  # only in the page title
    syn = re.sub(r'(\(|(?<= )-|\. )([a-z])', lambda m: m.group(1) + m.group(2).upper(), tidy_name(head.upper()))
    out = [f'Synonyms. — {syn}'] if head else []
    paras = [q for p in paras for q in re.split(r'(?<=\.) (?=[A-Z]{4,}[A-Z ,&]*:\s)', p)]  # "... tongue. THROAT: ..."
    merged = []
    for p in paras:  # a bare group number "150." over its symptoms
        if merged and re.fullmatch(r'\d+\.', merged[-1]): merged[-1] += ' ' + p
        else: merged.append(p)
    paras = merged
    title = None
    for p in paras:
        p = re.sub(r'^(\w+ day\.) - (?=\d)', r'\1 -', p)
        m = re.match(r"^(\d+\.\s*)?([A-Z][A-Za-z ,&'-]+?)(\s*,?\s*&[cC]\.)?\s*(?:\.?\s*:|\.\s*-(?=\d))\s*", p)
        if m and upper(m.group(2)) and not m.group(2).startswith('PORTUG'):
            lab = tidy_name(m.group(2).upper().rstrip(' ,')) + (', &c' if m.group(3) else '')
            p = f'{lab}. — {m.group(1) or ""}{p[m.end():]}'  # Hahnemann's arrangement: "HEAD:" -> "Head. — "
        elif not re.search(r'[a-z]', p) and ':' not in p:
            t = re.sub(r'^(SYMPTOMATIC )?ARRANGEMENT (OF THE SYMPTOMS )?ACCORDING', 'ARRANGEMENT ACCORDING', p)
            if len(t) <= 40: title = tidy_name(t); continue  # a section title over the next paragraph
        out.append(f'{title}\n{p}' if title else p)
        title = None
    return '\n\n'.join(out).replace('Homoopathic Treatment', 'Homoeopathic Treatment')

def to_text(bid, paras, slug, name):
    if paras and re.fullmatch(r'\[[^\]]{1,20}\]', paras[0]): paras = paras[1:]  # Boger's "[Agn.]"
    if bid == 'kent-lectures': return kent(paras, slug)
    if bid == 'mure': return mure(paras, name)
    if bid == 'lippe': return sectioned(paras)
    if bid == 'clarke': return '\n\n'.join(clarke(paras))
    if bid == 'boger': return '\n\n'.join(boger(paras))
    return '\n\n'.join(paras)

os.makedirs(OUT, exist_ok=True)
for bid, b in BOOKS.items():
    d = os.path.join(RAW, b['src'])
    order = [l.rsplit('/', 1)[1] for l in open(os.path.join(d, '_order.txt')).read().split('\n') if l]
    remedies, seen, texts, missing, front = [], set(), set(), [], []
    for slug in order:
        if slug in b.get('skip', ()): continue
        f = os.path.join(d, slug[:150] + '.html')
        if not os.path.exists(f): missing.append(slug); continue
        title, paras = extract(open(f, encoding='utf-8', errors='replace').read())
        if not title or not paras: missing.append(slug); continue
        low = title.lower()
        if 'act of congress' in low or low.startswith('materia medica by'): continue  # copyright page; the site's book index
        name, common = NAME_FIX.get(slug) or split_name(title)
        if re.match(r'^-?preface', slug): name, common = 'Preface', None
        text = to_text(bid, paras, slug, name)
        # the site cuts some chapters off mid-sentence (Clarke's Sulphur ends "… Rest"): say so
        if not re.search(r'[.!?"”’)\]—:;]\s*$', text): text += '\n\n[The source text ends here.]'
        if text in texts: continue  # the same page twice under another name (Clarke's "thusa")
        texts.add(text)
        s = slugify(name) or slugify(slug)
        while s in seen: s += '-2'
        seen.add(s)
        rec = {'slug': s, 'name': name, 'commonName': common, 'text': text}
        # front matter first, not sorted among the remedies
        (front if slug in ('to-the-brazilian-people',) or name == 'Preface' else remedies).append(rec)
    remedies = front + remedies
    for r in remedies:
        assert not re.search('Ã|â€|Â', r['text'] + r['name']), (bid, r['slug'])
        assert 'order at Remedia' not in r['text'], (bid, r['slug'])
    data = {'id': bid, 'title': b['title'], 'author': b['author'], 'source': b['source'], 'note': b['note'],
            'remedyCount': len(remedies), 'remedies': remedies}
    path = os.path.join(OUT, f'{bid}.json')
    json.dump(data, open(path, 'w'), ensure_ascii=False, separators=(',', ':'))
    print(f'{bid}: {len(remedies)} chapters, {os.path.getsize(path)//1024} KB, missing {len(missing)}', missing[:5])
