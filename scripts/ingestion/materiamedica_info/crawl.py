# Polite crawl of materiamedica.info books: index -> every chapter page, raw HTML saved.
import os, re, sys, time, urllib.request
OUT = sys.argv[1]
BASE = 'https://www.materiamedica.info'
BOOKS = sys.argv[2:] or ['benoit-mure', 'adolf-zur-lippe', 'cyrus-maxwell-boger', 'james-tyler-kent', 'john-henry-clarke']
def get(url, tries=4):
    for i in range(tries):
        try:
            req = urllib.request.Request(url, headers={'User-Agent': 'Mozilla/5.0 (book import for a study app; 1 request at a time)'})
            with urllib.request.urlopen(req, timeout=40) as r:
                return r.read().decode('utf-8', 'replace')
        except Exception as e:
            print('retry', url, e, flush=True); time.sleep(3 * (i + 1))
    raise RuntimeError(url)
for book in BOOKS:
    d = os.path.join(OUT, book); os.makedirs(d, exist_ok=True)
    idx = get(f'{BASE}/en/materia-medica/{book}/index')
    open(os.path.join(d, '_index.html'), 'w').write(idx)
    links = []
    for h in re.findall(r'href=["\']?(/en/materia-medica/' + re.escape(book) + r'/[^"\'#> ]+)', idx):
        if not h.endswith('/index') and h not in links: links.append(h)
    open(os.path.join(d, '_order.txt'), 'w').write('\n'.join(links))
    print(book, len(links), 'pages', flush=True)
    for n, h in enumerate(links):
        f = os.path.join(d, h.rsplit('/', 1)[1][:150] + '.html')
        if os.path.exists(f): continue
        html = get(BASE + h); open(f + '.part', 'w').write(html); os.replace(f + '.part', f); time.sleep(0.3)
        if n % 100 == 0: print(book, n, flush=True)
print('DONE', flush=True)
