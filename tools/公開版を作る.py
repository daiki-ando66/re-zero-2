#!/usr/bin/env python3
"""お試し版（test.html と t/）から、公開するページ（index.html と直下の .js）を作る。
使い方：python3 tools/公開版を作る.py v19.00"""
import re, sys, pathlib
R = pathlib.Path(__file__).resolve().parent.parent; ver = sys.argv[1]
def one(s, a, b):
    assert s.count(a) == 1, (a, s.count(a)); return s.replace(a, b)
old = (R / 'index.html').read_text()
n = {f: int(m[1]) for f in ('effects', 'rem3d', 'newfx', 'records', 'game', 'fx2') if (m := re.search(rf'"{f}\.js\?v=(\d+)"', old))}
for f in ('effects', 'rem3d', 'newfx', 'records', 'game', 'fx2'):
    s = (R / 't' / f'{f}.js').read_text()
    if f == 'fx2': s = one(s, 'const PUBLIC = false;', 'const PUBLIC = true;')
    if f == 'game': s = re.sub(r"const APP_VERSION = 'v[\d.]+'", f"const APP_VERSION = '{ver}'", s, count=1)
    p = R / f'{f}.js'
    if not p.exists() or p.read_text() != s: p.write_text(s); n[f] = n.get(f, 0) + 1
h = (R / 'test.html').read_text()
h = re.sub(r'  <script src="t/guard\.js\?v=\d+"></script>\n  <style>#nameModal\{display:none!important\}</style>\n', '', h, count=1)
h = re.sub(r'content="v[\d.]+"', f'content="{ver}"', h, count=1)
h = one(h, '<title>リゼロ お試し版（テスト用）</title>\n  <meta name="robots" content="noindex">', '<title>リゼロ鬼がかり2 シミュレーター</title>')
hall = re.findall(r'  <script src="/common/kingando\.js.*\n  <script>if \(window\.KA\).*\n', old)[0]
h = re.sub(r'  <!-- お試し版は席を取らない.*\n\s*\n', lambda m: hall, h, count=1)
for f, v in n.items(): h = re.sub(rf't/{f}\.js\?v=\d+', f'{f}.js?v={v}', h)
h = h.replace('（いまはテストモードの中だけ）', '').replace('大幅アップデート（お試し）', '大幅アップデート')
link = re.findall(r'  <script src="hall-link\.js.*\n', old)[0]
h = re.sub(r' *<script src="t/start\.js\?v=\d+"></script>\n', lambda m: link, h, count=1)
assert 't/' not in re.sub(r'https?://\S+', '', ' '.join(re.findall(r'src="[^"]*"', h))), 'お試し版のファイルが残っている'
(R / 'index.html').write_text(h); print(ver, n)
