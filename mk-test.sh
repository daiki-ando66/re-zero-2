#!/bin/sh
# お試し版（test.html と t/）を作る。使い方: sh mk-test.sh <新しい版のコミット>
# 一般の画面（index.html と、その .js）には触らない。公開が決まったら、そのコミットの中身を index.html 側へ移す
set -e; C=$1; mkdir -p t
for f in effects newfx records game fx2; do git show "$C:$f.js" > "t/$f.js"; done
git show "$C:index.html" > test.html
python3 -I - "$C" <<'P'
import re,sys
s=open('test.html').read(); c=sys.argv[1]
def r(a,b,n=1):
    global s
    assert len(re.findall(a,s))>=1,a; s=re.sub(a,lambda m:b,s,count=n)
r(r'<script src="/common/kingando\.js\?v=\d+"></script>','<!-- お試し版は席を取らない・財布に触らない（ホールの部品を読まない） -->')
r(r'<script>if \(window\.KA\) KA\.enter\(.*?</script>','')
r(r'<script src="hall-link\.js[^>]*></script>[^\n]*',''' <script src="t/start.js?v=%s"></script>'''%c)
for f in ('effects','newfx','records','game','fx2'): r(r'src="%s\.js\?v=\d+"'%f,'src="t/%s.js?v=%s"'%(f,c))
r(r'<head>','<head>\n  <script src="t/guard.js?v=%s"></script>\n  <style>#nameModal{display:none!important}</style>'%c)
r(r'<title>.*?</title>','<title>リゼロ お試し版（テスト用）</title>\n  <meta name="robots" content="noindex">')
open('test.html','w').write(s)
P
