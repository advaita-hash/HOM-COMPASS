# Fetch every n-th page (offset k) of one book's saved page list, skipping pages already saved.
import os, sys, time, urllib.request
OUT, book, k, n = sys.argv[1], sys.argv[2], int(sys.argv[3]), int(sys.argv[4])
BASE = 'https://www.materiamedica.info'
def get(url, tries=4):
    for i in range(tries):
        try:
            req = urllib.request.Request(url, headers={'User-Agent': 'Mozilla/5.0 (book import for a study app)'})
            with urllib.request.urlopen(req, timeout=60) as r: return r.read().decode('utf-8', 'replace')
        except Exception as e:
            print('retry', url, e, flush=True); time.sleep(3 * (i + 1))
    raise RuntimeError(url)
d = os.path.join(OUT, book)
links = [l for l in open(os.path.join(d, '_order.txt')).read().split('\n') if l]
for i, h in enumerate(links):
    if i % n != k: continue
    f = os.path.join(d, h.rsplit('/', 1)[1][:150] + '.html')
    if os.path.exists(f): continue
    html = get(BASE + h); open(f + '.part', 'w').write(html); os.replace(f + '.part', f); time.sleep(0.3)
print('DONE', book, k, flush=True)
