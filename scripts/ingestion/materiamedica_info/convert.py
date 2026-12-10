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
              'mercurius-iodatus-flaws', 'mercurius-sulphuric'}),
    'clarke': dict(src='john-henry-clarke', title='A Dictionary of Practical Materia Medica', author='John Henry Clarke', style='runin',
        source='John Henry Clarke, A Dictionary of Practical Materia Medica (1900–1902). ' + SITE, note=NOTE),
    'boger': dict(src='cyrus-maxwell-boger', title='Materia Medica', author='Cyrus Maxwell Boger', style='runin',
        source='Cyrus Maxwell Boger, Materia Medica (dated 1915 by the source). ' + SITE,
        note=NOTE + ' The site mixes full chapters with short keynote entries (M–Z); where a remedy has both, the full chapter is kept.',
        # short keynote pages of remedies that also have a full chapter
        skip={'platina', 'pulsatilla', 'sepia', 'sulfur', 'sulfuricum-acidum', 'natrum-sulfuricum', 'staphysagria', 'rheum',
              'rhododendron', 'sabadilla', 'scilla', 'selenium', 'strontium', 'valeriana', 'verbascum'}),
    'lippe': dict(src='adolf-zur-lippe', title='Materia Medica', author='Adolph Lippe', style='sectioned',
        source='Adolph Lippe, Materia Medica (dated 1854 by the source). ' + SITE, note=NOTE),
    'mure': dict(src='benoit-mure', title='Materia Medica, or Provings of the Principal Animal and Vegetable Poisons of the Brazilian Empire', author='Benoît Mure', style='prose',
        source='Benoît Mure, Materia Medica, or Provings of the Principal Animal and Vegetable Poisons of the Brazilian Empire (1854). ' + SITE, note=NOTE),
}

