#!/usr/bin/env python3
"""Scanned textbook PDF (hidden OCR text layer) -> the same JSON as extract.py.

    python3 scripts/textbook/extract_scan.py book.pdf out.json [first_page last_page]

Needs poppler (pdftotext, pdftoppm). A scan's text layer has no fonts, so
headings are read from the page image instead: the colour of the ink under
each line. The rules fit Ananthanarayan and Paniker's Textbook of
Microbiology (10th ed.): headings are printed in each part's colour (capitals
for sections, title case for sub-sections), body text grey, chapter titles very
large and indented past the number box beside them (front matter is not
indented), a RECAP summary box and SHORT NOTES list at each chapter's end.
Another scan needs its own rules.

Printed page numbers come from the book's contents: each chapter's title is
matched to its contents line for the start page, because the OCR mangles the
page numbers in the running heads.

The output holds the book's text. Keep it out of the public repository.
"""
import collections
import difflib
import re
import subprocess
import sys
import tempfile

from extract import bbox_pages, clean

DPI = 72  # one pixel per point, so word boxes index the image directly
TOP, BOTTOM = 72, 748  # running heads above, page numbers below
SPLIT = [300]  # between the two columns
INDEX_SPLIT = [210, 395]  # the index has three
CONTENTS_END = 12  # the contents are on the pages before this one
ENDS_SENTENCE = re.compile(r'[.:;?!)\]]["”’]?$')
CAPTION = re.compile(r'^(?:F[il1]g(?:ure)?s?\.?|Table)\s*\d+\.\d+')


def ppm(path):
    data = open(path, 'rb').read()
    m = re.match(rb'P6\s+(\d+)\s+(\d+)\s+\d+\s', data)
    return int(m[1]), int(m[2]), data[m.end():]


