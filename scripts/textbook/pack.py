#!/usr/bin/env python3
"""Extracted textbook (extract.py) -> the compact JSON the app loads.

    python3 scripts/textbook/pack.py extract.json out.json <id> "<title>" "<author>"

Keeps the numbered chapters' paragraphs and summary boxes (figure captions and
table fragments are left out), stores each heading path once, and parses the
book's own back index into [label, pages] entries ("Abscess: liver", "600").

The output holds the book's text. Keep it out of the public repository: it is
uploaded to private storage and read only by signed-in accounts.
"""
import json
import re
import sys

SKIP = {'Index', 'Further Reading'}
ENTRY = re.compile(r'(.+?),\s*(\d+(?:-\d+)?[tf]?(?:,\s*\d+(?:-\d+)?[tf]?)*)(?=\s+\D|\s*$)')
SUB_END = (' of', ' in', ' and', ' for', ' to', ' with', ' by', ' from', ' on')


def parse_index(blocks):
    """Main entries start with a capital; the lower-case ones after belong to them."""
    out, main = [], ''
    for b in blocks:
        for label, pages in ENTRY.findall(b['text']):
            label = label.strip()
            if label[:1].islower() or label.endswith(SUB_END):
                label = f'{main}: {label}' if main else label
            else:
                main = label
            out.append([label, pages.replace(' ', '')])
    return out


def pack(src, book_id, title, author):
    data = json.load(open(src))
    blocks = data['blocks']
    chapters, paths, path_at, out = {}, [], {}, []
    for b in blocks:
        if not b['ch'] or b['chapter'] in SKIP or b['kind'] == 'cap':
            continue
        chapters.setdefault(b['ch'], re.sub(r'^APPENDICES\s+', '', b['chapter']))
        key = tuple(b['path'])
        if key not in path_at:
            path_at[key] = len(paths)
            paths.append(b['path'])
        item = {'c': b['ch'], 'p': b['page'], 'h': path_at[key], 't': b['text']}
        if b['lead']:
            item['l'] = b['lead']
        if b['kind'] == 'box':
            item['k'] = 1
        out.append(item)
    return {
        'id': book_id, 'title': title, 'author': author,
        'chapters': [{'n': n, 'title': t} for n, t in chapters.items()],
        'paths': paths, 'blocks': out,
        # extract_scan.py parses its book's index itself
        'index': data.get('index') or parse_index([b for b in blocks if b['chapter'] == 'Index' and b['kind'] == 'body']),
    }


if __name__ == '__main__':
    src, dest, book_id, title, author = sys.argv[1:6]
    book = pack(src, book_id, title, author)
    assert book['blocks'] and book['chapters'], 'nothing to pack: run extract.py on the whole book first'
    json.dump(book, open(dest, 'w'), ensure_ascii=False, separators=(',', ':'))
    print(len(book['chapters']), 'chapters,', len(book['blocks']), 'paragraphs,', len(book['paths']), 'headings,', len(book['index']), 'index entries')
