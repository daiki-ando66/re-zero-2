// =========================================================================
// records.js — 記録（オンライン出玉ランキング［今日／今月／歴代］／ハマり／ウェディング／自己ベスト）
//  ・テスト／無限ST中は一切書き込まない（guard）
//  ・更新で消えない保存：固定キー + スキーマ版 + localStorage + IndexedDB ミラー + 直前の正常コピー + 書き出し/読み込み
//  ・ランキング対象：鬼がかりRUSH 1回の「総獲得払出(個)」（RUSH最終終了時に記録）
// =========================================================================
// ★オンラインランキング（任意）：Firebase Realtime Database の URL を入れると有効になる。空のままなら完全にオフライン動作。
//   例) 'https://xxxxx-default-rtdb.asia-southeast1.firebasedatabase.app'   （末尾の / は付けない）
const ONLINE_DB_URL = 'https://dayan66-default-rtdb.asia-southeast1.firebasedatabase.app';

const Records = (() => {
  const SCHEMA = 1;
  const KEY = 'rezero-oni2:records', KEY_BAK = 'rezero-oni2:records:bak';
  const IDB_NAME = 'rezero-oni2', IDB_STORE = 'kv';
  const HP_MIN = 3000, TOP_N = 20, RECENT_MAX = 200, WED_MAX = 100, ALL_MIN_DISP = 10000, HAMA_MIN = 1000, NAME_LEN = 10, ONLINE_N = 100;

  let data = blank();
  let guard = () => false;
  let persisted = null;            // navigator.storage.persisted() の結果
  let ui = { root: null, period: 'all' };
  let dangerTimer = null;

  function blank() {
    return { app: 'rezero-oni2', v: SCHEMA, savedAt: 0, lastName: '', nameAsked: false, lastExportAt: 0,
      top: [], hama: [], recent: [], wedding: [], totals: { rushes: 0, disp: 0, maxChain: 0 },
      onlineOn: true, outbox: [], pid: '', prem: {}, got: [], gotAt: {}, st: {}, eq: '', ttlAsked: false, won: { days: [], months: [], chk: [] }, life: { since: 0, all: emptyB(), days: {}, months: {}, curve: [] } };
  }
  // ---- 通算データ（回転・投資・収支など）。all=通算 / days=日別(日本時間) / months=月別 ----
  function emptyB() { return { spins: 0, hits: 0, invest: 0, profit: 0, rushes: 0, disp: 0, n6000: 0, wed: 0, maxDisp: 0, maxHama: 0, wv0: 0, wv1: 0, wv2: 0, wv3: 0, wv4: 0, ptS: 0, used: 0, rs: 0, pk: 0, tr: 0, lk: 0, mc: 0, dpk: 0, dtr: 0, ptStep: 100, pts: [] }; }
  const NEGKEY = { profit: 1, tr: 1, lk: 1, dtr: 1 };
  // ★引き（lk）は「実収支 −（ボーダー回転率なら期待される収支）」を毎回 集計値から計算し直す（以前は RUSH の払出が入る瞬間を取りこぼして大きくマイナスに偏っていた）
  const LK_BORDER = 16.04;
  function lkOf(b) {
    if (!(b.used > 0) || !(b.rs > 0)) return 0;
    const pf = b.rs >= b.spins ? b.profit : b.profit * (b.rs / Math.max(1, b.spins));   // 古いデータ（回転率を測っていない時期がある）は収支を比例で按分
    return Math.max(-1e10, Math.min(1e10, Math.round(pf - (b.rs * (1000 / LK_BORDER) - b.used * 4))));
  }
  function cleanB(o) {
    const b = emptyB(); if (!o || typeof o !== 'object') return b;
    Object.keys(b).forEach(k => { if (k === 'pts' || k === 'ptStep') return; const v = Math.round(+o[k]); b[k] = Number.isFinite(v) ? (NEGKEY[k] ? v : Math.max(0, v)) : 0; });
    b.ptStep = Math.max(100, Math.round(+o.ptStep) || 100);
    b.lk = lkOf(b);
    b.pk = Math.max(b.pk, b.profit, 0); b.tr = Math.min(b.tr, b.profit, 0); b.dtr = Math.min(b.dtr, 0);          // 瞬間最高／最低（既存データは今の収支が下限）
    if (Array.isArray(o.pts)) b.pts = o.pts.map(Math.round).filter(Number.isFinite).slice(-48);
    return b;
  }
  function cleanLife(o) {
    const L = { since: 0, all: emptyB(), days: {}, months: {}, curve: [] }; if (!o || typeof o !== 'object') return L;
    if (Array.isArray(o.curve)) L.curve = o.curve.filter(p => Array.isArray(p) && /^20\d{6}$/.test(p[0]) && Number.isFinite(+p[1])).map(p => [p[0], Math.round(+p[1])]).slice(-48);
    L.since = Math.max(0, Math.round(+o.since) || 0); L.all = cleanB(o.all);
    Object.keys(o.days || {}).forEach(k => { if (/^20\d{6}$/.test(k)) { L.days[k] = cleanB(o.days[k]); L.all.dpk = Math.max(L.all.dpk, L.days[k].pk); L.all.dtr = Math.min(L.all.dtr, L.days[k].tr); } });
    Object.keys(o.months || {}).forEach(k => { if (/^20\d{4}$/.test(k)) L.months[k] = cleanB(o.months[k]); });
    return pruneLife(L);
  }
  function pruneLife(L) {
    const cut = (m, n) => Object.keys(m).sort().slice(0, Math.max(0, Object.keys(m).length - n)).forEach(k => delete m[k]);
    cut(L.days, 45); cut(L.months, 24); return L;
  }
  const bigger = (a, b) => (b.spins > a.spins || (b.spins === a.spins && b.rushes > a.rushes)) ? b : a;
  function mergeLife(a, b) {
    const L = { since: (a.since && b.since) ? Math.min(a.since, b.since) : (a.since || b.since), all: Object.assign({}, bigger(a.all, b.all), { dpk: Math.max(a.all.dpk || 0, b.all.dpk || 0), dtr: Math.min(a.all.dtr || 0, b.all.dtr || 0) }), days: {}, months: {}, curve: (b.curve || []).length > (a.curve || []).length ? b.curve : (a.curve || []) };
    ['days', 'months'].forEach(f => new Set(Object.keys(a[f]).concat(Object.keys(b[f]))).forEach(k => { L[f][k] = Object.assign({}, a[f][k] && b[f][k] ? bigger(a[f][k], b[f][k]) : (a[f][k] || b[f][k])); }));
    return pruneLife(L);
  }
  const cleanPid = (x) => { const s = String(x == null ? '' : x); return /^[A-Za-z0-9]{8,24}$/.test(s) ? s : ''; };
  function newPid() {
    const a = 'abcdefghijklmnopqrstuvwxyz0123456789'; let s = '';
    try { const u = new Uint8Array(14); crypto.getRandomValues(u); u.forEach(v => { s += a[v % 36]; }); }
    catch (e) { for (let i = 0; i < 14; i++) s += a[Math.floor(Math.random() * 36)]; }
    return s;
  }
  const num = (x, d = 0) => (Number.isFinite(+x) ? Math.round(+x) : d);
  const str = (x, n = 40) => String(x == null ? '' : x).replace(/[\u0000-\u001f\u007f<>]/g, '').slice(0, n);
  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

  // ---- 取り込み時の検証＆移行（将来の版アップでも読めるように段階的に移行） ----
  function cleanRush(e) {
    if (!e || typeof e !== 'object') return null;
    const disp = num(e.disp); if (disp <= 0) return null;
    const o = { id: str(e.id, 24) || uid(), ts: num(e.ts), disp, net: num(e.net), chains: num(e.chains), n6000: num(e.n6000), wed: num(e.wed), spin: num(e.spin), name: str(e.name, NAME_LEN * 2) };
    if (num(e.no) >= 100 && num(e.no) <= 999) o.no = num(e.no);   // ★v17.04 ホールの台番号
    return o;
  }
  function cleanHama(e) {
    if (!e || typeof e !== 'object') return null;
    const spins = num(e.spins); if (spins <= 0) return null;
    return { id: str(e.id, 24) || uid(), ts: num(e.ts), spins };
  }
  function cleanWed(e) {
    if (!e || typeof e !== 'object') return null;
    return { id: str(e.id, 24) || uid(), ts: num(e.ts), disp: num(e.disp), chains: num(e.chains) };
  }
  function migrate(o) {
    if (!o || typeof o !== 'object') return blank();
    const out = blank();
    // v0（版なし）→ v1：同名フィールドをそのまま検証して取り込む。将来の v2 以降はここに段階を足す。
    out.v = Math.max(SCHEMA, num(o.v, SCHEMA));
    out.savedAt = num(o.savedAt); out.lastName = str(o.lastName, NAME_LEN * 2); out.nameAsked = !!o.nameAsked || !!out.lastName; out.lastExportAt = num(o.lastExportAt);
    out.top = (Array.isArray(o.top) ? o.top : []).map(cleanRush).filter(Boolean);
    out.recent = (Array.isArray(o.recent) ? o.recent : []).map(cleanRush).filter(Boolean);
    out.hama = (Array.isArray(o.hama) ? o.hama : []).map(cleanHama).filter(Boolean);
    out.wedding = (Array.isArray(o.wedding) ? o.wedding : []).map(cleanWed).filter(Boolean);
    const t = o.totals || {};
    out.totals = { rushes: num(t.rushes), disp: num(t.disp), maxChain: num(t.maxChain) };
    out.onlineOn = o.onlineOn !== false;
    out.pid = cleanPid(o.pid); out.life = cleanLife(o.life);
    out.prem = {}; if (o.prem && typeof o.prem === 'object') Object.keys(o.prem).forEach(k => { const v = Math.round(+o.prem[k]); if (/^[A-Za-z0-9_]{1,24}$/.test(k) && Number.isFinite(v) && v > 0) out.prem[k] = Math.min(v, 1000000); });
    out.got = (Array.isArray(o.got) ? o.got : []).map(String).filter(x => /^[A-Za-z0-9_]{1,24}$/.test(x)).slice(0, 400);
    out.gotAt = {}; if (o.gotAt && typeof o.gotAt === 'object') Object.keys(o.gotAt).forEach(k => { const v = num(o.gotAt[k]); if (/^[A-Za-z0-9_]{1,24}$/.test(k) && v > 1.5e12) out.gotAt[k] = v; });     // ★v13 称号の獲得日（この更新以降）
    out.st = {}; if (o.st && typeof o.st === 'object') Object.keys(o.st).forEach(k => { if (k === 'cur') { const c = o.st.cur || {}; out.st.cur = {}; Object.keys(c).forEach(j => { const v = Math.round(+c[j]); if (/^[a-z0-9]{1,8}$/.test(j) && Number.isFinite(v) && v >= 0) out.st.cur[j] = Math.min(v, 100000); }); return; } const v = Math.round(+o.st[k]); if (/^[A-Za-z0-9]{1,12}$/.test(k) && Number.isFinite(v) && v >= 0) out.st[k] = Math.min(v, 100000); });
    out.eq = /^[A-Za-z0-9_]{1,24}$/.test(String(o.eq || '')) ? String(o.eq) : ''; out.ttlAsked = !!o.ttlAsked;
    { const w = o.won || {}, dl = (x, re) => (Array.isArray(x) ? x : []).filter(y => re.test(String(y))).map(String); out.won = { days: dl(w.days, /^20\d{6}$/), months: dl(w.months, /^20\d{4}$/), chk: dl(w.chk, /^(20\d{6}|20\d{4})$/).slice(-40) }; }
    out.outbox = (Array.isArray(o.outbox) ? o.outbox : []).filter(x => x && ['rush', 'hama', 'wed'].includes(x.kind) && x.p && typeof x.p === 'object')
      .map(x => ({ id: str(x.id, 24) || uid(), kind: x.kind, p: x.p, tries: num(x.tries) })).slice(0, 80);
    return normalize(out);
  }
  const byDisp = (a, b) => b.disp - a.disp || a.ts - b.ts;
  function normalize(d) {
    d.top.sort(byDisp); d.top = d.top.slice(0, TOP_N);
    d.hama.sort((a, b) => b.spins - a.spins || a.ts - b.ts); d.hama = d.hama.slice(0, TOP_N);
    d.recent.sort((a, b) => b.ts - a.ts); d.recent = d.recent.slice(0, RECENT_MAX);
    d.wedding.sort((a, b) => a.ts - b.ts); d.wedding = d.wedding.slice(-WED_MAX);
    return d;
  }
  // 2つの記録を「失わない」方向で合体（id が同じものは1つ）
  function merge(a, b) {
    const out = blank();
    const uni = (la, lb) => { const m = new Map(); la.concat(lb).forEach(e => { if (!m.has(e.id)) m.set(e.id, e); else if (e.name && !m.get(e.id).name) m.get(e.id).name = e.name; }); return [...m.values()]; };
    out.top = uni(a.top, b.top); out.recent = uni(a.recent, b.recent); out.hama = uni(a.hama, b.hama); out.wedding = uni(a.wedding, b.wedding);
    const newer = (a.savedAt >= b.savedAt) ? a : b;
    out.lastName = newer.lastName || a.lastName || b.lastName; out.nameAsked = a.nameAsked || b.nameAsked; out.lastExportAt = Math.max(a.lastExportAt, b.lastExportAt);
    out.savedAt = Math.max(a.savedAt, b.savedAt); out.v = Math.max(a.v, b.v);
    out.onlineOn = a.onlineOn && b.onlineOn !== false ? true : (newer.onlineOn);
    out.outbox = uni(a.outbox, b.outbox).slice(0, 80);
    out.totals = { rushes: Math.max(a.totals.rushes, b.totals.rushes), disp: Math.max(a.totals.disp, b.totals.disp), maxChain: Math.max(a.totals.maxChain, b.totals.maxChain) };
    out.pid = a.pid || b.pid; out.life = mergeLife(a.life, b.life);
    out.prem = Object.assign({}, a.prem || {}); Object.keys(b.prem || {}).forEach(k => { out.prem[k] = Math.max(out.prem[k] || 0, b.prem[k]); });
    out.got = [...new Set((a.got || []).concat(b.got || []))];
    out.gotAt = Object.assign({}, b.gotAt || {}, a.gotAt || {}); Object.keys(b.gotAt || {}).forEach(k => { if (out.gotAt[k]) out.gotAt[k] = Math.min(out.gotAt[k], b.gotAt[k]); });
    out.st = Object.assign({}, a.st || {}); Object.keys(b.st || {}).forEach(k => { if (k === 'cur') return; out.st[k] = Math.max(out.st[k] || 0, b.st[k]); }); out.st.cur = Object.assign({}, (newer.st || {}).cur || {});
    out.eq = newer.eq || ''; out.ttlAsked = !!(a.ttlAsked || b.ttlAsked);
    { const u = (x, y) => [...new Set((x || []).concat(y || []))]; out.won = { days: u(a.won && a.won.days, b.won && b.won.days), months: u(a.won && a.won.months, b.won && b.won.months), chk: u(a.won && a.won.chk, b.won && b.won.chk).slice(-40) }; }
    return normalize(out);
  }
  const sig = (d) => d.life.all.spins + '/' + d.life.all.rushes + '|' + d.top.length + ':' + d.hama.length + ':' + d.recent.length + ':' + d.wedding.length + ':' + d.top.map(e => e.id + (e.name || '')).join(',').length;

  // ---- 保存層 ----
  function readLS(key) { try { const s = localStorage.getItem(key); return s ? migrate(JSON.parse(s)) : null; } catch (e) { return null; } }
  function idbOpen() {
    return new Promise((res, rej) => {
      try { const r = indexedDB.open(IDB_NAME, 1); r.onupgradeneeded = () => { try { r.result.createObjectStore(IDB_STORE); } catch (e) {} }; r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); }
      catch (e) { rej(e); }
    });
  }
  function idbPut(s) {
    return idbOpen().then(db => new Promise((res) => {
      try { const tx = db.transaction(IDB_STORE, 'readwrite'); tx.objectStore(IDB_STORE).put(s, 'records'); tx.oncomplete = () => { db.close(); res(); }; tx.onerror = () => { db.close(); res(); }; }
      catch (e) { try { db.close(); } catch (e2) {} res(); }
    })).catch(() => {});
  }
  function idbGet() {
    return idbOpen().then(db => new Promise((res) => {
      try { const rq = db.transaction(IDB_STORE, 'readonly').objectStore(IDB_STORE).get('records'); rq.onsuccess = () => { db.close(); res(rq.result || null); }; rq.onerror = () => { db.close(); res(null); }; }
      catch (e) { try { db.close(); } catch (e2) {} res(null); }
    })).catch(() => null);
  }
  function requestPersist() {
    try {
      if (navigator.storage && navigator.storage.persist) navigator.storage.persist().then(ok => { persisted = !!ok; render(); }).catch(() => {});
      else if (navigator.storage && navigator.storage.persisted) navigator.storage.persisted().then(ok => { persisted = !!ok; }).catch(() => {});
    } catch (e) {}
  }
  function save() {
    data.savedAt = Date.now(); data.v = Math.max(SCHEMA, data.v);
    const s = JSON.stringify(data);
    try {
      const prev = localStorage.getItem(KEY);
      if (prev) { try { JSON.parse(prev); localStorage.setItem(KEY_BAK, prev); } catch (e) {} }   // 直前の「正常な」中身を控えに
      localStorage.setItem(KEY, s);
    } catch (e) {}
    idbPut(s);
    requestPersist();
    render();
    try { lifeRender(); } catch (e) {}
  }

  // 起動時：localStorage → 控え → （非同期）IndexedDB と合体
  data = readLS(KEY) || readLS(KEY_BAK) || blank();
  data.outbox.forEach(x => { x.hold = false; });   // 前回コメント待ちのまま閉じられた分は、次の起動で送る
  if (!data.pid) { data.pid = newPid(); try { localStorage.setItem(KEY, JSON.stringify(data)); } catch (e) {} idbPut(JSON.stringify(data)); }
  idbGet().then(raw => {
    if (!raw) { if (data.top.length || data.hama.length || data.recent.length || data.wedding.length) idbPut(JSON.stringify(data)); return; }
    let o = null; try { o = migrate(JSON.parse(raw)); } catch (e) {}
    if (!o) return;
    const before = sig(data), m = merge(data, o);
    if (sig(m) !== before) { data = m; try { localStorage.setItem(KEY, JSON.stringify(data)); } catch (e) {} render(); }
  });
  try { if (navigator.storage && navigator.storage.persisted) navigator.storage.persisted().then(p => { persisted = !!p; }); } catch (e) {}


  // ---- オンライン送信（Firebase Realtime Database の REST API。SDK不要・失敗しても台の動作には影響しない） ----
  const onlineEnabled = () => /^https:\/\/[A-Za-z0-9.-]+\.(firebaseio\.com|firebasedatabase\.app)$/.test(ONLINE_DB_URL);
  let flushing = false;
  let boards = {};                   // path → { t, rows, err }
  function net(path, opt) {
    const ac = new AbortController(), tm = setTimeout(() => ac.abort(), 9000);
    return fetch(ONLINE_DB_URL + path, Object.assign({ signal: ac.signal, cache: 'no-store' }, opt)).finally(() => clearTimeout(tm));
  }
  const cleanName = (n) => Array.from(str(n, 40).trim()).slice(0, NAME_LEN).join('') || '名無し';
  // 日付の区切りは日本時間(JST)の0時。端末の時計のタイムゾーンに左右されない
  // ★v13 日付の区切りはサーバーの時刻で（端末の時計がずれていても今日・昨日・今月がずれない）
  let tOff = 0, tSynced = 0;
  try { const v = +localStorage.getItem('rezero-oni2:toff'); if (Number.isFinite(v) && Math.abs(v) < 3 * 864e5) tOff = v; } catch (e) {}
  const nowT = () => Date.now() + tOff;
  async function syncServerTime() {
    if (!onlineEnabled() || !data.pid || Date.now() - tSynced < 600000) return;
    tSynced = Date.now();
    try {
      const t0 = Date.now();
      const r = await net(`/tm/${encodeURIComponent(data.pid)}.json`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: '{".sv":"timestamp"}' });
      const t1 = Date.now();
      if (!r.ok) return;
      const v = +(await r.json());
      if (Number.isFinite(v) && v > 1.7e12 && t1 - t0 < 5000) {
        const off = Math.round(v - (t0 + t1) / 2);
        if (Math.abs(off) < 3 * 864e5) { tOff = Math.abs(off) < 1500 ? 0 : off; try { localStorage.setItem('rezero-oni2:toff', String(tOff)); } catch (e) {} }
      }
    } catch (e) {}
  }
  // v17.06：先月のキー（m: 'YYYYMM'、mlabel: 月の数字）
  function pmKeys() { const k = jstKeys(); let y = +k.m.slice(0, 4), mo = +k.m.slice(4) - 1; if (mo < 1) { mo = 12; y--; } return { m: `${y}${String(mo).padStart(2, '0')}`, mlabel: mo }; }
  function jstKeys(t) { const d = new Date((t || nowT()) + 9 * 3600e3), y = d.getUTCFullYear(), m = String(d.getUTCMonth() + 1).padStart(2, '0'), dd = String(d.getUTCDate()).padStart(2, '0'); return { d: `${y}${m}${dd}`, m: `${y}${m}`, label: `${y}/${m}/${dd}`, mlabel: `${y}/${m}` }; }
  function enqueue(kind, p, opt) {
    if (!onlineEnabled() || !data.onlineOn) return;
    data.outbox.push({ id: (opt && opt.id) || uid(), kind, p, tries: 0, hold: !!(opt && opt.hold) }); data.outbox = data.outbox.slice(-80);
    save(); flush();
  }
  function rushPatchBody(item) {
    const p = item.p, k = jstKeys(p.ts), v = { name: p.name, disp: p.disp, chains: p.chains, n6000: p.n6000 || 0, wed: p.wed || 0, ts: p.ts };
    if (typeof p.pm === 'string' && /^[A-Za-z0-9_]+(,[A-Za-z0-9_]+)*$/.test(p.pm) && p.pm.length <= 200) v.pm = p.pm;   // そのRUSH中に出たプレミア（称号のid）
    if (!item.noNo && num(p.no) >= 100 && num(p.no) <= 999) v.no = num(p.no);   // ★v17.04 台番号（ルール未反映で拒否されたら、外して送り直す）
    const b = {}; b[`rush/day/${k.d}/${item.id}`] = v; b[`rush/month/${k.m}/${item.id}`] = v;
    if (p.disp >= ALL_MIN_DISP) b[`rush/all/${item.id}`] = v;
    return b;
  }
  async function flush() {
    if (flushing || !onlineEnabled() || !data.outbox.length) return;
    flushing = true;
    try {
      let stop = false;
      for (let round = 0; round < 6 && !stop && data.outbox.some(x => !x.hold); round++) {   // 送信中に増えた分も続けて送る
        for (const item of data.outbox.slice()) {
          if (item.hold) continue;                                       // コメント入力待ち
          let res;
          try {
            res = item.kind === 'rush'
              ? await net('/.json', { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(rushPatchBody(item)) })
              : await net(`/ranking/${item.kind}.json`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(item.p) });
          } catch (e) { stop = true; break; }                            // 通信不可：次の機会に再送
          if (!res.ok && res.status >= 400 && res.status < 500 && item.kind === 'rush' && item.p && item.p.no && !item.noNo) { item.noNo = true; save(); continue; }   // ★v17.04 台番号つきで拒否：台番号を外して次の回で送り直す
          if (res.ok || (res.status >= 400 && res.status < 500)) {       // 成功、またはルールで拒否（再送しても無駄）→ 送信待ちから外す
            data.outbox = data.outbox.filter(x => x.id !== item.id); staleBoards();
            save();
          } else { stop = true; break; }                                 // 5xx：後で再送
        }
      }
    } finally { flushing = false; }
  }
  // 盤の定義：kind = day | month | all | hama | wed
  function boardSpec(kind) {
    const k = jstKeys();
    if (kind === 'day') return { path: `/rush/day/${k.d}`, field: 'disp', title: `${k.label}（日本時間）` };
    if (kind === 'month') return { path: `/rush/month/${k.m}`, field: 'disp', title: `${k.mlabel}月` };
    if (kind === 'all') return { path: '/rush/all', field: 'disp', title: `歴代（${ALL_MIN_DISP.toLocaleString()}個以上）` };
    if (kind === 'bday') return { path: `/bal/day/${k.d}`, field: 'profit', title: `${k.label}（日本時間）` };
    if (kind === 'bmonth') return { path: `/bal/month/${k.m}`, field: 'profit', title: `${k.mlabel}月` };
    if (kind === 'ball') return { path: '/bal/all', field: 'profit', title: '通算' };
    if (kind === 'wday') return { path: `/bal/day/${k.d}`, field: 'wed', title: `${k.label}（日本時間）` };
    if (kind === 'wmonth') return { path: `/bal/month/${k.m}`, field: 'wed', title: `${k.mlabel}月` };
    if (kind === 'wall') return { path: '/bal/all', field: 'wed', title: '通算' };
    if (kind === 'hama') return { path: '/ranking/hama', field: 'spins', title: '' };
    return { path: '/ranking/wed', field: 'ts', title: '' };
  }
  function staleBoards() { Object.keys(boards).forEach(p => { boards[p].t = 0; }); }   // 行は残したまま「古い」印だけ付ける（表示は消さない）
  const inflight = {}, bk = (sp) => sp.path + '|' + sp.field + (sp.dir === 'asc' ? '|a' : '') + (sp.hp ? '|hp' : '');
  async function loadBoard(kind, force) {
    const sp = typeof kind === 'string' ? boardSpec(kind) : kind, b = boards[bk(sp)];
    if (!force && b && Date.now() - b.t < 30000) return b;
    if (inflight[bk(sp)]) return inflight[bk(sp)];
    return (inflight[bk(sp)] = loadBoard2(sp, b).finally(() => { delete inflight[bk(sp)]; }));
  }
  async function loadBoard2(sp, b) {
    try {
      const asc = sp.dir === 'asc', f = sp.field;
      const q = `orderBy=%22${f}%22` + (asc ? ((f === 'tr' || f === 'pk') ? '&startAt=-100000000000' : '') + `&limitToFirst=${ONLINE_N}` : `&limitToLast=${ONLINE_N}`);
      const res = await net(`${sp.path}.json?${q}`);
      if (!res.ok) throw new Error('http ' + res.status);
      const o = await res.json() || {};
      let rows = Object.entries(o).filter(([, x]) => x && typeof x === 'object').map(([k, x]) => Object.assign({ _k: k }, x));
      if (f === 'wed' || f === 'pk' || f === 'tt' || f === 'cw' || f === 'spins' || f === 'rushes' || f === 'mc' || f === 'n6000') rows = rows.filter(r => num(r[f]) > 0);
      if (f === 'tr' || (f === 'profit' && asc)) rows = rows.filter(r => num(r[f]) < 0);
      rows.sort((a, c) => (asc ? num(a[f]) - num(c[f]) : num(c[f]) - num(a[f])) || (num(a.ts) - num(c.ts)));
      if (sp.hp) rows = rows.filter(r => num(r.spins) >= HP_MIN && num(r.hits) > 0).sort((a, c) => (num(a.spins) / num(a.hits)) - (num(c.spins) / num(c.hits)));     // ★v13 初当たり確率（${HP_MIN}回転以上）
      boards[bk(sp)] = { t: Date.now(), rows: rows.slice(0, ONLINE_N), err: '' };
    } catch (e) { boards[bk(sp)] = { t: Date.now() - 20000, rows: (b && b.rows) || [], err: '取得できませんでした（通信を確認してください）', fail: true }; }
    return boards[bk(sp)];
  }
  // ★みんなの「履歴」：今日と昨日のRUSHを新しい順に（日付をまたいでも途切れない）
  const hist = { rows: null, t: 0, err: '', busy: null };
  async function loadHist(force) {
    if (!force && hist.rows && Date.now() - hist.t < 30000) return hist;
    if (hist.busy) return hist.busy;
    return (hist.busy = (async () => {
      const ds = [jstKeys().d, jstKeys(nowT() - 864e5).d];
      try {
        const parts = await Promise.all(ds.map(async d => {
          let res = await net(`/rush/day/${d}.json?orderBy=%22ts%22&limitToLast=600`);
          if (!res.ok) res = await net(`/rush/day/${d}.json`);           // 並び替え用の設定が無い場合は全部読む
          if (!res.ok) throw new Error('http ' + res.status);
          const o = await res.json() || {};
          return Object.entries(o).filter(([, x]) => x && typeof x === 'object').map(([k, x]) => Object.assign({ _k: k }, x));
        }));
        hist.rows = parts.flat().sort((a, c) => num(c.ts) - num(a.ts)); hist.err = ''; hist.t = Date.now();
      } catch (e) { hist.err = '取得できませんでした（通信を確認してください）'; hist.t = Date.now() - 20000; if (!hist.rows) hist.rows = []; }
      hist.busy = null; return hist;
    })());
  }
  function histSection() {
    if (!hist.rows) return '<div class="rec-empty">読み込み中…</div>';
    if (!hist.rows.length) return `<div class="rec-empty">${hist.err || '今日と昨日のRUSHはまだありません'}</div>`;
    const now = Date.now(), n = Math.min(hist.rows.length, ui.hn || 100);
    const rows = hist.rows.slice(0, n).map(e => {
      const m = Math.max(0, Math.round((now - num(e.ts)) / 60000)), live = m <= 10;
      const ago = m < 1 ? 'たった今' : m < 60 ? `${m}分前` : m < 1440 && jstKeys(num(e.ts)).d === jstKeys().d ? `${Math.floor(m / 60)}時間前` : fmtShort(num(e.ts));
      const tags = [`${num(e.chains)}連`].concat(num(e.n6000) ? [`6000×${num(e.n6000)}`] : [], num(e.wed) ? [`💍×${num(e.wed)}`] : []).join(' ・ ');
      const pm = String(e.pm || '').split(',').map(pmName).filter(Boolean);
      return `<div class="rec-row"><div style="width:20px;text-align:center;font-size:11px">${live ? '🟢' : ''}</div><div class="rec-main"><div class="rec-name">${escapeHtml(str(e.name, NAME_LEN * 2) || '名無し')} <span class="rec-sub" style="display:inline">${ago}</span></div><div class="rec-sub">${tags}</div>${pm.length ? `<div style="font-size:10px;font-weight:900;color:#fde68a;line-height:1.6;white-space:normal">${pm.map(escapeHtml).join('　')}</div>` : ''}</div><div class="rec-val">${num(e.disp).toLocaleString()}<span style="font-size:10px;color:#fcd34d"> 個</span></div></div>`;
    }).join('');
    const more = hist.rows.length > n ? `<button class="rec-pt" style="width:100%;margin-top:6px;padding:7px 0" data-hist-more="1">もっと見る（残り ${(hist.rows.length - n).toLocaleString()}件）</button>` : '';
    return rows + more;
  }
  // 結果画面用：この出玉が「今日」「歴代」で何位か（上位100位まで）。0=圏外、-1=不明（通信不可）、null=対象外
  async function fetchRanks(disp, id) {
    const one = async (kind) => {
      const b = await loadBoard(kind, true);
      if (b.fail) return -1;
      const rows = b.rows.filter(r => r._k !== id);
      const cnt = rows.filter(r => num(r.disp) >= disp).length;
      return cnt >= ONLINE_N ? 0 : cnt + 1;
    };
    if (!onlineEnabled() || !data.onlineOn || blocked()) return null;
    const [day, all] = await Promise.all([one('day'), disp >= ALL_MIN_DISP ? one('all') : Promise.resolve(0)]);
    return { day, all };
  }
  window.addEventListener('online', () => flush());
  setTimeout(() => flush(), 3500);

  // ---- 記録 API ----
  const blocked = () => { try { return !!guard(); } catch (e) { return true; } };
  const startOfDay = (t = Date.now()) => { const d = new Date(t); d.setHours(0, 0, 0, 0); return d.getTime(); };
  const startOfWeek = (t = Date.now()) => { const d = new Date(startOfDay(t)); const w = (d.getDay() + 6) % 7; d.setDate(d.getDate() - w); return d.getTime(); };   // 月曜始まり
  const rankOf = (list, id) => { const i = list.findIndex(e => e.id === id); return i < 0 ? 0 : i + 1; };

  // RUSH最終終了時：{disp, net, chains, n6000, wed, spin} → {selfRank, id, needsComment}
  //   ・端末内には「自己ベスト」用に残す。オンラインへは出玉の大小を問わず全RUSHを送る（今日／今月、1万個以上は歴代にも）
    function commitRush(info) {
    if (blocked() || !info) return null;
    const e = cleanRush({ id: uid(), ts: Date.now(), disp: info.disp, net: info.net, chains: info.chains, n6000: info.n6000, wed: info.wed, spin: info.spin, name: data.lastName, no: info.no });
    if (!e) return null;
    data.recent.unshift(Object.assign({}, e)); data.recent = data.recent.slice(0, RECENT_MAX);
    data.top.push(e); data.top.sort(byDisp); data.top = data.top.slice(0, TOP_N);
    data.totals.rushes++; data.totals.disp += e.disp; data.totals.maxChain = Math.max(data.totals.maxChain, e.chains);
    { if (!data.st || typeof data.st !== 'object') data.st = {};     // ★v16 1回のRUSHの記録（6000の回数・ウェディング）と、当たらずに終わったRUSHの連続
      const st = data.st, c = st.cur || (st.cur = {});
      st.r6Max = Math.max(st.r6Max || 0, num(info.n6000)); st.ewMax = Math.max(st.ewMax || 0, num(info.wed));
      c.thru = num(info.chains) <= 1 ? (c.thru || 0) + 1 : 0; st.thruMax = Math.max(st.thruMax || 0, c.thru);
      c.bb3 = num(info.disp) >= 30000 ? (c.bb3 || 0) + 1 : 0; st.bb3Max = Math.max(st.bb3Max || 0, c.bb3);     // ★v17.02 爆勝ちRUSHの連続（RUSHだけを並べて数える）
      st.rsMax = Math.max(st.rsMax || 0, num(info.rr)); st.rtMax = Math.max(st.rtMax || 0, num(info.n3));     // ★v17.03 1回のRUSHのRe:Start／300の回数
      c.bb5 = num(info.disp) >= 50000 ? (c.bb5 || 0) + 1 : 0; st.bb5Max = Math.max(st.bb5Max || 0, c.bb5);
      c.r6 = 0; c.rR = 0; c.r3 = 0; }
    { const k = jstKeys(e.ts); lifeBuckets(k).forEach(b => { b.rushes++; b.disp += e.disp; b.n6000 += e.n6000; b.wed += e.wed; b.maxDisp = Math.max(b.maxDisp, e.disp); b.mc = Math.max(b.mc || 0, Math.min(e.chains, 3000)); }); lifeVer++; pushSoon = true; }
    const selfRank = rankOf(data.top, e.id);
    save();
    const pm = Array.from(new Set((Array.isArray(info.pm) ? info.pm : []).map(x => String(x).replace(/[^A-Za-z0-9_]/g, '').slice(0, 24)).filter(Boolean))).slice(0, 12).join(',');
    enqueue('rush', Object.assign({ name: cleanName(data.lastName), disp: e.disp, chains: Math.max(1, e.chains), n6000: e.n6000, wed: e.wed, ts: e.ts }, pm ? { pm } : {}, e.no ? { no: e.no } : {}), { id: e.id });   // ★v17.05 台番号もランキングに送る（v17.04 は送る所で抜けていた）
    return { selfRank, id: e.id };
  }
  // プレミア演出を見た回数（称号用）。テスト・無限STは数えない
  function notePremium(id) {
    if (blocked()) return;
    id = String(id || '').replace(/[^A-Za-z0-9_]/g, '').slice(0, 24); if (!id) return;
    data.prem[id] = Math.min((data.prem[id] || 0) + 1, 1000000); lifeVer++; pushSoon = true; save();
  }
  // 通常1500（RUSH非突入）の払出：総獲得出玉・最高出玉に含める（RUSH回数・RUSHランキングには入れない）
  // ★v16 RUSH中の当たりの並び（6000・Re:Start・300 の連続）。テスト／無限STは blocked() で数えない
  function noteRushHit(bt) {
    if (blocked() || !bt) return;
    if (!data.st || typeof data.st !== 'object') data.st = {};
    const st = data.st, c = st.cur || (st.cur = {});
    const step = (k, hit, maxK) => { c[k] = hit ? (c[k] || 0) + 1 : 0; st[maxK] = Math.max(st[maxK] || 0, c[k]); };
    step('r6', bt === 'BONUS_6000', 's6Max'); step('rR', bt === 'RESTART', 'rrMax'); step('r3', bt === 'BONUS_300', 'r3Max');
    lifeVer++; save();
  }
  function noteBonus(disp) {
    if (blocked()) return;
    disp = num(disp); if (disp <= 0) return;
    lifeBuckets(jstKeys()).forEach(b => { b.disp += disp; b.maxDisp = Math.max(b.maxDisp, disp); });
    data.totals.disp += disp; lifeVer++; pushSoon = true; save();
  }
  // ハマり：初当たり到達時の通常回転数（1,000回転以上だけ記録）
  function noteHamari(spins) {
    if (blocked()) return 0;
    spins = num(spins);
    if (spins > 0) { lifeBuckets(jstKeys()).forEach(b => { if (spins > b.maxHama) b.maxHama = Math.min(spins, 1000000); }); lifeVer++; pushSoon = true; }
    if (spins < HAMA_MIN) return 0;
    const e = { id: uid(), ts: Date.now(), spins };
    data.hama.push(e); normalize(data);
    const rank = rankOf(data.hama, e.id);
    save();
    if (rank > 0) enqueue('hama', { name: cleanName(data.lastName), spins: e.spins, ts: e.ts });
    return rank;
  }
  function noteWedding(info) {
    if (blocked()) return false;
    data.wedding.push({ id: uid(), ts: Date.now(), disp: num(info && info.disp), chains: num(info && info.chains) });
    { const v = Math.floor(num(info && info.v)); if (v >= 0 && v <= 4) { lifeBuckets(jstKeys()).forEach(b => { b['wv' + v] = (b['wv' + v] || 0) + 1; }); lifeVer++; pushSoon = true; } }
    normalize(data); save();
    enqueue('wed', { name: cleanName(data.lastName), ts: Date.now(), disp: Math.max(0, num(info && info.disp)), chains: Math.max(1, num(info && info.chains)) });
    return true;
  }
  function setName(name) {
    data.lastName = Array.from(str(name, 40).trim()).slice(0, NAME_LEN).join(''); data.nameAsked = true; lifeVer++; save();
  }

  // ---- 通算データ：ゲーム側が「回転・初当たり・投資・差玉(円)」の現在値を渡すと、前回との差分を足し込む ----
  let lastSnap = { spins: 0, hits: 0, invest: 0, bal: 0, used: 0 }, lifeVer = 0, pushedVer = 0, lastPush = 0, pushing = false, pushSoon = false, saveTimer = null;
  function lifeBuckets(k) {
    const L = data.life; if (!L.since) L.since = Date.now();
    const g = (m, key) => m[key] || (m[key] = emptyB());
    return [L.all, g(L.days, k.d), g(L.months, k.m)];
  }
  function lifeTick(s, settled) {
    if (blocked() || !s) return;
    const d = { spins: s.spins - lastSnap.spins, hits: s.hits - lastSnap.hits, invest: s.invest - lastSnap.invest, profit: Math.round(s.bal - lastSnap.bal), used: (s.used || 0) - lastSnap.used };
    if (d.spins < 0 || d.hits < 0 || d.invest < 0 || d.used < 0) { lastSnap = { spins: s.spins, hits: s.hits, invest: s.invest, bal: s.bal, used: s.used || 0 }; return; }   // 想定外のリセット：差分は取らない
    lastSnap = { spins: s.spins, hits: s.hits, invest: s.invest, bal: s.bal, used: s.used || 0 };
    if (d.spins || d.hits || d.invest || d.profit || d.used) {
      const kk = jstKeys();
      // 引き＝実収支−（ボーダー回転率なら期待される収支）。RUSHの払出が入る瞬間（回転していない）も含めて集計値から計算する
      lifeBuckets(kk).forEach(b => { b.spins += d.spins; b.hits += d.hits; b.invest += d.invest; b.profit += d.profit; if (d.used > 0 || b.used > 0) { b.used += Math.max(0, d.used); b.rs += d.spins; } b.lk = lkOf(b); b.pk = Math.max(b.pk, b.profit); b.tr = Math.min(b.tr, b.profit); });
      { const db = data.life.days[kk.d]; if (db) { data.life.all.dpk = Math.max(data.life.all.dpk || 0, db.pk); data.life.all.dtr = Math.min(data.life.all.dtr || 0, db.tr); } }
      trackCurves(kk);
      lifeVer++;
      if (!saveTimer) saveTimer = setTimeout(() => { saveTimer = null; saveQuiet(); }, 4000);
    }
    if (settled && lifeVer !== pushedVer) lifePush(false);
  }
  // グラフ用の点：今日=約100回転ごと(最大48点・超えたら間引き) / 通算=日ごとの累計
  // 均等に間引く（最初と最後の点は必ず残す）
  const thin = (a, n) => { if (a.length <= n) return a.slice(); const o = []; for (let i = 0; i < n; i++) o.push(a[Math.round(i * (a.length - 1) / (n - 1))]); return o; };
  function trackCurves(k) {
    const L = data.life, db = L.days[k.d]; if (!db) return;
    if (!Array.isArray(db.pts)) db.pts = [];
    const stp = db.ptStep || 100;
    if (!db.pts.length || db.spins - (db.ptS || 0) >= stp) { db.pts.push(db.profit); db.ptS = db.spins; } else db.pts[db.pts.length - 1] = db.profit;
    if (db.pts.length > 48) { db.pts = db.pts.filter((_, i) => i % 2 === 0); db.ptStep = stp * 2; }   // 1つおきに間引き、記録間隔も倍に（先頭は残る・点は均等）
    ensureCurve(); const c = L.curve, last = c[c.length - 1];
    if (last && last[0] === k.d) last[1] = L.all.profit; else c.push([k.d, L.all.profit]);
    if (c.length > 48) L.curve = thin(c, 36);
  }
  function ensureCurve() {
    const L = data.life; if (L.curve && L.curve.length) return;
    const ks = Object.keys(L.days).sort(); let run = L.all.profit - ks.reduce((a, x) => a + L.days[x].profit, 0);
    L.curve = ks.map(x => { run += L.days[x].profit; return [x, run]; });
  }
  function seriesOf(kind) {
    const L = data.life, k = jstKeys();
    if (kind === 'bday') return ((L.days[k.d] || {}).pts || []).slice(-48);
    if (kind === 'bpmonth') { let t = 0; const pm = pmKeys().m; return thin(Object.keys(L.days).filter(x => x.slice(0, 6) === pm).sort().map(x => (t += L.days[x].profit)), 48); }
    if (kind === 'bmonth') { let t = 0; return thin(Object.keys(L.days).filter(x => x.slice(0, 6) === k.m).sort().map(x => (t += L.days[x].profit)), 48); }
    ensureCurve(); return L.curve.map(p => p[1]);
  }
  function lifeRebase() { lastSnap = { spins: 0, hits: 0, invest: 0, bal: 0, used: 0 }; }
  function saveQuiet() {
    pruneLife(data.life); data.savedAt = Date.now();
    const s = JSON.stringify(data);
    try { const prev = localStorage.getItem(KEY); if (prev) { try { JSON.parse(prev); localStorage.setItem(KEY_BAK, prev); } catch (e) {} } localStorage.setItem(KEY, s); } catch (e) {}
    idbPut(s);
  }
  function trendStr(kind) {
    let a = thin(seriesOf(kind), 48), t = a.join(',');
    while (t.length > 560 && a.length > 2) { a = thin(a, a.length - 1); t = a.join(','); }
    return t;
  }
  const BORDER = 16.04;
  // ---- 称号（収支の最高／最低到達など。一度到達したら落ちない）。サブ要素なので控えめに ----
  const EV_SIG = 1989;                                     // 1√回転あたりの収支のばらつき(円)の目安（引き=σ換算用）
  const fmtMan = (v) => v >= 10000 ? (v / 10000).toLocaleString() + '万' : v.toLocaleString();
  const WIN_T = [[100000, '見習い'], [300000, '常連客'], [500000, '腕利き'], [1000000, '百万長者'], [2000000, '大富豪'], [3000000, '剣聖'], [5000000, '賢者'], [10000000, '大精霊'], [30000000, '伝説']];
  const LOSE_T = [[100000, '財布が軽い'], [300000, '授業料'], [500000, '不屈の人'], [1000000, '地獄の住人'], [2000000, '奈落の住人'], [3000000, '死に戻り常連'], [5000000, '底なし沼'], [10000000, '伝説の養分']];
  // ★v10 称号表（取り決め済み）：[ID, 見出し, 名前, 取得条件, 色(w白/b銅/s銀/g金/r虹/pプラチナ), 扱い(show表示/q取るまで？？？/hide取るまで一覧に出ない), 「全部獲得」に含む]
  //   新しい称号を作ったら、ここに1行足して titleCond() に条件を書く（プレミア演出は game.js で pmNote('ID') を呼ぶ）
  const TITLE_DEF = [
    ["w0", "通算収支（勝ち）", "見習い", "通算収支が +10万円に到達", "w", "show", 0],
    ["w1", "通算収支（勝ち）", "常連客", "通算収支が +30万円に到達", "b", "show", 0],
    ["w2", "通算収支（勝ち）", "腕利き", "通算収支が +50万円に到達", "b", "show", 0],
    ["w3", "通算収支（勝ち）", "百万長者", "通算収支が +100万円に到達", "s", "show", 0],
    ["w4", "通算収支（勝ち）", "大富豪", "通算収支が +200万円に到達", "g", "hide", 0],
    ["w5", "通算収支（勝ち）", "剣聖", "通算収支が +300万円に到達", "g", "hide", 0],
    ["w6", "通算収支（勝ち）", "賢者", "通算収支が +500万円に到達", "p", "hide", 0],
    ["w7", "通算収支（勝ち）", "大精霊", "通算収支が +1000万円に到達", "p", "hide", 0],
    ["w8", "通算収支（勝ち）", "伝説", "通算収支が +3000万円に到達", "p", "hide", 0],
    ["l0", "通算収支（負け）", "財布が軽い", "通算収支が −10万円に到達", "b", "show", 0],
    ["l1", "通算収支（負け）", "授業料", "通算収支が −30万円に到達", "b", "show", 0],
    ["l2", "通算収支（負け）", "不屈の人", "通算収支が −50万円に到達", "s", "show", 0],
    ["l3", "通算収支（負け）", "地獄の住人", "通算収支が −100万円に到達", "g", "show", 0],
    ["l4", "通算収支（負け）", "奈落の住人", "通算収支が −200万円に到達", "r", "hide", 0],
    ["l5", "通算収支（負け）", "死に戻り常連", "通算収支が −300万円に到達", "p", "hide", 0],
    ["l6", "通算収支（負け）", "底なし沼", "通算収支が −500万円に到達", "p", "hide", 0],
    ["l7", "通算収支（負け）", "伝説の養分", "通算収支が −1000万円に到達", "p", "hide", 0],
    ["dw0", "1日の収支", "日銭稼ぎ", "1日の収支が +10万円に到達", "w", "show", 1],
    ["dw1", "1日の収支", "大勝ちの日", "1日の収支が +30万円に到達", "w", "show", 1],
    ["dw2", "1日の収支", "爆勝ちの日", "1日の収支が +50万円に到達", "b", "show", 1],
    ["dw3", "1日の収支", "伝説の一日", "1日の収支が +100万円に到達", "r", "hide", 0],
    ["dw4", "1日の収支", "神の一日", "1日の収支が +200万円に到達", "r", "hide", 0],
    ["dw5", "1日の収支", "天上の一日", "1日の収支が +300万円に到達", "p", "hide", 0],
    ["dl0", "1日の収支", "痛い日", "1日の収支が −10万円に到達", "w", "show", 1],
    ["dl1", "1日の収支", "厄日", "1日の収支が −30万円に到達", "w", "show", 1],
    ["dl2", "1日の収支", "大厄日", "1日の収支が −50万円に到達", "g", "hide", 0],
    ["dl3", "1日の収支", "暗黒の一日", "1日の収支が −100万円に到達", "r", "hide", 0],
    ["dl4", "1日の収支", "奈落の一日", "1日の収支が −200万円に到達", "r", "hide", 0],
    ["dl5", "1日の収支", "虚無の一日", "1日の収支が −300万円に到達", "p", "hide", 0],
    ["n3w10", "連続日数", "三日天下", "3日連続で1日+10万円以上", "b", "show", 0],
    ["n3w20", "連続日数", "三日の豪遊", "3日連続で1日+20万円以上", "s", "hide", 0],
    ["n3w30", "連続日数", "三日の覇王", "3日連続で1日+30万円以上", "g", "show", 0],
    ["n3l10", "連続日数", "三日続く悪夢", "3日連続で1日−10万円以上", "b", "show", 0],
    ["n3l20", "連続日数", "三日の泥沼", "3日連続で1日−20万円以上", "g", "hide", 0],
    ["n3l30", "連続日数", "三日の地獄", "3日連続で1日−30万円以上", "r", "hide", 0],
    ["n5w", "連続日数", "五日連勝", "5日連続で黒字", "b", "show", 0],
    ["n5l", "連続日数", "五日連敗", "5日連続で赤字", "b", "hide", 0],
    ["n5w10", "連続日数", "黄金週間", "5日連続で1日+10万円以上", "g", "hide", 0],
    ["n3w50", "連続日数", "三日の神話", "3日連続で1日+50万円以上", "r", "hide", 0],
    ["n7w", "連続日数", "七日連勝", "7日連続で黒字", "g", "hide", 0],
    ["s10000", "累計回転数", "常連", "累計1万回転", "w", "show", 1],
    ["s100000", "累計回転数", "台の主", "累計10万回転", "w", "show", 1],
    ["s1000000", "累計回転数", "鬼がかりの住人", "累計100万回転", "g", "hide", 0],
    ["c10", "連チャン", "十連", "RUSHで10連", "w", "show", 1],
    ["c20", "連チャン", "二十連", "RUSHで20連", "w", "show", 1],
    ["c25", "連チャン", "二十五連", "RUSHで25連", "s", "show", 1],
    ["c30", "連チャン", "連チャンの覇者", "RUSHで30連", "g", "hide", 0],
    ["c35", "連チャン", "三十五連", "RUSHで35連", "r", "hide", 0],
    ["c40", "連チャン", "不死鳥", "RUSHで40連", "p", "hide", 0],
    ["c50", "連チャン", "無限ループ", "RUSHで50連", "p", "hide", 0],
    ["d30000", "一撃の出玉", "三万発", "一撃3万個", "w", "show", 1],
    ["d50000", "一撃の出玉", "五万発", "一撃5万個", "w", "show", 1],
    ["d60000", "一撃の出玉", "六万発", "一撃6万個", "b", "show", 1],
    ["d70000", "一撃の出玉", "七万発", "一撃7万個", "g", "show", 0],
    ["d80000", "一撃の出玉", "八万発", "一撃8万個", "g", "hide", 0],
    ["d90000", "一撃の出玉", "九万発", "一撃9万個", "r", "hide", 0],
    ["d100000", "一撃の出玉", "コンプリート達成", "一撃10万個", "p", "hide", 0],
    ["d120000", "一撃の出玉", "規格外", "一撃12万個", "p", "hide", 0],
    ["r6_7", "1回のRUSH", "六千の宴", "1回のRUSHで6000を7回", "b", "show", 1],
    ["r6_9", "1回のRUSH", "六千の嵐", "1回のRUSHで6000を9回", "g", "q", 0],
    ["r6_10", "1回のRUSH", "十の六千", "1回のRUSHで6000を10回", "g", "q", 0],
    ["r6_12", "1回のRUSH", "六千の帝王", "1回のRUSHで6000を12回", "r", "hide", 0],
    ["r6_15", "1回のRUSH", "六千神", "1回のRUSHで6000を15回", "p", "hide", 0],
    ["s6_5", "1回のRUSH", "六千の連鎖", "RUSH中に6000が5連続", "s", "show", 0],
    ["s6_6", "1回のRUSH", "止まらぬ六千", "RUSH中に6000が6連続", "r", "hide", 0],
    ["s6_7", "1回のRUSH", "大罪の連鎖", "RUSH中に6000が7連続", "r", "hide", 0],
    ["s6_8", "1回のRUSH", "魔女の寵愛", "RUSH中に6000が8連続", "p", "hide", 0],
    ["rr4", "1回のRUSH", "やり直しの果て", "RUSH中にRe:Startが4連続", "g", "show", 0],
    ["rr5", "1回のRUSH", "ゼロから始める", "RUSH中にRe:Startが5連続", "r", "hide", 0],
    ["rr6", "1回のRUSH", "終わらない死に戻り", "RUSH中にRe:Startが6連続", "p", "hide", 0],
    ["rs5", "1回のRUSH", "やり直しの常連", "1回のRUSHでRe:Startを5回", "b", "show", 0],
    ["rs6", "1回のRUSH", "六度目の再起", "1回のRUSHでRe:Startを6回", "g", "q", 0],
    ["rs8", "1回のRUSH", "死に戻りの達人", "1回のRUSHでRe:Startを8回", "r", "hide", 0],
    ["rs10", "1回のRUSH", "十度の死に戻り", "1回のRUSHでRe:Startを10回", "p", "hide", 0],
    ["rt3", "1回のRUSH", "三度の三百", "1回のRUSHで300を3回", "b", "show", 0],
    ["rt4", "1回のRUSH", "三百まみれ", "1回のRUSHで300を4回", "g", "q", 0],
    ["rt5", "1回のRUSH", "三百の宿命", "1回のRUSHで300を5回", "r", "hide", 0],
    ["rt6", "1回のRUSH", "三百の魔境", "1回のRUSHで300を6回", "p", "hide", 0],
    ["r3_3", "1回のRUSH", "三百の連鎖", "RUSH中に300が3連続", "g", "q", 0],
    ["r3_4", "1回のRUSH", "三百の呪い", "RUSH中に300が4連続", "p", "hide", 0],
    ["e1", "ウェディング", "祝福を受けし者", "ウェディング1回", "g", "q", 1],
    ["e10", "ウェディング", "花嫁の守護者", "ウェディング10回", "s", "q", 0],
    ["e30", "ウェディング", "永遠の誓い", "ウェディング30回", "g", "hide", 0],
    ["ev0", "ウェディング", "蒼の花嫁", "青ウェディングを獲得", "g", "q", 1],
    ["ev1", "ウェディング", "紅の花嫁", "赤ウェディングを獲得", "g", "q", 1],
    ["ev2", "ウェディング", "紫紺の花嫁", "紫ウェディングを獲得", "g", "q", 1],
    ["ev3", "ウェディング", "脳震えの花嫁", "脳震えウェディングを獲得", "g", "q", 1],
    ["ev4", "ウェディング", "心の向こうに", "綾波ウェディングを獲得", "r", "q", 1],
    ["evx4_3", "ウェディング", "あなたは死なないわ", "綾波ウェディングを3回", "r", "hide", 0],
    ["evx4_5", "ウェディング", "綾波レイ", "綾波ウェディングを5回", "p", "hide", 0],
    ["e4", "ウェディング", "五つの誓い", "ウェディング全5種を獲得", "g", "q", 0],
    ["ew2", "ウェディング", "重ねた誓い", "1回のRUSHでウェディング2回", "g", "show", 0],
    ["ew3", "ウェディング", "三度の誓い", "1回のRUSHでウェディング3回", "r", "hide", 0],
    ["ew4", "ウェディング", "誓いの楔", "1回のRUSHでウェディング4回", "p", "hide", 0],
    ["h2000", "ハマり", "耐える者", "2,000回転ハマり", "w", "show", 1],
    ["h2500", "ハマり", "修行僧", "2,500回転ハマり", "s", "show", 0],
    ["h3000", "ハマり", "虚無", "3,000回転ハマり", "r", "hide", 0],
    ["h3500", "ハマり", "無間地獄", "3,500回転ハマり", "p", "hide", 0],
    ["h4000", "ハマり", "時の牢獄", "4,000回転ハマり", "p", "hide", 0],
    ["ne7", "初当たりの流れ", "RUSHの申し子", "初当たり7回連続でRUSH突入", "w", "show", 1],
    ["ne10", "初当たりの流れ", "突破の鬼", "初当たり10回連続でRUSH突入", "b", "show", 1],
    ["ne15", "初当たりの流れ", "運命を掴む者", "初当たり15回連続でRUSH突入", "r", "hide", 0],
    ["nh500x5", "初当たりの流れ", "深淵を覗く者", "5回連続で500回転以上ハマって初当たり", "s", "show", 0],
    ["nh1000x2", "初当たりの流れ", "二重の試練", "2回連続で1,000回転以上ハマって初当たり", "w", "show", 1],
    ["nh1000x3", "初当たりの流れ", "三重の試練", "3回連続で1,000回転以上ハマって初当たり", "r", "hide", 0],
    ["nh1000x4", "初当たりの流れ", "四重の試練", "4回連続で1,000回転以上ハマって初当たり", "p", "hide", 0],
    ["nh500x7", "初当たりの流れ", "深淵の底", "7回連続で500回転以上ハマって初当たり", "r", "hide", 0],
    ["nq30x4", "初当たりの流れ", "疾風迅雷", "4回連続で30回転以内に初当たり", "r", "hide", 0],
    ["nq10x3", "初当たりの流れ", "瞬殺", "3回連続で10回転以内に初当たり", "p", "hide", 0],
    ["nq100x7", "初当たりの流れ", "七連撃", "7回連続で100回転以内に初当たり", "r", "hide", 0],
    ["ne20", "初当たりの流れ", "突破の化身", "初当たり20回連続でRUSH突入", "p", "hide", 0],
    ["wh5", "初当たりの流れ", "白鯨の王", "初当たりの3000＋RUSHが5回続く", "p", "hide", 0],
    ["nq50x3", "初当たりの流れ", "早撃ち", "3回連続で50回転以内に初当たり", "b", "show", 1],
    ["nq30x3", "初当たりの流れ", "神速", "3回連続で30回転以内に初当たり", "s", "hide", 0],
    ["nq100x5", "初当たりの流れ", "五連撃", "5回連続で100回転以内に初当たり", "s", "hide", 0],
    ["nx7", "初当たりの流れ", "門前払い", "初当たりでRUSHに入らない、が7回続く", "b", "show", 1],
    ["nx10", "初当たりの流れ", "見放された者", "初当たりでRUSHに入らない、が10回続く", "g", "q", 0],
    ["nx12", "初当たりの流れ", "RUSHに嫌われし者", "初当たりでRUSHに入らない、が12回続く", "r", "hide", 0],
    ["nx15", "初当たりの流れ", "永遠の門前", "初当たりでRUSHに入らない、が15回続く", "p", "hide", 0],
    ["th4", "初当たりの流れ", "素通り", "RUSHが1回も当たらずに終わる、が4回続く", "b", "show", 1],
    ["th5", "初当たりの流れ", "スルーの洗礼", "RUSHが1回も当たらずに終わる、が5回続く", "g", "q", 0],
    ["th6", "初当たりの流れ", "虚ろな連鎖", "RUSHが1回も当たらずに終わる、が6回続く", "r", "hide", 0],
    ["th7", "初当たりの流れ", "死に戻れない", "RUSHが1回も当たらずに終わる、が7回続く", "r", "hide", 0],
    ["th8", "初当たりの流れ", "ループの果て", "RUSHが1回も当たらずに終わる、が8回続く", "p", "hide", 0],
    ["wh3", "初当たりの流れ", "白鯨の巣", "初当たりの3000＋RUSHが3回続く", "s", "show", 1],
    ["wh4", "初当たりの流れ", "白鯨の群れ", "初当たりの3000＋RUSHが4回続く", "r", "hide", 0],
    ["bb3_2", "初当たりの流れ", "爆裂の二重奏", "3万発以上のRUSHが2回続く", "g", "q", 0],
    ["bb3_3", "初当たりの流れ", "爆裂三連星", "3万発以上のRUSHが3回続く", "r", "hide", 0],
    ["bb5_2", "初当たりの流れ", "双つの奇跡", "5万発以上のRUSHが2回続く", "p", "hide", 0],
    ["f1_1", "初当たりの流れ", "一発目", "1回転目で初当たり（通算1回）", "w", "show", 1],
    ["f1_5", "初当たりの流れ", "一撃必中", "1回転目で初当たり（通算5回）", "g", "q", 0],
    ["f1_8", "初当たりの流れ", "神の指", "1回転目で初当たり（通算8回）", "r", "hide", 0],
    ["b100", "6000", "6000使い", "6000を100回", "w", "show", 1],
    ["b500", "6000", "6000の化身", "6000を500回", "g", "hide", 0],
    ["p_rbow", "プレミア演出", "虹の囁き", "虹バレを見る", "w", "show", 1],
    ["p_whale", "プレミア演出", "白鯨の目撃者", "白鯨襲来を見る", "w", "show", 1],
    ["p_sp", "プレミア演出", "鬼がかってますね", "『鬼がかってますねSP』を見る", "g", "show", 1],
    ["p_excellent", "プレミア演出", "エクセレント", "Excellent予告を見る", "g", "show", 1],
    ["p_t77", "プレミア演出", "七十七の確信", "信頼度「77%」を見る", "g", "show", 1],
    ["p_t6000", "プレミア演出", "六千パーセント", "信頼度「6000%」を見る", "g", "show", 1],
    ["p_push", "プレミア演出", "押された者", "PUSH（レムとエミリア）を見る", "g", "q", 1],
    ["p_hikkome", "プレミア演出", "引っ込められない", "もう引っ込められませんよ？を見る", "g", "q", 1],
    ["p_rainrem", "プレミア演出", "虹の福音", "虹色のレムを見る", "g", "q", 1],
    ["p_holdbtn", "プレミア演出", "長押しの覚悟", "ボタン長押しを見る", "g", "q", 1],
    ["p_kaworu", "プレミア演出", "最後のシ者", "最後のシ者を見る", "r", "q", 1],
    ["p_o3000", "プレミア演出", "三千の啓示", "3,000濃厚の演出を見る", "w", "show", 1],
    ["p_o6000", "プレミア演出", "六千の啓示", "6,000濃厚の演出を見る（裏OKボタン）", "b", "show", 0],
    ["p_ippatsu", "プレミア演出", "一発の啓示", "一発告知を見る（裏OKボタン）", "b", "show", 0],
    ["p_revive", "プレミア演出", "死に戻りの証", "リザルト死に戻り復活を見る", "g", "show", 1],
    ["p_atk", "プレミア演出", "鬼の一撃", "落ちブルATTACKを見る", "g", "q", 1],
    ["p_swarm", "プレミア演出", "六千の群れ", "6000群予告を見る", "g", "q", 1],
    ["p_nfKanji", "プレミア演出", "虹に染まる鬼", "鬼の文字が虹色に輝くのを見る", "s", "q", 1],
    ["p_nfVanish", "プレミア演出", "消えた影", "歩いていたレムが消えるのを見る", "b", "q", 1],
    ["p_nfApproach", "プレミア演出", "迫りくる鬼", "レムが迫ってくるのを見る", "s", "q", 1],
    ["p_nfPass", "プレミア演出", "鬼の通り道", "レム通過予告を見る", "r", "q", 1],
    ["p_nfWalkOut", "プレミア演出", "去りゆく背中", "歩いていたレムが右へ歩き去るのを見る", "s", "q", 1],
    ["p_nfReverse", "プレミア演出", "あべこべの足音", "レムが逆向きに歩くのを見る", "s", "q", 1],
    ["p_nfReverseOut", "プレミア演出", "来た道へ", "レムが逆向きのまま左へ歩き去るのを見る", "g", "q", 1],
    ["p_shirobare", "プレミア演出", "白い予兆", "先バレ無しの3000（白バレ）を見る", "w", "show", 1],
    ["p_gen", "プレミア演出", "言質、取られました", "言質とりました予告を見る", "w", "q", 1],
    ["p_cmgold", "プレミア演出", "黄金の鬼", "金の鬼図柄が揃う", "w", "q", 0],
    ["p_cm6000", "プレミア演出", "六千の鬼", "鬼がかり6000図柄が3つ揃う", "w", "q", 0],
    ["p_aru_r", "プレミア演出", "氷に映る想い", "アルヒューマで氷にレムの顔が映る", "w", "q", 0],
    ["p_akirame", "プレミア演出", "諦めない心", "諦め注意から復活する", "g", "q", 1],
    ["p_last300", "プレミア演出", "300だけどね", "ST最終回転で300", "r", "q", 0],
    ["p_last1500", "プレミア演出", "土壇場の1500", "ST最終回転で1500", "g", "show", 1],
    ["p_lastRestart", "プレミア演出", "Re:", "ST最終回転でRe:Start", "r", "q", 0],
    ["p_ochiscroll", "プレミア演出", "落ちブルの洗礼", "RUSH中に「落ちブル」の縦文字を見る", "w", "show", 1],
    ["p_mania", "プレミア演出", "演出マニア", "プレミア演出を合計30回見る", "s", "show", 1],
    ["nsp5", "プレミア回数", "超プレミアの常連", "超プレミアを合計5回見る", "s", "show", 1],
    ["nsp10", "プレミア回数", "超プレミア蒐集家", "超プレミアを合計10回見る", "g", "show", 0],
    ["nsp15", "プレミア回数", "超プレミアの覇者", "超プレミアを合計15回見る", "g", "show", 0],
    ["nsp20", "プレミア回数", "超プレミアの主", "超プレミアを合計20回見る", "g", "show", 0],
    ["nc3_sp", "プレミア回数", "鬼がかりの常連", "「鬼がかってますね」を3回", "g", "q", 0],
    ["nc3_t77", "プレミア回数", "七十七の導き", "「七十七の確信」を3回", "g", "q", 0],
    ["nc3_swarm", "プレミア回数", "群れを率いる者", "「六千の群れ」を3回", "g", "q", 0],
    ["nc3_gen", "プレミア回数", "言質を重ねて", "「言質、取られました」を3回", "b", "q", 1],
    ["nc3_akirame", "プレミア回数", "もう諦めない", "「諦めない心」を3回", "g", "q", 0],
    ["nc3_push", "プレミア回数", "背中を押す手", "「押された者」を3回", "g", "q", 0],
    ["nc3_rainrem", "プレミア回数", "七色の祈り", "「虹の福音」を3回", "g", "q", 0],
    ["nc3_holdbtn", "プレミア回数", "離さない指先", "「長押しの覚悟」を3回", "g", "q", 0],
    ["nc3_kaworu", "プレミア回数", "歌はいいね", "「最後のシ者」を3回", "r", "hide", 0],
    ["nc3_excellent", "プレミア回数", "卓越の証", "「エクセレント」を3回", "g", "hide", 0],
    ["nc3_t6000", "プレミア回数", "六千の確信", "「六千パーセント」を3回", "g", "hide", 0],
    ["nc2_atk", "プレミア回数", "鬼の追撃", "「鬼の一撃」を2回", "g", "q", 0],
    ["nc3_hikkome", "プレミア回数", "もう戻れない", "「引っ込められない」を3回", "g", "hide", 0],
    ["nc7_gen", "プレミア回数", "言質の蒐集家", "「言質、取られました」を7回", "s", "q", 0],
    ["nc10_akirame", "プレミア回数", "絶対諦めない", "「諦めない心」を10回", "r", "hide", 0],
    ["nc5_push", "プレミア回数", "運命を押す者", "「押された者」を5回", "r", "hide", 0],
    ["nc5_hikkome", "プレミア回数", "後には引けない", "「引っ込められない」を5回", "r", "hide", 0],
    ["nc10_rainrem", "プレミア回数", "虹の加護", "「虹の福音」を10回", "r", "hide", 0],
    ["nc10_holdbtn", "プレミア回数", "鋼の親指", "「長押しの覚悟」を10回", "r", "hide", 0],
    ["nc10_excellent", "プレミア回数", "完全無欠", "「エクセレント」を10回", "p", "hide", 0],
    ["nc10_atk", "プレミア回数", "鬼神降臨", "「鬼の一撃」を10回", "p", "hide", 0],
    ["nc5_kaworu", "プレミア回数", "渚カヲル", "「最後のシ者」を5回", "p", "hide", 0],
    ["nc5_atk", "プレミア回数", "鬼の連撃", "「鬼の一撃」を5回", "r", "hide", 0],
    ["nc10_push", "プレミア回数", "天命の一押し", "「押された者」を10回", "p", "hide", 0],
    ["nc10_hikkome", "プレミア回数", "引き返せない道", "「引っ込められない」を10回", "p", "hide", 0],
    ["nc3_lastRestart", "プレミア回数", "Re:Re:", "「Re:」を3回", "r", "hide", 0],
    ["nc10_lastRestart", "プレミア回数", "Re:Life", "「Re:」を10回", "p", "hide", 0],
    ["nc3_last300", "プレミア回数", "やっぱり300", "「300だけどね」を3回", "p", "hide", 0],
    ["nc10_last300", "プレミア回数", "300の申し子", "「300だけどね」を10回", "p", "hide", 0],
    ["nsp30", "プレミア回数", "超プレミアの化身", "超プレミアを合計30回見る", "r", "hide", 0],
    ["nok1", "裏ボタン", "裏ボタンの目覚め", "裏ボタン（OK）を光らせる", "w", "show", 0],
    ["nok10", "裏ボタン", "裏ボタンの使い手", "裏ボタン（OK）を10回光らせる", "b", "show", 0],
    ["nok30", "裏ボタン", "裏ボタンの達人", "裏ボタン（OK）を30回光らせる", "s", "show", 0],
    ["k1", "王者", "日間王者", "日間収支で1位になる", "s", "show", 1],
    ["k5", "王者", "常勝", "日間収支で通算5回1位になる", "g", "show", 0],
    ["km", "王者", "月間王者", "月間収支で1位になる", "g", "hide", 0],
    ["k10", "王者", "絶対王者", "日間収支で通算10回1位になる", "r", "hide", 0],
    ["km3", "王者", "月の覇者", "月間収支で通算3回1位になる", "r", "hide", 0],
    ["nt10", "称号の数", "称号コレクター", "称号を10個獲得", "w", "show", 0],
    ["nt25", "称号の数", "称号マスター", "称号を25個獲得", "b", "show", 0],
    ["nt50", "称号の数", "称号の王", "称号を50個獲得", "s", "show", 0],
    ["ntall", "称号の数", "鬼がかりの頂", "「頂への道」の称号を全部獲得", "g", "show", 0],
    ["nt5", "称号の数", "称号の芽生え", "称号を5個獲得", "w", "show", 0],
    ["nt15", "称号の数", "称号の旅人", "称号を15個獲得", "w", "show", 0],
    ["nt20", "称号の数", "称号の収集家", "称号を20個獲得", "b", "show", 0],
    ["nt30", "称号の数", "称号の求道者", "称号を30個獲得", "b", "show", 0],
    ["nt40", "称号の数", "称号の守り手", "称号を40個獲得", "s", "show", 0],
    ["nt60", "称号の数", "称号の賢人", "称号を60個獲得", "g", "show", 0],
    ["nt75", "称号の数", "称号の覇者", "称号を75個獲得", "g", "show", 0],
    ["nt100", "称号の数", "称号の神髄", "称号を100個獲得", "r", "hide", 0],
  ];
  const TDEF = {}; TITLE_DEF.forEach(r => { TDEF[r[0]] = { id: r[0], grp: r[1], n: r[2], d: r[3], col: r[4], mode: r[5], all: !!r[6] }; });
  // 段階のある称号：前の段階を取ると、次の段階の「？？？」が解ける
  const CHAINS = [['w0', 'w1', 'w2', 'w3', 'w4', 'w5', 'w6', 'w7', 'w8'], ['l0', 'l1', 'l2', 'l3', 'l4', 'l5', 'l6', 'l7'], ['dw0', 'dw1', 'dw2', 'dw3', 'dw4'], ['dl0', 'dl1', 'dl2', 'dl3', 'dl4'],
    ['n3w10', 'n3w20', 'n3w30'], ['n3l10', 'n3l20', 'n3l30'], ['n5w', 'n5w10'], ['s10000', 's100000', 's1000000'], ['c10', 'c20', 'c25', 'c30'], ['d30000', 'd50000', 'd60000', 'd70000', 'd80000', 'd90000', 'd100000'],
    ['e1', 'e10', 'e30'], ['h2000', 'h2500', 'h3000'], ['ne7', 'ne10', 'ne15'], ['nh1000x2', 'nh1000x3'], ['nq50x3', 'nq30x3'], ['b100', 'b500'], ['nsp5', 'nsp10', 'nsp15', 'nsp20', 'nsp30'],
    ['p_sp', 'nc3_sp'], ['p_t77', 'nc3_t77'], ['p_swarm', 'nc3_swarm'], ['p_gen', 'nc3_gen', 'nc7_gen'], ['p_akirame', 'nc3_akirame'], ['p_push', 'nc3_push'], ['p_rainrem', 'nc3_rainrem'], ['p_holdbtn', 'nc3_holdbtn'],
    ['p_kaworu', 'nc3_kaworu'], ['p_excellent', 'nc3_excellent'], ['p_t6000', 'nc3_t6000'], ['p_atk', 'nc2_atk'], ['p_hikkome', 'nc3_hikkome'], ['nok1', 'nok10', 'nok30'], ['k1', 'k5'], ['nt5', 'nt10', 'nt15', 'nt20', 'nt25', 'nt30', 'nt40', 'nt50', 'nt60', 'nt75', 'nt100'],
    ['p_akirame', 'nc3_akirame', 'nc10_akirame'], ['p_push', 'nc3_push', 'nc5_push'], ['p_hikkome', 'nc3_hikkome', 'nc5_hikkome'], ['p_rainrem', 'nc3_rainrem', 'nc10_rainrem'], ['p_holdbtn', 'nc3_holdbtn', 'nc10_holdbtn'], ['p_excellent', 'nc3_excellent', 'nc10_excellent'], ['p_atk', 'nc2_atk', 'nc10_atk'], ['p_kaworu', 'nc3_kaworu', 'nc5_kaworu'], ['ev4', 'evx4_3', 'evx4_5'],
    ['nx7', 'nx10', 'nx12', 'nx15'], ['th4', 'th5', 'th6', 'th7', 'th8'], ['wh3', 'wh4'], ['bb3_2', 'bb3_3'], ['f1_1', 'f1_5', 'f1_8'], ['r6_7', 'r6_9', 'r6_10', 'r6_12', 'r6_15'], ['s6_5', 's6_6', 's6_7', 's6_8'], ['rr4', 'rr5'], ['r3_3', 'r3_4'], ['ew2', 'ew3', 'ew4'],     // ★v16
    ['h2000', 'h2500', 'h3000', 'h3500', 'h4000'], ['nh1000x2', 'nh1000x3', 'nh1000x4'], ['nq30x3', 'nq30x4'], ['ne7', 'ne10', 'ne15', 'ne20'], ['wh3', 'wh4', 'wh5'],     // ★v17.03
    ['c10', 'c20', 'c25', 'c30', 'c35', 'c40', 'c50'], ['d90000', 'd100000', 'd120000'], ['dw3', 'dw4', 'dw5'], ['dl3', 'dl4', 'dl5'], ['n3w30', 'n3w50'], ['n5w', 'n7w'], ['rr4', 'rr5', 'rr6'],
    ['rs5', 'rs6', 'rs8', 'rs10'], ['rt3', 'rt4', 'rt5', 'rt6'], ['k1', 'k5', 'k10'], ['km', 'km3'],
    ['p_atk', 'nc2_atk', 'nc5_atk', 'nc10_atk'], ['p_push', 'nc3_push', 'nc5_push', 'nc10_push'], ['p_hikkome', 'nc3_hikkome', 'nc5_hikkome', 'nc10_hikkome'], ['p_lastRestart', 'nc3_lastRestart', 'nc10_lastRestart'], ['p_last300', 'nc3_last300', 'nc10_last300']];
  const PREV = {}; CHAINS.forEach(c => c.forEach((id, i) => { if (i > 0 && TDEF[id]) PREV[id] = c[i - 1]; }));
  const SUPER_PM = ['rainrem', 'push', 'hikkome', 'holdbtn', 'atk', 'excellent', 'kaworu', 'akirame', 'last300', 'lastRestart'];     // ★v14 超プレミア（＋綾波ウェディング）
  const W_V = [1e5, 3e5, 5e5, 1e6, 2e6, 3e6, 5e6, 1e7, 3e7], L_V = [1e5, 3e5, 5e5, 1e6, 2e6, 3e6, 5e6, 1e7], D_V = [1e5, 3e5, 5e5, 1e6, 2e6, 3e6];
  const WV_T = ['蒼の花嫁', '紅の花嫁', '紫紺の花嫁', '脳震えの花嫁', '心の向こうに'];
  // 条件：{ ok, cur, need }（cur/need は回数系だけ。一覧で「2／3回」のように出す）
  function titleCond(id, s) {
    const pm = s.prem || {}, st = s.st || {}, cnt = (k) => (pm[k] || 0) + (k === 'akirame' ? (pm.last6000 || 0) : 0);
    let m;
    const R = (ok, cur, need) => ({ ok: !!ok, cur, need });
    if ((m = /^w(\d)$/.exec(id))) return R(s.lp >= W_V[+m[1]]);
    if ((m = /^l(\d)$/.exec(id))) return R(-s.lt >= L_V[+m[1]]);
    if ((m = /^dw(\d)$/.exec(id))) return R(s.dpk >= D_V[+m[1]]);
    if ((m = /^dl(\d)$/.exec(id))) return R(-s.dtr >= D_V[+m[1]]);
    if ((m = /^n3w(\d+)$/.exec(id))) return R((st['w' + m[1]] || 0) >= 3, Math.min(st['w' + m[1]] || 0, 3), 3);
    if ((m = /^n3l(\d+)$/.exec(id))) return R((st['l' + m[1]] || 0) >= 3, Math.min(st['l' + m[1]] || 0, 3), 3);
    if (id === 'n5w') return R((st.pos || 0) >= 5, Math.min(st.pos || 0, 5), 5);
    if (id === 'n5l') return R((st.neg || 0) >= 5, Math.min(st.neg || 0, 5), 5);
    if (id === 'n7w') return R((st.pos || 0) >= 7, Math.min(st.pos || 0, 7), 7);     // ★v17.03
    if (id === 'n5w10') return R((st.w10 || 0) >= 5, Math.min(st.w10 || 0, 5), 5);
    if ((m = /^s(\d+)$/.exec(id))) return R(s.spins >= +m[1]);
    if ((m = /^c(\d+)$/.exec(id))) return R(s.mc >= +m[1]);
    if ((m = /^d(\d+)$/.exec(id))) return R(s.maxDisp >= +m[1]);
    if ((m = /^e(1|10|30)$/.exec(id))) return R(s.wed >= +m[1], Math.min(s.wed, +m[1]), +m[1]);
    if ((m = /^ev(\d)$/.exec(id))) return R(((s.wv || [])[+m[1]] || 0) > 0);
    if ((m = /^evx(\d)_(\d+)$/.exec(id))) { const t = (s.wv || [])[+m[1]] || 0; return R(t >= +m[2], Math.min(t, +m[2]), +m[2]); }     // ★v14 同じウェディングを○回
    if (id === 'e4') { const n = (s.wv || []).filter(x => x > 0).length; return R(n >= 5, n, 5); }
    if ((m = /^h(\d+)$/.exec(id))) return R(s.maxHama >= +m[1]);
    if ((m = /^ne(\d+)$/.exec(id))) return R((st.entMax || 0) >= +m[1], Math.min(st.entMax || 0, +m[1]), +m[1]);
    if ((m = /^nh(\d+)x(\d+)$/.exec(id))) return R((st['h' + m[1]] || 0) >= +m[2], Math.min(st['h' + m[1]] || 0, +m[2]), +m[2]);
    if ((m = /^nq(\d+)x(\d+)$/.exec(id))) return R((st['q' + m[1]] || 0) >= +m[2], Math.min(st['q' + m[1]] || 0, +m[2]), +m[2]);
    if ((m = /^b(\d+)$/.exec(id))) return R(s.n6000 >= +m[1], Math.min(s.n6000, +m[1]), +m[1]);
    if ((m = /^nok(\d+)$/.exec(id))) { const t = pm.okbtn || 0; return R(t >= +m[1], Math.min(t, +m[1]), +m[1]); }
    if (id === 'p_mania') { const t = Object.keys(pm).filter(k => k !== 'okbtn').reduce((a, k) => a + pm[k], 0); return R(t >= 30, Math.min(t, 30), 30); }
    if ((m = /^p_(.+)$/.exec(id))) return R(cnt(m[1]) >= 1);
    if ((m = /^nsp(\d+)$/.exec(id))) { const t = SUPER_PM.reduce((a, k) => a + cnt(k), 0) + ((s.wv || [])[4] || 0); return R(t >= +m[1], Math.min(t, +m[1]), +m[1]); }
    if ((m = /^nc(\d+)_(.+)$/.exec(id))) return R(cnt(m[2]) >= +m[1], Math.min(cnt(m[2]), +m[1]), +m[1]);
    // ★v16 新しい称号（初当たりの流れ・1回のRUSH・ウェディング）
    { const MX = { nx: 'nentMax', th: 'thruMax', wh: 'whMax', r6_: 'r6Max', s6_: 's6Max', rr: 'rrMax', r3_: 'r3Max', ew: 'ewMax', f1_: 'f1', rs: 'rsMax', rt: 'rtMax' };     // ★v17.03 rs/rt＝1回のRUSHのRe:Start／300の回数
      if ((m = /^(nx|th|wh|rr|ew|r6_|s6_|r3_|f1_|rs|rt)(\d+)$/.exec(id))) { const t = st[MX[m[1]]] || 0, n = +m[2]; return R(t >= n, Math.min(t, n), n); } }
    if ((m = /^bb([35])_(\d+)$/.exec(id))) { const t = st['bb' + m[1] + 'Max'] || 0, n = +m[2]; return R(t >= n, Math.min(t, n), n); }     // ★v17.02
    if (id === 'k1') return R(s.cw >= 1); if (id === 'k5') return R(s.cw >= 5, Math.min(s.cw, 5), 5); if (id === 'km') return R(s.mw >= 1);
    if (id === 'k10') return R(s.cw >= 10, Math.min(s.cw, 10), 10); if (id === 'km3') return R(s.mw >= 3, Math.min(s.mw, 3), 3);     // ★v17.03
    return R(false);
  }
  // ★プレミアのid → 称号名（みんなの「履歴」で表示）
  function pmName(id) {
    if (id === 'last6000') id = 'akirame';    // 旧「土壇場の6000」は「諦めない心」に引き継ぎ
    const m = /^wv([0-4])$/.exec(id); if (m) return '💍 ' + ((+m[1] === 4 && !(data.got || []).includes('ev4')) ? '？？？' : WV_T[+m[1]]);
    const t = TDEF['p_' + id]; return t ? (id === 'kaworu' ? '✨ ' : '🏆 ') + t.n : '';
  }
  // 称号の一覧（条件つき）。一度取った称号は data.got に残り、条件が外れても消えない
  function achList(s) {
    if (!Array.isArray(data.got)) data.got = [];
    const got = new Set(data.got), A = [];
    TITLE_DEF.forEach(r => { const t = TDEF[r[0]]; if (/^nt/.test(t.id)) return; const c = titleCond(t.id, s); A.push(Object.assign({}, t, { ok: c.ok || got.has(t.id), cur: c.cur, need: c.need })); });
    const okN = A.filter(x => x.ok).length, allDone = A.filter(x => x.all).every(x => x.ok);
    TITLE_DEF.forEach(r => { const t = TDEF[r[0]]; if (!/^nt/.test(t.id)) return; const need = t.id === 'ntall' ? 0 : +t.id.slice(2);
      const ok = (t.id === 'ntall' ? allDone : okN >= need) || got.has(t.id); A.push(Object.assign({}, t, { ok, cur: t.id === 'ntall' ? A.filter(x => x.all && x.ok).length : Math.min(okN, need), need: t.id === 'ntall' ? A.filter(x => x.all).length : need })); });
    const okSet = new Set(A.filter(x => x.ok).map(x => x.id));
    // ★v16 見せ方：取った称号＝名前と条件／金以上で未獲得＝名前も条件も？？？（演出のネタバレ防止）／白〜銀の？？？＝前の段を取ると条件だけ（名前は取るまで？？？）／隠し＝取るまで出さない
    A.forEach(x => { const hi = x.col === 'g' || x.col === 'r' || x.col === 'p';
      x.open = x.ok || (!hi && x.mode === 'show');
      x.condOpen = x.open || (!hi && x.mode === 'q' && !!PREV[x.id] && okSet.has(PREV[x.id]));
      x.visible = x.ok || x.mode !== 'hide'; });
    return A;
  }
  // 連続記録（日ごとの収支・初当たりの流れ）。最高値だけ data.st に残す（日別データは45日で消えるため）
  function updStreaks() {
    if (!data.st || typeof data.st !== 'object') data.st = {};
    const st = data.st, days = Object.keys(data.life.days).sort().map(k => data.life.days[k]).filter(b => b.spins > 0);
    const run = (f) => { let c = 0, mx = 0; days.forEach(b => { if (f(b.profit)) { c++; mx = Math.max(mx, c); } else c = 0; }); return mx; };
    const up = (k, v) => { st[k] = Math.max(st[k] || 0, v); };
    up('pos', run(p => p > 0)); up('neg', run(p => p < 0));
    [10, 20, 30, 50].forEach(a => { up('w' + a, run(p => p >= a * 1e4)); up('l' + a, run(p => p <= -a * 1e4)); });
    return st;
  }
  function ownStat() {
    const L = data.life, a = L.all;
    return { lp: a.pk, lt: a.tr, dpk: a.dpk || 0, dtr: a.dtr || 0, spins: a.spins, mc: Math.max(a.mc || 0, data.totals.maxChain), maxDisp: Math.max(a.maxDisp, (data.top[0] || {}).disp || 0), wed: Math.max(a.wed, data.wedding.length),
      wv: [a.wv0, a.wv1, a.wv2, a.wv3, a.wv4 || 0], maxHama: a.maxHama, n6000: a.n6000, prem: data.prem || {}, cw: (data.won.days || []).length, mw: (data.won.months || []).length, st: updStreaks() };
  }
  const titleCount = () => achList(ownStat()).filter(x => x.ok).length;
  // ★初当たりの流れ（連続RUSH突入・連続ハマり・連続早当たり）。今後のプレイから数える
  function noteFirstHit(spins, rush, is3000 = false) {
    if (blocked()) return;
    if (!data.st || typeof data.st !== 'object') data.st = {};
    const st = data.st, c = st.cur || (st.cur = {});
    const step = (k, hit, maxK) => { c[k] = hit ? (c[k] || 0) + 1 : 0; st[maxK] = Math.max(st[maxK] || 0, c[k]); };
    step('ent', !!rush, 'entMax');
    step('nent', !rush, 'nentMax'); step('wh', !!(rush && is3000), 'whMax');     // ★v16 RUSHに入らない連続／3000＋RUSHの連続
    if (num(spins) === 1) st.f1 = (st.f1 || 0) + 1;     // ★v16 1回転目で初当たり
    if (rush) { c.r6 = 0; c.rR = 0; c.r3 = 0; }
    step('h500', spins >= 500, 'h500'); step('h1000', spins >= 1000, 'h1000');
    step('q10', spins <= 10, 'q10'); step('q30', spins <= 30, 'q30'); step('q50', spins <= 50, 'q50'); step('q100', spins <= 100, 'q100');
    lifeVer++; pushSoon = true; save();
  }
  // ★称号獲得の通知用：まだ通知していない「取得済み称号」を返す（通知済みは別キーで保存）。初回は今ある称号を通知済み扱いにして一気に出さない
  const TSEEN = 'rezero-oni2:tseen';
  function checkNewTitles() {
    if (blocked()) return [];
    let A; try { A = achList(ownStat()).filter(x => x.ok); } catch (e) { return []; }
    { const g = new Set(data.got || []), before = g.size; if (!data.gotAt || typeof data.gotAt !== 'object') data.gotAt = {};
      A.forEach(x => { if (!g.has(x.id)) { g.add(x.id); if (before > 0) data.gotAt[x.id] = Date.now(); } });
      if (g.size !== before) { data.got = [...g]; lifeVer++; save(); } }
    let seen = null; try { seen = JSON.parse(localStorage.getItem(TSEEN) || 'null'); } catch (e) { seen = null; }
    if (!Array.isArray(seen)) { try { localStorage.setItem(TSEEN, JSON.stringify(A.map(x => x.id))); } catch (e) {} return []; }
    const set = new Set(seen), nw = A.filter(x => !set.has(x.id));
    if (!nw.length) return [];
    nw.forEach(x => set.add(x.id)); try { localStorage.setItem(TSEEN, JSON.stringify([...set])); } catch (e) {}
    const tLeft = A.length ? achList(ownStat()).filter(x => x.all && x.mode !== 'del' && !x.ok).length : 0;     // ★v16 頂への道 あと何個
    return nw.map(x => ({ id: x.id, n: x.n, d: x.d, secret: x.mode !== 'show' || x.col === 'r' || x.col === 'p', grp: x.grp, col: x.col, book: x.all ? 'tower' : 'yari', left: tLeft }));
  }
  // ★v17.03 書き出し用：取った称号の一覧（取った時刻つき。v16より前に取ったものは時刻なし）
  function titleSnapshot() {
    const at = data.gotAt || {};
    return (data.got || []).filter(id => TDEF[id]).map(id => ({ id, 名前: TDEF[id].n, 色: TDEF[id].col, 分類: TDEF[id].grp, 頂への道: TDEF[id].all, 取った時刻: at[id] ? new Date(at[id] + 9 * 3600e3).toISOString().replace('T', ' ').slice(0, 16) : null }));
  }
  const tplate = (id, off) => { const t = TDEF[id]; return t ? `<span class="rec-ttl c${t.col}${off ? ' off' : ''}">${escapeHtml(t.n)}</span>` : ''; };
  const bestOf = (T, v) => { let r = null; T.forEach(([t, n], i) => { if (v >= t) r = { n, tier: i + 1 }; }); return r; };
  const plate = (g, tier, n) => `<span class="rec-ttl ${g === 'win' ? 'w' : g === 'lose' ? 'n' : g === 'secret' ? 'lock' : 'e'}${g === 'win' || g === 'lose' ? tier : ''}">${escapeHtml(n)}</span>`;
  const winPlate = (lp) => { const b = bestOf(WIN_T, num(lp)); return b ? plate('win', b.tier, b.n) : ''; };
  const losePlate = (lt) => { const b = bestOf(LOSE_T, -num(lt)); return b ? plate('lose', b.tier, b.n) : ''; };
  // 引き：期待収支との差を「σ」で（±1σ前後が普通）
  function luckOf(e) {
    if (e.lk === undefined || e.lk === null) return null;
    const sp = num(e.spins); if (sp < 300) return null;
    const z = num(e.lk) / (EV_SIG * Math.sqrt(sp));
    const w = z >= 2 ? '絶好調' : z >= 1 ? '好調' : z > -1 ? 'ふつう' : z > -2 ? '不調' : '超不調';
    return { z, w, yen: num(e.lk) };
  }
  const luckStr = (e) => { const l = luckOf(e); return l ? `${yen(l.yen)}（${l.z >= 0 ? '+' : '−'}${Math.abs(l.z).toFixed(1)}σ・${l.w}）` : '-'; };

  // ---- 王者バッジ（先月の月間王者／昨日の王者。絵文字ではなくコードで描いた金属プレート） ----
  let champ = { t: 0, m: null, y: null, ml: '' }, hall = { t: 0, list: null };
  function monthsBack(n) { const d = new Date(nowT() + 9 * 3600e3); let y = d.getUTCFullYear(), m = d.getUTCMonth() + 1; const out = []; for (let i = 0; i < n; i++) { m--; if (m === 0) { y--; m = 12; } out.push(`${y}${String(m).padStart(2, '0')}`); } return out; }
  async function top1(path) {
    try {
      const res = await net(`${path}.json?orderBy=%22profit%22&limitToLast=1`); if (!res.ok) return false;
      const o = await res.json() || {}, ks = Object.keys(o); if (!ks.length) return null;
      const e = o[ks[0]]; if (!e || num(e.profit) <= 0) return null;
      return { pid: ks[0], name: str(e.name, NAME_LEN * 2) || '名無し', profit: num(e.profit) };
    } catch (e) { return false; }   // false=通信失敗 / null=1位なし
  }
  async function loadChamps(force) {
    if (!onlineEnabled()) return champ;
    if (!force && Date.now() - champ.t < 600000) return champ;
    champ.t = Date.now();
    const ml = monthsBack(1)[0], [m, y] = await Promise.all([top1(`/bal/month/${ml}`), top1(`/bal/day/${jstKeys(nowT() - 864e5).d}`)]);
    champ.m = m; champ.y = y; champ.ml = ml; return champ;
  }
  // 王者殿堂：先月の月間王者＋直近7日の日間王者（小さめ）
  async function loadHall(force) {
    if (!onlineEnabled()) return hall;
    if (!force && hall.list && Date.now() - hall.t < 600000) return hall;
    hall.t = Date.now();
    const days = []; for (let i = 1; i <= 7; i++) days.push(jstKeys(Date.now() - i * 864e5).d);
    const ml = monthsBack(1)[0], r = await Promise.all([top1(`/bal/month/${ml}`)].concat(days.map(d => top1(`/bal/day/${d}`))));
    hall.list = { month: Object.assign({ m: ml }, r[0] || {}), days: days.map((d, i) => Object.assign({ d }, r[i + 1] || {})) }; return hall;
  }
  // 1位回数：自分が日間／月間の1位だったかを、起動時に直近分だけ確認して自己申告（取りこぼしあり：7日以上開かないと数えられない）
  let claimBusy = false, claimT = 0;
  async function claimWins() {
    if (claimBusy || !onlineEnabled() || !data.pid || blocked() || Date.now() - claimT < 300000) return;
    claimBusy = true; claimT = Date.now();
    try {
      const W = data.won, chk = new Set(W.chk); let changed = false;
      const todo = [];
      for (let i = 1; i <= 7; i++) { const d = jstKeys(Date.now() - i * 864e5).d; if (!chk.has(d)) todo.push(['d', d]); }
      monthsBack(2).forEach(m => { if (!chk.has(m)) todo.push(['m', m]); });
      for (const [k, key] of todo) {
        const t = await top1(k === 'd' ? `/bal/day/${key}` : `/bal/month/${key}`);
        if (t === false) continue;                       // 通信失敗：次回また確認
        if (t && t.pid === data.pid) { const arr = k === 'd' ? W.days : W.months; if (!arr.includes(key)) arr.push(key); }
        W.chk.push(key); changed = true;                 // 確認済み（1位なしの日も含む）
      }
      W.chk = W.chk.slice(-40);
      if (changed) { lifeVer++; pushSoon = true; save(); }
    } catch (e) {} finally { claimBusy = false; }
  }
  setTimeout(() => { try { claimWins(); } catch (e) {} }, 6000);
  const CROWN = '<svg viewBox="0 0 24 16" width="13" height="9" style="flex:none"><defs><linearGradient id="rcg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff7c2"/><stop offset="1" stop-color="#b45309"/></linearGradient></defs><path d="M2 14 L3 4 L8 9 L12 2 L16 9 L21 4 L22 14 Z" fill="url(#rcg)" stroke="#7c2d12" stroke-width="1" stroke-linejoin="round"/><circle cx="3" cy="4" r="1.6" fill="#fde68a"/><circle cx="12" cy="2" r="1.6" fill="#fde68a"/><circle cx="21" cy="4" r="1.6" fill="#fde68a"/></svg>';
  function crowns(pid) {
    let h = '';
    if (champ.m && champ.m.pid === pid) h += `<span class="rec-crown">${CROWN}${+champ.ml.slice(4)}月王者</span>`;
    if (champ.y && champ.y.pid === pid) h += `<span class="rec-crown y">${CROWN}昨日の王者</span>`;
    return h;
  }
  function rotOf(b) { return (b && b.used >= 500 && b.rs >= 30) ? Math.round(b.rs / (b.used / 250) * 100) / 100 : 0; }
  function entryOf(b, kind) {
    const o = { name: cleanName(data.lastName), profit: b.profit, spins: b.spins, hits: Math.min(b.hits, b.spins), rushes: b.rushes, disp: b.disp, maxDisp: Math.min(b.maxDisp, 20000000), n6000: b.n6000, wed: b.wed, maxHama: Math.min(b.maxHama || 0, 1000000), trend: trendStr(kind), ts: Date.now() }, rt = rotOf(b);
    if (rt) o.rot = rt;
    o.pk = Math.max(0, b.pk); o.tr = Math.min(0, b.tr); o.lp = Math.max(0, data.life.all.pk); o.lt = Math.min(0, data.life.all.tr); o.tt = Math.min(titleCount(), 500);
    o.eq = (data.eq && TDEF[data.eq]) ? data.eq : '';
    if (kind === 'ball') { try { const tl = achList(ownStat()).filter(x => x.ok).map(x => x.id).join(','); if (tl && tl.length <= 1500) o.tl = tl; } catch (e) {} }
    o.cw = Math.min((data.won.days || []).length, 1000); o.mw = Math.min((data.won.months || []).length, 1000);
    if (b.mc) o.mc = Math.min(b.mc, 3000);
    if (b.used > 0) o.lk = Math.max(-1e10, Math.min(1e10, Math.round(b.lk)));
    if ((b.wv0 || 0) + (b.wv1 || 0) + (b.wv2 || 0) + (b.wv3 || 0) + (b.wv4 || 0) > 0) o.wedv = [b.wv0, b.wv1, b.wv2, b.wv3, b.wv4].map(x => Math.min(x || 0, 9999)).join(',');
    if (kind === 'bday') { try { const ps = (typeof PlayLog !== 'undefined' && PlayLog.dayStr) ? PlayLog.dayStr(jstKeys().d) : ''; if (ps && ps.length <= 300) o.ps = ps; } catch (e) {} }   // ★その日の詳しい集計（確率の検証用）
    return o;
  }
  async function lifePush(force) {
    if (pushing || !onlineEnabled() || !data.onlineOn || blocked() || !data.pid) return;
    const now = Date.now(), L = data.life;
    if (!force && now - lastPush < (pushSoon ? 12000 : 45000)) return;
    if (L.all.spins < 1) return;
    const k = jstKeys(), body = {};
    body[`bal/all/${data.pid}`] = entryOf(L.all, 'ball');
    if (L.months[k.m]) body[`bal/month/${k.m}/${data.pid}`] = entryOf(L.months[k.m], 'bmonth');
    if (L.days[k.d]) body[`bal/day/${k.d}/${data.pid}`] = entryOf(L.days[k.d], 'bday');
    pushing = true; const ver = lifeVer;
    try {
      const res = await net('/.json', { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
      lastPush = Date.now();
      if (res.ok || (res.status >= 400 && res.status < 500)) { pushedVer = ver; pushSoon = false; staleBoards(); }
    } catch (e) { lastPush = Date.now() - 20000; }
    finally { pushing = false; }
  }
  const lifeFlushNow = () => { if (saveTimer) { clearTimeout(saveTimer); saveTimer = null; } if (!blocked()) { saveQuiet(); lifePush(true); } };
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') lifeFlushNow(); });
  window.addEventListener('pagehide', lifeFlushNow);
  // ---- 入力モーダル（初回の名前／2万個超えの一言） ----
  const $ = (id) => document.getElementById(id);
  const escapeHtml = (s) => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  function openModal(o, done) {
    const m = $('nameModal'); if (!m) { if (done) done(); return; }
    $('nameModalRank').textContent = o.title; $('nameModalDisp').textContent = o.sub; $('nameModalLabel').textContent = o.label;
    const inp = $('nameInput'); inp.value = o.value || ''; inp.maxLength = o.max; inp.placeholder = o.ph;
    $('nameSkip').textContent = o.skip; $('nameOk').textContent = o.ok;
    m.classList.remove('hidden');
    const finish = (val) => { m.classList.add('hidden'); $('nameOk').onclick = $('nameSkip').onclick = inp.onkeydown = null; o.onDone(val); if (done) done(); };
    $('nameOk').onclick = () => finish(inp.value);
    $('nameSkip').onclick = () => finish('');
    inp.onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); finish(inp.value); } };
    setTimeout(() => { try { inp.focus(); inp.select(); } catch (e) {} }, 60);
  }
  // 初めてサイトに入ったとき：名前を一度だけ
  function askNameOnce() {
    if (data.nameAsked || !$('nameModal')) return;
    openModal({ title: 'ようこそ!!', sub: 'ランキング用のお名前', label: '10文字まで（あとで「ランキング」タブから変更できます）', value: data.lastName, max: NAME_LEN, ph: '名無し', skip: '名無しのまま', ok: '決定',
      onDone: (val) => setName(val) });
  }
  setTimeout(() => { if (document.readyState !== 'loading') askNameOnce(); else document.addEventListener('DOMContentLoaded', askNameOnce); }, 700);

  // ---- 書き出し／読み込み ----
  const exportText = () => JSON.stringify(Object.assign({}, data, { v: SCHEMA, exportedAt: Date.now(), outbox: [] }), null, 1);
  function markExported() { data.lastExportAt = Date.now(); save(); }
  function importText(text) {
    let o; try { o = JSON.parse(text); } catch (e) { return { ok: false, msg: 'ファイルの形式が正しくありません' }; }
    if (!o || typeof o !== 'object' || (o.app && o.app !== 'rezero-oni2')) return { ok: false, msg: 'この台の記録ファイルではありません' };
    const inc = migrate(o); inc.outbox = [];
    if (!inc.top.length && !inc.hama.length && !inc.recent.length && !inc.wedding.length && !inc.life.all.spins) return { ok: false, msg: '読み込める記録がありませんでした' };
    const before = sig(data);
    data = merge(data, inc); data.savedAt = Date.now(); save();
    return { ok: true, msg: sig(data) === before ? '読み込みました（新しい記録はありませんでした）' : '読み込みました（今の記録と合体しました）' };
  }

  // ---- 表示 ----
  const pad = (n) => String(n).padStart(2, '0');
  const fmtDate = (t) => { const d = new Date(t); return `${d.getFullYear()}/${pad(d.getMonth() + 1)}/${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`; };
  const fmtShort = (t) => { const d = new Date(t); return `${pad(d.getMonth() + 1)}/${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`; };
  function injectCss() {
    if (document.getElementById('records-css')) return;
    const st = document.createElement('style'); st.id = 'records-css';
    st.textContent = `
      .rec-sec{border:1px solid rgba(180,83,9,.55);background:rgba(26,10,7,.92);border-radius:16px;padding:10px 10px 8px}
      .rec-h{font-weight:900;font-size:12px;color:#fcd34d;margin-bottom:6px;display:flex;align-items:center;justify-content:space-between;gap:6px}
      .rec-row{display:flex;align-items:center;gap:8px;padding:5px 4px;border-bottom:1px solid rgba(120,53,15,.35);font-size:11px}
      .rec-row:last-child{border-bottom:0}
      .rec-rank{width:26px;height:22px;flex:none;border-radius:7px;display:flex;align-items:center;justify-content:center;font-weight:900;font-size:11px;background:#1f0f0a;color:#d6b98a;border:1px solid rgba(180,83,9,.5)}
      .rec-rank.r1{background:linear-gradient(135deg,#fff7c2,#f5c431 55%,#a8620a);color:#2b1300;border-color:#fde68a}
      .rec-rank.r2{background:linear-gradient(135deg,#f5f5f4,#a8a29e 60%,#57534e);color:#1c1917;border-color:#e7e5e4}
      .rec-rank.r3{background:linear-gradient(135deg,#fed7aa,#c2773a 60%,#7c3a12);color:#220e02;border-color:#fdba74}
      .rec-main{flex:1;min-width:0}
      .rec-val{font-weight:900;color:#fff;font-size:13px;font-variant-numeric:tabular-nums;white-space:nowrap}
      .rec-sub{font-size:10px;color:#a8a29e;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
      .rec-name{font-weight:900;color:#fde68a;font-size:11px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
      .rec-empty{padding:12px 4px;text-align:center;color:rgba(253,230,138,.45);font-size:11px}
      .rec-pt{flex:1;padding:6px 0;border-radius:10px;font-weight:900;font-size:11px;border:1px solid rgba(120,53,15,.7);background:#1e0d08;color:rgba(253,230,138,.7)}
      .rec-pt.on{background:linear-gradient(90deg,#9f1239,#b45309);color:#fff;border-color:rgba(254,240,138,.6)}
      .rec-btn{padding:9px 6px;border-radius:12px;font-weight:900;font-size:11px;border:1px solid rgba(251,191,36,.55);background:#2a1409;color:#fde68a;flex:1;min-width:0}
      .rec-btn:active{transform:scale(.97)}
      .rec-btn.danger{border-color:rgba(244,63,94,.6);color:#fda4af;background:#2a0a10}
      .rec-note{font-size:10px;line-height:1.55;color:#a8a29e}
      .rec-ta{width:100%;min-height:64px;border-radius:10px;background:#0d0506;border:1px solid rgba(120,53,15,.7);color:#e7e5e4;font-size:10px;padding:6px}
      /* ウェディング記録：コードで描いた金枠（画像は使わない） */
      .rec-wed{position:relative;padding:3px;border-radius:18px;background:linear-gradient(135deg,#fff7c2,#f5c431 22%,#a8620a 48%,#f5c431 72%,#fff7c2);box-shadow:0 0 20px rgba(250,204,21,.35)}
      .rec-wed::after{content:"";position:absolute;inset:0;border-radius:18px;pointer-events:none;background:linear-gradient(110deg,transparent 38%,rgba(255,255,255,.6) 50%,transparent 62%);background-size:260% 100%;animation:recSheen 3.4s linear infinite;mix-blend-mode:overlay}
      @keyframes recSheen{from{background-position:130% 0}to{background-position:-130% 0}}
      .rec-wed-in{position:relative;border-radius:15px;background:radial-gradient(ellipse at 50% 0%,#46230a 0%,#170805 65%,#0d0405 100%);padding:12px 12px 10px;text-align:center;border:1px solid rgba(255,247,194,.5)}
      .rec-wed-in .orn{position:absolute;top:4px;font-size:12px;color:#fde68a;opacity:.85}
      .rec-wed-title{font-family:'Shippori Mincho',serif;font-weight:800;font-size:15px;letter-spacing:.18em;background:linear-gradient(180deg,#fff7c2,#f5c431 55%,#c2810a);-webkit-background-clip:text;background-clip:text;color:transparent}
      .rec-ttl{display:inline-block;padding:0 6px;border-radius:6px;font-size:9px;font-weight:900;line-height:15px;vertical-align:middle;margin-left:4px;color:#fff;border:1px solid rgba(255,255,255,.25);white-space:nowrap}
      .rec-ttl.w1{background:linear-gradient(135deg,#a8622a,#6b3a14)}.rec-ttl.w2{background:linear-gradient(135deg,#d6d3d1,#78716c);color:#1c1917}
      .rec-ttl.w3{background:linear-gradient(135deg,#34d399,#047857)}.rec-ttl.w4{background:linear-gradient(135deg,#fff7c2,#f5c431 55%,#a8620a);color:#2b1300;border-color:#fde68a}
      .rec-ttl.w5{background:linear-gradient(135deg,#fde68a,#f59e0b 50%,#b45309);color:#2b1300;box-shadow:0 0 6px rgba(245,158,11,.8)}.rec-ttl.w6{background:linear-gradient(135deg,#fb923c,#b91c1c);box-shadow:0 0 6px rgba(239,68,68,.7)}
      .rec-ttl.w7{background:linear-gradient(135deg,#c084fc,#6d28d9);box-shadow:0 0 6px rgba(168,85,247,.7)}.rec-ttl.w8{background:linear-gradient(135deg,#67e8f9,#2563eb);box-shadow:0 0 7px rgba(56,189,248,.8)}
      .rec-ttl.w9{background:linear-gradient(100deg,#f43f5e,#f59e0b,#84cc16,#22d3ee,#a855f7,#f43f5e);background-size:220% 100%;animation:recRb 3s linear infinite;box-shadow:0 0 8px rgba(255,255,255,.6)}
      @keyframes recRb{from{background-position:0 0}to{background-position:220% 0}}
      .rec-ttl.n1{background:#57534e}.rec-ttl.n2{background:#44403c}.rec-ttl.n3{background:#3f3f46;color:#e4e4e7}.rec-ttl.n4{background:linear-gradient(135deg,#7f1d1d,#1c1917)}
      .rec-ttl.n5{background:linear-gradient(135deg,#450a0a,#000);color:#fca5a5}.rec-ttl.n6{background:linear-gradient(135deg,#581c87,#1c1917)}.rec-ttl.n7{background:linear-gradient(135deg,#1e1b4b,#000);color:#a5b4fc}.rec-ttl.n8{background:linear-gradient(135deg,#000,#7f1d1d);color:#fca5a5;box-shadow:0 0 6px rgba(127,29,29,.8)}
      .rec-ttl.e{background:#1e0d08;color:#fcd34d;border-color:rgba(251,191,36,.5)}.rec-ttl.lock{background:#1c1917;color:#78716c}
      .zk-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:6px}
      .zk-card{border-radius:10px;overflow:hidden;background:#0c0a09;border:2px solid #57534e}
      .zk-pic{position:relative;aspect-ratio:4/3;background:#1c1917;display:flex;align-items:center;justify-content:center;overflow:hidden}
      .zk-pic img{width:100%;height:100%;object-fit:cover;object-position:50% 25%;display:block}
      .zk-ico{font-size:26px;font-weight:900;color:#fde68a}
      .zk-n{position:absolute;right:3px;bottom:3px;font-size:11px;font-weight:900;color:#fff;background:rgba(0,0,0,.72);border-radius:6px;padding:0 5px;font-variant-numeric:tabular-nums}
      .zk-name{font-size:10px;font-weight:900;color:#fff;padding:3px 4px 4px;line-height:1.25;min-height:2.6em;display:flex;align-items:center;justify-content:center;text-align:center;word-break:break-all}
      .zk-off{opacity:.55}.zk-off .zk-name{color:#78716c}
      .zk-card.zcw{border-color:#d6d3d1}.zk-card.zcb{border-color:#d79a63}.zk-card.zcs{border-color:#e2e8f0}.zk-card.zcg{border-color:#f5c431;box-shadow:0 0 6px rgba(245,196,49,.55)}
      .zk-card.zcr{border-color:#f472b6;box-shadow:0 0 8px rgba(168,85,247,.6)}.zk-card.zcp{border-color:#e0e7ff;box-shadow:0 0 10px rgba(224,231,255,.75)}
      .rec-ttl.cw{background:#f4f1ee;color:#3a302c;border-color:#cfc6bf}.rec-ttl.cb{background:linear-gradient(135deg,#f3c9a3,#b9773f);color:#3b1d06;border-color:#d79a63}
      .rec-ttl.cs{background:linear-gradient(135deg,#f8fafc,#94a3b8);color:#1e293b;border-color:#e2e8f0;box-shadow:0 0 4px rgba(226,232,240,.5)}
      .rec-ttl.cg{background:linear-gradient(135deg,#fff7c2,#f5c431 55%,#a8620a);color:#2b1300;border-color:#fde68a;box-shadow:0 0 6px rgba(245,196,49,.7)}
      .rec-ttl.cr{background:linear-gradient(100deg,#f43f5e,#f59e0b,#84cc16,#22d3ee,#a855f7,#f43f5e);background-size:220% 100%;animation:recRb 3s linear infinite;box-shadow:0 0 8px rgba(255,255,255,.6);color:#fff;text-shadow:0 1px 2px rgba(0,0,0,.6)}
      .rec-ttl.cp{position:relative;overflow:hidden;background:linear-gradient(135deg,#f8fafc 0%,#dbe3ee 35%,#ffffff 50%,#c7d0dd 65%,#eef2f7 100%);color:#1e2533;border-color:#c7d2fe;box-shadow:0 0 0 1px rgba(255,255,255,.7) inset,0 0 8px rgba(165,180,252,.85),0 0 14px rgba(244,114,182,.4);text-shadow:0 1px 0 rgba(255,255,255,.8)}
      .rec-ttl.cp::after{content:"";position:absolute;inset:0;background:linear-gradient(105deg,transparent 30%,rgba(255,255,255,.95) 45%,rgba(196,181,253,.6) 52%,transparent 65%);transform:translateX(-120%);animation:recPlat 2.6s ease-in-out infinite;pointer-events:none}
      @keyframes recPlat{60%,100%{transform:translateX(120%)}}
      .rec-ttl.off{opacity:.38;filter:grayscale(.6)}
      .rec-tp{position:fixed;inset:0;z-index:9986;display:flex;align-items:center;justify-content:center;background:rgba(0,0,0,.66);padding:16px}
      .rec-tp>div{width:min(380px,94vw);max-height:84vh;overflow:auto;border-radius:16px;border:2px solid #fbbf24;background:linear-gradient(180deg,#2a0c06,#120604);box-shadow:0 0 30px rgba(251,191,36,.45);padding:16px}
      .rec-tp .rec-ttl{font-size:12px;line-height:22px;padding:0 10px;margin:3px}
      .rec-tp button.pick{background:none;border:0;padding:0;cursor:pointer}.rec-tp button.pick.on .rec-ttl{outline:2px solid #fff;outline-offset:2px}
      .rec-crown{display:inline-flex;align-items:center;gap:3px;position:relative;overflow:hidden;margin-left:4px;padding:0 6px 0 4px;border-radius:8px;font-size:9px;font-weight:900;line-height:15px;vertical-align:middle;color:#2b1300;background:linear-gradient(135deg,#fff7c2,#f5c431 45%,#a8620a);border:1px solid #fde68a;box-shadow:0 0 7px rgba(250,204,21,.55);white-space:nowrap}
      .rec-crown.y{background:linear-gradient(135deg,#f5f5f4,#a8a29e 55%,#57534e);border-color:#e7e5e4;box-shadow:0 0 6px rgba(231,229,228,.45)}
      .rec-crown::after{content:"";position:absolute;inset:0;background:linear-gradient(110deg,transparent 38%,rgba(255,255,255,.75) 50%,transparent 62%);background-size:260% 100%;animation:recSheen 3s linear infinite;mix-blend-mode:overlay;pointer-events:none}
      .rec-wed.lock{filter:grayscale(.85) brightness(.6);box-shadow:none}
      .rec-wed.lock::after{display:none}
    `;
    document.head.appendChild(st);
  }

  function selfRows() {
    const list = data.top.slice(0, 5);
    if (!list.length) return '<div class="rec-empty">まだ記録がありません</div>';
    return list.map((e, i) => {
      const tags = [`${e.chains}連`]; if (e.n6000) tags.push(`6000×${e.n6000}`); if (e.wed) tags.push(`💍×${e.wed}`);
      return `<div class="rec-row"><div class="rec-rank${i < 3 ? ' r' + (i + 1) : ''}">${i + 1}</div>
        <div class="rec-main"><div class="rec-sub">${tags.join(' ・ ')} ・ ${fmtShort(e.ts)}</div></div>
        <div class="rec-val">${e.disp.toLocaleString()}<span style="font-size:10px;color:#fcd34d"> 個</span></div></div>`;
    }).join('');
  }
  function hamaRows() {
    if (!data.hama.length) return `<div class="rec-empty">${HAMA_MIN.toLocaleString()}回転以上のハマりが記録されます</div>`;
    return data.hama.map((e, i) => `<div class="rec-row"><div class="rec-rank${i < 3 ? ' r' + (i + 1) : ''}">${i + 1}</div>
      <div class="rec-main"><div class="rec-sub">${fmtDate(e.ts)} に初当たり</div></div>
      <div class="rec-val">${e.spins.toLocaleString()}<span style="font-size:10px;color:#fcd34d"> 回転</span></div></div>`).join('');
  }
  function weddingCard() {
    const w = data.wedding;
    if (!w.length) return `<div class="rec-wed lock"><div class="rec-wed-in"><div class="rec-wed-title">WEDDING 12,000</div>
      <div class="rec-sub" style="margin-top:6px;white-space:normal">まだ見ぬ祝福… 引き当てるとここに日付が刻まれます</div></div></div>`;
    const first = w[0], last = w[w.length - 1];
    const list = w.slice(-5).reverse().map(e => `<div class="rec-sub" style="color:#fde68a">${fmtDate(e.ts)}</div>`).join('');
    return `<div class="rec-wed"><div class="rec-wed-in"><span class="orn" style="left:8px">❖</span><span class="orn" style="right:8px">❖</span>
      <div class="rec-wed-title">WEDDING 12,000</div>
      <div style="color:#fff;font-weight:900;font-size:22px;margin:4px 0 2px;font-variant-numeric:tabular-nums">${w.length}<span style="font-size:11px;color:#fcd34d"> 回 達成</span></div>
      <div class="rec-sub" style="color:#fcd34d;white-space:normal">初めての祝福　${fmtDate(first.ts)}</div>
      ${w.length > 1 ? `<div style="margin-top:6px;border-top:1px solid rgba(253,224,71,.25);padding-top:5px">${list}</div>` : ''}
      ${w.length > 1 ? `<div class="rec-sub" style="margin-top:3px">最新 ${fmtDate(last.ts)}</div>` : ''}</div></div>`;
  }
  // ---- 🏆 ランキング（1か所に統合：期間 × 種目） ----
  const PER_LAB = { y: '昨日', d: '今日', m: '今月', pm: '先月', a: '通算' };
  const MORE_G = [['やり込み', [['spins', '回転数'], ['rushes', 'RUSH回数'], ['cw', '1位回数'], ['hall', '歴代王者']]],
    ['当たり', [['mc', '最大連チャン'], ['n6000', '6000回数'], ['wed', '💍 ウェディング'], ['hp', '初当たり確率']]],
    ['波', [['pk', '瞬間最高'], ['tr', '瞬間最低'], ['lk', '引き'], ['hama', 'ハマり']]],
    ['称号', [['tt', '称号数']]]];
  function specOf(metric, per, worst) {
    const k = jstKeys(), yd = jstKeys(nowT() - 864e5);
    if (metric === 'hama') return { path: '/ranking/hama', field: 'spins', title: '' };
    if (metric === 'rush') return per === 'y' ? { path: `/rush/day/${yd.d}`, field: 'disp', title: `${yd.label}（昨日・確定）` } : per === 'pm' ? { path: `/rush/month/${pmKeys().m}`, field: 'disp', title: `${pmKeys().mlabel}月（先月）` } : boardSpec(per === 'd' ? 'day' : per === 'm' ? 'month' : 'all');
    const base = per === 'y' ? { path: `/bal/day/${yd.d}`, title: `${yd.label}（昨日・確定）` } : per === 'd' ? { path: `/bal/day/${k.d}`, title: `${k.label}（日本時間）` }
      : per === 'm' ? { path: `/bal/month/${k.m}`, title: `${k.mlabel}月` } : per === 'pm' ? { path: `/bal/month/${pmKeys().m}`, title: `${pmKeys().mlabel}月（先月）` } : { path: '/bal/all', title: '通算' };
    const f = { profit: 'profit', wed: 'wed', pk: 'pk', tr: 'tr', tt: 'tt', cw: 'cw', spins: 'spins', rushes: 'rushes', mc: 'mc', n6000: 'n6000', lk: 'lk', hp: 'spins' }[metric] || 'profit';
    return Object.assign({}, base, { field: f, dir: (metric === 'tr' || (metric === 'profit' && worst)) ? 'asc' : 'desc' }, metric === 'hp' ? { hp: true } : {});
  }
  function curMetric() { const mt = ui.rm || 'profit'; return mt === 'more' ? (ui.more || 'wed') : mt; }
  function curPer(metric) { if (metric === 'tt' || metric === 'cw') return 'a'; const p = ui.rp || 'd'; return ((metric === 'hp' || metric === 'lk') && p === 'a') ? 'd' : p; }
  function curSpec() { const m = curMetric(); return specOf(m, curPer(m), !!ui.worst); }
  const perKind = (per) => per === 'y' ? 'byday' : per === 'd' ? 'bday' : per === 'm' ? 'bmonth' : per === 'pm' ? 'bpmonth' : 'ball';
  function ownEntry(per) {
    const L = data.life, k = jstKeys(), yd = jstKeys(nowT() - 864e5).d;
    const b = per === 'y' ? L.days[yd] : per === 'd' ? L.days[k.d] : per === 'm' ? L.months[k.m] : per === 'pm' ? L.months[pmKeys().m] : L.all;
    if (!b || b.spins < 1) return null;
    const e = entryOf(b, perKind(per)); e._k = data.pid; return e;
  }
  const rkRow = (i, me, inner) => `<div class="rec-row"><div class="rec-rank${i >= 0 && i < 3 ? ' r' + (i + 1) : ''}">${i >= 0 ? i + 1 : '圏外'}</div>${inner}</div>`;
  function balRow(e, i, metric, per, open) {
    const me = e._k === data.pid, nm = escapeHtml(str(e.name, NAME_LEN * 2) || '名無し');
    const vals = { profit: () => `<span style="${yenCls(num(e.profit))}">${yen(num(e.profit))}</span>`, pk: () => `<span style="color:#34d399">${yen(num(e.pk))}</span>`, tr: () => `<span style="color:#fb7185">${yen(num(e.tr))}</span>`,
      wed: () => `<span style="color:#f9a8d4">💍 ${num(e.wed)}<span style="font-size:10px"> 回</span></span>`,
      spins: () => `${num(e.spins).toLocaleString()}<span style="font-size:10px;color:#fcd34d"> 回転</span>`, rushes: () => `${num(e.rushes).toLocaleString()}<span style="font-size:10px;color:#fcd34d"> 回</span>`,
      mc: () => `<span style="color:#f0abfc">${num(e.mc)}<span style="font-size:10px"> 連</span></span>`, n6000: () => `${num(e.n6000).toLocaleString()}<span style="font-size:10px;color:#fcd34d"> 回</span>`,
      hp: () => `<span style="color:#fde68a">1/${(num(e.spins) / Math.max(1, num(e.hits))).toFixed(1)}</span>`, lk: () => `<span style="${yenCls(num(e.lk))}">${yen(num(e.lk))}</span>`, tt: () => `<span style="color:#fcd34d">${num(e.tt)}<span style="font-size:10px"> 個</span></span>`, cw: () => `<span style="color:#fcd34d">${num(e.cw)}<span style="font-size:10px"> 日</span></span>` };
    const sub = metric === 'wed' ? `${num(e.spins).toLocaleString()}回転 ・ RUSH${num(e.rushes)}回 ・ 6000×${num(e.n6000)}${wedvStr(e.wedv) ? ' ・ ' + wedvStr(e.wedv) : ''}`
      : metric === 'cw' ? `日間1位 ${num(e.cw)}日 ・ 月間王者 ${num(e.mw)}回`
      : metric === 'hp' ? `${num(e.spins).toLocaleString()}回転 ・ 初当たり${num(e.hits)}回`
      : metric === 'lk' ? `${num(e.spins).toLocaleString()}回転 ・ 収支 ${yen(num(e.profit))}`
      : metric === 'pk' || metric === 'tr' ? `${num(e.spins).toLocaleString()}回転 ・ 今の収支 ${yen(num(e.profit))}` : `${num(e.spins).toLocaleString()}回転 ・ RUSH${num(e.rushes)}回 ・ 最高${num(e.maxDisp).toLocaleString()}個`;
    const head = `<div style="cursor:pointer;${me ? 'background:rgba(180,83,9,.22);border-radius:8px' : ''}" data-life-row="${e._own ? 'own' : escapeHtml(e._k)}">`;
    return head + rkRow(i, me, `<div class="rec-main"><div class="rec-name">${nm}${me ? ' <span style="color:#fcd34d">(あなた)</span>' : ''}</div>${(() => { const tp = typeof e.eq === 'string' ? tplate(e.eq) : winPlate(e.lp); return (tp || crowns(e._k)) ? `<div style="line-height:1.9;white-space:normal">${tp}${crowns(e._k)}</div>` : ''; })()}<div class="rec-sub">${sub}</div></div><div class="rec-val">${vals[metric]()}</div>`) + `${open ? lifeDetail(e, per) : ''}</div>`;
  }
  function rushRow(e, i) {
    const nm = escapeHtml(str(e.name, NAME_LEN * 2) || '名無し');
    const tags = [`${num(e.chains)}連`].concat(num(e.n6000) ? [`6000×${num(e.n6000)}`] : [], num(e.wed) ? [`💍×${num(e.wed)}`] : []).join(' ・ ') + ' ・ ' + fmtShort(num(e.ts));
    return rkRow(i, false, `<div class="rec-main"><div class="rec-name">${nm}</div><div class="rec-sub">${tags}</div></div><div class="rec-val">${num(e.disp).toLocaleString()}<span style="font-size:10px;color:#fcd34d"> 個</span></div>`);
  }
  function hallSection() {
    const l = hall.list;
    if (!l) return '<div class="rec-empty">読み込み中…</div>';
    const row = (lab, x, mo) => x && x.pid ? `<div class="rec-row"><div class="rec-main"><div class="rec-name">${escapeHtml(x.name)}${x.pid === data.pid ? ' <span style="color:#fcd34d">(あなた)</span>' : ''}</div><div class="rec-sub">${lab}</div></div><div class="rec-val" style="color:#34d399">${yen(x.profit)}</div></div>` : `<div class="rec-row"><div class="rec-main"><div class="rec-sub">${lab}</div></div><div class="rec-val" style="color:#78716c;font-size:11px">なし</div></div>`;
    const mm = l.month;
    return `<div class="rec-note" style="margin:0 0 4px;color:#fde68a">先月の月間王者は「◯月王者」、昨日の1位は「昨日の王者」として、名前の横に札が付きます</div>
      ${row(`${mm.m.slice(0, 4)}年${+mm.m.slice(4)}月 の月間王者`, mm)}
      <div class="rec-note" style="margin:6px 0 2px;color:#fde68a">直近7日の日間王者</div>
      ${l.days.map(x => row(`${+x.d.slice(4, 6)}/${+x.d.slice(6)}`, x)).join('')}`;
  }
  // 称号一覧（自分の取得状況）。見出しごとにまとめて表示
  function zukanRows() {
    const A = achList(ownStat()); let last = '', h = '';
    A.forEach(x => {
      if (x.mode === 'del' || !x.visible) return;
      if (x.grp !== last) { last = x.grp; h += `<div class="rec-note" style="margin:8px 0 2px;color:#fde68a;font-weight:900">${x.grp}</div>`; }
      const prog = (!x.ok && x.need) ? ` <span style="color:#fcd34d;font-weight:900">（${x.cur}／${x.need}）</span>` : '';
      const tag = x.ok && x.mode === 'hide' ? ' <span style="color:#f9a8d4">隠し称号</span>' : '';
      h += x.open ? `<div class="rec-row"${x.ok ? '' : ' style="opacity:.7"'}>${tplate(x.id, !x.ok)}<div class="rec-sub" style="margin-left:6px">${escapeHtml(x.d)}${prog}${tag}</div></div>`
        : `<div class="rec-row" style="opacity:.45"><span class="rec-ttl lock">？？？</span><div class="rec-sub" style="margin-left:6px">？？？</div></div>`;
    });
    return { A, h };
  }
  function rankSection() {
    if (!onlineEnabled()) return '';
    const metric = curMetric(), per = curPer(metric), mt = ui.rm || 'profit', sp = curSpec(), b = boards[bk(sp)];
    const chip = (attr, id, on, l) => `<button class="rec-pt${on ? ' on' : ''}" ${attr}="${id}" style="padding:6px 0">${l}</button>`;
    const mchips = [['profit', '収支'], ['rush', '出玉'], ['hist', '履歴'], ['more', 'その他']].map(([id, l]) => chip('data-rk-m', id, mt === id, l)).join('');
    const hasPer = ['profit', 'rush', 'wed', 'pk', 'tr', 'spins', 'rushes', 'mc', 'n6000', 'hp', 'lk'].includes(metric);
    const pchips = hasPer ? `<div style="display:flex;gap:5px;margin-bottom:6px">${(metric === 'hp' || metric === 'lk' ? ['y', 'd', 'm', 'pm'] : ['y', 'd', 'm', 'pm', 'a']).map(id => chip('data-rk-p', id, per === id, id === 'a' && metric === 'rush' ? '歴代' : PER_LAB[id])).join('')}</div>` : '';
    const sub = mt === 'profit' ? `<div style="display:flex;gap:5px;margin-bottom:6px">${chip('data-rk-w', '0', !ui.worst, 'ベスト')}${chip('data-rk-w', '1', !!ui.worst, 'ワースト')}</div>`
      : mt === 'more' ? MORE_G.map(([g, list]) => `<div style="font-size:10px;color:#fcd34d;font-weight:900;margin:2px 0 3px">${g}</div><div style="display:grid;grid-template-columns:repeat(4,1fr);gap:5px;margin-bottom:6px">${list.map(([id, l]) => chip('data-rk-more', id, metric === id, l)).join('')}</div>`).join('') : '';
    const TT = { profit: ui.worst ? '収支ワースト（等価換算）' : '総収支（等価換算）', rush: 'RUSH1回の総獲得出玉', wed: '💍 ウェディング獲得回数', hama: 'ハマり（初当たりまでの通常回転）', hist: '🕒 みんなのRUSH（今日・昨日／新しい順）・🟢は10分以内',  pk: '瞬間最高（その期間のピーク収支）', tr: '瞬間最低（その期間のボトム収支）', tt: '称号を多く集めた人', cw: '日間収支1位の回数（月間王者の回数も表示）', hall: '歴代王者', spins: '回した回転数', rushes: 'RUSHに入った回数', mc: 'RUSH1回の最大連チャン', n6000: '6000を取った回数', hp: `初当たり確率（${HP_MIN.toLocaleString()}回転以上）`, lk: '引き（期待値からの上振れ）' };
    let body, mine = '';
    if (metric === 'hist') body = histSection();
    else if (metric === 'hall') body = hallSection();
    else if (!b) body = '<div class="rec-empty">読み込み中…</div>';
    else if (!b.rows.length) body = `<div class="rec-empty">${b.err || (metric === 'tr' || metric === 'pk' || metric === 'tt' || metric === 'cw' || metric === 'mc' || metric === 'lk' ? 'データが貯まるとここに出ます（更新後のプレイから）' : 'まだ記録がありません')}</div>`;
    else if (metric === 'rush') body = b.rows.map((e, i) => rushRow(e, i)).join('');
    else if (metric === 'hama') body = b.rows.map((e, i) => rkRow(i, false, `<div class="rec-main"><div class="rec-name">${escapeHtml(str(e.name, NAME_LEN * 2) || '名無し')}</div><div class="rec-sub">${fmtShort(num(e.ts))}</div></div><div class="rec-val">${num(e.spins).toLocaleString()}<span style="font-size:10px;color:#fcd34d"> 回転</span></div>`)).join('');
    else {
      body = b.rows.map((e, i) => balRow(e, i, metric, per, ui.lopen === e._k)).join('');
      const i = b.rows.findIndex(e => e._k === data.pid);
      if (i >= 0) mine = `あなたは ${i + 1} 位`;
      else { const oe = ownEntry(per); if (oe) { oe._own = true; mine = `あなたは 上位${ONLINE_N}位圏外（または未送信）`; body += `<div style="border-top:1px dashed rgba(251,191,36,.35);margin:4px 0"></div>` + balRow(oe, -1, metric, per, ui.lopen === 'own'); } }
    }
    const note = `<div class="rec-note" style="margin:0 0 4px;color:#fde68a">${sp.title ? sp.title + ' ・ ' : ''}${TT[metric]}${metric === 'hall' || metric === 'hama' || metric === 'hist' ? '' : ' ・ 上位' + ONLINE_N}${mine ? ' ・ ' + mine : ''}</div>`;
    return `<div class="rec-sec"><div class="rec-h"><span>🏆 ランキング</span><button class="rec-pt" style="flex:none;padding:3px 10px" data-rec-act="reload">更新</button></div>
      <div style="display:flex;gap:5px;margin-bottom:6px">${mchips}</div>${pchips}${sub}${note}${body}
      <div class="rec-note" style="margin-top:6px">名前をタップすると、その人の詳細（回転率・引き・称号など）が見られます。昨日は0時で確定した結果です。収支は等価換算、日本時間0時で今日・今月が切り替わります。出玉の歴代は${ALL_MIN_DISP.toLocaleString()}個以上、ハマりは${HAMA_MIN.toLocaleString()}回転以上が対象。テスト・無限STは送信されません。送信待ち ${data.outbox.length}件<br>
      <label style="display:flex;align-items:center;gap:6px;margin-top:4px"><input type="checkbox" id="recOnlineOn" ${data.onlineOn ? 'checked' : ''}> オンラインに送信する</label></div></div>`;
  }
  // ---- 📰 今日のハイライト（自動）／分析用コピー ----
  function hlData() {
    const b = boards[bk(specOf('profit', 'd', false))]; if (!b || !b.rows.length) return null;
    const rows = b.rows, nm = e => str(e.name, NAME_LEN * 2) || '名無し', H = [];
    const best = (fn, ok) => { const r = rows.filter(ok || (() => true)); return r.length ? r.reduce((a, c) => fn(c) > fn(a) ? c : a) : null; };
    const worst = (fn, ok) => { const r = rows.filter(ok || (() => true)); return r.length ? r.reduce((a, c) => fn(c) < fn(a) ? c : a) : null; };
    const add = (ic, t, p) => H.push({ ic, t, p: p || t.replace(/<[^>]+>/g, '') });
    const q = (e) => `<b>${escapeHtml(nm(e))}</b>`;
    const a = best(e => num(e.profit)), z = worst(e => num(e.profit));
    if (a) add('💰', `勝ち頭は ${q(a)}（${yen(num(a.profit))}／${num(a.spins).toLocaleString()}回転）`, `勝ち頭 ${nm(a)} ${yen(num(a.profit))} ${num(a.spins)}回転`);
    if (z && z !== a) add('💧', `負け頭は ${q(z)}（${yen(num(z.profit))}／${num(z.spins).toLocaleString()}回転）`, `負け頭 ${nm(z)} ${yen(num(z.profit))} ${num(z.spins)}回転`);
    const sp = best(e => num(e.spins)); if (sp) add('🔥', `一番回したのは ${q(sp)}（${num(sp.spins).toLocaleString()}回転）`, `最多回転 ${nm(sp)} ${num(sp.spins)}回転`);
    const hd = best(e => num(e.maxDisp), e => num(e.maxDisp) > 0); if (hd) add('💎', `今日の最高出玉は ${q(hd)}（${num(hd.maxDisp).toLocaleString()}個）`, `最高出玉 ${nm(hd)} ${num(hd.maxDisp)}個`);
    const wd = rows.filter(e => num(e.wed) > 0); if (wd.length) add('💍', `ウェディング獲得：${wd.map(e => `${q(e)}×${num(e.wed)}${wedvStr(e.wedv) ? '（' + wedvStr(e.wedv) + '）' : ''}`).join('、')}`, `ウェディング ${wd.map(e => nm(e) + '×' + num(e.wed) + (wedvStr(e.wedv) ? '(' + wedvStr(e.wedv) + ')' : '')).join(', ')}`);
    const hm = best(e => num(e.maxHama), e => num(e.maxHama) >= 1000); if (hm) add('🕳️', `最大ハマりは ${q(hm)}（${num(hm.maxHama).toLocaleString()}回転）`, `最大ハマり ${nm(hm)} ${num(hm.maxHama)}回転`);
    const rr = rows.filter(e => Number(e.rot) > 0); if (rr.length > 1) { const hi = rr.reduce((x, c) => Number(c.rot) > Number(x.rot) ? c : x), lo = rr.reduce((x, c) => Number(c.rot) < Number(x.rot) ? c : x); add('⚡', `回転率は ${q(hi)} が最高 ${Number(hi.rot).toFixed(1)}、${q(lo)} が最低 ${Number(lo.rot).toFixed(1)}`, `回転率 最高 ${nm(hi)} ${Number(hi.rot).toFixed(1)} / 最低 ${nm(lo)} ${Number(lo.rot).toFixed(1)}`); }
    const lk = rows.filter(e => luckOf(e)); if (lk.length > 1) { const g = lk.reduce((x, c) => luckOf(c).z > luckOf(x).z ? c : x), w = lk.reduce((x, c) => luckOf(c).z < luckOf(x).z ? c : x); add('🍀', `引きが一番良いのは ${q(g)}（${luckOf(g).z >= 0 ? '+' : '−'}${Math.abs(luckOf(g).z).toFixed(1)}σ）、一番悪いのは ${q(w)}（${luckOf(w).z >= 0 ? '+' : '−'}${Math.abs(luckOf(w).z).toFixed(1)}σ）`, `引き 最良 ${nm(g)} ${luckOf(g).z.toFixed(1)}σ / 最悪 ${nm(w)} ${luckOf(w).z.toFixed(1)}σ`); }
    const lt = best(e => num(e.hits) / Math.max(1, num(e.spins)), e => num(e.spins) >= 500 && num(e.hits) >= 2); if (lt) add('🎯', `初当たりが一番軽いのは ${q(lt)}（1/${(num(lt.spins) / num(lt.hits)).toFixed(0)}）`, `初当たり最軽 ${nm(lt)} 1/${(num(lt.spins) / num(lt.hits)).toFixed(0)}`);
    const pkm = best(e => num(e.pk) - num(e.profit), e => num(e.pk) > 0); if (pkm && num(pkm.pk) - num(pkm.profit) >= 30000) add('📉', `一番吐き出したのは ${q(pkm)}（最高 ${yen(num(pkm.pk))} → 今 ${yen(num(pkm.profit))}）`, `最高から最も下げた ${nm(pkm)} 最高${yen(num(pkm.pk))}→今${yen(num(pkm.profit))}`);
    const tot = rows.reduce((s, e) => s + num(e.profit), 0), ts = rows.reduce((s, e) => s + num(e.spins), 0);
    return { H, n: rows.length, tot, ts, rows };
  }
  function highlightsSection() {
    if (!onlineEnabled()) return '';
    const h = hlData();
    const inner = !h ? '<div class="rec-empty">今日のデータが集まるとここに出ます</div>'
      : `<div class="rec-note" style="margin:0 0 4px;color:#fde68a">今日 ${h.n}人 ・ 合計${h.ts.toLocaleString()}回転 ・ みんなの収支合計 ${yen(h.tot)}</div>` + h.H.map(x => `<div class="rec-row" style="align-items:flex-start"><div style="width:22px;text-align:center">${x.ic}</div><div class="rec-main" style="white-space:normal;font-size:11px;color:#e7e5e4;line-height:1.5">${x.t}</div></div>`).join('');
    return `<div class="rec-sec"><div class="rec-h"><span>📰 今日のハイライト（自動）</span><button class="rec-pt" style="flex:none;padding:3px 10px" data-rec-act="report">📋 分析用にコピー</button></div>${inner}
      <div class="rec-note" style="margin-top:4px">その日の送信データから自動でまとめています。「分析用にコピー」で今日の全員分のデータを書き出せます（貼り付けて分析を頼む用）。</div></div>`;
  }
  const PS_COLS = ['初当たり数', 'ハマり合計回転', '3000R', '1500R', '1500通常', 'RUSH中6000', 'RUSH中1500', 'RUSH中300', 'RUSH中再始動', 'ST終了数', 'RUSH数', '連チャン合計', '6000直後の判定', 'ウェディング', '500超ハマり', '1000超', '1500超', '2000超', '最大ハマり'];
  function buildReport() {
    const h = hlData(), k = jstKeys(); if (!h) return '';
    const lines = [`# 鬼がかり2 ${k.label} 全員の今日のデータ（${h.n}人）`, `列: 名前 / 回転 / 初当たり / 収支 / 瞬間最高 / 瞬間最低 / 回転率 / 引き(σ) / RUSH回数 / 最高出玉 / 最大ハマり / 💍(内訳)`];
    h.rows.slice().sort((a, b) => num(b.profit) - num(a.profit)).forEach(e => { const l = luckOf(e); lines.push([str(e.name, NAME_LEN * 2) || '名無し', num(e.spins), num(e.hits), num(e.profit), num(e.pk), num(e.tr), Number(e.rot) > 0 ? Number(e.rot).toFixed(1) : '-', l ? l.z.toFixed(1) : '-', num(e.rushes), num(e.maxDisp), num(e.maxHama), num(e.wed) + (wedvStr(e.wedv) ? `(${wedvStr(e.wedv)})` : '')].join(' / ')); });
    const PS = h.rows.filter(e => typeof e.ps === 'string' && e.ps);
    if (PS.length) {   // ★確率の検証用の詳しい集計（新しいバージョンの人だけ）
      lines.push('', '## 詳しい集計（確率の検証用・ps列）', '列順: ' + PS_COLS.join(' / '));
      PS.forEach(e => lines.push((str(e.name, NAME_LEN * 2) || '名無し') + ': ' + e.ps));
      lines.push('理論値: 初当たり1/349.9・振り分け3000R10%/1500R45%/通常45%・ST中1/99.9×144回転・RUSH中6000 25%/1500 55%/300 6%/再始動14%・ウェディング=6000直後の判定のうち約2.4%');
    }
    lines.push('', '## 自動ハイライト'); h.H.forEach(x => lines.push('- ' + x.p));
    lines.push('', '上のデータから、今日の珍しい出来事・目立った人・運の偏りをまとめて教えてください。');
    return lines.join('\n');
  }
  // ---- 📊 通算タブ（マイデータ／RUSH履歴／総収支ランキング） ----
  const yen = (n) => `${n >= 0 ? '+' : '−'}${Math.abs(Math.round(n)).toLocaleString()}円`;
  const yenCls = (n) => n > 0 ? 'color:#34d399' : n < 0 ? 'color:#fb7185' : 'color:#fff';
  const tile = (l, v, st) => `<div style="border-radius:12px;background:rgba(0,0,0,.6);border:1px solid rgba(120,53,15,.6);padding:8px 9px"><div style="font-size:10px;color:#94a3b8">${l}</div><div style="font-size:13px;font-weight:900;margin-top:2px;font-variant-numeric:tabular-nums;${st || 'color:#fff'}">${v}</div></div>`;
  const hitProb = (b) => b.hits > 0 ? `1/${(b.spins / b.hits).toFixed(1)}` : '-';
  const TRLAB = { byday: '昨日', bday: '今日', bmonth: '今月', bpmonth: '先月', ball: '通算' };
  const axF = (v) => Math.abs(v) >= 10000 ? (Math.round(v / 1000) / 10) + '万' : String(v);
  // 収支推移グラフ。縦軸は値に合わせて自動(キリのいい目盛り3〜4本)、点は最大48個
  // ★v17.03 他の人の今月：累計の線＋遊んだ日ごとの棒（今月の推移は1日ごとの累計なので、差がその日の収支）
  function monthBars(e, kind) {
    const cum = String(e.trend || '').split(',').filter(x => x !== '').map(Number).filter(Number.isFinite).slice(-31);
    if (cum.length < 1) return null;
    const items = cum.map((c, i) => ({ cum: c, day: c - (i ? cum[i - 1] : 0) }));
    const vals = [0].concat(items.map(x => x.cum), items.map(x => x.day));
    const mn0 = Math.min(...vals), mx0 = Math.max(...vals), r0 = (mx0 - mn0) || 1;
    const raw = r0 / 3, pw = Math.pow(10, Math.floor(Math.log10(raw))), nn = raw / pw, step = (nn <= 1 ? 1 : nn <= 2 ? 2 : nn <= 5 ? 5 : 10) * pw;
    const mn = mn0 - r0 * 0.06, mx = mx0 + r0 * 0.06, r = mx - mn;
    const W = 300, H = 130, PL = 38, PR = 8, PT = 8, PB = 18, n = items.length;
    const slot = (W - PL - PR) / n, X = i => PL + slot * (i + 0.5), Y = v => PT + (mx - v) / r * (H - PT - PB);
    let grid = '';
    for (let v = Math.ceil(mn / step) * step; v <= mx; v += step) { const y = Y(v).toFixed(1); grid += `<line x1="${PL}" x2="${W - PR}" y1="${y}" y2="${y}" stroke="${v === 0 ? '#94a3b8' : '#475569'}" stroke-width="1" ${v === 0 ? '' : 'stroke-dasharray="2 4"'}/><text x="${PL - 4}" y="${(+y + 3).toFixed(1)}" text-anchor="end" font-size="9" fill="#94a3b8">${axF(Math.round(v))}</text>`; }
    const bw = Math.max(2, Math.min(14, slot * 0.7)), y0 = Y(0);
    const pick = `var g=this.closest('.rk-mbar');g.querySelectorAll('rect[data-b]').forEach(function(x){x.setAttribute('opacity','.55')});var b=g.querySelector('rect[data-b=\\''+this.dataset.i+'\\']');if(b)b.setAttribute('opacity','1');var s=g.querySelector('.rk-msel');s.textContent=this.dataset.t;s.style.color=this.dataset.c;`;
    const bars = items.map((x, i) => { const y = Y(x.day), top = Math.min(y, y0), h = Math.max(1, Math.abs(y - y0)), c = x.day >= 0 ? '#34d399' : '#fb7185', t = `${i + 1}日目：${yen(x.day)}`;
      return `<rect data-b="${i}" x="${(X(i) - bw / 2).toFixed(1)}" y="${top.toFixed(1)}" width="${bw.toFixed(1)}" height="${h.toFixed(1)}" rx="1.5" fill="${c}" opacity=".55"/><rect data-i="${i}" data-t="${t}" data-c="${c}" onclick="${pick}" x="${(X(i) - slot / 2).toFixed(1)}" y="${PT}" width="${slot.toFixed(1)}" height="${H - PT - PB}" fill="transparent" style="cursor:pointer"/>`; }).join('');
    const line = n > 1 ? `<polyline points="${items.map((x, i) => `${X(i).toFixed(1)},${Y(x.cum).toFixed(1)}`).join(' ')}" fill="none" stroke="#fde68a" stroke-width="2" stroke-linejoin="round" pointer-events="none"/>` : '';
    const last = items[n - 1].cum, k2 = jstKeys(num(e.ts) || Date.now());
    return `<div class="rk-mbar" style="grid-column:1/3;border-radius:12px;background:rgba(0,0,0,.6);border:1px solid rgba(120,53,15,.6);padding:8px 9px"><div style="font-size:10px;color:#94a3b8;display:flex;justify-content:space-between"><span>${kind === 'bpmonth' ? '先月' : '今月'}の収支推移</span><span style="${yenCls(last)};font-weight:900">${yen(last)}</span></div>
      <svg viewBox="0 0 ${W} ${H}" style="width:100%;display:block">${grid}${bars}${line}<circle cx="${X(n - 1).toFixed(1)}" cy="${Y(last).toFixed(1)}" r="3" fill="#fde68a" pointer-events="none"/><text x="${PL}" y="${H - 4}" font-size="9" fill="#94a3b8">月初</text><text x="${W - PR}" y="${H - 4}" text-anchor="end" font-size="9" fill="#94a3b8">${+k2.d.slice(6)}日</text></svg>
      <div class="rec-note" style="margin-top:2px;display:flex;gap:10px;flex-wrap:wrap"><span><span style="color:#fde68a">━</span> 累計</span><span><span style="color:#34d399">▮</span><span style="color:#fb7185">▮</span> 遊んだ日ごと</span><span class="rk-msel" style="font-weight:900">棒を押すとその日の金額</span></div></div>`;
  }
  function sparkline(e, kind) {
    if (kind === 'bmonth' || kind === 'bpmonth') { const mb = monthBars(e, kind); if (mb) return mb; }
    const a = [0].concat(String(e.trend || '').split(',').filter(x => x !== '').map(Number).filter(Number.isFinite).slice(-48));
    const ttl = `${TRLAB[kind] || ''}の収支推移`;
    if (a.length < 3) return `<div style="grid-column:1/3;border-radius:12px;background:rgba(0,0,0,.6);border:1px solid rgba(120,53,15,.6);padding:8px 9px"><div style="font-size:10px;color:#94a3b8">${ttl}</div><div class="rec-note" style="margin:6px 0">データが貯まるとグラフが出ます（${kind === 'bday' || kind === 'byday' ? '更新後のプレイから' : '2日以上遊ぶと'}表示）</div></div>`;
    const mn0 = Math.min(...a), mx0 = Math.max(...a), r0 = (mx0 - mn0) || 1;
    const raw = r0 / 3, pw = Math.pow(10, Math.floor(Math.log10(raw))), nn = raw / pw, step = (nn <= 1 ? 1 : nn <= 2 ? 2 : nn <= 5 ? 5 : 10) * pw;
    const mn = mn0 - r0 * 0.06, mx = mx0 + r0 * 0.06, r = mx - mn;
    const W = 300, H = 110, PL = 36, PR = 8, PT = 8, PB = 18;
    const X = i => PL + i * (W - PL - PR) / (a.length - 1), Y = v => PT + (mx - v) / r * (H - PT - PB);
    let grid = '';
    for (let v = Math.ceil(mn / step) * step; v <= mx; v += step) {
      const y = Y(v).toFixed(1);
      grid += `<line x1="${PL}" x2="${W - PR}" y1="${y}" y2="${y}" stroke="${v === 0 ? '#94a3b8' : '#475569'}" stroke-width="1" ${v === 0 ? '' : 'stroke-dasharray="2 4"'}/><text x="${PL - 4}" y="${(+y + 3).toFixed(1)}" text-anchor="end" font-size="9" fill="#94a3b8">${axF(Math.round(v))}</text>`;
    }
    const last = a[a.length - 1], col = last >= 0 ? '#34d399' : '#fb7185', pts = a.map((v, i) => `${X(i).toFixed(1)},${Y(v).toFixed(1)}`).join(' ');
    const k2 = jstKeys(num(e.ts) || Date.now());
    const isD = kind === 'bday' || kind === 'byday', l0 = isD ? '0時〜' : kind === 'bmonth' || kind === 'bpmonth' ? '月初' : '開始', l1 = isD ? `${num(e.spins).toLocaleString()}回転` : kind === 'bmonth' ? `${+k2.d.slice(6)}日` : '現在';
    return `<div style="grid-column:1/3;border-radius:12px;background:rgba(0,0,0,.6);border:1px solid rgba(120,53,15,.6);padding:8px 9px"><div style="font-size:10px;color:#94a3b8;display:flex;justify-content:space-between"><span>${ttl}</span><span style="color:${col};font-weight:900">${yen(last)}</span></div>
      <svg viewBox="0 0 ${W} ${H}" style="width:100%;display:block">${grid}<polyline points="${pts}" fill="none" stroke="${col}" stroke-width="2" stroke-linejoin="round"/><circle cx="${X(a.length - 1).toFixed(1)}" cy="${Y(last).toFixed(1)}" r="3" fill="${col}"/><text x="${PL}" y="${H - 4}" font-size="9" fill="#94a3b8">${l0}</text><text x="${W - PR}" y="${H - 4}" text-anchor="end" font-size="9" fill="#94a3b8">${l1}</text></svg></div>`;
  }
  const WV_LAB = ['青', '赤', '紫', '脳震え', '綾波'];
  function wedvStr(v) {
    const a = String(v || '').split(',').map(Number); if ((a.length !== 4 && a.length !== 5) || a.some(x => !Number.isFinite(x))) return '';
    const mine = new Set(data.got || []);     // ★v11 自分がまだ取っていないウェディングの種類は「？？？」（ネタバレ防止）
    return a.map((n, i) => n > 0 ? `${(i === 4 && !mine.has('ev4')) ? '？？？' : WV_LAB[i]}${n}` : '').filter(Boolean).join('・');
  }
  // 自分の画面だけ回転率を幅つきで表示（回すほど狭まり、約5,000回転で確定値）。他人の回転率は常に実数
  function dayU() { const t = (data.pid || 'x') + jstKeys().d; let h = 2166136261; for (let i = 0; i < t.length; i++) { h ^= t.charCodeAt(i); h = Math.imul(h, 16777619); } return 0.2 + ((h >>> 0) % 1000) / 1000 * 0.6; }
  function rotBand(R, n) {
    n = num(n);
    if (!(R > 0) || n < 50) return { text: '12〜24', exact: false };
    const W = 12 * Math.exp(-n / 1700);
    if (W < 0.4) return { text: R.toFixed(1), exact: true };
    const u = dayU();
    return { text: `${Math.max(12, R - W * u).toFixed(1)}〜${Math.min(24, R + W * (1 - u)).toFixed(1)}`, exact: false };
  }
  const daySpins = () => (data.life.days[jstKeys().d] || {}).spins || 0;
  function rotTile(r, blurN) {
    if (!(r > 0)) return tile('実測回転率', '-') + '<div></div>';
    if (blurN !== undefined) { const bd = rotBand(r, blurN); if (!bd.exact) return tile('今日の回転率（推定）', `${bd.text}回/1k`, 'color:#67e8f9') + tile('ボーダー差', '回すほど絞れます', 'color:#94a3b8'); }
    const d = r - BORDER;
    return tile('実測回転率', `${r.toFixed(1)}回/1k`, d >= 0 ? 'color:#34d399' : 'color:#fb7185') + tile('ボーダー差', `${d >= 0 ? '+' : '−'}${Math.abs(d).toFixed(1)}`, d >= 0 ? 'color:#34d399' : 'color:#fb7185');
  }
  // ★他の人の称号一覧（名前だけ。条件は出さない）。歴代の行に載っている一覧を使い、無ければ1回だけ取りに行く
  const otl = {};
  function othersTitles(e) {
    const pid = e._k; let tl = typeof e.tl === 'string' ? e.tl : (e._k === data.pid ? achList(ownStat()).filter(x => x.ok).map(x => x.id).join(',') : otl[pid]);
    if (tl === undefined && pid && onlineEnabled()) { otl[pid] = null; net(`/bal/all/${encodeURIComponent(pid)}/tl.json`).then(r => r.ok ? r.json() : null).then(v => { otl[pid] = typeof v === 'string' ? v : ''; render(); }).catch(() => { otl[pid] = ''; }); }
    if (tl === null || tl === undefined) return `<div style="grid-column:1/3;font-size:10px;color:#94a3b8;padding:2px 4px">称号 ${num(e.tt)}個（読み込み中…）</div>`;
    const ids = String(tl || '').split(',').filter(id => TDEF[id]);
    if (!ids.length) return num(e.tt) ? `<div style="grid-column:1/3;font-size:10px;color:#94a3b8;padding:2px 4px">称号 ${num(e.tt)}個（一覧は更新後のプレイから載ります）</div>` : '';
    const ord = {}; TITLE_DEF.forEach((r, i) => { ord[r[0]] = i; }); ids.sort((a, b) => ord[a] - ord[b]);
    // ★v13 称号は数と目立つもの（色の格が高い順に4つ）だけ。押すと全部開く
    const RK = { p: 6, r: 5, g: 4, s: 3, b: 2, w: 1 }, open = !!(ui.tlo && ui.tlo[pid]);
    const top = ids.slice().sort((a, b) => (RK[TDEF[b].col] || 0) - (RK[TDEF[a].col] || 0) || ord[a] - ord[b]).slice(0, 4);
    const shown = open ? ids : top;
    return `<div style="grid-column:1/3;padding:2px 2px 0"><div style="font-size:10px;color:#94a3b8;margin-bottom:2px;display:flex;justify-content:space-between;align-items:center"><span>称号 ${ids.length}個${open ? '' : '（目立つもの）'}</span>${ids.length > top.length ? `<button class="rec-pt" style="flex:none;padding:2px 10px" data-tl-open="${escapeHtml(pid)}">${open ? '閉じる' : '全部見る'}</button>` : ''}</div><div style="line-height:1.9;white-space:normal">${shown.map(id => tplate(id)).join('')}</div></div>`;
  }
  // ★v13 詳細の数字（ランキングの詳細とマイデータで同じ並び）
  function detailTiles(e, per, avgChain) {
    const sp = num(e.spins), h = num(e.hits), l = luckOf(e), D = '—';
    return `${tile('総回転', sp.toLocaleString() + '回')}${tile('初当たり', `${h.toLocaleString()}回 (${h ? '1/' + (sp / h).toFixed(1) : '-'})`)}
      ${tile('RUSH回数', num(e.rushes).toLocaleString() + '回')}${tile('総獲得出玉', num(e.disp).toLocaleString() + '個')}
      ${tile('最高出玉', num(e.maxDisp).toLocaleString() + '個')}${tile('6000回数 / 💍', `${num(e.n6000)}回 / ${num(e.wed)}回`)}
      ${wedvStr(e.wedv) ? `<div style="grid-column:1/3;font-size:11px;color:#f9a8d4;padding:2px 4px">💍の内訳：${wedvStr(e.wedv)}</div>` : ''}
      ${tile('最大連チャン', num(e.mc) > 0 ? num(e.mc) + '連' : D, 'color:#f0abfc')}${tile('平均連チャン', avgChain ? avgChain + '連' : D)}
      ${tile('最大ハマり', num(e.maxHama) > 0 ? num(e.maxHama).toLocaleString() + '回転' : '-')}${tile('平均ハマり', h ? Math.round(sp / h).toLocaleString() + '回転' : '-')}
      ${rotTile(Number(e.rot) || 0, (e._k === data.pid && per === 'd') ? num(e.spins) : undefined)}
      ${e.pk !== undefined ? tile('瞬間最高', yen(num(e.pk)), 'color:#34d399') + tile('瞬間最低', yen(num(e.tr)), 'color:#fb7185') : ''}
      <div style="grid-column:1/3">${tile('引き（運）', luckStr(e), l ? (l.z >= 0 ? 'color:#34d399' : 'color:#fb7185') : '')}</div>`;
  }
  function lifeDetail(e, per) {
    return `<div style="display:grid;grid-template-columns:1fr 1fr;gap:5px;padding:6px 4px 8px">
      ${detailTiles(e, per)}
      ${othersTitles(e)}
      ${sparkline(e, perKind(per || 'd'))}</div>`;
  }
  // ★v13 マイデータ：今日／昨日／今月／通算で、数字とグラフがまとめて切り替わる
  const MYP_LAB = { d: '今日', y: '昨日', m: '今月', pm: '先月', a: '通算' };
  function myBucket(per) {
    const L = data.life, k = jstKeys(), yd = jstKeys(nowT() - 864e5).d;
    return per === 'y' ? L.days[yd] : per === 'd' ? L.days[k.d] : per === 'm' ? L.months[k.m] : per === 'pm' ? L.months[pmKeys().m] : L.all;
  }
  function myAvgChain(per) {
    const k = jstKeys(), yd = jstKeys(nowT() - 864e5).d;
    const list = data.recent.filter(e => { if (per === 'a') return true; const kk = jstKeys(e.ts); return per === 'd' ? kk.d === k.d : per === 'y' ? kk.d === yd : per === 'pm' ? kk.m === pmKeys().m : kk.m === k.m; });
    return list.length ? (list.reduce((a, e) => a + e.chains, 0) / list.length).toFixed(1) : '';
  }
  // 今日・昨日：その日の差玉グラフ（約100回転ごとの点。リセットしても途切れない）
  function dayDiffGraph(b, per) {
    const pts = (b && Array.isArray(b.pts)) ? b.pts : [];
    const ttl = `${MYP_LAB[per]}の差玉グラフ`;
    if (pts.length < 2) return `<div style="grid-column:1/3;border-radius:12px;background:rgba(0,0,0,.6);border:1px solid rgba(120,53,15,.6);padding:8px 9px"><div style="font-size:10px;color:#94a3b8">${ttl}</div><div class="rec-note" style="margin:6px 0">もう少し回すとグラフが出ます</div></div>`;
    const a = [0].concat(pts.map(v => Math.round(v / 4)));
    const mn0 = Math.min(...a), mx0 = Math.max(...a), r0 = (mx0 - mn0) || 1;
    const raw = r0 / 3, pw = Math.pow(10, Math.floor(Math.log10(raw))), nn = raw / pw, step = (nn <= 1 ? 1 : nn <= 2 ? 2 : nn <= 5 ? 5 : 10) * pw;
    const mn = mn0 - r0 * 0.06, mx = mx0 + r0 * 0.06, r = mx - mn;
    const W = 300, H = 120, PL = 38, PR = 8, PT = 8, PB = 18;
    const X = i => PL + i * (W - PL - PR) / (a.length - 1), Y = v => PT + (mx - v) / r * (H - PT - PB);
    let grid = '';
    for (let v = Math.ceil(mn / step) * step; v <= mx; v += step) { const y = Y(v).toFixed(1); grid += `<line x1="${PL}" x2="${W - PR}" y1="${y}" y2="${y}" stroke="${v === 0 ? '#94a3b8' : '#475569'}" stroke-width="1" ${v === 0 ? '' : 'stroke-dasharray="2 4"'}/><text x="${PL - 4}" y="${(+y + 3).toFixed(1)}" text-anchor="end" font-size="9" fill="#94a3b8">${axF(Math.round(v))}</text>`; }
    // 0より上は金、下は赤（ホーム画面の差玉グラフと同じ色分け）
    let segs = ''; for (let i = 1; i < a.length; i++) segs += `<line x1="${X(i - 1).toFixed(1)}" y1="${Y(a[i - 1]).toFixed(1)}" x2="${X(i).toFixed(1)}" y2="${Y(a[i]).toFixed(1)}" stroke="${(a[i - 1] + a[i]) / 2 >= 0 ? '#facc15' : '#fb7185'}" stroke-width="2" stroke-linecap="round"/>`;
    const last = a[a.length - 1], col = last >= 0 ? '#facc15' : '#fb7185';
    return `<div style="grid-column:1/3;border-radius:12px;background:rgba(0,0,0,.6);border:1px solid rgba(120,53,15,.6);padding:8px 9px"><div style="font-size:10px;color:#94a3b8;display:flex;justify-content:space-between"><span>${ttl}</span><span style="color:${col};font-weight:900">${last >= 0 ? '+' : '−'}${Math.abs(last).toLocaleString()}発</span></div>
      <svg viewBox="0 0 ${W} ${H}" style="width:100%;display:block">${grid}${segs}<circle cx="${X(a.length - 1).toFixed(1)}" cy="${Y(last).toFixed(1)}" r="3" fill="${col}"/><text x="${PL}" y="${H - 4}" font-size="9" fill="#94a3b8">0回転</text><text x="${W - PR}" y="${H - 4}" text-anchor="end" font-size="9" fill="#94a3b8">${num(b.spins).toLocaleString()}回転</text></svg>
      <div class="rec-note" style="margin-top:2px">最高 ${Math.max(...a) >= 0 ? '+' : '−'}${Math.abs(Math.max(...a)).toLocaleString()}発 ／ 最低 ${Math.min(...a) >= 0 ? '+' : '−'}${Math.abs(Math.min(...a)).toLocaleString()}発（等価換算）</div></div>`;
  }
  // 今月・通算：累計収支の線＋日ごとの棒（プラス緑・マイナス赤）。棒を押すとその日の金額
  function cumBarGraph(per) {
    const L = data.life, k = jstKeys();
    let items;
    if (per === 'pm') { let t = 0; const pm = pmKeys().m; items = Object.keys(L.days).filter(x => x.slice(0, 6) === pm).sort().map(x => ({ d: x, day: L.days[x].profit, cum: (t += L.days[x].profit) })); }
    else if (per === 'm') { let t = 0; items = Object.keys(L.days).filter(x => x.slice(0, 6) === k.m).sort().map(x => ({ d: x, day: L.days[x].profit, cum: (t += L.days[x].profit) })); }
    else { ensureCurve(); items = L.curve.map(p => ({ d: p[0], day: L.days[p[0]] ? L.days[p[0]].profit : null, cum: p[1] })); }
    const ttl = `${MYP_LAB[per]}の収支推移`;
    if (items.length < 1) return `<div style="grid-column:1/3;border-radius:12px;background:rgba(0,0,0,.6);border:1px solid rgba(120,53,15,.6);padding:8px 9px"><div style="font-size:10px;color:#94a3b8">${ttl}</div><div class="rec-note" style="margin:6px 0">データが貯まるとグラフが出ます</div></div>`;
    const vals = [0].concat(items.map(x => x.cum), items.map(x => x.day || 0));
    const mn0 = Math.min(...vals), mx0 = Math.max(...vals), r0 = (mx0 - mn0) || 1;
    const raw = r0 / 3, pw = Math.pow(10, Math.floor(Math.log10(raw))), nn = raw / pw, step = (nn <= 1 ? 1 : nn <= 2 ? 2 : nn <= 5 ? 5 : 10) * pw;
    const mn = mn0 - r0 * 0.06, mx = mx0 + r0 * 0.06, r = mx - mn;
    const W = 300, H = 130, PL = 38, PR = 8, PT = 8, PB = 18, n = items.length;
    const slot = (W - PL - PR) / n, X = i => PL + slot * (i + 0.5), Y = v => PT + (mx - v) / r * (H - PT - PB);
    let grid = '';
    for (let v = Math.ceil(mn / step) * step; v <= mx; v += step) { const y = Y(v).toFixed(1); grid += `<line x1="${PL}" x2="${W - PR}" y1="${y}" y2="${y}" stroke="${v === 0 ? '#94a3b8' : '#475569'}" stroke-width="1" ${v === 0 ? '' : 'stroke-dasharray="2 4"'}/><text x="${PL - 4}" y="${(+y + 3).toFixed(1)}" text-anchor="end" font-size="9" fill="#94a3b8">${axF(Math.round(v))}</text>`; }
    const bw = Math.max(2, Math.min(14, slot * 0.7)), y0 = Y(0);
    const bars = items.map((x, i) => { if (x.day == null) return ''; const y = Y(x.day), top = Math.min(y, y0), h = Math.max(1, Math.abs(y - y0)); const on = ui.gsel === x.d;
      return `<rect data-gday="${x.d}" x="${(X(i) - bw / 2).toFixed(1)}" y="${top.toFixed(1)}" width="${bw.toFixed(1)}" height="${h.toFixed(1)}" rx="1.5" fill="${x.day >= 0 ? '#34d399' : '#fb7185'}" opacity="${on ? 1 : .55}" style="cursor:pointer"${on ? ' stroke="#fff" stroke-width="1"' : ''}/><rect data-gday="${x.d}" x="${(X(i) - slot / 2).toFixed(1)}" y="${PT}" width="${slot.toFixed(1)}" height="${H - PT - PB}" fill="transparent" style="cursor:pointer"/>`; }).join('');
    const line = items.length > 1 ? `<polyline points="${items.map((x, i) => `${X(i).toFixed(1)},${Y(x.cum).toFixed(1)}`).join(' ')}" fill="none" stroke="#fde68a" stroke-width="2" stroke-linejoin="round"/>` : '';
    const last = items[items.length - 1].cum, sel = items.find(x => x.d === ui.gsel);
    const lab = (d) => `${+d.slice(4, 6)}/${+d.slice(6)}`;
    return `<div style="grid-column:1/3;border-radius:12px;background:rgba(0,0,0,.6);border:1px solid rgba(120,53,15,.6);padding:8px 9px"><div style="font-size:10px;color:#94a3b8;display:flex;justify-content:space-between"><span>${ttl}</span><span style="${yenCls(last)};font-weight:900">${yen(last)}</span></div>
      <svg viewBox="0 0 ${W} ${H}" style="width:100%;display:block">${grid}${bars}${line}<circle cx="${X(n - 1).toFixed(1)}" cy="${Y(last).toFixed(1)}" r="3" fill="#fde68a"/><text x="${PL}" y="${H - 4}" font-size="9" fill="#94a3b8">${lab(items[0].d)}</text><text x="${W - PR}" y="${H - 4}" text-anchor="end" font-size="9" fill="#94a3b8">${lab(items[n - 1].d)}</text></svg>
      <div class="rec-note" style="margin-top:2px;display:flex;gap:10px;flex-wrap:wrap"><span><span style="color:#fde68a">━</span> 累計</span><span><span style="color:#34d399">▮</span><span style="color:#fb7185">▮</span> その日</span>${sel ? `<span style="color:#fff;font-weight:900">${lab(sel.d)}：<span style="${yenCls(sel.day || 0)}">${yen(sel.day || 0)}</span></span>` : '<span>棒を押すとその日の金額</span>'}</div></div>`;
  }
  function lifeSection() {
    const L = data.life, per = ui.myp || 'd', b = myBucket(per);
    const since = L.since ? fmtDate(L.since).slice(0, 10) : '-';
    const chips = ['d', 'y', 'm', 'pm', 'a'].map(id => `<button class="rec-pt${per === id ? ' on' : ''}" data-life-per="${id}" style="padding:7px 0">${MYP_LAB[id]}</button>`).join('');
    let body;
    if (!b || b.spins < 1) body = `<div class="rec-empty">${MYP_LAB[per]}の記録はまだありません</div>`;
    else {
      const e = entryOf(b, perKind(per)); e._k = data.pid;
      if (per === 'a') { e.mc = Math.max(num(e.mc), data.totals.maxChain); e.maxDisp = Math.max(num(e.maxDisp), (data.top[0] || {}).disp || 0); e.wed = Math.max(num(e.wed), data.wedding.length); }
      let rank = '';
      if (per !== 'a' && onlineEnabled()) {
        const sp = specOf('profit', per, false), bb = boards[bk(sp)];
        if (bb && bb.rows) { const i = bb.rows.findIndex(x => x._k === data.pid); rank = i >= 0 ? `${per === 'm' ? '月間' : per === 'pm' ? '先月' : per === 'y' ? '昨日' : '日間'} ${i + 1}位 / ${bb.rows.length}人` : (bb.rows.length ? `圏外 / ${bb.rows.length}人` : ''); }
        if (!bb || Date.now() - bb.t >= 30000) loadBoard(sp).then(() => lifeRender());
      }
      body = `<div style="display:flex;align-items:flex-end;justify-content:space-between;gap:8px;padding:4px 2px 8px">
          <div><div style="font-size:10px;color:#94a3b8">${MYP_LAB[per]}の収支（等価換算）</div><div style="font-size:24px;font-weight:900;font-variant-numeric:tabular-nums;${yenCls(b.profit)}">${yen(b.profit)}</div><div class="rec-sub">投資 ${num(b.invest).toLocaleString()}円</div></div>
          ${rank ? `<div style="text-align:right"><div style="font-size:10px;color:#94a3b8">ランキング</div><div style="font-size:15px;font-weight:900;color:#fcd34d">${rank}</div></div>` : ''}</div>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:6px">
          ${per === 'd' || per === 'y' ? dayDiffGraph(b, per) : cumBarGraph(per)}
          ${detailTiles(e, per, myAvgChain(per))}</div>`;
    }
    const eq = data.eq && TDEF[data.eq] ? tplate(data.eq) : '<span class="rec-sub">なし</span>';
    return `<div class="rec-sec"><div class="rec-h"><span>💰 マイデータ</span></div>${crowns(data.pid) ? `<div style="margin:2px 0 6px">${crowns(data.pid)}</div>` : ''}
      <div style="display:flex;gap:5px;margin-bottom:6px">${chips}</div>
      ${body}
      <div style="display:flex;align-items:center;gap:6px;margin-top:8px;flex-wrap:wrap"><span class="rec-sub">🎖 称号：</span>${eq}<button class="rec-pt" style="flex:none;padding:3px 10px" data-life-gott="1">称号タブを見る</button></div>
      <div class="rec-note" style="margin-top:6px">収支は等価(1発4円)換算で、${since}以降の記録です。リセットしても消えません。テストモードは含まれません。「—」はこの更新以降のプレイから数えます。</div></div>`;
  }
  function historySection() {
    const m = ui.hist || 'all';
    const list = (m === 'big' ? data.recent.filter(e => e.disp >= ALL_MIN_DISP) : data.recent).slice(0, 60);
    const rows = list.length ? list.map(e => {
      const tags = [`${e.chains}連`]; if (e.n6000) tags.push(`6000×${e.n6000}`); if (e.wed) tags.push(`💍×${e.wed}`);
      return `<div class="rec-row"><div class="rec-main"><div class="rec-sub">${fmtDate(e.ts)}</div><div class="rec-sub" style="color:#fde68a">${tags.join(' ・ ')}</div></div><div class="rec-val">${e.disp.toLocaleString()}<span style="font-size:10px;color:#fcd34d"> 個</span></div></div>`;
    }).join('') : '<div class="rec-empty">まだ記録がありません</div>';
    const pt = (id, l) => `<button class="rec-pt${m === id ? ' on' : ''}" data-life-hist="${id}" style="padding:6px 0">${l}</button>`;
    return `<div class="rec-sec"><div class="rec-h"><span>📜 RUSH履歴（新しい順・直近200件まで）</span></div>
      <div style="display:flex;gap:5px;margin-bottom:6px">${pt('all', 'すべて')}${pt('big', `${ALL_MIN_DISP.toLocaleString()}個以上`)}</div>
      <div style="max-height:260px;overflow-y:auto">${rows}</div></div>`;
  }
  // みんなの最新：今日の総収支データを「最後の送信時刻」順に（遊んでいる人がいるか確認用）
  function recentSection() {
    if (!onlineEnabled()) return '';
    const b0 = boards[bk(boardSpec('bday'))], b1 = boards[bk(specOf('profit', 'y', false))];
    // 今日と昨日のデータを合わせて「最後の送信」が新しい順に（0時をまたいでも消えない）
    const mg = {}; [b1, b0].forEach(bb => (bb && bb.rows || []).forEach(e => { if (!mg[e._k] || num(e.ts) > num(mg[e._k].ts)) mg[e._k] = e; }));
    const b = b0 ? { rows: Object.values(mg), err: b0.err } : null;
    let rows;
    if (!b) rows = '<div class="rec-empty">読み込み中…</div>';
    else if (!b.rows.length) rows = `<div class="rec-empty">${b.err || '今日はまだ誰も遊んでいません'}</div>`;
    else {
      const now = Date.now();
      rows = b.rows.slice().sort((a, c) => num(c.ts) - num(a.ts)).slice(0, 8).map(e => {
        const m = Math.max(0, Math.round((now - num(e.ts)) / 60000)), live = m <= 10;
        const ago = m < 1 ? 'たった今' : m < 60 ? `${m}分前` : m < 1440 ? `${Math.floor(m / 60)}時間前` : '昨日以前', me = e._k === data.pid;
        return `<div class="rec-row"><div style="width:22px;text-align:center;font-size:12px">${live ? '🟢' : '⚪'}</div><div class="rec-main"><div class="rec-name">${escapeHtml(str(e.name, NAME_LEN * 2) || '名無し')}${me ? ' <span style="color:#fcd34d">(あなた)</span>' : ''}</div><div class="rec-sub">${ago} ・ 今日${num(e.spins).toLocaleString()}回転</div></div><div class="rec-val" style="${yenCls(num(e.profit))}">${yen(num(e.profit))}</div></div>`;
      }).join('');
    }
    return `<div class="rec-sec"><div class="rec-h"><span>🕒 みんなの最新（最後の送信が新しい順）</span><button class="rec-pt" style="flex:none;padding:3px 10px" data-life-act="reload">更新</button></div>${rows}
      <div class="rec-note" style="margin-top:4px">🟢は10分以内に送信した人。更新前に誰か遊んでいないかの確認に使えます（反映は最大1分ほど遅れます。送信オフ・古いバージョンの人は出ません）。</div></div>`;
  }
  // ★v13 称号タブ：付けている称号・獲得数・一覧（押すと詳細）。新しく取った称号には NEW
  const TVIEW = 'rezero-oni2:tview';
  function viewedSet() { try { const v = JSON.parse(localStorage.getItem(TVIEW) || 'null'); return Array.isArray(v) ? new Set(v) : null; } catch (e) { return null; } }
  function hasNewTitle() {
    if (blocked()) return false;
    let A; try { A = achList(ownStat()).filter(x => x.ok && x.visible && x.mode !== 'del'); } catch (e) { return false; }
    const v = viewedSet(); if (!v) { try { localStorage.setItem(TVIEW, JSON.stringify(A.map(x => x.id))); } catch (e) {} return false; }
    return A.some(x => !v.has(x.id));
  }
  const COL_LAB = { w: '白', b: '銅', s: '銀', g: '金', r: '虹', p: 'プラチナ' };
  function titlesSection(newSet) {
    const S = ownStat(), A = achList(S), vis = A.filter(x => x.visible && x.mode !== 'del'), zp = zukanProgress(S);
    const tower = A.filter(x => x.all && x.mode !== 'del'), tOk = tower.filter(x => x.ok).length, tLeft = tower.length - tOk;
    const yari = vis.filter(x => !x.all), yOk = yari.filter(x => x.ok).length;
    const book = ttlUi.book === 'yari' ? 'yari' : ttlUi.book === 'zukan' ? 'zukan' : 'tower';
    const list = book === 'tower' ? vis.filter(x => x.all) : yari;
    let last = '', h = '';
    list.forEach(x => {
      if (x.grp !== last) { last = x.grp; h += `<div class="rec-note" style="margin:10px 0 2px;color:#fde68a;font-weight:900">${escapeHtml(x.grp)}</div>`; }
      const nw = newSet && newSet.has(x.id) ? ' <span style="font-size:9px;font-weight:900;color:#fff;background:#e11d48;border-radius:6px;padding:0 5px;vertical-align:middle">NEW</span>' : '';
      const prog = (!x.ok && x.need) ? ` <span style="color:#fcd34d;font-weight:900">（${x.cur}／${x.need}）</span>` : '';
      h += x.open ? `<div class="rec-row" data-ttl-id="${x.id}" style="cursor:pointer;${x.ok ? '' : 'opacity:.7'}">${tplate(x.id, !x.ok)}${nw}<div class="rec-sub" style="margin-left:6px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${escapeHtml(x.d)}${prog}</div></div>`
        : x.condOpen ? `<div class="rec-row" data-ttl-id="${x.id}" style="cursor:pointer;opacity:.7"><span class="rec-ttl lock">？？？</span><div class="rec-sub" style="margin-left:6px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${escapeHtml(x.d)}${prog}</div></div>`
        : `<div class="rec-row" data-ttl-id="${x.id}" style="cursor:pointer;opacity:.45"><span class="rec-ttl lock">？？？</span><div class="rec-sub" style="margin-left:6px">？？？</div></div>`;
    });
    const tab = (k, label) => `<button class="rec-pt${book === k ? ' on' : ''}" data-ttl-book="${k}" style="flex:1;padding:6px 8px;${book === k ? 'background:#b45309;color:#fff;border-color:#fcd34d' : ''}">${label}</button>`;
    const pct = tower.length ? Math.round(tOk / tower.length * 100) : 0;
    const head = book === 'tower'
      ? `<div class="rec-note" style="color:#fff">「頂への道」の称号を全部そろえると、${TDEF.ntall ? tplate('ntall', !A.find(x => x.id === 'ntall' && x.ok)) : '鬼がかりの頂'} が手に入ります。</div>
         <div style="display:flex;justify-content:space-between;font-size:12px;font-weight:900;color:#fde68a;margin-top:6px"><span>${tOk} / ${tower.length}</span><span>${tLeft ? `頂まで あと${tLeft}個` : '頂に到達!!'}</span></div>
         <div style="height:8px;border-radius:6px;background:#292524;overflow:hidden;margin:4px 0 2px"><i style="display:block;height:100%;width:${pct}%;background:linear-gradient(90deg,#f59e0b,#fde68a)"></i></div>`
      : `<div class="rec-note" style="color:#fff">「頂への道」に入らない、やりこみの称号です。獲得 ${yOk}個。金色より上は、取るまで名前も条件も？？？です。隠し称号は取れたときだけ出ます。</div>`;
    return `<div class="rec-sec"><div class="rec-h"><span>🎖 称号（${A.filter(x => x.ok).length}個 獲得）</span></div>
      <div style="margin-bottom:6px;display:flex;align-items:center;gap:6px;flex-wrap:wrap"><span class="rec-sub">設定中：</span>${data.eq && TDEF[data.eq] ? tplate(data.eq) : '<span class="rec-sub">なし</span>'}<button class="rec-pt" style="flex:none;padding:3px 10px" data-ttl-eq="1">称号を変更</button></div>
      <div style="display:flex;gap:6px;margin:6px 0 0">${tab('tower', `🗻 頂への道 ${tOk}/${tower.length}`)}${tab('yari', `🔥 やりこみ称号 ${yOk}`)}</div>
      <div style="display:flex;gap:6px;margin:6px 0">${tab('zukan', `📖 演出図鑑 ${zp[0]}/${zp[1]}`)}</div>
      ${book === 'zukan' ? zukanSection(S) : head + h}
      <div class="rec-note" style="margin-top:6px">称号は一度取ったら消えません。称号を押すと、くわしい条件と途中経過が見られます（金色より上は取るまで秘密）。</div></div>`;
  }
  function openTitleDetail(id) {
    injectCss();
    const x = achList(ownStat()).find(t => t.id === id); if (!x) return;
    const old = document.querySelector('.rec-tp'); if (old) old.remove();
    const ov = document.createElement('div'); ov.className = 'rec-tp';
    let inner;
    const bookLab = x.all ? '🗻 頂への道' : '🔥 やりこみ称号';
    if (!x.open && x.condOpen) inner = `<div style="text-align:center;font-size:16px;font-weight:900;color:#a8a29e;margin:6px 0 6px">？？？</div><div style="text-align:center;font-size:11px;color:#cbd5e1">${bookLab}</div><div style="margin-top:10px;font-size:13px;color:#fff;line-height:1.6;background:rgba(0,0,0,.45);border-radius:10px;padding:8px 10px">${escapeHtml(x.d)}</div>${x.need ? `<div style="text-align:center;margin-top:8px;font-size:12px;color:#fcd34d;font-weight:900">${x.cur}／${x.need}</div>` : ''}<div style="text-align:center;margin-top:8px;font-size:12px;color:#e7e5e4">名前は取ったときのお楽しみ</div>`;
    else if (!x.open) inner = `<div style="text-align:center;font-size:16px;font-weight:900;color:#a8a29e;margin:6px 0 10px">？？？</div><div style="text-align:center;font-size:11px;color:#cbd5e1;margin-bottom:6px">${bookLab}</div><div style="text-align:center;font-size:13px;color:#e7e5e4">まだ秘密です</div>`;
    else {
      const bar = x.need ? `<div style="margin-top:10px"><div style="display:flex;justify-content:space-between;font-size:11px;color:#cbd5e1"><span>途中経過</span><span style="color:#fcd34d;font-weight:900">${x.ok ? x.need : x.cur}／${x.need}</span></div><div style="height:8px;border-radius:6px;background:#292524;overflow:hidden;margin-top:3px"><div style="height:100%;width:${Math.round(Math.min(1, (x.ok ? x.need : x.cur) / x.need) * 100)}%;background:linear-gradient(90deg,#f59e0b,#fde68a)"></div></div></div>` : '';
      const at = data.gotAt && data.gotAt[id] ? `獲得日 ${fmtDate(data.gotAt[id]).slice(0, 10)}` : (x.ok ? '獲得済み' : '未獲得');
      inner = `<div style="text-align:center;margin:4px 0 8px;transform:scale(1.5);transform-origin:center">${tplate(id, !x.ok)}</div>
        <div style="text-align:center;font-size:11px;color:#cbd5e1">${escapeHtml(x.grp)} ・ ランク：${COL_LAB[x.col] || '-'}${x.mode === 'hide' ? ' ・ 隠し称号' : ''} ・ ${bookLab}</div>
        <div style="margin-top:10px;font-size:13px;color:#fff;line-height:1.6;background:rgba(0,0,0,.45);border-radius:10px;padding:8px 10px">${escapeHtml(x.d)}</div>${bar}
        <div style="text-align:center;margin-top:10px;font-size:12px;font-weight:900;color:${x.ok ? '#34d399' : '#94a3b8'}">${at}</div>
        ${x.ok ? `<button data-eq="${id}" style="display:block;width:100%;margin-top:10px;padding:9px;border-radius:12px;font-weight:900;background:${data.eq === id ? '#3f3f46' : '#15803d'};color:#fff;border:1px solid #86efac">${data.eq === id ? '設定中の称号です' : 'この称号を付ける'}</button>` : ''}`;
    }
    ov.innerHTML = `<div>${inner}<button data-close="1" style="display:block;width:100%;margin-top:8px;padding:9px;border-radius:12px;font-weight:900;background:#b45309;color:#fff;border:1px solid #fcd34d">閉じる</button></div>`;
    document.body.appendChild(ov);
    ov.addEventListener('click', (e) => {
      if (e.target === ov || e.target.closest('[data-close]')) { ov.remove(); return; }
      const b = e.target.closest('[data-eq]'); if (!b || data.eq === b.dataset.eq) return;
      data.eq = b.dataset.eq; lifeVer++; pushSoon = true; save(); lifePush(true);
      try { titlesRender(); lifeRender(); render(); } catch (err) {}
      setTimeout(() => ov.remove(), 200);
    });
  }
  // ★v17.03 演出図鑑：プレミア演出を見た回数（プレミアの称号と同じ記録）。まだ見ていないものは？？？。区切りごとに珍しい順
  //   [図鑑のid, 表示名, 画像, 色(称号と同じ珍しさ)]  画像が無い演出はアイコン
  const ZUKAN = [
    ['超プレミア', [['last300', '300だけどね', 'nf_300.webp'], ['lastRestart', 'Re:（ST最終回転）', 'nf_re.webp'], ['kaworu', '最後のシ者', 'kaworu.jpg'], ['hikkome', 'もう引っ込められませんよ', 'sp_hikkome.jpg'],
      ['excellent', 'Excellent予告', 'excellent.jpg'], ['push', 'PUSH', 'sp_push.jpg'], ['atk', '落ちブルATTACK', 'atk_title.jpg'], ['akirame', '諦め注意', 'akirame.jpg'], ['holdbtn', 'ボタン長押し', 'nf_hold.webp'], ['rainrem', '虹レム', 'sp_rainrem.jpg']]],
    ['プレミア', [['nfPass', 'レム通過予告', 'nf_emblem.webp'], ['t6000', '信頼度6000%', 'nf_ci6000.webp'], ['swarm', '6000群予告', 'nf_swarm.webp'], ['t77', '信頼度77%', 'nf_ci77.webp'], ['sp', '鬼がかってますねSP', 'wd_onigakari.webp'],
      ['gen', '言質とりました', 'gensitu.jpg'], ['last1500', '土壇場の1500', 'nf_last1500.webp'], ['revive', 'リザルト死に戻り復活', 'restart.jpg'], ['o6000', '6000濃厚（裏OK）', 'oni_6000.jpg'], ['ippatsu', '一発告知（裏OK）', '', '⚡'],
      ['cm6000', '6000図柄揃い', 'oni_cm6000.webp'], ['cmgold', '金の鬼図柄揃い', 'oni_cm_gold.webp'], ['shirobare', '白バレ', '', '⚪'], ['whale', '白鯨襲来', '', '🐋'], ['o3000', '3000濃厚', '', '🔱'], ['rbow', '虹バレ', 'niziiro.jpg'], ['ochiscroll', '落ちブルの縦文字', 'ochiburu.webp']]],
    ['レムの違和感', [['nfReverseOut', 'レムが逆向きで左へ', 'nf_walk1.webp', '', 1], ['nfReverse', 'レムが逆向きに歩く', 'nf_walk1.webp', '', 1], ['nfWalkOut', 'レムが右へ歩き去る', 'nf_walk1.webp'], ['nfApproach', 'レムが迫る', 'nf_walk2.webp'],
      ['nfKanji', '鬼の文字が虹色', 'nf_kanji.webp'], ['nfVanish', 'レムが消える', 'nf_walk2.webp']]],
    ['ウェディング', [['wv4', '綾波ウェディング', 'wd_bride_ayanami.webp'], ['wv3', '脳震えウェディング', 'wd_bride_pete.webp'], ['wv2', '紫ウェディング', 'wd_bride_purple.webp'], ['wv1', '赤ウェディング', 'wd_bride_red.webp'], ['wv0', '青ウェディング', 'wd_bride_blue.webp']]]
  ];
  function zukanCount(id, s) {
    const m = /^wv([0-4])$/.exec(id); if (m) return num((s.wv || [])[+m[1]]);
    const pm = s.prem || {}; return num(pm[id]) + (id === 'akirame' ? num(pm.last6000) : 0);
  }
  function zukanCol(id) { const m = /^wv([0-4])$/.exec(id); const t = TDEF[m ? 'ev' + m[1] : 'p_' + id]; return t ? t.col : 'w'; }
  function zukanSection(s) {
    let all = 0, got = 0, h = '';
    ZUKAN.forEach(([sec, list]) => {
      h += `<div class="rec-note" style="margin:10px 0 4px;color:#fde68a;font-weight:900">${escapeHtml(sec)}</div><div class="zk-grid">`;
      list.forEach(([id, name, img, icon, flip]) => {
        const n = zukanCount(id, s); all++; if (n > 0) got++;
        const col = zukanCol(id);
        if (n <= 0) { h += `<div class="zk-card zk-off"><div class="zk-pic"><span class="zk-ico" style="color:#57534e">？</span></div><div class="zk-name">？？？</div></div>`; return; }
        const pic = img ? `<img src="${img}" alt="" loading="lazy" decoding="async"${flip ? ' style="transform:scaleX(-1)"' : ''} onerror="this.replaceWith(Object.assign(document.createElement('span'),{className:'zk-ico',textContent:'${icon || '★'}'}))">` : `<span class="zk-ico">${icon || '★'}</span>`;
        h += `<div class="zk-card zc${col}"><div class="zk-pic">${pic}<span class="zk-n">×${n.toLocaleString()}</span></div><div class="zk-name">${escapeHtml(name)}</div></div>`;
      });
      h += '</div>';
    });
    const pct = all ? Math.round(got / all * 100) : 0;
    return `<div class="rec-note" style="color:#fff">今までに見たプレミア演出と、見た回数です。まだ見ていない演出は？？？になっています。</div>
      <div style="display:flex;justify-content:space-between;font-size:12px;font-weight:900;color:#fde68a;margin-top:6px"><span>${got} / ${all}</span><span>${got >= all ? '図鑑コンプリート!!' : `あと${all - got}種類`}</span></div>
      <div style="height:8px;border-radius:6px;background:#292524;overflow:hidden;margin:4px 0 2px"><i style="display:block;height:100%;width:${pct}%;background:linear-gradient(90deg,#a855f7,#fde68a)"></i></div>${h}`;
  }
  function zukanProgress(s) { let all = 0, got = 0; ZUKAN.forEach(([, list]) => list.forEach(([id]) => { all++; if (zukanCount(id, s) > 0) got++; })); return [got, all]; }
  const ttlUi = { root: null };
  function titlesRender() {
    const root = ttlUi.root; if (!root || !root.isConnected) return;
    injectCss();
    let newSet = null;
    try { const v = viewedSet(), A = achList(ownStat()).filter(x => x.ok && x.visible); if (v) newSet = new Set(A.filter(x => !v.has(x.id)).map(x => x.id)); if (!ttlUi.shown) { ttlUi.shown = newSet; localStorage.setItem(TVIEW, JSON.stringify(A.map(x => x.id))); } } catch (e) {}
    root.innerHTML = titlesSection(ttlUi.shown || newSet);
    root.querySelectorAll('[data-ttl-eq]').forEach(b => b.addEventListener('click', () => openTitlePicker()));
    root.querySelectorAll('[data-ttl-book]').forEach(b => b.addEventListener('click', () => { ttlUi.book = b.dataset.ttlBook; titlesRender(); }));
    root.querySelectorAll('[data-ttl-id]').forEach(b => b.addEventListener('click', () => openTitleDetail(b.dataset.ttlId)));
  }
  function mountTitles(root) { ttlUi.root = root; ttlUi.shown = null; titlesRender(); try { window.dispatchEvent(new CustomEvent('rec-titles-seen')); } catch (e) {} }

  // ★称号の設定（取った称号から1つ。「設定しない」も選べる）。選んだ称号はランキングの名前の横に出る
  function openTitlePicker({ intro = '' } = {}) {
    injectCss();
    const old = document.querySelector('.rec-tp'); if (old) old.remove();
    const A = achList(ownStat()).filter(x => x.ok && x.mode !== 'del');
    const ov = document.createElement('div'); ov.className = 'rec-tp';
    const grp = {}; A.forEach(x => { (grp[x.grp] = grp[x.grp] || []).push(x); });
    const list = Object.keys(grp).map(g => `<div style="font-size:11px;color:#fde68a;font-weight:900;margin:8px 0 2px">${escapeHtml(g)}</div><div>${grp[g].map(x => `<button class="pick${data.eq === x.id ? ' on' : ''}" data-eq="${x.id}">${tplate(x.id)}</button>`).join('')}</div>`).join('');
    ov.innerHTML = `<div><div style="text-align:center;font-size:17px;font-weight:900;color:#fde68a">🎖 称号を設定</div>
      ${intro ? `<div style="text-align:center;font-size:13px;color:#fff;margin-top:6px">${escapeHtml(intro)}</div>` : ''}
      <div style="font-size:11px;color:#cbd5e1;margin-top:6px;text-align:center">選んだ称号はランキングの名前の横に表示されます</div>
      ${A.length ? list : '<div class="rec-empty">まだ称号がありません</div>'}
      <button class="pick${!data.eq ? ' on' : ''}" data-eq="" style="display:block;width:100%;margin-top:12px;padding:9px;border-radius:12px;border:1px solid #78716c;color:#e7e5e4;font-weight:900;background:#1c1917">設定しない</button>
      <button data-close="1" style="display:block;width:100%;margin-top:8px;padding:9px;border-radius:12px;font-weight:900;background:#b45309;color:#fff;border:1px solid #fcd34d">閉じる</button></div>`;
    document.body.appendChild(ov);
    const close = () => ov.remove();
    ov.addEventListener('click', (e) => {
      if (e.target === ov || e.target.closest('[data-close]')) { close(); return; }
      const b = e.target.closest('[data-eq]'); if (!b) return;
      data.eq = b.dataset.eq || ''; lifeVer++; pushSoon = true; save(); lifePush(true);
      ov.querySelectorAll('[data-eq]').forEach(x => x.classList.toggle('on', x === b));
      try { lifeRender(); render(); titlesRender(); } catch (err) {}
      setTimeout(close, 260);
    });
  }
  // 更新後に一度だけ：称号を1つ以上持っている人に「称号を設定できます」（名前の入力は出さない）
  function askTitleOnce() {
    if (blocked() || data.ttlAsked) return false;
    let n = 0; try { n = achList(ownStat()).filter(x => x.ok).length; } catch (e) { return false; }
    if (!n) return false;
    data.ttlAsked = true; save();
    openTitlePicker({ intro: '称号を設定できます' }); return true;
  }
  const lifeUi = { root: null };
  function lifeRender() {
    const root = lifeUi.root; if (!root || !root.isConnected) return;
    injectCss();
    root.innerHTML = lifeSection() + historySection();
    root.querySelectorAll('[data-life-per]').forEach(b => b.addEventListener('click', () => { ui.myp = b.dataset.lifePer; ui.gsel = ''; lifeRender(); }));
    root.querySelectorAll('[data-gday]').forEach(b => b.addEventListener('click', () => { ui.gsel = ui.gsel === b.dataset.gday ? '' : b.dataset.gday; lifeRender(); }));
    root.querySelectorAll('[data-life-gott]').forEach(b => b.addEventListener('click', () => { try { window.dispatchEvent(new CustomEvent('rec-goto', { detail: 'titles' })); } catch (e) {} }));
    root.querySelectorAll('[data-life-zk]').forEach(b => b.addEventListener('click', () => { ui.zk = !ui.zk; lifeRender(); }));
    root.querySelectorAll('[data-life-eq]').forEach(b => b.addEventListener('click', () => openTitlePicker()));
    root.querySelectorAll('[data-life-tr]').forEach(b => b.addEventListener('click', () => { ui.my = b.dataset.lifeTr; lifeRender(); }));
    root.querySelectorAll('[data-life-hist]').forEach(b => b.addEventListener('click', () => { ui.hist = b.dataset.lifeHist; lifeRender(); }));
  }
  function mountLife(root) { lifeUi.root = root; lifeRender(); if (onlineEnabled()) { lifePush(true); syncServerTime(); } }

  function render() {
    const root = ui.root; if (!root || !root.isConnected) return;
    if (root.contains(document.activeElement) && (document.activeElement.tagName === 'TEXTAREA' || document.activeElement.id === 'recName')) return;   // 貼り付け入力中は再描画しない
    injectCss();
    const prot = persisted === true ? '🔒 端末の自動削除から保護：ON' : persisted === false ? '⚠️ 端末の自動削除から保護：未確認（書き出しでバックアップ推奨）' : '保護状態：確認中';
    root.innerHTML = `
      <div class="rec-sec"><div class="rec-h"><span>👤 プレイヤー名</span></div>
        <div style="display:flex;gap:6px"><input id="recName" type="text" maxlength="${NAME_LEN}" autocomplete="off" value="${escapeHtml(data.lastName)}" placeholder="名無し" style="flex:1;min-width:0;border-radius:10px;background:#0d0506;border:1px solid rgba(120,53,15,.7);color:#fde68a;font-weight:900;font-size:13px;padding:7px 10px"><button class="rec-btn" style="flex:none;padding:7px 14px" data-rec-act="name">変更</button></div>
        <div class="rec-note" style="margin-top:4px">ランキングに載る名前です（${NAME_LEN}文字まで）。空欄は「名無し」。</div>
        <div style="display:flex;align-items:center;gap:6px;margin-top:8px;flex-wrap:wrap"><span class="rec-sub">🎖 称号：</span>${data.eq && TDEF[data.eq] ? tplate(data.eq) : '<span class="rec-sub">なし</span>'}<button class="rec-btn" style="flex:none;padding:5px 12px" data-rec-act="title">称号を設定</button></div></div>
      ${rankSection()}
      ${highlightsSection()}
      ${recentSection()}
      <div class="rec-sec"><div class="rec-h"><span>📒 自己ベスト（この端末・上位5）</span></div>${selfRows()}</div>
      <div class="rec-sec"><div class="rec-h"><span>🕳️ ハマりランキング（初当たりまでの通常回転）</span></div>${hamaRows()}</div>
      ${weddingCard()}
      <div class="rec-sec"><div class="rec-h"><span>💾 記録の保存・バックアップ</span></div>
        <div class="rec-note">累計RUSH ${data.totals.rushes.toLocaleString()}回 ・ 最大連チャン ${data.totals.maxChain}連 ・ 最終書き出し ${data.lastExportAt ? fmtDate(data.lastExportAt) : 'なし'}<br>${prot}<br>
        記録はこの端末のブラウザ内（localStorage＋IndexedDB）に保存され、ファイル更新では消えません。iPhoneのSafariは長期間開かないと自動削除されることがあるため、大きな記録の後は書き出しを。</div>
        <div style="display:flex;gap:6px;margin:8px 0 6px"><button class="rec-btn" data-rec-act="export">📤 ファイルに書き出し</button><button class="rec-btn" data-rec-act="copy">📋 コピー</button></div>
        <div style="display:flex;gap:6px;margin-bottom:6px"><button class="rec-btn" data-rec-act="import">📥 ファイルから読み込み</button></div>
        <textarea class="rec-ta" id="recPaste" placeholder="コピーした記録をここに貼り付けて「貼り付けを読み込み」"></textarea>
        <div style="display:flex;gap:6px;margin-top:6px"><button class="rec-btn" data-rec-act="paste">📥 貼り付けを読み込み</button><button class="rec-btn danger" data-rec-act="wipe" id="recWipe">🗑️ 全記録を削除</button></div>
        <div class="rec-note" id="recMsg" style="margin-top:6px;color:#fde68a"></div>
        <input type="file" id="recFile" accept="application/json,.json" style="display:none">
      </div>`;
    if (onlineEnabled()) {
      [curMetric() === 'hist' ? null : curSpec(), specOf('profit', 'd', false), specOf('profit', 'y', false)].filter(Boolean).forEach(sp => { const bb = boards[bk(sp)]; if (!bb || Date.now() - bb.t >= 30000) loadBoard(sp).then(r => { if (r && r !== bb) render(); }); });
      if (curMetric() === 'hist' && (!hist.rows || Date.now() - hist.t >= 30000) && !hist.busy) loadHist().then(() => render());
      if (Date.now() - champ.t >= 600000) loadChamps().then(() => render());
      if (curMetric() === 'hall' && (!hall.list || Date.now() - hall.t >= 600000)) loadHall().then(() => render());
    }
    root.querySelectorAll('[data-rk-m]').forEach(b => b.addEventListener('click', () => { ui.rm = b.dataset.rkM; ui.lopen = ''; render(); }));
    root.querySelectorAll('[data-rk-p]').forEach(b => b.addEventListener('click', () => { ui.rp = b.dataset.rkP; ui.lopen = ''; render(); }));
    root.querySelectorAll('[data-rk-w]').forEach(b => b.addEventListener('click', () => { ui.worst = b.dataset.rkW === '1'; ui.lopen = ''; render(); }));
    root.querySelectorAll('[data-rk-more]').forEach(b => b.addEventListener('click', () => { ui.more = b.dataset.rkMore; ui.lopen = ''; render(); }));
    root.querySelectorAll('[data-hist-more]').forEach(b => b.addEventListener('click', () => { ui.hn = (ui.hn || 100) + 100; render(); }));
    root.querySelectorAll('[data-life-row]').forEach(r => r.addEventListener('click', (ev) => { if (ev.target.closest('[data-tl-open]')) return; const id = r.dataset.lifeRow; ui.lopen = ui.lopen === id ? '' : id; render(); }));
    root.querySelectorAll('[data-tl-open]').forEach(b => b.addEventListener('click', (ev) => { ev.stopPropagation(); ui.tlo = ui.tlo || {}; const k = b.dataset.tlOpen; ui.tlo[k] = !ui.tlo[k]; render(); }));
    root.querySelectorAll('[data-life-act]').forEach(b => b.addEventListener('click', () => { staleBoards(); lifePush(true); render(); Promise.all([loadBoard(curSpec(), true), loadBoard('bday', true)]).then(render); }));
    const ck = $('recOnlineOn'); if (ck) ck.addEventListener('change', () => { data.onlineOn = ck.checked; save(); });
    root.querySelectorAll('[data-rec-act]').forEach(b => b.addEventListener('click', () => act(b.dataset.recAct)));
    const f = $('recFile'); if (f) f.addEventListener('change', () => {
      const file = f.files && f.files[0]; if (!file) return;
      const r = new FileReader(); r.onload = () => msg(importText(String(r.result || '')).msg); r.onerror = () => msg('読み込みに失敗しました'); r.readAsText(file);
    });
  }
  function toast(t) {
    try { const d = document.createElement('div'); d.textContent = t; d.style.cssText = 'position:fixed;left:50%;bottom:72px;transform:translateX(-50%);background:rgba(20,8,5,.96);color:#fde68a;border:1px solid rgba(251,191,36,.6);border-radius:12px;padding:8px 14px;font-size:12px;font-weight:900;z-index:99999;max-width:86vw;text-align:center'; document.body.appendChild(d); setTimeout(() => d.remove(), 2400); } catch (e) {}
  }
  function msg(t) { const m = $('recMsg'); if (m) m.textContent = t; }
  function act(a) {
    if (a === 'title') { openTitlePicker(); return; }
    if (a === 'name') { const i = $('recName'); if (i) { setName(i.value); setTimeout(() => msg('名前を変更しました'), 30); } return; }
    if (a === 'reload') { boards = {}; champ.t = 0; hall.t = 0; hist.t = 0; render(); flush(); if (curMetric() === 'hist') loadHist(true).then(render); else loadBoard(curSpec(), true).then(render); return; }
    if (a === 'report') {
      const t = buildReport(); if (!t) { toast('今日のデータがまだありません'); return; }
      const ok = () => toast('今日のデータをコピーしました。貼り付けて分析を頼めます');
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(t).then(ok, () => toast('コピーできませんでした'));
      else { const ta = $('recPaste'); if (ta) { ta.value = t; ta.select(); try { document.execCommand('copy'); ok(); } catch (e) { toast('コピーできませんでした'); } } }
      return;
    }
    if (a === 'export') {
      try {
        const blob = new Blob([exportText()], { type: 'application/json' });
        const url = URL.createObjectURL(blob), el = document.createElement('a'), d = new Date();
        el.href = url; el.download = `rezero-oni2-records-${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}.json`;
        document.body.appendChild(el); el.click(); el.remove(); setTimeout(() => URL.revokeObjectURL(url), 4000);
        markExported(); setTimeout(() => msg('書き出しました'), 30);
      } catch (e) { msg('書き出しに失敗しました。「コピー」を使ってください'); }
    } else if (a === 'copy') {
      const t = exportText();
      const ok = () => { markExported(); setTimeout(() => msg('コピーしました。メモ等に貼って保管してください'), 30); };
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(t).then(ok, () => msg('コピーできませんでした'));
      else { const ta = $('recPaste'); if (ta) { ta.value = t; ta.select(); try { document.execCommand('copy'); ok(); } catch (e) { msg('下の欄の文字を手動でコピーしてください'); } } }
    } else if (a === 'import') { const f = $('recFile'); if (f) { f.value = ''; f.click(); } }
    else if (a === 'paste') { const ta = $('recPaste'); if (ta && ta.value.trim()) { const r = importText(ta.value); ta.value = ''; render(); setTimeout(() => msg(r.msg), 30); } else msg('貼り付ける内容がありません'); }
    else if (a === 'wipe') {
      const b = $('recWipe'); if (!b) return;
      if (b.dataset.armed === '1') {
        clearTimeout(dangerTimer); data = blank(); data.pid = newPid(); save(); setTimeout(() => msg('全記録を削除しました'), 30);
      } else { b.dataset.armed = '1'; b.textContent = '⚠️ もう一度押すと全削除'; dangerTimer = setTimeout(() => { b.dataset.armed = ''; b.textContent = '🗑️ 全記録を削除'; }, 4000); }
    }
  }
  function mount(root) { ui.root = root; render(); if (onlineEnabled()) { flush(); lifePush(true); claimWins(); loadBoard(curSpec()).then(render); loadBoard(specOf('profit', 'd', false)).then(render); } }

  return { setGuard: (fn) => { guard = fn; }, titleSnapshot, claimWins, checkNewTitles, notePremium, noteFirstHit, noteRushHit, openTitlePicker, askTitleOnce, rotBand, daySpins, flushNow: () => lifeFlushNow(), commitRush, noteBonus, fetchRanks, noteHamari, noteWedding, setName, askNameOnce, mount, render,
    lifeTick, lifeRebase, mountLife, lifeRender, mountTitles, titlesRender, hasNewTitle, syncServerTime,
    _data: () => data, _import: importText, _export: exportText };
})();
