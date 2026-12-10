# One materiamedica.info chapter page -> (title, paragraphs). Shop button and site chrome removed.
import html, re, sys

# UTF-8 that the site stored as cp1252 ("Ã˜" for "Ø", "Å’" for "Œ", "â€\x9d" for "”")
_CP1252_EXTRA = 'ŒœŠšŸŽžƒˆ˜–—‘’‚“”„†‡•…‰‹›€™'
_MOJIBAKE = re.compile('[\xc2-\xf4][\x80-\xbf' + _CP1252_EXTRA + ']{1,3}')

def _byte(c):
    try:
        return c.encode('cp1252')
    except UnicodeEncodeError:
        if ord(c) < 256: return bytes([ord(c)])  # the 5 bytes cp1252 leaves undefined (0x81, 0x8d, ...)
        raise

def _repair(m):
    s = m.group()
    for k in range(len(s), 1, -1):  # the longest run that decodes, then shorter
        try:
            return b''.join(_byte(c) for c in s[:k]).decode('utf-8') + s[k:]
        except (UnicodeEncodeError, UnicodeDecodeError):
            pass
    return s

def fix_mojibake(s):
    s = s.replace('Ã‘', '—')  # Boger's MacRoman em dash, encoded twice (one occurrence)
    return _MOJIBAKE.sub(_repair, s)

def extract(s):
    s = fix_mojibake(s)
    m = re.search(r'<h1>(.*?)</h1>(.*?)</main>', s, flags=re.S)
    if not m: return None, []
    title = html.unescape(re.sub(r'<[^>]+>', '', m.group(1))).strip()
    body = m.group(2)
    body = re.sub(r'<!--.*?-->', '', body, flags=re.S)
    body = re.sub(r'<a[^>]*order-button[^>]*>.*?</a>', '', body, flags=re.S)
    body = re.sub(r'<script.*?</script>', '', body, flags=re.S)
    body = re.sub(r'(?i)<br\s*/?>|</?p[^>]*>|</?div[^>]*>|</?h[2-6][^>]*>|</?li[^>]*>|</?tr[^>]*>', '\n\n', body)
    # only real tags: the books print "<" and ">" as worse/better signs ("< at night")
    text = html.unescape(re.sub(r'</?[A-Za-z][^<>]*>', '', body)).replace('\xa0', ' ')
    # Mure's proving symptoms come in tab-separated groups of five ("\t10. ...")
    text = re.sub(r'\t+\s*(?=(?:\d{1,4}|\d+O)[.,]\s)', '\n\n', text)
    paras = [re.sub(r'[ \t\r\n]+', ' ', p).strip() for p in re.split(r'\n\s*\n', text)]
    return title, [p for p in paras if p]

if __name__ == '__main__':
    t, ps = extract(open(sys.argv[1], encoding='utf-8', errors='replace').read())
    print('TITLE:', t); print(len(ps), 'paras')
    for p in ps[: int(sys.argv[2]) if len(sys.argv) > 2 else 12]: print('¶', p[:300])
    # self-checks
    assert fix_mojibake('Ã˜ Å’dema Ã©t') == 'Ø Œdema ét'
    assert fix_mojibake('caf\xe9 and S\xe3o') == 'caf\xe9 and S\xe3o'  # real accents stay
    assert extract('<h1>X</h1><p>worse < at night, better > in open air</p></main>')[1] == ['worse < at night, better > in open air']
