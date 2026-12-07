#!/usr/bin/env python3
"""Textbook PDF -> JSON of paragraphs, each with its chapter and heading path.

    python3 scripts/textbook/extract.py book.pdf out.json [first_page last_page]

Needs poppler (pdftotext, pdftohtml). The words come from `pdftotext
-bbox-layout`, which reads the text correctly and gives each word a box; the
fonts come from `pdftohtml -xml` (family, size, colour, bold), matched to the
words by position. Headings are recognised by font, so the rules in STYLE fit
one book's design: this one is Harsh Mohan, Textbook of Pathology. A book set
differently needs its own STYLE rules.

The output holds the book's text. Keep it out of the public repository.
"""
import html
import json
import re
import subprocess
import sys
import tempfile
import unicodedata

# Headings are coloured (each section of the book has its own colour); body text
# is near-black, and figure references inside sentences are teal.
LEVELS = 5
PLAIN = {'#000000', '#231f20', '#ffffff'}
FIG_REF = {'#009a91', '#009b90'}
SOFT = {'­', '­­', '-', ''}
ENDS_SENTENCE = re.compile(r'[.:;?!)\]]["”’]?$')


def style(el):
    """Heading level 1-5, 'lead' (bold run-in term), 'box', 'cap' or 'body'.

    Level 3 is split in two later: the book sets "THROMBOSIS" and, under it,
    "Definition and Effects" in the same font, told apart only by capitals.
    """
    if el is None:
        return 'body'
    family, size, colour, bold = el
    coloured = colour not in PLAIN and colour not in FIG_REF
    if 'Myriad' in family:
        if coloured and size >= 14:
            return 1 if size >= 18 else 2 if size >= 17 else 3
        return 'cap' if size <= 13 else 'box'
    if 'Utopia' in family and bold and colour not in FIG_REF:
        return 5 if coloured else 'lead'
    return 'body'


def xml_pages(pdf, first, last, tmp):
    """Per page: text boxes as (left, top, right, bottom, (family, size, colour, bold), text), in points."""
    subprocess.run(['pdftohtml', '-xml', '-i', '-q', '-f', str(first), '-l', str(last), pdf, f'{tmp}/x'], check=True)
    fonts, pages = {}, {}
    page = None
    for line in open(f'{tmp}/x.xml', encoding='utf8', errors='replace'):
        m = re.search(r'<page number="(\d+)"', line)
        if m:
            page = pages.setdefault(int(m[1]), [])
            continue
        m = re.search(r'<fontspec id="(\d+)" size="(\d+)" family="([^"]*)" color="([^"]*)"', line)
        if m:
            fonts[m[1]] = (m[3], int(m[2]), m[4])
            continue
        m = re.search(r'<text top="(-?\d+)" left="(-?\d+)" width="(\d+)" height="(\d+)" font="(\d+)">(.*)</text>', line)
        if m and page is not None:
            top, left, width, height = (int(m[i]) / 1.5 for i in range(1, 5))
            family, size, colour = fonts.get(m[5], ('', 0, ''))
            text = html.unescape(re.sub(r'<[^>]+>', '', m[6]))
            page.append((left, top, left + width, top + height, (family, size, colour, '<b>' in m[6]), text))
    return pages


def bbox_pages(pdf, first, last, tmp):
    """Per page: blocks, each a list of lines, each a list of [x0, y0, x1, y1, text]."""
    subprocess.run(['pdftotext', '-bbox-layout', '-f', str(first), '-l', str(last), pdf, f'{tmp}/b.html'], check=True)
    pages, n = {}, first - 1
    blocks = line = None
    for row in open(f'{tmp}/b.html', encoding='utf8', errors='replace'):
        if '<page ' in row:
            n += 1
            blocks = pages.setdefault(n, [])
        elif '<block ' in row:
            blocks.append([])
        elif '<line ' in row:
            line = []
            blocks[-1].append(line)
        else:
            m = re.search(r'<word xMin="([\d.-]+)" yMin="([\d.-]+)" xMax="([\d.-]+)" yMax="([\d.-]+)">(.*)</word>', row)
            if m:
                w = [float(m[1]), float(m[2]), float(m[3]), float(m[4]), html.unescape(m[5])]
                # "signifi" + "cance": a ligature (fi, fl, ff, Th) splits the word with no real gap
                if line and -1 < w[0] - line[-1][2] < 0.5 and abs(w[1] - line[-1][1]) < 2 and line[-1][4].strip() not in SOFT:
                    line[-1][2], line[-1][4] = w[2], line[-1][4] + w[4]
                else:
                    line.append(w)
    return pages


