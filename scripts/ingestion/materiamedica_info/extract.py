# One materiamedica.info chapter page -> (title, paragraphs). Shop button and site chrome removed.
import html, re, sys
def extract(s):
    m = re.search(r'<h1>(.*?)</h1>(.*?)</main>', s, flags=re.S)
    if not m: return None, []
    title = html.unescape(re.sub(r'<[^>]+>', '', m.group(1))).strip()
    body = m.group(2)
    body = re.sub(r'<!--.*?-->', '', body, flags=re.S)
    body = re.sub(r'<a[^>]*order-button[^>]*>.*?</a>', '', body, flags=re.S)
    body = re.sub(r'<script.*?</script>', '', body, flags=re.S)
    body = re.sub(r'(?i)<br\s*/?>|</?p[^>]*>|</?div[^>]*>|</?h[2-6][^>]*>|</?li[^>]*>|</?tr[^>]*>', '\n\n', body)
    text = html.unescape(re.sub(r'<[^>]+>', '', body)).replace('\xa0', ' ')
    paras = [re.sub(r'[ \t\r\n]+', ' ', p).strip() for p in re.split(r'\n\s*\n', text)]
    return title, [p for p in paras if p]
if __name__ == '__main__':
    t, ps = extract(open(sys.argv[1], encoding='utf-8', errors='replace').read())
    print('TITLE:', t); print(len(ps), 'paras')
    for p in ps[: int(sys.argv[2]) if len(sys.argv) > 2 else 12]: print('¶', p[:300])
