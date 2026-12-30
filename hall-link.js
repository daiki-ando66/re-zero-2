// hall-link.js（v17.10：RUSHの連チャン数・6000回数も共通部品に渡す＝みんなの履歴用）：KingAndoサウザンド（ホール）とのつなぎ。共通部品 /common/kingando.js（ka1.1）
//   ★このファイルはホールのチャットだけが直します（約束ごと v5）。台のチャットは触らない
//   ・game.js のあとに読む。game.js の state・Records・TestMode などをそのまま使う
//   ・v17.04 では game.js の一番下にあったものを、そのまま移した
//   中身：持ち玉＝ホールの財布、みんなのデータ、生涯収支のまとめ、日付の精算
const Hall = (() => {
  const on = !!(window.KA && KA.unit);
  let hold = false, ready = false, lastSp = 0, lastHits = 0, sumAt = 0;
  const test = () => TestMode.active || infiniteRushMode;
  const isIdle = () => state.phase === 'NORMAL' && !state.rushOpen && !state.pendingRushHit;
  function summary() {
    if (!on || test()) return;
    try { const L = Records._data().life; if (L) KA.summary({ ver: APP_VERSION, all: L.all, days: L.days, months: L.months }); } catch (e) {}
  }
  function sync() {
    if (!on || !ready || hold) return;
    if (!test()) {
      KA.wallet.sync(state.balls, state.totalInvestYen);
      const ds = state.totalNormalSpins - lastSp, dh = state.firstHits - lastHits;
      if (ds > 0) KA.track('spin', ds);
      if (dh > 0) KA.track('hit', dh, { feed: false });      // v18.06：みんなの履歴へは下の noteBonus（単発）と commitRush（RUSH）から
      if (Date.now() - sumAt > 10000) { sumAt = Date.now(); summary(); saveGraph(); }
    }
    lastSp = state.totalNormalSpins; lastHits = state.firstHits;
    KA.busy(!test() && (state.phase === 'RUSH' || state.rushOpen || !!state.pendingRushHit));
  }
  function onDayEnd() {      // 日付が変わった：財布は共通部品が精算済み。台の画面も0から
    hold = true;
    try { resetPlayData(); } catch (e) {} finally { hold = false; }
    state.balls = 0; state.sitBalls = 0; KA.wallet.resetRef(0);
    lastSp = 0; lastHits = 0;
    try { normalSub.textContent = '日付が変わったので精算しました'; } catch (e) {}
    sync(); updateStatsUI();
  }
  // v18.03：座った時に今日の分を記録から読んで、収支・差玉グラフを続きから（座り直しても0に戻らない）。グラフの点は GKEY に残す。無ければ記録の点（約100回転ごと）から
  const GKEY = 'rezero-oni2:dayGraph';
  function loadDay() {
    const d = KA.jst().d, t = Records._data().life.days[d]; if (!t) return;
    const f = (v) => Math.round((v || 0) / 4), diff = f(t.profit); let g = null; try { g = JSON.parse(localStorage.getItem(GKEY) || 'null'); } catch (e) {}
    const a = g && g.day === d && Array.isArray(g.p) && g.p.length ? g.p : [0, ...(t.pts || []).map(f)]; if (a[a.length - 1] !== diff) a.push(diff);
    state.dayBase = { diff, inv: t.invest || 0, spins: t.spins || 0, mc: t.mc || 0, top: t.maxDisp || 0 }; state.sessionGraphPoints = a;
    try { LiveSlump.draw(); } catch (e) {}
  }
  function saveGraph() { if (!on || !ready || hold || test()) return; try { localStorage.setItem(GKEY, JSON.stringify({ day: KA.jst().d, p: state.sessionGraphPoints })); } catch (e) {} }
  function init() {
    if (!on) return;
    KA.init({ machine: 'rezero', isTest: test, isIdle, onDayEnd, onCap: () => stopAuto(),
      onSave: () => { try { lifeSync(); summary(); saveGraph(); } catch (e) {} },
      onLost: () => { hold = true; try { stopAuto(); } catch (e) {} } });
    state.balls = KA.wallet.balls; state.sitBalls = state.balls; state.totalInvestYen = 0;
    loadDay();
    KA.wallet.resetRef(0);
    lastSp = state.totalNormalSpins; lastHits = state.firstHits;
    ready = true;
    // RUSHの記録：台番号を付ける＋みんなのデータに出玉を入れる
    const cr = Records.commitRush;
    Records.commitRush = function (info) {
      if (info && typeof info === 'object') info.no = KA.unit;
      const r = cr.apply(Records, arguments);
      if (r && !test() && info) {      // d：10万円勝負の一撃王の内訳（6000・1500・300・Re:Start・ウェディング・3000で始まったか。kingando.js の rushDet と順番をそろえる）
        const n6 = info.n6000 || 0, n3 = info.n3 || 0, rest = (info.chains || 0) - n6 - n3, s3 = Math.round(((info.disp || 0) - n6 * 6000 - n3 * 300) / 1500) - rest === 1 ? 1 : 0;
        KA.track('rush', info.disp, { chains: info.chains, ud: n6, d: [n6, Math.max(0, rest - s3), n3, info.rr || 0, info.wed || 0, s3] });
      }   // v17.10：みんなの履歴にも（KA側で送る）
      return r;
    };
    // v18.06：RUSHにならなかった1500は、決まった時にすぐみんなの履歴へ（すぐ次が当たっても抜けない）
    const nb = Records.noteBonus;
    Records.noteBonus = function () { const r = nb.apply(Records, arguments); if (!test() && KA.feedSingle) KA.feedSingle(); return r; };
    // 名前：ホールと同じにする
    const sn = Records.setName;
    Records.setName = function (name) { const r = sn.apply(Records, arguments); try { KA.setName(Records._data().lastName || name); } catch (e) {} return r; };
    try { const d = Records._data(); if (KA.player.name) { if (d.lastName !== KA.player.name) Records.setName(KA.player.name); } else if (d.lastName) KA.setName(d.lastName);      /* ホールやほかの台で変えた名前を、リゼロの古い名前で戻さない */ } catch (e) {}
    summary(); updateStatsUI();
  }
  return { init, sync, summary, get on() { return on; } };
})();
Hall.init();
