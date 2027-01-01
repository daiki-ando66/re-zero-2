// お試し版の見張り：一番先に読む。記録・設定・名前は読むだけで、保存はこのページの中だけの仮のもの（閉じると消える）。外への書き込みも止める
(() => {
  const P = Storage.prototype, get = P.getItem, mem = new Map();
  P.getItem = function (k) { k = String(k); return mem.has(k) ? mem.get(k) : get.call(this, k); };
  P.setItem = function (k, v) { mem.set(String(k), String(v)); };
  P.removeItem = function (k) { mem.set(String(k), null); };
  P.clear = function () {};
  const open = IDBFactory.prototype.open;
  IDBFactory.prototype.open = function (n, v) { return open.call(this, 'otameshi:' + n, v); };
  const f = window.fetch;
  window.fetch = function (u, o) { const m = ((o && o.method) || (u && u.method) || 'GET').toUpperCase(); return m === 'GET' ? f.call(window, u, o) : Promise.resolve(new Response('null', { status: 200, headers: { 'Content-Type': 'application/json' } })); };
  navigator.sendBeacon = () => true;
})();
