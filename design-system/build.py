#!/usr/bin/env python3
"""Inline the ARRIVE Design System tokens into index.html (same convention as Opration-d).

The dashboard ships as ONE file (Apps Script HtmlService), so design-system/arrive-tokens.css is
inlined between the marker comments in index.html:

    python3 design-system/build.py

Markers (do not remove):  /*ARRIVE-DS-CSS:BEGIN*/ ... /*ARRIVE-DS-CSS:END*/
To re-colour the product, edit design-system/arrive-tokens.css only, then run this script.
"""
import os, re, sys
HERE = os.path.dirname(os.path.abspath(__file__))
INDEX = os.path.join(os.path.dirname(HERE), 'index.html')

def main():
    with open(os.path.join(HERE, 'arrive-tokens.css'), encoding='utf8') as f:
        css = f.read().rstrip() + '\n'
    with open(INDEX, encoding='utf8') as f:
        html = f.read()
    pat = re.compile(r'(/\*ARRIVE-DS-CSS:BEGIN\*/)(.*?)(/\*ARRIVE-DS-CSS:END\*/)', re.S)
    if not pat.search(html):
        sys.exit('marker not found: ARRIVE-DS-CSS')
    html = pat.sub(lambda m: m.group(1) + '\n' + css + m.group(3), html, count=1)
    with open(INDEX, 'w', encoding='utf8') as f:
        f.write(html)
    print('index.html updated:', len(html), 'bytes')

if __name__ == '__main__':
    main()
