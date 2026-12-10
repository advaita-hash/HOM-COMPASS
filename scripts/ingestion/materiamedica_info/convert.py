# materiamedica.info raw pages -> public/books/<id>.json in the app's BookData shape.
# Usage: python3 -I convert.py <raw dir> <out dir>
import json, os, re, sys
sys.path.insert(0, os.path.dirname(__file__))
from extract import extract

RAW, OUT = sys.argv[1], sys.argv[2]

BOOKS = {
    'kent-lectures': dict(src='james-tyler-kent', title='Lectures on Homoeopathic Materia Medica', author='James Tyler Kent',
        source='James Tyler Kent, Lectures on Homoeopathic Materia Medica, 3rd ed. (Philadelphia: Boericke & Tafel, 1923; first published 1905). Text from materiamedica.info (Remedia Homeopathy).', style='prose'),
    'clarke': dict(src='john-henry-clarke', title='A Dictionary of Practical Materia Medica', author='John Henry Clarke',
        source='John Henry Clarke, A Dictionary of Practical Materia Medica (1900–1902). Text from materiamedica.info (Remedia Homeopathy).', style='runin'),
    'boger': dict(src='cyrus-maxwell-boger', title='Materia Medica', author='Cyrus Maxwell Boger',
        source='Cyrus Maxwell Boger, Materia Medica (dated 1915 by the source). Text from materiamedica.info (Remedia Homeopathy).', style='runin'),
    'lippe': dict(src='adolf-zur-lippe', title='Materia Medica', author='Adolph Lippe',
        source='Adolph Lippe, Materia Medica (dated 1854 by the source). Text from materiamedica.info (Remedia Homeopathy).', style='sectioned'),
    'mure': dict(src='benoit-mure', title='Materia Medica, or Provings of the Principal Animal and Vegetable Poisons of the Brazilian Empire', author='Benoît Mure',
        source='Benoît Mure, Materia Medica, or Provings of the Principal Animal and Vegetable Poisons of the Brazilian Empire (1854). Text from materiamedica.info (Remedia Homeopathy).', style='prose'),
}

SMALL = {'of', 'and', 'or', 'the', 'in', 'on', 'a', 'an', 'de', 'la', 'le'}
def tidy_name(t):
    t = re.sub(r'\s+', ' ', t).strip().rstrip('.').strip()
    if t.isupper() or t == t.upper():  # "BAPTISIA" -> "Baptisia"
        t = ' '.join(w if i and w.lower() in SMALL else w.capitalize() for i, w in enumerate(t.lower().split(' ')))
        t = t.replace(' Of ', ' of ')
    elif t == t.lower():  # "mygale lasiodora" -> "Mygale lasiodora"
        t = t[:1].upper() + t[1:]
    return t

def split_name(title):
    """'ACTAEA RACEMOSA (BLACK COHOSH)' -> ('Actaea Racemosa', 'Black Cohosh')."""
    t = re.sub(r'\s+', ' ', title).strip()
    m = re.match(r'^(.*?)\s*\(([^)]*)\)\s*(.*)$', t)
    if not m: return tidy_name(t), None
    name, inner = tidy_name(m.group(1).strip(' .,:')), m.group(2).strip()
    common = tidy_name(inner) if re.fullmatch(r"[A-Za-z' -]{3,40}", inner) and not re.search(r'\b(lam|linn|nobis|oar)\b', inner, re.I) else None
    return name or t, common

def slugify(s):
    s = s.lower().replace('œ', 'oe').replace('æ', 'ae')
    return re.sub(r'[^a-z0-9]+', '-', s).strip('-')

# a run-in label: "Mind.--", "Clinical.-", "1. Mind.-", "Hypochondriac:"
RUNIN = re.compile(r'^(?:\d+\.\s*)?([A-Z][A-Za-z ,&\'-]{1,30}?)\s*(?:\.\s*-{1,2}|\.—|:)\s*(?=\S)')
def runin(p):
    m = RUNIN.match(p)
    if not m: return p
    return f'{m.group(1).strip()}. — {p[m.end():]}'

# Lippe: a short line naming a section ("Mind and Disposition.", "Head."), every word a
# section word: "Ecstasy." or "Sour eructations." are symptoms, not headings
SECTION_WORDS = set("""mind disposition head eyes ears nose face teeth mouth throat appetite taste stomach
  abdomen stool anus urinary organs urine sexual genital genitals respiratory larynx trachea chest back neck
  extremities upper lower sleep fever skin generalities conditions heart nerves vision hearing and""".split())
def is_section(p):
    words = re.findall(r"[A-Za-z]+", p)
    return 0 < len(words) <= 5 and p[0].isupper() and all(w.lower() in SECTION_WORDS for w in words) and words[-1].lower() != 'and'
def sectioned(paras):
    out, cur = [], None
    for p in paras:
        p = re.sub(r'^\[\d+\]\s*', '', p)  # Lippe's running count "[5] Prophecy."
        if is_section(p):
            if cur: out.append(cur)
            cur = [p.rstrip('.')]
        elif cur is not None:
            cur.append('• ' + p)
        else:
            out.append([p])
    if cur: out.append(cur)
    return '\n\n'.join('\n'.join(block) for block in out)

def to_text(paras, style):
    if paras and re.fullmatch(r'\[[^\]]{1,20}\]', paras[0]): paras = paras[1:]  # Boger's "[Agn.]"
    if style == 'sectioned': return sectioned(paras)
    if style == 'runin': paras = [runin(p) for p in paras]
    return '\n\n'.join(paras)

os.makedirs(OUT, exist_ok=True)
for bid, b in BOOKS.items():
    d = os.path.join(RAW, b['src'])
    order = [l.rsplit('/', 1)[1] for l in open(os.path.join(d, '_order.txt')).read().split('\n') if l]
    remedies, seen, missing = [], set(), []
    for slug in order:
        f = os.path.join(d, slug[:150] + '.html')
        if not os.path.exists(f): missing.append(slug); continue
        title, paras = extract(open(f, encoding='utf-8', errors='replace').read())
        if not title or not paras: missing.append(slug); continue
        if 'act of congress' in title.lower(): continue  # the copyright page, not a chapter
        name, common = split_name(title)
        if re.match(r'^-?preface', slug): name, common = 'Preface', None
        s = slugify(name) or slugify(slug)
        while s in seen: s += '-2'
        seen.add(s)
        remedies.append({'slug': s, 'name': name, 'commonName': common, 'text': to_text(paras, b['style'])})
    data = {'id': bid, 'title': b['title'], 'author': b['author'], 'source': b['source'],
            'note': 'Public-domain text, as published online by materiamedica.info.',
            'remedyCount': len(remedies), 'remedies': remedies}
    path = os.path.join(OUT, f'{bid}.json')
    json.dump(data, open(path, 'w'), ensure_ascii=False, separators=(',', ':'))
    print(f'{bid}: {len(remedies)} chapters, {os.path.getsize(path)//1024} KB, missing {len(missing)}', missing[:5])
