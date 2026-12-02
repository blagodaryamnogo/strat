#!/usr/bin/env python3
"""Pull a reproducible review sample for any brands from the Amazon Reviews 2023 research dataset
(Hou et al., 2024, McAuley Lab, UC San Diego) and write it in the Blue Ocean Attribute Extractor's CSV format.

Usage:  python3 amazon_reviews_extract.py config.json
Needs:  Python 3.8+, internet access to mcauleylab.ucsd.edu. No packages to install.

The config says which category to read, how to recognise each brand's products, which of those products are
in scope, and how many reviews to keep. Products are put in scope from their TITLES ONLY, before any review is
read, so the selection cannot be tuned to the reviews. The output is deterministic: same config, same CSV.

Config keys (see example_config.json):
  category      dataset category file name, e.g. "Grocery_and_Gourmet_Food", "Beauty_and_Personal_Care"
  prefilter     optional regex run on the raw metadata line first (fast; mirrors a grep)
  title_must    regex the product title must match (e.g. the product type)
  scope_include regex the title must match to be in scope (e.g. flavored lines)
  scope_exclude regex that puts a title out of scope (other product types, accessories)
  brands        {id: {"name": display name, "match": regex on "title | store",
                      "require": optional extra regex the title must match, "exclude": optional brand-only exclusions}}
  per_brand     reviews to keep per brand (the most recent ones)
  min_chars     minimum review text length
  out           output CSV path
All regexes are case-insensitive.
"""
import csv, gzip, html, json, re, sys, urllib.request
from datetime import datetime, timezone

BASE = 'https://mcauleylab.ucsd.edu/public_datasets/data/amazon_2023/raw/'


def stream(url):
    """Yield decoded lines of a remote .jsonl.gz file without saving it."""
    with urllib.request.urlopen(url) as r:
        with gzip.GzipFile(fileobj=r) as g:
            for raw in g:
                yield raw.decode('utf-8', 'replace')


def main(cfg_path):
    cfg = json.load(open(cfg_path))
    I = re.I
    pre = re.compile(cfg['prefilter'], I) if cfg.get('prefilter') else None
    must = re.compile(cfg.get('title_must', '.'), I)
    inc = re.compile(cfg.get('scope_include', '.'), I)
    exc = re.compile(cfg['scope_exclude'], I) if cfg.get('scope_exclude') else None
    brands = {k: {'name': v['name'], 'match': re.compile(v['match'], I),
                  'require': re.compile(v['require'], I) if v.get('require') else None,
                  'exclude': re.compile(v['exclude'], I) if v.get('exclude') else None} for k, v in cfg['brands'].items()}

    # 1. metadata: decide scope from titles only
    asin = {}
    meta_url = BASE + 'meta_categories/meta_' + cfg['category'] + '.jsonl.gz'
    print('Reading product metadata:', meta_url, file=sys.stderr)
    for line in stream(meta_url):
        if pre and not pre.search(line):
            continue
        m = json.loads(line)
        title = m.get('title') or ''
        blob = title + ' | ' + (m.get('store') or '')
        if not must.search(title):
            continue
        for k, b in brands.items():
            if not b['match'].search(blob):
                continue
            if exc and exc.search(title):
                continue
            if b['exclude'] and b['exclude'].search(title):
                continue
            if b['require'] and not b['require'].search(title):
                continue
            if inc.search(title):
                asin[m['parent_asin']] = (k, title)
    print('Products in scope:', {k: sum(1 for v in asin.values() if v[0] == k) for k in brands}, file=sys.stderr)

    # 2. reviews of in-scope products
    pa = re.compile(r'"parent_asin":\s*"([A-Z0-9]+)"')
    rows, seen = {k: [] for k in brands}, set()
    rev_url = BASE + 'review_categories/' + cfg['category'] + '.jsonl.gz'
    print('Reading reviews:', rev_url, file=sys.stderr)
    for line in stream(rev_url):
        mm = pa.search(line)
        if not mm or mm.group(1) not in asin:
            continue
        r = json.loads(line)
        k, ptitle = asin[r['parent_asin']]
        text = html.unescape(re.sub(r'<br\s*/?>', '\n', r.get('text') or '')).strip()
        key = (r.get('user_id'), r.get('timestamp'), text[:80])
        if key in seen:  # the same review listed under several variants
            continue
        seen.add(key)
        if len(text) < cfg.get('min_chars', 20):
            continue
        rows[k].append({'ts': r['timestamp'], 'rating': r.get('rating'), 'title': html.unescape(r.get('title') or '').strip(),
                        'text': text, 'product': ptitle[:80]})

    # 3. keep the most recent N per brand and write the tool's CSV
    n = cfg.get('per_brand', 250)
    with open(cfg.get('out', 'reviews.csv'), 'w', newline='', encoding='utf-8') as f:
        w = csv.writer(f)
        w.writerow(['brand', 'source', 'rating', 'date', 'title', 'text', 'product'])
        for k, b in brands.items():
            keep = sorted(rows[k], key=lambda x: -x['ts'])[:n]
            for x in keep:
                d = datetime.fromtimestamp(x['ts'] / 1000, timezone.utc).strftime('%Y-%m-%d')
                w.writerow([b['name'], 'Amazon', x['rating'], d, x['title'], x['text'], x['product']])
            span = (datetime.fromtimestamp(keep[-1]['ts'] / 1000, timezone.utc).strftime('%Y-%m-%d') + ' to ' +
                    datetime.fromtimestamp(keep[0]['ts'] / 1000, timezone.utc).strftime('%Y-%m-%d')) if keep else 'none'
            print(f"{b['name']}: kept {len(keep)} of {len(rows[k])} ({span})", file=sys.stderr)
    print('Sampling rule to paste into the tool: The', n, 'most recent Amazon reviews with at least', cfg.get('min_chars', 20),
          'characters of text, from in-scope products (selected by product title before reading any review), '
          'deduplicated across listing variants. Amazon Reviews 2023, ' + cfg['category'] + '.', file=sys.stderr)


if __name__ == '__main__':
    main(sys.argv[1] if len(sys.argv) > 1 else 'config.json')