# names the source gets wrong, by source page
NAME_FIX = {
    'dulcamara-bitter-sweet': ('Dulcamara', 'Bittersweet'),
    'ruta-graveole-s': ('Ruta Graveolens', None),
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
RUNIN = re.compile(r'^(?:\d+\.\s*)?([A-Z][A-Za-z ,&\'-]{1,30}?)\s*(?:\.\s*-{1,2}|\.—|:)\s*(?=\S)')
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

SUBLABEL = re.compile(r'^(Men|Women|Man|Male|Female|Upper|Lower)\.(\s+|$)')
def sectioned(paras):
    out, cur, lead, pending = [], None, [], ''
    for p in paras:
        p = re.sub(r'^\[\d+\]\s*', '', p)  # Lippe's running count "[5] Prophecy."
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
    return '\n\n'.join('\n'.join(block) for block in out)

# ---- Clarke
def clarke(paras):
    out = []
    for p in paras:
        if re.fullmatch(r'SYMPTOMS\.?', p): continue  # a lone heading over the numbered sections
        p = runin(p)
        out.append(re.sub(r'(?<=[.;:!?)"])-(?=[A-Z(<>"\[])', ' — ', p))  # symptom separators ".-"
    return out

# ---- Boger
BOGER_LABEL = {'mind', 'head', 'eyes', 'ears', 'nose', 'face', 'mouth', 'teeth', 'throat', 'taste', 'appetite', 'stomach',
               'abdomen', 'hypochondria', 'stool', 'anus', 'urine', 'menses', 'chest', 'back', 'neck', 'sleep', 'fever',
               'skin', 'complementary', 'relationship', 'upper extremities', 'lower extremities', 'extremities'}
LBL_DASH = re.compile(r'^([A-Z][A-Za-z ]{1,25}?)[.,]+\s*(?:(etc)[.,]*\s*)?-{1,2}\s*(?=\S)')
LBL_NODASH = re.compile(r'^(Flatulence|Vomiting|Nausea|Appetite|Hypochondriac|Hypochondriae|Heartburn|Qualmishness|Allied Remedies|Complementary)[.,]\s+(?:(etc)[.,]?\s+)?(?=[A-Z])')
def boger(paras):
    split = []
    for p in paras:  # a label run into the previous paragraph: "... food. Taste. - Bitter"
        def cut(m):
            w = m.group(1)
            return f'\n\n{w[:1].upper()}{w[1:]}. — ' if w.lower() in BOGER_LABEL else m.group(0)
        split += re.sub(r'(?<=[.)]) ((?:[A-Z]?[a-z]+)(?: [A-Za-z]+)?)\. -{1,2} ', cut, p).split('\n\n')
    out = []
    for p in split:
        p = runin(p)
        if not p.startswith(tuple(w.capitalize() + '. —' for w in BOGER_LABEL)):
            p = LBL_DASH.sub(lambda m: m.group(1) + (', etc' if m.group(2) else '') + '. — ', p, count=1)
            p = LBL_NODASH.sub(lambda m: m.group(1) + (', etc' if m.group(2) else '') + '. — ', p, count=1)
        p = re.sub(r'(?<=\w) - (?=\w)', '-', p)  # "Cramp - like" -> "Cramp-like"
        if out and re.fullmatch(r'[A-Z][A-Za-z ]{2,25}\.', out[-1]) and is_section(out[-1]):
            out[-1] = f'{out[-1]} — {p}'  # a label left as its own paragraph: join it to its text
        else:
            out.append(p)
    return out

# ---- Kent
KENT_HEADING = re.compile(r'^(THE SALTS OF MERCURY|MERCURIUS [A-Z ]+|CINNABARIS|PREFACE TO [A-Z ]+)\.$')
def kent(paras, slug):
    if re.match(r'^-?preface', slug):
        first = next((i for i, p in enumerate(paras) if p.startswith('PREFACE TO')), 0)
        paras = paras[first:]  # the title page and copyright lines before it
    out, head = [], None
    for p in paras:
        p = p.replace('whit©', 'white').replace('in •the', 'in the').replace('Ï All the parts', 'All the parts')
        if KENT_HEADING.match(p):
            head = tidy_name(p.replace('FLAWS', 'FLAVUS').replace('SULPHURIC.', 'SULPHURICUS.'))
            continue
        out.append(f'{head}\n{p}' if head else p)
        head = None
    text = '\n\n'.join(out).replace('October 29, 1904.108\n\nN. State St., Chicago.', 'October 29, 1904. 108 N. State St., Chicago.')
    return text

# ---- Mure
def mure(paras, name):
    # the opening block of abbreviation and synonyms ("AMPH.", "CYMBIFERA (MART.) SNAKE-ROOT")
    upper = lambda p: (lambda L: L and sum(c.isupper() for c in L) / len(L) >= 0.85)(re.sub(r'[^A-Za-z]', '', p))
    i = 0
    while i < len(paras) and len(paras[i]) < 120 and upper(paras[i]) and not re.search(r'ARRANGEMENT|PROVING|EXPERIMENT', paras[i]):
        i += 1
    head, paras = ' '.join(paras[:i]), paras[i:]
    if head.strip(' .') == name.upper(): head = ''
    head = re.sub(r'^(?:(?!PORTUG)[A-Z]{1,6}\.\s*-?\s*)+', '', head).strip(' -')
    out = [f'Synonyms. — {tidy_name(head)}'] if head else []
    title = None
    for p in paras:
        m = re.match(r"^(\d+\.\s*)?([A-Z][A-Za-z ,&'-]+?)(\s*,?\s*&c\.)?\s*:\s*", p)
        if m and upper(m.group(2)) and not m.group(2).startswith('PORTUG'):
            lab = tidy_name(m.group(2).upper().rstrip(' ,')) + (', &c' if m.group(3) else '')
            p = f'{lab}. — {m.group(1) or ""}{p[m.end():]}'  # Hahnemann's arrangement: "HEAD:" -> "Head. — "
        elif not re.search(r'[a-z]', p) and ':' not in p:
            t = re.sub(r'^(SYMPTOMATIC )?ARRANGEMENT (OF THE SYMPTOMS )?ACCORDING', 'ARRANGEMENT ACCORDING', p)
            if len(t) <= 40: title = tidy_name(t); continue  # a section title over the next paragraph
        out.append(f'{title}\n{p}' if title else p)
        title = None
    return '\n\n'.join(out)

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