def ink_colour(img, x0, y0, x1, y1):
    """'colour' when the ink under a box is printed in colour (not pen blue), else 'plain';
    and whether it sits on a tinted panel."""
    w, h, px = img
    light, dark = [], []
    for y in range(max(0, int(y0)), min(h, int(y1) + 1)):
        row = y * w
        for x in range(max(0, int(x0)), min(w, int(x1) + 1)):
            o = (row + x) * 3
            p = (px[o], px[o + 1], px[o + 2])
            (light if sum(p) >= 560 else dark).append(p)
    if not light:
        return 'plain', False
    # the median pixel, not the mean: coloured letters' fringes must not tint the paper
    bg = sorted(light, key=lambda p: max(p) - min(p))[len(light) // 2]
    tinted = max(bg) - min(bg) > 14  # the green panels: a chapter's outline and its SHORT NOTES
    ink = [p for p in dark if sum(p) < sum(bg) - 150]
    if len(ink) < 20:
        return 'plain', tinted
    # blue is the pen readers annotated the scan with
    coloured = sum(max(p) - min(p) > 40 and not (p[2] > p[0] + 20 and p[2] >= p[1]) for p in ink)
    return ('colour' if coloured > len(ink) * 0.4 else 'plain'), tinted


def heading_level(text):
    """0 for a section heading (capitals), 1 for a sub-heading (a few title-case words),
    None for a coloured label inside a figure."""
    letters = [c for c in text if c.isalpha()]
    if len(letters) < 3 or len(letters) < 0.75 * len(text.replace(' ', '')):
        return None
    if sum(c.isupper() for c in letters) >= 0.85 * len(letters):
        return 0
    return 1 if text[0].isupper() and len(text.split()) <= 8 else None


def contents_pages(pdf, first_body_page):
    """[(title, printed start page)] from the contents, in order. A line is kept when its
    page number is larger than the last one: the OCR garbles the chapter numbers."""
    text = subprocess.run(['pdftotext', '-layout', '-f', '1', '-l', str(first_body_page - 1), pdf, '-'],
                          capture_output=True, text=True).stdout
    out, last = [], 0
    for line in text.splitlines():
        m = re.match(r'^\W*\S*?\W*([A-Za-z].*?)\s+(\d{1,3})\s*$', line)
        if m and int(m[2]) > last:
            last = int(m[2])
            out.append((m[1], last))
    return out


def letters(s):
    return re.sub(r'[^a-z]', '', s.lower())


def match_contents(title, contents, after):
    """(chapter number, start page) of the contents line most like the title, among the
    few after chapter `after` (chapters come in order), or None."""
    like = lambda i: difflib.SequenceMatcher(None, letters(title), letters(contents[i][0])).ratio()
    near = range(after, min(len(contents), after + 4))
    best = max(near, key=like, default=None)
    return (best + 1, contents[best][1]) if best is not None and like(best) >= 0.5 else None


def lines_of(blocks, img, splits=SPLIT):
    """Text lines in reading order: [x0, y0, x1, y1, text, colour, column].

    Lines are rebuilt from word positions: the OCR layer splits pen-marked lines
    into scattered fragments. Words go to a column, then to the line their middle sits on.
    """
    words = [w for b in blocks for ln in b for w in ln if re.search(r'[A-Za-z0-9]', w[4])]  # pen marks OCR as stray punctuation
    rows = []
    # big type (a chapter title) runs across the columns
    column = lambda w: 0 if w[3] - w[1] >= 20 else sum(w[0] >= x for x in splits)
    for w in sorted(words, key=lambda w: (column(w), (w[1] + w[3]) / 2, w[0])):
        col, mid = column(w), (w[1] + w[3]) / 2
        # big type: "and" sits lower than "Introduction" on the same line
        if rows and rows[-1][0] == col and abs(rows[-1][1] - mid) < max(4, 0.35 * (w[3] - w[1])):
            rows[-1][2].append(w)
        else:
            rows.append([col, mid, [w]])
    out = []
    for col, _, ws in rows:
        ws.sort(key=lambda w: w[0])
        x0, y0, x1, y1 = min(w[0] for w in ws), min(w[1] for w in ws), max(w[2] for w in ws), max(w[3] for w in ws)
        text = ' '.join(w[4] for w in ws)
        if y0 < TOP or y0 > BOTTOM or sum(c.isalpha() for c in text) < 2:
            continue
        colour, tinted = ink_colour(img, x0, y0, x1, y1)
        if not tinted:
            out.append([x0, y0, x1, y1, text, colour, col])
    return out


def extract(pdf, first, last):
    words = bbox_pages(pdf, first, last, TMP)
    contents = contents_pages(pdf, CONTENTS_END)
    out, index_lines = [], []
    chapter, path, section, opened = None, [None, None], 'body', {}
    common = collections.Counter(w[4].strip('.,;:()').lower() for blocks in words.values() for b in blocks for ln in b for w in ln)
    vocab = set(common)

    for n in sorted(words):
        subprocess.run(['pdftoppm', '-f', str(n), '-l', str(n), '-r', str(DPI), '-singlefile', pdf, f'{TMP}/p'], check=True)
        img = ppm(f'{TMP}/p.ppm')
        lines = lines_of(words[n], img)
        # a chapter opens with its title set very large
        title = [ln for ln in lines if (ln[3] - ln[1] >= 28 or (ln[3] - ln[1] >= 20 and ln[4] in ('Further Reading', 'Index')))
                 and ln[1] < 200 and sum(c.isalpha() for c in ln[4]) >= 0.75 * len(ln[4].replace(' ', '')) >= 3]
        if title:
            name = clean(' '.join(ln[4] for ln in title))
            # chapter titles start past the number box; front matter, Further Reading and Index do not
            indented = 125 <= min(ln[0] for ln in title) <= 175
            found = match_contents(name, contents, max(opened, default=0)) if indented else None
            # every chapter is in the contents: big type that matches none is stray glyphs from a figure
            if found or (chapter and name in ('Further Reading', 'Index')):
                number = found[0] if found else chapter['n'] + 1
                if found:
                    # the OCR garbles some titles on the page ("Sta phylo_coccus") and others in the
                    # contents ("I n troduction"): keep the one made of the book's own words
                    words_ = contents[number - 1][0].split()
                    while words_ and not re.search(r'[A-Za-z]{3}', words_[0]):
                        words_.pop(0)  # pen marks OCR'd before the title ("JO'", "V31f")
                    other = ' '.join(words_)
                    real = lambda t: sum(common[w.lower()] >= 3 for w in t.split()) / max(1, len(t.split()))
                    if real(other) > real(name):
                        name = other[:1].upper() + other[1:]
                chapter = {'n': number, 'title': name}
                path, section = [None, None], 'index' if name == 'Index' else 'body'
                if found:
                    opened[number] = (n, found[1])
            lines = [ln for ln in lines if ln not in title]  # front matter and part pages keep the chapter as it was
        if chapter is None:
            continue  # front matter
        if section == 'index':
            index_lines.extend(ln for ln in lines_of(words[n], img, INDEX_SPLIT) if ln[3] - ln[1] < 20)
            continue
        # column edges on this page (left and right pages have different margins)
        edges = {}
        for c in (0, 1):
            xs = sorted(ln[0] for ln in lines if ln[6] == c and ln[5] == 'plain')
            ends = sorted(ln[2] for ln in lines if ln[6] == c and ln[5] == 'plain')
            edges[c] = (xs[len(xs) // 10], ends[len(ends) * 9 // 10]) if xs else (0, 0)
        prev_line = None
        for x0, y0, x1, y1, text, colour, col in lines:
            if CAPTION.match(text):
                kind, head = 'cap', None
            elif colour == 'colour' and section != 'index' and len(text) < 90:
                head = heading_level(text)
                if head is None:
                    continue  # a coloured label inside a figure
                kind = 'head'
            else:
                kind, head = 'text', None
            if head is not None:
                same = prev_line and prev_line[5] == colour and prev_line[6] == col and y0 - prev_line[3] < 6
                path[head] = clean(f'{path[head]} {text}') if same else clean(text)
                if head == 0:
                    path[1] = None
                    section = 'recap' if path[0].upper() == 'RECAP' else 'notes' if path[0].upper() == 'SHORT NOTES' else 'body'
                prev_line = (x0, y0, x1, y1, text, colour, col, 'head')
                continue
            if section == 'notes':
                continue  # a numbered list of topics to revise, no text
            col_left, col_right = edges[col]
            # the paragraph this line may continue: the last text, past any caption
            last_p = next((p for p in reversed(out[-3:]) if p['kind'] != 'cap'), None)
            new_para = (prev_line is None or prev_line[5] != 'plain' or kind == 'cap' or prev_line[7] == 'cap'
                        or text.startswith(('•', '-'))
                        # indented: a new paragraph or list item, unless it carries on a full indented line above
                        or (x0 > col_left + 7 and not (abs(x0 - prev_line[0]) < 3 and prev_line[2] >= col_right - 25))
                        or (prev_line[2] < col_right - 25 and ENDS_SENTENCE.search(prev_line[4])))
            if (not new_para or (prev_line is None and last_p and last_p['kind'] == 'body' and text[:1].islower()
                                 and not ENDS_SENTENCE.search(last_p['text']))) and last_p and last_p['ch'] == chapter['n']:
                # carried on: join a word split by an end-of-line hyphen
                t = last_p['text']
                if t.endswith('-') and text[:1].islower():
                    first_word = re.match(r'\S+', text)[0]
                    joined = (t.rsplit(' ', 1)[-1][:-1] + first_word).strip('.,;:()').lower()
                    last_p['text'] = t[:-1] + text if joined in vocab or t[-2:-1].isalpha() else t + text
                else:
                    last_p['text'] = clean(f'{t} {text}')
            else:
                out.append({'page': None, 'pdf': n, 'ch': chapter['n'], 'chapter': chapter['title'],
                            'path': [p for p in path if p], 'kind': 'cap' if kind == 'cap' else 'box' if section == 'recap' else 'body',
                            'lead': None, 'text': clean(text)})
            prev_line = (x0, y0, x1, y1, text, "plain", col, kind)

    # a paragraph opening with a term and a colon ("Agar dilution: This method…") names its topic,
    # as a bold opening term does in a typeset book
    for p in out:
        m = re.match(r'([A-Z][\w\'’()-]*(?: [\w\'’()-]+){0,5}): (?=[A-Z])', p['text'])
        if m and p['kind'] != 'cap':
            p['lead'], p['text'] = m[1], p['text'][m.end():]
    # short fragments that are not sentences are labels from diagrams and table cells
    out = [p for p in out if p['chapter'] == 'Index' or len(p['text'].split()) >= 4 or ENDS_SENTENCE.search(p['text'])]
    # printed pages: each chapter's start page from the contents, counted on from its opening
    for p in out:
        pdf_start, printed = opened.get(p['ch'], (None, None))
        p['page'] = str(printed + p['pdf'] - pdf_start) if pdf_start and p['chapter'] != 'Index' else f"pdf{p['pdf']}"
    for i, p in enumerate(out):
        p['i'] = i
    return out, parse_index(index_lines)


PAGES = re.compile(r'\s((?:\d{1,3}(?: \d{1,2}(?=[\s,]|$))?[tf]?(?:,\s*|\s+(?=\d)))*\d{1,3}(?: \d{1,2})?[tf]?)$')


def parse_index(lines):
    """[[label, pages]] from the index's lines (column by column). Entries have no comma before
    their pages ("Avidity 106"); lower-case ones belong to the entry above ("Abscess: liver").
    A label may wrap onto the next line, and the OCR splits numbers ("4 78" for 478)."""
    out, main, pending = [], '', ''
    for ln in lines:
        text = re.sub(r'^[A-Z] (?=[A-Z])', '', ln[4].strip())  # the letter heading set beside the first entry
        m = PAGES.search(' ' + text)
        label = clean(f"{pending} {text[:m.start()] if m else text}")
        if not m:
            pending = label  # the label carries on below, or only sub-entries follow
            continue
        pending = ''
        # pages are separated by commas; a space inside one is the OCR's
        pages = ','.join(p.replace(' ', '') for p in m[1].split(',') if p.strip())
        if not label:
            continue
        if label[0].islower() and main:
            label = f'{main}: {label}'
        else:
            main = label
        out.append([label, pages])
    return out


if __name__ == '__main__':
    import json
    pdf, dest = sys.argv[1], sys.argv[2]
    first, last = (int(sys.argv[3]), int(sys.argv[4])) if len(sys.argv) > 4 else (1, 100000)
    with tempfile.TemporaryDirectory() as TMP:
        blocks, index = extract(pdf, first, last)
    inside = [b for b in blocks if b['chapter'] != 'Index']
    headed = sum(1 for b in inside if b['path']) / max(1, len(inside))
    if len(sys.argv) <= 4:
        assert inside, 'no chapter openings found: the rules do not fit this book'
        assert headed > 0.85, f'only {headed:.0%} of paragraphs have a heading: the rules do not fit this book'
    json.dump({'source': pdf.split('/')[-1], 'blocks': blocks, 'index': index}, open(dest, 'w'), ensure_ascii=False)
    print(len(blocks), 'paragraphs,', sum(len(b['text']) for b in blocks), 'characters,', f'{headed:.0%} with a heading')