def clean(text):
    text = unicodedata.normalize('NFKC', text.replace('­', ''))
    return re.sub(r'\s+', ' ', text).strip()


def extract(pdf, first, last):
    with tempfile.TemporaryDirectory() as tmp:
        xml, bbox = xml_pages(pdf, first, last, tmp), bbox_pages(pdf, first, last, tmp)

    out, path, chapter, vocab = [], [None] * LEVELS, None, set()
    for words in (w for blocks in bbox.values() for b in blocks for ln in b for w in ln):
        vocab.add(words[4].strip('.,;:()').lower())

    for n in sorted(bbox):
        els = xml.get(n, [])
        # a chapter opens with its title set very large
        big = [e for e in els if 'Myriad' in e[4][0] and e[4][1] >= 30 and e[5].strip()]
        if big:
            title = clean(' '.join(e[5] for e in sorted(big, key=lambda e: (e[1], e[0]))))
            # a section's first chapter also carries "GENERAL PATHOLOGY Section I"
            title = re.sub(r'^(?:[A-Z]{2,}\s+)*Section [IVX]+\s+(?:[A-Z]{2,}\s+)*', '', title)
            # numbered chapters start where the printed page numbers do; front matter is chapter 0
            numbered = any(e[4][0] == 'Helvetica' and e[5].strip().isdigit() for e in els) or (chapter or {'n': 0})['n'] > 0
            chapter, path = {'n': (chapter or {'n': 0})['n'] + 1 if numbered else 0, 'title': title}, [None] * LEVELS
        label = next((e[5].strip() for e in els if e[4][0] == 'Helvetica' and e[4][3] and e[5].strip().isdigit()), None)

        def font_at(x, y):
            for l, t, r, b, f, _ in els:
                if l - 1 <= x <= r + 1 and t - 1 <= y <= b + 1 and r > l:
                    return f
            return None

        blocks = bbox[n]
        # soft and line-end hyphens are tiny blocks of their own, placed right
        # after the fragment they belong to: that fragment joins the next word
        marks = [b[0][0] for b in blocks if len(b) == 1 and len(b[0]) == 1 and b[0][0][4].strip() in SOFT]
        real = [b for b in blocks if not (len(b) == 1 and len(b[0]) == 1 and b[0][0][4].strip() in SOFT)]
        paras = []
        for b in real:
            ws = [w for ln in b for w in ln]
            x0, y0, x1 = min(w[0] for w in ws), min(w[1] for w in ws), max(w[2] for w in ws)
            text = ' '.join(w[4] for w in ws)
            if x1 < 42 or x0 > 570 or y0 > 770 or not re.search(r'\w', text):
                continue  # side and foot margins: running heads, page numbers, stamps
            ends = {id(ln[-1]) for ln in b if re.search(r'[A-Za-z]{2}-$', ln[-1][4])}  # "contain-" at a line end
            for w in ws:
                w.append(id(w) in ends or any(abs(m[0] - w[2]) < 2.5 and w[1] - 2 <= m[1] <= w[3] + 2 for m in marks))
            paras.append((x0, y0, x1, ws))
        # reading order: full-width blocks cut the page into bands; in a band, left column then right
        wide = sorted(p[1] for p in paras if p[2] - p[0] > 360)
        paras.sort(key=lambda p: (sum(y <= p[1] for y in wide), 0 if p[2] - p[0] > 360 else 1, p[0] > 300, p[1]))

        for x0, y0, x1, ws in paras:
            styles = [style(font_at((w[0] + w[2]) / 2, (w[1] + w[3]) / 2)) for w in ws]
            # glue hyphenated fragments
            toks, st, glue = [], [], False
            for w, s in zip(ws, styles):
                if glue:
                    a = toks[-1].rstrip('-')
                    # a hyphen that belongs to the word ("anti-inflammatory") is kept
                    known = lambda t: t.strip('.,;:()').lower() in vocab
                    toks[-1] = a + '-' + w[4] if not known(a + w[4]) and known(a + '-' + w[4]) else a + w[4]
                else:
                    toks.append(w[4])
                    st.append(s)
                glue = w[5]
            # leading heading words, then leading bold term, then the paragraph
            i = 0
            while i < len(st) and isinstance(st[i], int) and st[i] == st[0]:
                i += 1
            if i:
                heads = [(st[0], toks[:i])]
                if st[0] == 3:
                    # capitals first ("THROMBOSIS"), then any title-case sub-heading
                    k = 0
                    while k < i and toks[k].upper() == toks[k]:
                        k += 1
                    heads = [h for h in ((3, toks[:k]), (4, toks[k:i])) if h[1]]
                for level, words in heads:
                    path[level - 1] = clean(' '.join(words))
                    path[level:] = [None] * (LEVELS - level)
            j = i
            while j < len(st) and st[j] == 'lead':
                j += 1
            # a numbered run-in heading ("1. Fever occurs due to…") is also the paragraph's lead
            lead = clean(' '.join(toks[i:j])) or (path[4] if i and st[0] == 5 else None)
            body = clean(' '.join(toks[j:]))
            if not body:
                continue
            rest = [s for s in st[j:] if isinstance(s, str)] or ['body']
            kind = max(('body', 'box', 'cap'), key=lambda k: rest.count(k))
            # the paragraph this one may continue: the last body text, past any figure or box
            prev = next((p for p in reversed(out[-4:]) if p['kind'] == 'body'), None)
            if (prev and not i and not lead and kind == 'body' and prev['kind'] == 'body' and body[0].islower()
                    and (prev.get('_glue') or not ENDS_SENTENCE.search(prev['text']))
                    and prev['ch'] == (chapter or {}).get('n')):
                prev['text'] += ('' if prev.get('_glue') else ' ') + body  # a paragraph carried over a column or page
                prev['_glue'] = glue
                continue
            out.append({'page': label or f'pdf{n}', 'pdf': n, 'ch': (chapter or {}).get('n'), 'chapter': (chapter or {}).get('title'),
                        'path': [p for p in path if p], 'kind': kind, 'lead': lead, 'text': body, '_glue': glue})
    for i, p in enumerate(out):
        p.pop('_glue')
        p['i'] = i
    return out


if __name__ == '__main__':
    pdf, dest = sys.argv[1], sys.argv[2]
    first, last = (int(sys.argv[3]), int(sys.argv[4])) if len(sys.argv) > 4 else (1, 100000)
    blocks = extract(pdf, first, last)
    # self-check: if the STYLE rules don't fit this book, few paragraphs get a heading
    inside = [b for b in blocks if b['ch']]
    headed = sum(1 for b in inside if b['path']) / max(1, len(inside))
    if len(sys.argv) <= 4:  # a page range may hold no chapter opening
        assert inside, 'no chapter openings found: STYLE does not fit this book'
        assert headed > 0.9, f'only {headed:.0%} of paragraphs have a heading: STYLE does not fit this book'
    json.dump({'source': pdf.split('/')[-1], 'blocks': blocks}, open(dest, 'w'), ensure_ascii=False)
    print(len(blocks), 'paragraphs,', sum(len(b['text']) for b in blocks), 'characters')
