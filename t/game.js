// =========================================================================
// game.js (v8.1) : 筐体デザイン・ロゴ役物落下・固定枠ステータス完全統合版＋テストモード／台データ／ウェディング判定窓
// =========================================================================

// ★鬼図柄のガセ（1回転あたり）：[種類, 1個で止まる, 2個で止まる]
const CM_GASE = [['bronze', 0.00020, 0.00024], ['silver', 0.00010, 0.00011], ['gold', 0.00004, 0.000035], ['6000', 0.00003, 0.00004]];     // ★v19 ガセを約1/3に（1個だけで終わるガセは約1/5）
const CM_POS = [0, 2, 1];     // 鬼図柄の止まる順：左→右→中
const SPEC = {
  NORMAL_PROB: 1 / 349.9,
  H_3000_RUSH: 0.10,
  H_1500_RUSH: 0.45,
  H_1500_NORM: 0.45,
  RUSH_ENTRY: 0.55,

  ST_TOTAL: 144,
  ST_RESERVE: 4,
  WEDDING_WINDOW: 10,   // ウェディング判定窓：6000獲得直後だけ10保留連分を判定（残保留4個＋先の6回転）
  WEDDING_WINDOW_SIM: 10,
  KAWORU_LAST: 10,      // 最後のシ者：ST残り10回転以内の6000で発動
  AKIRAME_LAST: 3,      // 諦め注意：ST残り3回転以内（ラスト3回転）の6000で発動（最後のシ者が優先）
  KAWORU_DISP: 25000,   // 最後のシ者：RUSH累計払出がこの値以上で発動（RUSHあたり約1/530）
  ST_DENSA: 140,
  ST_PROB: 1 / 99.9,
  HORYUREN_NOTICE_RATE: 0.48,

  R_6000: 0.25,
  R_1500: 0.55,
  R_300: 0.06,
  R_RESTART: 0.14,

  DISP_6000: 6000, NET_6000: 5600,
  DISP_3000: 3000, NET_3000: 2800,
  DISP_1500: 1500, NET_1500: 1400,
  DISP_300: 300,   NET_300: 280
};

function drawRushBonusType() {
  const r = Math.random();
  if (r < SPEC.R_6000) return 'BONUS_6000';
  if (r < SPEC.R_6000 + SPEC.R_1500) return 'BONUS_1500';
  if (r < SPEC.R_6000 + SPEC.R_1500 + SPEC.R_300) return 'BONUS_300';
  return 'RESTART';
}

function drawReserve4Slots() {
  const slots = [];
  const clean = TestMode.active && DevForce.cleanReserve;      // テスト専用：残保留を必ずハズレにする
  for (let i = 1; i <= SPEC.ST_RESERVE; i++) {
    if (!clean && Math.random() < SPEC.ST_PROB) {
      slots.push({ hit: true, hitIndex: i, bonusType: drawRushBonusType(), isReserve: true, remSakibare: false, remPat: 'NORMAL' });
      break;
    } else {
      slots.push({ hit: false, hitIndex: i, bonusType: null, isReserve: true, remSakibare: false, remPat: 'NORMAL' });
    }
  }
  return slots;
}

function drawReserve4() {
  for (let i = 1; i <= SPEC.ST_RESERVE; i++) {
    if (Math.random() < SPEC.ST_PROB) return { hit: true, hitIndex: i, bonusType: drawRushBonusType() };
  }
  return { hit: false, hitIndex: 0, bonusType: null };
}

// ★ウェディング判定窓：残保留4個の「先」（5〜WEDDING_WINDOW回転目）を前倒しで抽選する。
//   各回転の当選確率(1/99.9)・ボーナス振分は通常のST消化と完全に同じ。抽選のタイミングを前倒ししているだけで、
//   最初の当選までで打ち切る（当選後はSTが仕切り直されるため）。結果は呼び出し側が通常のST消化キューへそのまま載せる。
function drawWeddingWindowExt() {
  const out = [];
  const clean = TestMode.active && DevForce.cleanReserve;      // テスト専用：ハズレ固定
  for (let i = SPEC.ST_RESERVE + 1; i <= SPEC.WEDDING_WINDOW; i++) {
    const isHit = !clean && Math.random() < SPEC.ST_PROB;
    out.push({ hit: isHit, hitIndex: i, bonusType: isHit ? drawRushBonusType() : null, isReserve: false, remSakibare: false, remPat: 'NORMAL' });
    if (isHit) break;
  }
  return out;
}

// ★新しいST頭の先読み（残保留4個＋6000直後だけ判定窓まで）をまとめて抽選する。通常の流れも「最後のシ者」もこれを共通で使う
function drawNewStHead(prevType) {
  const slots = drawReserve4Slots();
  let hitSlot = slots.find(s => s.hit) || null, extSlots = [];
  if (prevType === 'BONUS_6000' && !hitSlot) {
    extSlots = drawWeddingWindowExt();
    const extHit = extSlots.find(s => s.hit);
    if (extHit && extHit.bonusType === 'BONUS_6000') { hitSlot = extHit; extSlots = []; }
  }
  return { slots, hitSlot, extSlots };
}

// =========================================================================
// ゲーム状態＆DOM参照
// =========================================================================
let rotRate = 16.5;
let exchangeRate = 4.0;
let infiniteRushMode = false;
(() => { try { if (!localStorage.getItem('dayan:autoBtnV')) { localStorage.setItem('dayan:autoBtnV', '1'); localStorage.setItem('dayan:autoBtn', '0'); } } catch (e) {} })();      // 自動ボタンは初めはオフ。前にONにした端末も、一度だけオフに戻す（リゼロ・リコリコ共通）
function autoBtnOn() { try { return localStorage.getItem('dayan:autoBtn') === '1'; } catch (e) { return false; } }     // ★v17.07 自動ボタン
let rankTok = 0;
Records.setGuard(() => (typeof TestMode !== 'undefined' && TestMode.active) || infiniteRushMode);   // テスト／無限STは記録しない

const state = {
  phase: 'NORMAL',
  activeScene: 'normal',
  custSakibare: true,
  custOchiburu: true,
  custPremier: false,
  rushMode: 'onigakari',

  rushCustTrust: true,       // 信頼度表示は常時ON（違和感演出としてたまに出る）
  rushCustIwakan: true,
  rushCustNoNotice: false,

  currentSpin: 0,
  excellentFired: false,
  totalNormalSpins: 0,
  firstHits: 0,
  rushHits: 0,
  sakibareTotal: 0,
  sakibareWins: 0,
  totalInvestYen: 0,
  balls: 0,
  dayBase: { diff: 0, inv: 0, spins: 0, mc: 0, top: 0 },   // v18.03 座った時点までの今日の分（画面の収支・グラフ・総投資・総回転は、これ＋座ってからの増減）
  sitBalls: 0,       // ★v17.04 台に座ったときの持ち玉（収支・差玉は「座ってから」の増減で見る）
  unspentFrac: 0,
  spentBalls: 0,
  rushOpen: false,   // RUSH中（記録が確定するまで）。収支への反映はRUSH記録と同時にする

  pendingReach: null,
  pendingRushHit: null,
  pendingResultRevival: false,
  kaworuHidden: null, pendingKaworu: null, preHead: null, preSkip: 0, cmStreak: null, longSb: null, skipping: false, skipResume: false, rushAya: false, rushKwDone: false,
  hasVStock: false,
  hasVStockRed: false,
  vStockBlue6000: false, vPromoNow: false,
  reserveQueue: [],
  stLookaheadQueue: [],
  remSakibareActive: false,
  stRemaining: 0,
  rushChains: 0,
  rushDisp: 0,
  rushNet: 0,
  rush6000Count: 0,
  rushWeddingCount: 0,
  rushHoryurenCount: 0,
  rushRestartCount: 0,
  rush1500Count: 0,
  rush300Count: 0,
  rushIwakanNotes: [],
  rushStartSpin: 0,

  sessionGraphPoints: [0],
  sessionMaxChains: 0,
  sessionMaxOneShot: 0,
  _spinsSinceGraphSample: 0,

  autoMode: null,
  autoTimer: null,
  history: []
};

const resultModal = document.getElementById('resultModal');
const settingsModal = document.getElementById('settingsModal');
const dataModal = document.getElementById('dataModal');
const normalTitle = document.getElementById('normalTitle');
const normalSub = document.getElementById('normalSub');
const reachYokokuBadge = document.getElementById('reachYokokuBadge');
const reachStepBadge = document.getElementById('reachStepBadge');
const reachSpCategory = document.getElementById('reachSpCategory');
const reachTitle = document.getElementById('reachTitle');
const reachSub = document.getElementById('reachSub');
const pushHintText = document.getElementById('pushHintText');
const rushModeBar = document.getElementById('rushModeBar');
const rushStatusBar = document.getElementById('rushStatusBar');
const normalControls = document.getElementById('normalControls');
const rushControls = document.getElementById('rushControls');
const busyNotice = document.getElementById('busyNotice');

['pointerdown', 'keydown'].forEach(ev => {
  window.addEventListener(ev, () => BgmEngine.unlock(), { once: true });
});

// バックグラウンド移行時の発熱防止：裏画面へ行ったらオート＆BGMを自動停止
document.addEventListener('visibilitychange', () => {
  document.documentElement.classList.toggle('is-hidden', document.hidden);
  if (document.hidden) {
    stopAuto();
    stopHandleHold(false);
    BgmEngine.cut();
  } else {
    if (state.phase === 'NORMAL') BgmEngine.resume('normal');
    else if (state.phase === 'RUSH') BgmEngine.resume(state.rushMode);
  }
});

// =========================================================================
// 今日の差玉スランプグラフ（座り直しても続きから・日付が変わると0から・自動間引き）
// =========================================================================
const LiveSlump = (() => {
  let canvas = null, diffEl = null, peakEl = null, bestEl = null;
  let drawQueued = false, lastDrawMs = 0;

  function mount() {
    if (document.getElementById('liveSlumpCard')) return;
    const hostParent = document.getElementById('playModeContainer');   // 差玉グラフはプレイ画面の一番下に常設
    if (!hostParent) return;

    const card = document.createElement('div');
    card.id = 'liveSlumpCard';
    card.className = 'rounded-2xl bg-[#160806]/90 border border-amber-500/35 p-2.5 shadow-lg';
    card.innerHTML = `
      <div class="flex items-center justify-between gap-2 mb-1.5">
        <div class="flex items-center gap-1.5">
          <span class="text-[11px] font-black text-amber-300 tracking-wider">📈 リアルタイム差玉グラフ</span>
          <span id="liveSlumpDiff" class="text-[11px] font-black text-white num-fixed">0発</span>
        </div>
        <span id="liveSlumpBest" class="text-[10px] font-bold text-amber-200/80 num-fixed">最大 0連 / 0個</span>
      </div>
      <div class="relative w-full h-[112px] sm:h-[126px] rounded-xl bg-black/55 border border-amber-900/50 overflow-hidden">
        <canvas id="liveSlumpCanvas" class="w-full h-full block"></canvas>
      </div>
      <div class="flex items-center justify-between mt-1 text-[10px] text-slate-400">
        <span>今日のリゼロ（日付が変わると0から）</span>
        <span id="liveSlumpPeak" class="num-fixed">最高: 0 / 最低: 0</span>
      </div>
    `;
    hostParent.appendChild(card);

    canvas = document.getElementById('liveSlumpCanvas');
    diffEl = document.getElementById('liveSlumpDiff');
    peakEl = document.getElementById('liveSlumpPeak');
    bestEl = document.getElementById('liveSlumpBest');
  }

  function currentDiffBalls() {
    return state.dayBase.diff + Math.round(state.balls - state.sitBalls - (state.totalInvestYen / 500) * 125);
  }

  function record(force = false) {
    if (!force) {
      state._spinsSinceGraphSample++;
      if (state._spinsSinceGraphSample < 12) return;
      state._spinsSinceGraphSample = 0;
    } else {
      state._spinsSinceGraphSample = 0;
    }
    const v = currentDiffBalls();
    const pts = state.sessionGraphPoints;
    if (pts.length === 0 || pts[pts.length - 1] !== v || force) {
      pts.push(v);
      if (pts.length > 400) {
        const thinned = [pts[0]];
        for (let i = 1; i < pts.length - 1; i += 2) thinned.push(pts[i]);
        thinned.push(pts[pts.length - 1]);
        state.sessionGraphPoints = thinned;
      }
    }
    scheduleDraw();
  }

  function scheduleDraw() {
    const now = performance.now();
    if (now - lastDrawMs < 180) {
      if (!drawQueued) { drawQueued = true; setTimeout(() => { drawQueued = false; draw(); }, 190); }
      return;
    }
    draw();
  }

  function draw() {
    lastDrawMs = performance.now();
    if (!canvas) mount();
    if (!canvas || document.hidden) return;
    const pts = state.sessionGraphPoints;
    const cur = currentDiffBalls();

    if (diffEl) {
      diffEl.textContent = `${cur >= 0 ? '+' : ''}${cur.toLocaleString()}発`;
      diffEl.className = `text-[11px] font-black num-fixed ${cur > 0 ? 'text-emerald-400' : cur < 0 ? 'text-rose-400' : 'text-white'}`;
    }
    if (bestEl) bestEl.textContent = `最大 ${Math.max(state.dayBase.mc, state.sessionMaxChains)}連 / ${Math.max(state.dayBase.top, state.sessionMaxOneShot).toLocaleString()}個`;

    const peak = Math.max(0, ...pts, cur), bottom = Math.min(0, ...pts, cur);
    if (peakEl) peakEl.textContent = `最高: ${peak >= 0 ? '+' : ''}${peak.toLocaleString()} / 最低: ${bottom >= 0 ? '+' : ''}${bottom.toLocaleString()}`;

    const rect = canvas.parentElement.getBoundingClientRect();
    if (rect.width < 20 || rect.height < 20) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(rect.width * dpr); canvas.height = Math.round(rect.height * dpr);
    const ctx = canvas.getContext('2d'); ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const w = rect.width, h = rect.height, padL = 42, padR = 8, padT = 10, padB = 10;
    const cw = w - padL - padR, ch = h - padT - padB;
    ctx.clearRect(0, 0, w, h);

    const drawPts = pts.length === 1 ? [0, cur] : pts;
    const span = Math.max(5000, peak - bottom);
    const yMin = bottom - span * 0.12, yMax = peak + span * 0.12;
    const toX = (i) => padL + (i / Math.max(1, drawPts.length - 1)) * cw;
    const toY = (v) => padT + ((yMax - v) / Math.max(1, yMax - yMin)) * ch;
    const zeroY = toY(0);

    ctx.strokeStyle = 'rgba(250, 204, 21, 0.12)'; ctx.lineWidth = 1; ctx.font = '9px Inter, sans-serif'; ctx.fillStyle = '#94a3b8'; ctx.textAlign = 'right';
    [yMax, 0, yMin].forEach(val => {
      const y = toY(val);
      ctx.beginPath(); ctx.moveTo(padL, y); ctx.lineTo(w - padR, y); ctx.stroke();
      const k = Math.round(val / 100) / 10;
      ctx.fillText(val === 0 ? '0' : `${k > 0 ? '+' : ''}${k}k`, padL - 4, y + 3);
    });

    ctx.strokeStyle = 'rgba(250, 204, 21, 0.55)'; ctx.setLineDash([4, 3]);
    ctx.beginPath(); ctx.moveTo(padL, zeroY); ctx.lineTo(w - padR, zeroY); ctx.stroke(); ctx.setLineDash([]);

    ctx.lineWidth = 2;
    for (let i = 1; i < drawPts.length; i++) {
      const v0 = drawPts[i - 1], v1 = drawPts[i];
      ctx.beginPath(); ctx.moveTo(toX(i - 1), toY(v0)); ctx.lineTo(toX(i), toY(v1));
      ctx.strokeStyle = (v1 >= 0 && v0 >= 0) ? '#facc15' : (v1 < 0 && v0 < 0) ? '#f43f5e' : '#fb923c';
      ctx.stroke();
    }
    const lx = toX(drawPts.length - 1), ly = toY(drawPts[drawPts.length - 1]);
    ctx.fillStyle = cur >= 0 ? '#fef08a' : '#fda4af';
    ctx.beginPath(); ctx.arc(lx, ly, 3, 0, Math.PI * 2); ctx.fill();
  }

  return { mount, record, draw };
})();

// =========================================================================
// 投資・ステータス（固定枠・10万回転/100万収支対応）・ログ管理
// =========================================================================
// ★回転率エンジン：端末ごと×日替わりの「その日の基準回転率」を中心に、1,000円（=250玉）使うごとに前後する。
//   ・通常プレイでは固定／手動変更不可（換金率は等価4.0固定）。手動で変えられるのはテストモードだけ。
//   ・回転率は玉の減る速さだけに関わり、当選確率には一切関与しない。基準は画面に出さない。
//   ・ふつうの日は実測ボーダー(約16.0回)のわずか下、ゾロ目の日／7のつく日は全員共通で少し回る。
const RateEngine = (() => {
  const CENTER = 16.2, MIN = 12.0, MAX = 24.0;
  const hash = (s) => { let h = 2166136261 >>> 0; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619) >>> 0; return h; };
  const rng = (seed) => { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
  const gauss = (r) => { let u = 0; while (!u) u = r(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * r()); };
  const clamp = (v) => Math.min(MAX, Math.max(MIN, v));
  let dayKey = '', base = CENTER, cur = CENTER, acc = 0, special = 0;
  function jst() { const d = new Date(Date.now() + 9 * 3600e3); return { y: d.getUTCFullYear(), m: d.getUTCMonth() + 1, d: d.getUTCDate() }; }
  function bonusOf(t) {
    const zoro = t.m === t.d || t.d === 11 || t.d === 22, seven = t.d % 10 === 7;
    return zoro && seven ? 2.5 : (zoro || seven) ? 1.5 : 0;
  }
  function newDay() {
    const t = jst(), key = `${t.y}${t.m}${t.d}`;
    if (key === dayKey) return;
    dayKey = key; special = bonusOf(t);
    let hb = null; try { if (window.KA && KA.unit) hb = KA.rateBase(); } catch (e) {}
    if (hb != null && Number.isFinite(hb)) base = clamp(hb);      // ★v17.04 ホール：台番号×日付で決まる元の値（前日の調子を引き継ぐ）
    else {
      let pid = ''; try { pid = Records._data().pid || ''; } catch (e) {}
      const r = rng(hash(`${pid}:${key}`)), wide = r() < 0.06;
      base = clamp(CENTER + gauss(r) * (wide ? 3.6 : 1.5) + special);
    }
    cur = base; acc = 0; const w = hallWobble(); if (w != null) cur = w;     // ★v18.08 最初の1,000円から揺らす（元の値がそのまま見えないように）
  }
  function hallWobble() { try { return window.KA && KA.unit && KA.rateWobble ? KA.rateWobble(base) : null; } catch (e) { return null; } }     // ★v18.08 2027/1/1から、揺れは共通部品で決める
  function onSpent(balls) {
    newDay(); acc += balls;
    while (acc >= 250) { acc -= 250; const w = hallWobble(); cur = w != null ? w : clamp(base + (cur - base) * 0.55 + gauss(Math.random) * 1.1); }
    return cur;
  }
  return { onSpent, newDay, get current() { newDay(); return cur; } };
})();

function consumeNormalBall() {
  if (!TestMode.active) rotRate = RateEngine.current;   // 通常プレイ：日替わり＋変動（手動不可）
  const ballsPerSpin = 250 / rotRate;
  if (window.KA && KA.daySpend) KA.daySpend(ballsPerSpin, state.balls, state.totalInvestYen);      // 10万円勝負（玉を減らす前に）
  if (!TestMode.active) rotRate = RateEngine.onSpent(ballsPerSpin);
  state.unspentFrac += ballsPerSpin;
  const whole = Math.floor(state.unspentFrac);
  state.unspentFrac -= whole; state.spentBalls += whole;
  if (state.balls >= whole) state.balls -= whole;
  else {
    const deficit = whole - state.balls;
    state.balls = 0;
    const units = Math.ceil(deficit / 125);
    state.totalInvestYen += units * 500;
    state.balls += units * 125 - deficit;
  }
  LiveSlump.record(false);
}

function updateSessionBest() {
  if (state.rushChains > state.sessionMaxChains) state.sessionMaxChains = state.rushChains;
  if (state.rushDisp > state.sessionMaxOneShot) state.sessionMaxOneShot = state.rushDisp;
}

// ★v17.07 RUSHオートは、当たり・先読みのあとRUSHに戻ったら自動で再開（自分で止めた時・リザルトでは再開しない）
function setControlMode(mode) {
  if (mode !== 'BUSY' && window.Fx2) Fx2.lamp(false);     // ★v19.06 ミニランプは、その回転が終わるまで点けておく
  if (mode === 'NORMAL') state.autoResume = false;
  if (mode === 'RUSH' && state.autoResume) setTimeout(() => { if (state.autoResume && state.phase === 'RUSH' && !state.autoMode && !state.skipping) startRushAutoLoop(); }, state.rgGap || 160);     // ★v19 再開までの空き時間を 0.7秒→0.16秒（Re:ady → GO! を出す時だけ 0.7秒）
  const busy = mode !== 'NORMAL' && mode !== 'RUSH';     // ★v19 演出中も、直前のボタンを薄く残す（枠を空にしない）
  if (!busy) { normalControls.classList.toggle('hidden', mode !== 'NORMAL'); rushControls.classList.toggle('hidden', mode !== 'RUSH'); }
  normalControls.classList.toggle('dim', busy); rushControls.classList.toggle('dim', busy);
  busyNotice.classList.toggle('hidden', !busy);
}

function stopAuto() {
  state.autoMode = null;
  if (state.autoTimer) { clearInterval(state.autoTimer); state.autoTimer = null; }
  document.getElementById('btnAutoSakibare').textContent = '先バレ';
  document.getElementById('btnAutoHit').textContent = '当たりオート';
  document.getElementById('btnRushAuto').textContent = 'RUSHオート';
}

// ---- v7.1 UiBatch：DOM更新をrAFで1回にまとめ、値が変わった時だけ書く ----
const UiBatch = (() => {
  const els = new Map();
  const get = id => { if (!els.has(id)) els.set(id, document.getElementById(id)); return els.get(id); };
  return {
    text(id, v) { const el = get(id); if (!el) return; if (window.__uiHold && window.__uiHold[id] !== undefined) v = window.__uiHold[id]; v = String(v); if (el._v !== v) { el._v = v; el.textContent = v; } },
    tone(id, cls, all) { const el = get(id); if (!el || el._t === cls) return; el._t = cls; el.classList.remove(...all); el.classList.add(cls); }
  };
})();
const BAL_TONES = ['text-emerald-400', 'text-rose-400', 'text-white'];
let statsQueued = false;
function updateStatsUI() {
  if (statsQueued) return;
  statsQueued = true;
  requestAnimationFrame(flushStatsUI);
}
function lifeSync() {
  // RUSH中の払出は、RUSH記録が確定するまで収支に入れない（「RUSH0回なのにプラス」を防ぎ、収支とRUSH記録を同じタイミングで反映する）
  const held = state.rushOpen ? state.rushNet : 0;
  try { Records.lifeTick({ spins: state.totalNormalSpins, hits: state.firstHits, invest: state.totalInvestYen, used: state.spentBalls, bal: Math.round((state.balls - held - state.sitBalls) * 4) - state.totalInvestYen }, state.phase === 'NORMAL'); } catch (e) {}
  try { Hall.sync(); } catch (e) {}
}
setInterval(() => { try { lifeSync(); } catch (e) {} }, 1000);
window.addEventListener('pagehide', (ev) => {   // RUSH途中で閉じた／再読み込みした場合も、そこまでの結果をRUSH記録として残す
  try {
    if (ev.persisted || !state.rushOpen || TestMode.active || infiniteRushMode || !(state.rushDisp > 0)) return;
    Records.commitRush({ disp: state.rushDisp, net: state.rushNet, chains: state.rushChains, n6000: state.rush6000Count, wed: state.rushWeddingCount, spin: state.rushStartSpin, pm: state.rushPrem || [], rr: state.rushRestartCount, n3: state.rush300Count });
    state.rushOpen = false; lifeSync(); if (Records.flushNow) Records.flushNow();
  } catch (e) {}
});   // 画面が裏に回っても日付をまたぐ記録がずれないよう、描画に頼らず定期的に確定
function flushStatsUI() {
  statsQueued = false;
  lifeSync();
  try { RushHud.update(); } catch (e) {}
  UiBatch.text('hudRushRemain', state.stRemaining);
  UiBatch.text('dashCurSpin', state.currentSpin.toLocaleString());
  UiBatch.text('dashTotalSpin', `総 ${(state.dayBase.spins + state.totalNormalSpins).toLocaleString()}`);
  UiBatch.text('dashInvest', `${(state.dayBase.inv + state.totalInvestYen).toLocaleString()}円`);
  UiBatch.text('dashBalls', `${Math.floor(state.balls).toLocaleString()}発`);

  const bal = state.dayBase.diff * exchangeRate + Math.round((state.balls - state.sitBalls) * exchangeRate) - state.totalInvestYen;
  const balTxt = `${bal >= 0 ? '+' : ''}${bal.toLocaleString()}円`;
  const tone = bal > 0 ? 'text-emerald-400' : bal < 0 ? 'text-rose-400' : 'text-white';
  UiBatch.text('dashBalance', balTxt); UiBatch.tone('dashBalance', tone, BAL_TONES);
  UiBatch.text('rushBalanceDisplay', balTxt); UiBatch.tone('rushBalanceDisplay', tone, BAL_TONES);

  UiBatch.text('rushChainDisplay', `${state.rushChains}連`);
  UiBatch.text('rushDispDisplay', `${state.rushDisp.toLocaleString()}個`);
  UiBatch.text('rushNetDisplay', `${state.rushNet.toLocaleString()}発`);
  UiBatch.text('rush6000Display', `${state.rush6000Count}回`);
}

let logRenderQueued = false;
function renderHistoryTable() {
  logRenderQueued = false;
  const body = document.getElementById('historyTableBody');
  if (!body) return;
  if (state.history.length === 0) {
    body.innerHTML = '<tr><td colspan="4" class="py-4 text-center text-amber-200/50">まだ履歴はありません。</td></tr>';
    return;
  }
  body.innerHTML = state.history.map(h => `
    <tr class="hover:bg-amber-950/30">
      <td class="py-1.5 px-1.5 font-bold text-slate-300 whitespace-nowrap num-fixed">${h.spinTxt}</td>
      <td class="py-1.5 px-1.5 whitespace-nowrap"><span class="px-1.5 py-0.5 rounded text-[10px] font-black ${h.tagCls}">${h.tag}</span></td>
      <td class="py-1.5 px-1.5 text-amber-100/90">${h.detail}</td>
      <td class="py-1.5 px-1.5 text-right font-black whitespace-nowrap num-fixed ${h.resCls}">${h.resTxt}</td>
    </tr>
  `).join('');
}
const histOpen = () => { const d = document.getElementById('histDetails'); return !!(d && d.open); };   // 実戦履歴ログは「データ」タブの中で開いている時だけ描画
function addLog(spinTxt, tag, tagCls, detail, resTxt, resCls) {
  if (TestMode.active) return;                          // テストモード中は履歴にも残さない
  state.history.unshift({ spinTxt, tag, tagCls, detail, resTxt, resCls });
  if (state.history.length > 50) state.history.pop();
  if (DataPanel.isOpen('stats') && histOpen() && !logRenderQueued) {   // 台データ「履歴」を開いている時だけ描画（軽量化）
    logRenderQueued = true;
    requestAnimationFrame(renderHistoryTable);
  }
}

// =========================================================================
// 通常時抽選＆SPリーチ（ロゴ役物落下＋初当たり背面 niziiro.jpg）
// =========================================================================
function drawNormalSpin() {
  consumeNormalBall();
  state.currentSpin++;
  state.totalNormalSpins++;

  const p = SPEC.NORMAL_PROB;
  const forced = (TestMode.active && DevForce.normalHit) ? DevForce.normalHit : null;   // テスト専用：初当たりを強制
  const isHit = forced ? true : Math.random() < p;

  let hesoType = null;
  if (isHit) {
    const r = Math.random();
    if (r < SPEC.H_3000_RUSH) hesoType = '3000_RUSH';
    else if (r < SPEC.RUSH_ENTRY) hesoType = '1500_RUSH';
    else hesoType = '1500_NORM';
    if (forced) { hesoType = forced === '3000' ? '3000_RUSH' : forced === '1500R' ? '1500_RUSH' : '1500_NORM'; DevForce.normalHit = null; }
  }

  let bareType = null;
  const occ = 0.92;
  if (state.custSakibare) {
    if (isHit) {
      if (hesoType !== '3000_RUSH' || Math.random() < occ) {     // ★v17.02 1500には必ず先バレ（先バレ無しの当たり＝白バレ＝3000確定）
        const rainbowChance = 0.20;      // 虹バレの出現率（絞り済み：0.28→0.20）。演出の振り分けだけで内部確率には関与しない
        bareType = (hesoType === '3000_RUSH' && Math.random() < rainbowChance) ? 'rainbow' : 'red';
      }
    } else {
      const q = (p * (1 - SPEC.H_3000_RUSH * (1 - occ)) * 0.60) / ((1 - p) * 0.40);     // ★v17.02 先バレの信頼度は今までと同じに保つ
      if (Math.random() < q) bareType = 'red';
    }
  }
  if (TestMode.active && DevForce.fx && DevForce.fx.rainbow && hesoType === '3000_RUSH') bareType = 'rainbow';   // テスト専用
  return { isHit, hesoType, bareType };
}

function buildNormalScenario(res) {
  const { isHit, hesoType, bareType } = res;
  const is3000 = hesoType === '3000_RUSH';
  const fx = (typeof TestMode !== 'undefined' && TestMode.active && DevForce.fx) || null; if (fx) DevForce.fx = null;   // テスト専用の演出強制（1回だけ）
  const ochiburu = is3000 && Math.random() < (state.custOchiburu ? 0.88 : 0.18);   // 通常の出現率を絞り済み（0.24→0.18）
  // 『鬼がかってますねSP』＝高信頼（当選の約98%）。当選時の約2%、ハズレ時はごく稀（プレミアUPは +0.6% 程度の上乗せ）
  //   ※復活演出としての特別感を保つため、通常時は控えめ（当選の約10%）。初当たり前のテンポを守るため通常時はごく稀（復活演出が主役）。演出の振り分けだけで、当落や出玉の内部確率には一切関与しない
  // 『鬼がかってますねSP』＝RUSH確定。RUSH突入する当選(1500_RUSH)だけに出す（ハズレ・通常1500では出さない）。当選全体に対する出現率は約2%のまま
  const isPremier = (fx && fx.premier) ? true : !is3000 && hesoType === '1500_RUSH' && Math.random() < (0.0045 / (SPEC.RUSH_ENTRY - SPEC.H_3000_RUSH));   // SP＝RUSH確定。6000獲得回数の約1%（初当たりの約0.45%）
  // コードだけの短いプレミア予告＝RUSH確定。RUSH突入する当選(1500_RUSH)だけに出す（ハズレ・通常1500では出さない）。当選全体に対する出現率は約1.0%（3種合計）
  // ★v19 テンパイの数字が見えるようになったので、数字だけで当たり外れ・RUSHが分からないようにする（奇数はチャンス。7は3000だけ）
  const oddP = !isHit ? 0.3 : hesoType === '1500_RUSH' ? 0.65 : 0.4;
  const tenpaiNum = is3000 ? 7
    : window.Fx2 && Fx2.on() ? (Math.random() < oddP ? [1, 3, 5][Math.floor(Math.random() * 3)] : [2, 4, 6, 8][Math.floor(Math.random() * 4)])
    : hesoType === '1500_RUSH' ? [1, 3, 5][Math.floor(Math.random() * 3)]
    : [2, 4, 6, 8][Math.floor(Math.random() * 4)];

  let titleColor = 'white', cutinColor = 'green';
  if (is3000 || isPremier) { titleColor = 'gold'; cutinColor = 'gold'; }
  else if (isHit) {
    titleColor = Math.random() < 0.42 ? 'gold' : Math.random() < 0.85 ? 'red' : 'white';
    cutinColor = Math.random() < 0.48 ? 'gold' : Math.random() < 0.88 ? 'red' : 'green';
  } else {
    titleColor = Math.random() < 0.08 ? 'gold' : Math.random() < 0.45 ? 'red' : 'white';
    cutinColor = Math.random() < 0.07 ? 'gold' : Math.random() < 0.40 ? 'red' : 'green';
  }

  let isWhale = false, badge = '', category = '', title = '', sub = '', actor = null;
  if (is3000) {
    isWhale = true; badge = '白鯨襲来'; category = '白鯨討伐SP'; title = '白鯨攻略戦'; sub = '霧の魔獣を討伐せよ!!'; actor = null;
  } else if (isPremier) {
    badge = '鬼がかってますね予告'; category = '鬼がかったやり方SP'; title = 'vs ウルガルム'; sub = 'レム覚醒!! 運命の一撃!!'; actor = 'rem';
  } else if (isHit) {
    const r = Math.random();
    if (r < 0.38) { badge = '鬼がかり予告'; category = '鬼がかったやり方SP'; title = 'vs ウルガルム'; sub = '最終ジャッジへ!!'; actor = 'rem'; }
    else if (r < 0.72) { badge = '鬼がかり予告'; category = '鬼がかったやり方SP'; title = 'vs ペテルギウス'; sub = '見えざる手を断ち切れ!!'; actor = 'pete'; }
    else { badge = '鬼がかり予告'; category = '鬼がかったやり方SP'; title = 'vs エルザ'; sub = '激熱バトル発展!!'; actor = 'rem'; }
  } else {
    const r = Math.random();
    if (r < 0.36) { badge = '鬼がかり予告'; category = '鬼がかったやり方SP'; title = 'vs ペテルギウス'; sub = '大チャンス到来!!'; actor = 'pete'; }
    else if (r < 0.72) { badge = '鬼がかり予告'; category = '鬼がかったやり方SP'; title = 'vs エルザ'; sub = '運命のジャッジ!!'; actor = 'rem'; }
    else { badge = '抗えチャンス'; category = '抗えSPリーチ'; title = '死の運命に抗え'; sub = 'ボタン一撃で突破せよ!!'; actor = null; }
  }
  const doGiji = isHit ? Math.random() < 0.65 : Math.random() < 0.35;
  return { isHit, hesoType, bareType, is3000, isWhale, isPremier, ochiburu, tenpaiNum, titleColor, cutinColor, badge, category, title, sub, actor, doGiji, secretRevealed: false };
}

// 演出用：役物落下で例外が出ても通常リーチを止めない（キャンセルは再送出）
async function dropSafe(opts) {
  try { await triggerYakumonoDrop(opts); }
  catch (e) { if (e === 'CANCELLED') throw e; console.error('yakumono drop failed', e); }
}

async function startNormalReach(res) {
  StudioAudio.newHit();
  stopAuto(); stopHandleHold(true); LiveSlump.record(true);
  const tok = ++seqToken;
  state.phase = 'REACH'; setControlMode('BUSY'); clearVisualEffects(); setActiveScene('reach');
  reachStepBadge.classList.add('hidden'); reachSpCategory.textContent = ''; setReachActor(null); BgmEngine.cut();

  // ★v17.01 3000の見せ方：レム通過予告→鬼がかりリーチ（3000の1/50）／白バレ（3000の10%：先バレ無しのふつうのリーチ→1500に見せて7に昇格）／ほかは白鯨。演出の振り分けだけで当否・出玉には関与しない
  const fPass = TestMode.active && DevForce.nfPass; DevForce.nfPass = false;
  const fShiro = TestMode.active && DevForce.shiro; DevForce.shiro = false;
  const fTotsu = TestMode.active && DevForce.totsu; DevForce.totsu = false;
  let nfPass = false, shiro = false;
  if (res.isHit && res.hesoType === '3000_RUSH') {
    const r = Math.random();
    if (window.NewFx && NewFx.isOn() && (fPass || (!fShiro && r < 0.02))) nfPass = true;
    else if (fShiro || (state.custSakibare ? !res.bareType : r < 0.12)) shiro = true;     // ★v17.02 先バレ無しで来た当たり＝白バレ＝3000確定（1500には必ず先バレが付く）
  }
  const sc = buildNormalScenario(shiro ? Object.assign({}, res, { hesoType: '1500_RUSH', bareType: null }) : nfPass ? Object.assign({}, res, { bareType: null }) : res);
  if (shiro) { sc.hesoType = '3000_RUSH'; sc.shiro = true; sc.isPremier = false; sc.totsu = !!(window.Fx2 && Fx2.on()) && (fTotsu || (!fShiro && Math.random() < 0.5)); if (sc.totsu) { sc.tenpaiNum = 3; sc.ochiburu = false; } }     // ★v19.10 白バレの半分は凸当たり：リーチにならず、いきなりロゴが落ちて図柄が揃う
  if (nfPass) { sc.nfPass = true; sc.isWhale = false; sc.ochiburu = false; }
  if (res.isHit) { try { PlayLog.add('N', { gap: state.currentSpin, h: res.hesoType, ...(TestMode.active ? { rot: Math.round(rotRate * 10) / 10 } : {}), bare: res.bareType || null, ochi: sc.ochiburu ? 1 : 0, whale: sc.isWhale ? 1 : 0, sp: sc.isPremier ? 1 : 0 }); } catch (e) {} }
  if (TestMode.active && DevForce.f2reach) { Object.assign(sc, { isWhale: false, isPremier: false, doGiji: false }, DevForce.f2reach); DevForce.f2reach = null; }     // テスト専用
  if (sc.totsu) {     // 合図（先バレ・ミニランプ・レムぷる）は何も出さず、回っている画面のまま始める
    setActiveScene('normal'); state.pendingReach = sc;
    try { await Fx2.totsu(sc, tok); } catch (e) { if (sc.ttEnd) sc.ttEnd(); if (e === 'CANCELLED') return; console.error('totsu failed', e); }
    if (tok === seqToken) resolveNormalReach(); else if (sc.ttEnd) sc.ttEnd();
    return;
  }
  if (window.Fx2) Fx2.reach(sc);
  state.pendingReach = sc; if (window.Fx2 && !sc.nfPass) Fx2.omen(sc, res);

  if (sc.nfPass) {
    reachYokokuBadge.textContent = ''; reachYokokuBadge.className = 'hidden'; reachTitle.textContent = ''; reachSub.textContent = '';
    try { pmNote('nfPass'); await NewFx.playPass(tok); await NewFx.oniReach(tok); }
    catch (e) { lcdFrame.classList.remove('nf-passing'); if (e === 'CANCELLED') return; console.error('oniReach failed', e); }
    if (tok !== seqToken) return;
    // 3,000確定 → 虹の演出は出さずにそのままRUSHへ
    state.pendingReach = null; ++seqToken; pushButtonArea.classList.add('hidden'); setReachActor(null); BgmEngine.cut();
    state.firstHits++; state.phase = 'ANIMATING'; updateStatsUI();
    enterOnigakariRush(state.currentSpin, true); return;
  }

  if (sc.bareType === 'rainbow') {
    pmNote('rbow'); state.sakibareTotal++; if (!(window.Fx2 && Fx2.sakibare(sc, true))) StudioAudio.playPokyun(true); setLcdNiziiroBack(true);
    setAmbientBg('rainbow'); setSunburst(true); setPremiaFrame(true); triggerLamp('rainbow', '虹バレ!!');
    updateReserveSlots('NORMAL', 'RAINBOW', 0); lcdFrame.classList.add('fx-rainbow', 'shake-burst'); FxCanvas.burstRainbow(68);
    reachYokokuBadge.textContent = ''; reachYokokuBadge.className = 'hidden';
    reachTitle.textContent = 'ポキュ↑ーン↓!!'; reachTitle.className = 'font-mincho text-2xl sm:text-4xl font-black rainbow-grad-text cutin-slam';
    reachSub.textContent = `${state.currentSpin.toLocaleString()}回転目`;
  } else if (sc.bareType === 'red') {
    state.sakibareTotal++; if (!(window.Fx2 && Fx2.sakibare(sc, false))) StudioAudio.playPokyun(false);
    setAmbientBg('redbare'); triggerLamp('red', '先バレ!!');
    updateReserveSlots('NORMAL', 'RED', 0); lcdFrame.classList.add('fx-redbare', 'shake-burst'); FxCanvas.burstFlames(42);
    reachYokokuBadge.textContent = ''; reachYokokuBadge.className = 'hidden';
    reachTitle.textContent = 'ポキュ↑ーン↓!!'; reachTitle.className = 'text-2xl sm:text-4xl font-black crimson-grad-text cutin-slam';
    reachSub.textContent = `${state.currentSpin.toLocaleString()}回転目・SP発展`;
  } else {
    reachYokokuBadge.textContent = 'SP発展'; reachYokokuBadge.className = 'px-2 py-0.5 rounded-full text-[10px] font-black bg-black/85 border border-amber-400 text-amber-300';
    reachTitle.textContent = 'リーチ発展!!'; reachTitle.className = 'text-2xl sm:text-3xl font-black gold-grad-text pop-in';
    reachSub.textContent = `${state.currentSpin.toLocaleString()}回転目`;
  }
  updateStatsUI();

  try {
    await wait(700, tok);
    lcdFrame.classList.remove('shake-burst');
    BgmEngine.resume('reach');
    { const w = window.Fx2 ? Fx2.reachWait(sc) : 0; if (w) await wait(w, tok); }     // ★v19 先バレの後：左右のキャラ図柄が止まるまで

    if (sc.doGiji && !sc.isWhale && !(window.Fx2 && Fx2.on())) {     // ★v19 疑似連は省く（回り直しが速くて見えない割に長くなるだけ）
      reachSpCategory.textContent = '疑似連'; reachTitle.textContent = '継続 ×2'; reachTitle.className = 'text-2xl sm:text-3xl font-black gold-grad-text pop-in';
      FxCanvas.spawnRing('#facc15', 220, 6); await wait(380, tok);
      reachTitle.textContent = '鬼がかり継続 ×3!!'; reachTitle.className = 'reach-long text-xl sm:text-3xl font-black crimson-grad-text cutin-slam';
      FxCanvas.burstFlames(36); await wait(440, tok);
    }

    if (sc.isWhale && window.Fx2 && Fx2.on()) {     // ★v19 白鯨攻略戦：月の夜→白鯨→長押しで撃破まで、ひと続きで見せる
      pmNote('whale'); setAmbientBg('rainbow'); triggerLamp('rainbow', '白鯨襲来!!');
      try { await Fx2.whale(tok); } catch (e) { if (e === 'CANCELLED') throw e; console.error('whale failed', e); }
      resolveNormalReach(); return;
    }
    if (sc.isWhale) {
      pmNote('whale'); StudioAudio.playWhaleSiren(); setAmbientBg('rainbow'); setPremiaFrame(true);
      await dropSafe({ color: 'rainbow', holdMs: 680, withNiziiroBack: false, token: tok });
      lcdFrame.classList.add('fx-rainbow', 'shake-burst'); triggerLamp('rainbow', '白鯨襲来!!'); FxCanvas.spawnLightning('#7dd3fc', 6);
    } else if (sc.isPremier) {
      pmNote('sp'); await playOnigakariImageCutin({ caption: '鬼がかってますね', dur: 3200, withPokyun: false, fromBlackout: false, token: tok });
      setPremiaFrame(true); lcdFrame.classList.add('fx-rainbow'); triggerLamp('rainbow', 'プレミア!!'); FxCanvas.burstRainbow(56);
    } else if (sc.titleColor === 'gold') {
      await dropSafe({ color: 'gold', holdMs: 560, withNiziiroBack: false, token: tok });
    } else if (sc.titleColor === 'red') {
      await dropSafe({ color: 'red', holdMs: 500, withNiziiroBack: false, token: tok });
    } else {
      if (typeof Yakumono !== 'undefined') Yakumono.fire('chance');
      else console.warn('effects.js が古い版です（Yakumono 未定義）。effects.js を v7.3 に差し替えてください');
      FxCanvas.burstFlames(28);
    }

    setReachActor(sc.actor);
    reachYokokuBadge.textContent = sc.badge;
    reachYokokuBadge.className = (sc.isWhale || sc.isPremier)
      ? 'px-2 py-0.5 rounded-full text-[10px] font-black bg-black/90 border border-amber-300 rainbow-grad-text shadow'
      : 'px-2 py-0.5 rounded-full text-[10px] font-black bg-black/90 border border-amber-400/80 text-amber-300 shadow';

    reachStepBadge.classList.remove('hidden'); reachSpCategory.textContent = sc.category;
    if (sc.titleColor === 'gold') {
      reachStepBadge.textContent = '金タイトル!!'; reachStepBadge.className = 'px-2 py-0.5 rounded-full text-[10px] font-black bg-amber-950/95 border border-yellow-200 text-yellow-200 shadow pop-in';
      reachTitle.className = 'font-mincho text-xl sm:text-3xl font-black gold-grad-text cutin-slam whitespace-nowrap';
    } else if (sc.titleColor === 'red') {
      reachStepBadge.textContent = '赤タイトル!'; reachStepBadge.className = 'px-2 py-0.5 rounded-full text-[10px] font-black bg-rose-950/95 border border-rose-400 text-rose-200 shadow pop-in';
      reachTitle.className = 'font-mincho text-xl sm:text-3xl font-black crimson-grad-text cutin-slam whitespace-nowrap';
    } else {
      reachStepBadge.textContent = '白タイトル'; reachStepBadge.className = 'px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-900/90 border border-slate-500 text-slate-200';
      reachTitle.className = 'font-mincho text-xl sm:text-3xl font-black text-white cutin-slam whitespace-nowrap';
    }
    reachTitle.textContent = sc.title; reachSub.textContent = sc.sub; if (window.Fx2) Fx2.title(sc);

    const f2 = !!(window.Fx2 && Fx2.on());
    await wait(f2 ? 1000 : 560, tok);     // タイトルを読む時間
    if (sc.cutinColor === 'gold') {
      reachStepBadge.textContent = '金カットイン!!'; reachStepBadge.className = 'px-2 py-0.5 rounded-full text-[10px] font-black bg-amber-950/95 border border-yellow-200 text-yellow-200 shadow pop-in';
      FxCanvas.spawnRing('#fef08a', 240, 7);
    } else if (sc.cutinColor === 'red') {
      reachStepBadge.textContent = '赤カットイン!'; reachStepBadge.className = 'px-2 py-0.5 rounded-full text-[10px] font-black bg-rose-950/95 border border-rose-400 text-rose-200 shadow pop-in';
      FxCanvas.spawnRing('#ef4444', 210, 5);
    } else {
      reachStepBadge.textContent = '緑カットイン'; reachStepBadge.className = 'px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-950/90 border border-emerald-400 text-emerald-200';
    }
    // ★v18.04 カットインの絵：緑・赤・金の帯が走る（色は今までどおり。見せ方だけ）
    if (window.NewFx && NewFx.isOn() && !(f2 && !/gold|red/.test(sc.cutinColor))) { try { await NewFx.reachCut(sc.cutinColor, tok); } catch (e) { if (e === 'CANCELLED') throw e; console.error('reachCut failed', e); } }

    if (f2) await Fx2.waku(sc, tok);
    pushButtonArea.classList.remove('hidden');
    btnOniPush.classList.remove('botan-rise-in'); void btnOniPush.offsetWidth; btnOniPush.classList.add('botan-rise-in');
    reachBotanText.textContent = sc.isWhale ? '撃破' : 'PUSH'; if (window.Fx2 && Fx2.on() && window.NewFx) reachBotanText.innerHTML = NewFx.pz('PUSH', 'red');
    pushHintText.textContent = sc.isWhale ? 'タップ / Spaceで白鯨撃破!!' : 'タップ / Spaceでジャッジ!!';

    const btnCol = (sc.isWhale || sc.isPremier) ? 'rainbow' : sc.cutinColor === 'gold' ? 'gold' : sc.cutinColor === 'red' ? 'red' : '';
    setReachBotanState({ vibe: btnCol === 'gold' || btnCol === 'rainbow' ? 'weak' : 'idle', color: btnCol });

    if (sc.ochiburu) {
      pmNote('o3000'); await wait(340, tok); if (window.Fx2) Fx2.drop(true); try { StudioAudio.playOchiburu(true); } catch (e) {} setLcdNiziiroBack(true); await wait(500, tok);     // ★v10 縦文字はRUSH中だけ（通常時は警報音のみ）
      setAmbientBg('rainbow'); setSunburst(true); setPremiaFrame(true);
      lcdFrame.classList.add('shake-intense', 'fx-gold'); setReachBotanState({ vibe: 'max', color: 'rainbow', drop: true }); 
      FxCanvas.spawnRing('#fef08a', 300, 9); FxCanvas.spawnLightning('#fef08a', 5);
      reachYokokuBadge.textContent = '鬼がかり3,000濃厚!!';
      reachYokokuBadge.className = 'px-2 py-0.5 rounded-full text-[10px] font-black bg-amber-950/95 border border-yellow-200 text-yellow-200 shadow pop-in';
    }
    // ★v17.07 自動ボタン：約1秒で押す（虹・落ちブルなどプレミアは手で押す）
    if (autoBtnOn() && btnCol !== 'rainbow' && !sc.ochiburu) setTimeout(() => { if (tok === seqToken && state.phase === 'REACH' && !pushButtonArea.classList.contains('hidden')) btnOniPush.click(); }, 1000);
  } catch (e) {
    if (e === 'CANCELLED') return;                       // 別の演出に切り替わった場合のみ中断
    console.error('startNormalReach failed', e);
    try {                                                // それ以外の失敗でも、PUSHは必ず出して進行を止めない
      reachSub.textContent = '';
      reachStepBadge.classList.add('hidden');
      pushButtonArea.classList.remove('hidden'); reachBotanText.textContent = 'PUSH';
      pushHintText.textContent = 'タップでジャッジ';
    } catch (_) {}
  }
}

btnOniPush.addEventListener('click', () => { if (state.phase === 'REACH') resolveNormalReach(); });

// ★v18.02 真ん中のPUSH：液晶に出ているボタンを押す（裏ボタンは廃止）
const btnPush = document.getElementById('btnPush');
let pushHeld = null, dnAt = -1e4;
function pushReady() {
  if (typeof RushSelect !== 'undefined' && RushSelect.isOpen()) return RushSelect.canConfirm() ? { down: RushSelect.confirmNow } : null;     // ★v19.05 RUSH選択の決定
  const st = window.__spaceTarget; if (st && st.el && st.el.isConnected) return st;
  if (canTapUniBotan()) return { down: triggerUniBotanTap };
  if (state.phase === 'REACH' && !pushButtonArea.classList.contains('hidden')) return { down: () => btnOniPush.click() };
  return null;
}
btnPush.addEventListener('pointerdown', (e) => { e.preventDefault(); pushHeld = pushReady(); if (!pushHeld) { if (window.Fx2 && Fx2.on()) { dnAt = performance.now(); btnPush.classList.add('dn'); Fx2.idlePush(); } } if (pushHeld) { btnPush.classList.remove('pop'); void btnPush.offsetWidth; btnPush.classList.add('pop'); if (pushHeld.up) btnPush.classList.add('held'); pushHeld.down(); paintDock(); } });
['pointerup', 'pointercancel', 'pointerleave'].forEach(ev => btnPush.addEventListener(ev, () => { const h = pushHeld; pushHeld = null; btnPush.classList.remove('held'); setTimeout(() => { if (performance.now() - dnAt > 80) btnPush.classList.remove('dn'); }, Math.max(0, 90 - (performance.now() - dnAt))); if (h && h.up) h.up(); }));
// ★v19.18 ボタンを押す場面では、液晶のどこを押しても同じように反応する（表示は足さない）。選択画面と、液晶に元からあるボタンはそのまま
{ let held = null, eat = 0;
  const shell = document.getElementById('cabinetShell');
  window.addEventListener('pointerdown', (e) => {
    const t = e.target; if (!e.isTrusted || !e.isPrimary || !t.closest || !shell.contains(t) || t.closest('button, a, input, select') || (typeof RushSelect !== 'undefined' && RushSelect.isOpen())) return;
    const r = lcdFrame.getBoundingClientRect(); if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) return;
    const st = window.__spaceTarget; if (st && st.el && st.el.contains(t)) return;
    const h = pushReady(); if (!h) return;
    e.preventDefault(); eat = performance.now(); held = h; btnPush.classList.remove('pop'); void btnPush.offsetWidth; btnPush.classList.add('pop'); if (h.up) btnPush.classList.add('held'); h.down(); paintDock();
  });
  ['pointerup', 'pointercancel'].forEach(v => window.addEventListener(v, () => { const h = held; if (!h) return; held = null; eat = performance.now(); btnPush.classList.remove('held'); if (h.up) h.up(); }));
  window.addEventListener('click', (e) => { if (e.isTrusted && performance.now() - eat < 350 && shell.contains(e.target)) { eat = 0; e.preventDefault(); e.stopPropagation(); } }, true);     // 押したあとに出た物まで、同じ指で押さない
}
{ const on = (b) => b.classList.toggle('on', /停止|中$/.test(b.textContent)); ['btnAutoSakibare', 'btnAutoHit', 'btnRushAuto'].forEach(id => { const b = document.getElementById(id); new MutationObserver(() => on(b)).observe(b, { childList: true, characterData: true, subtree: true }); }); }     // ★v19.19 動いている間は、ボタンが光る
function paintDock() {     // 演出中：RUSHオートは「このあと続けるか」を切り替えられる
  const rdy = !!pushReady(), f2 = !!(window.Fx2 && Fx2.on()), c = rdy && f2 ? window.__btnC || '' : '', im = btnPush.firstElementChild, src = 'bt_' + (!rdy ? 'off' : { red: 'r', gold: 'g', rainbow: 'rb' }[c] || 'w') + '.webp';
  if (btnPush.dataset.c !== c) btnPush.dataset.c = c; if (btnPush.dataset.s !== src) { btnPush.dataset.s = src; im.src = src; }     // 期待度の色（白・赤・金・虹）も、下のPUSHで見せる
  btnPush.classList.toggle('ready', rdy); btnPush.classList.toggle('lcd', canTapUniBotan() || !!window.__spaceTarget); btnPush.parentElement.parentElement.classList.toggle('push-on', rdy); const ta = rdy ? 'none' : ''; if (lcdFrame.style.touchAction !== ta) lcdFrame.style.touchAction = ta;
  if (rushControls.classList.contains('dim') && !rushControls.classList.contains('hidden')) { const b = document.getElementById('btnRushAuto'), t = state.longSb ? '先バレ中' : state.autoResume ? '停止' : 'RUSHオート'; if (b.textContent !== t) b.textContent = t; }
}
setInterval(() => { if (!document.hidden) paintDock(); }, 150);

async function resolveNormalReach() {
  const sc = state.pendingReach;
  if (!sc) return;
  state.pendingReach = null;
  const tok = ++seqToken;

  lcdFrame.classList.remove('shake-intense', 'shake-burst');
  setReachBotanState({ vibe: 'idle', color: '' });
  pushButtonArea.classList.add('hidden');
  updateReserveSlots('NORMAL');

  if (!sc.isHit) {
    state.phase = 'ANIMATING';
    try { await playGlassShatterFail(tok); } catch (e) {}
    setReachActor(null); clearVisualEffects(); state.phase = 'NORMAL'; setActiveScene('normal'); randomMissReels();
    normalTitle.textContent = 'ハズレ…'; normalTitle.className = 'text-lg sm:text-2xl font-black text-slate-400';
    normalSub.textContent = `${sc.title}・ハズレ`;
    setControlMode('NORMAL');
    setTimeout(() => { if (state.phase === 'NORMAL') BgmEngine.resume('normal'); }, 550);
    if (sc.bareType) addLog(`${state.currentSpin}回`, '先バレ', 'bg-rose-950 text-rose-300 border border-rose-700', sc.title, 'ハズレ', 'text-slate-400');
    updateStatsUI(); return;
  }

  BgmEngine.cut();     // ★v18.04 背景の絵は場面が変わるまで残す（ハズレの時と同じ見え方）
  if (sc.bareType) state.sakibareWins++;
  state.firstHits++; state.phase = 'ANIMATING'; updateStatsUI();

  try {
    if (sc.shiro) {     // ★v17.01 白バレ：1500の当たりに見せて、7に昇格（落ちブル音）→ RUSH直行
      pmNote('shirobare');
      await wait(sc.totsu ? 120 : 650, tok);
      await triggerYakumonoDrop({ color: 'rainbow', holdMs: 1150, withNiziiroBack: true, timeStop: 200, withSound: false, skipBurst: true,
        onImpact: () => { if (sc.ttEnd) sc.ttEnd(); if (window.Fx2) Fx2.land(); StudioAudio.playAtari(false); setTimeout(() => StudioAudio.playSlash(), 45); setTimeout(() => StudioAudio.play1500Jackpot(false), 170); setTimeout(() => fireRainbowBurst('大当り!!', { withBackNiziiro: true }), 110); }, token: tok });
      if (window.Fx2) Fx2.unland();
      const t = sc.tenpaiNum || 3;
      setActiveScene('normal'); setReels(t, t, t);
      normalTitle.textContent = '1,500 BONUS'; normalTitle.className = 'text-2xl sm:text-3xl font-black gold-grad-text pop-in'; normalSub.textContent = '図柄揃い大当り';
      await wait(1100, tok);
      try { StudioAudio.playAtari(true); vibe([90, 40, 160]); } catch (e) {}
      try { if (window.NewFx) { NewFx.flash(lcdFrame, '#fff', 520, 60); NewFx.shake(lcdFrame, 16, 520); } } catch (e) {}
      setReels(7, 7, 7, { chara: true }); setPremiaFrame(true); triggerLamp('gold', '3,000!!'); FxCanvas.burstGold(70); FxCanvas.spawnRing('#fde68a', 320, 9);
      normalTitle.textContent = '3,000 BONUS!!'; normalTitle.className = 'text-2xl sm:text-4xl font-black gold-grad-text cutin-slam'; normalSub.textContent = '7図柄に昇格!! 鬼がかりRUSH直行!!';
      await wait(1800, tok);
      enterOnigakariRush(state.currentSpin, true);
      return;
    }
    if (sc.hesoType === '3000_RUSH') {
      if (sc.isWhale && window.Fx2 && Fx2.on()) { await Fx2.whaleWin(tok); enterOnigakariRush(state.currentSpin, true); return; }
      fireRainbowBurst('大当り!!', { withBackNiziiro: true });
      await runWhale3000Direct(tok);
      enterOnigakariRush(state.currentSpin, true);
      return;
    }

    // ★初当たり：ロゴ役物『Re:ゼロ』がガシャーンと落下し、背面に niziiro.jpg が爆発展開!!★
    // 図柄は見せない：予告画面のまま一拍おいて、ロゴ役物が中央まで落下して当りを知らせる
    await wait(window.Fx2 && Fx2.on() ? 420 : 650, tok);
    // 着地の瞬間に虹色背景が同時に開き、一瞬だけ時間が止まる
    await triggerYakumonoDrop({ color: 'rainbow', holdMs: 1150, withNiziiroBack: true, timeStop: 200, withSound: false, skipBurst: true,
      onImpact: () => {
        if (window.Fx2) Fx2.land();     // ★v19 着地の瞬間に虹
        // 鬼がかってますねの締めと同じ：落下音＋衝撃音＋当たり音
        StudioAudio.playAtari(false);
        setTimeout(() => StudioAudio.playSlash(), 45);
        setTimeout(() => StudioAudio.play1500Jackpot(false), 170);
        setTimeout(() => fireRainbowBurst('大当り!!', { withBackNiziiro: true }), 110);     // ★v12 着地の瞬間に処理が重ならないよう少しずらす
      }, token: tok });

    setActiveScene('bonus');
    setBonusSceneBackdrop('niziiro');
    setBonusLogo('rezeroPurple'); if (window.Fx2) Fx2.firstHit();
    bonusSubLabel.className = 'text-[10px] sm:text-xs font-black tracking-[0.16em] text-amber-200 drop-shadow-[0_2px_6px_rgba(0,0,0,0.95)] leading-none';
    bonusSubLabel.textContent = '図柄揃い大当り';
    bonusMainTitle.className = 'text-lg sm:text-2xl font-black gold-grad-text drop-shadow-[0_3px_10px_rgba(0,0,0,0.95)] pop-in';
    bonusMainTitle.textContent = '1,500 BONUS';
    bonusDesc.className = 'text-[10px] sm:text-xs font-black text-amber-100 bg-black/55 px-2.5 py-0.5 rounded-full';
    bonusDesc.textContent = '鬼がかりチャレンジで55%を突破せよ!!';
    await wait(window.Fx2 && Fx2.on() ? 850 : 900, tok);

    const isRush = sc.hesoType === '1500_RUSH';
    const f2c = TestMode.active ? DevForce.f2chal : null; DevForce.f2chal = null;     // テスト専用：チャレンジの見せ方を指定
    const isRedButton = f2c ? f2c === 'red' : isRush && Math.random() < 0.38;
    if (isRedButton) {
      StudioAudio.playFile('slam'); setAmbientBg('redbare'); triggerLamp('red', '赤ボタン!!'); 
      lcdFrame.classList.add('fx-redbare', 'shake-burst'); FxCanvas.spawnRing('#ef4444', 320, 10); FxCanvas.burstFlames(48);
      vibe([70, 35, 110]);
      setTimeout(() => lcdFrame.classList.remove('shake-burst'), 520);
    }

    if (window.Fx2) await Fx2.challengeIn(isRedButton, tok);     // ★v19 紫と鎖のチャレンジ画面
    await waitUniversalBotanTap({
      label: window.Fx2 && Fx2.on() ? Fx2.challengeLabel(isRedButton) : isRedButton ? '鬼がかりチャレンジ!!【赤ボタン濃厚!!】' : '鬼がかりチャレンジ!!（55% RUSH）',
      vibe: isRedButton ? 'mid' : 'weak', color: isRedButton ? 'red' : 'gold', redChassis: isRedButton, token: tok
    });
    hideUniversalBotan();

    if (isRush) {
      // ★v19 復活は「レース → 鬼がかってますね」だけ。★v19.05 リザルトまで来た時の10%（当落は50:50なので、RUSHの1/9。赤ボタンを除いた62%の中で引く）
      const F2 = !!(window.Fx2 && Fx2.on()), ru = Math.random(), OKA = (1 / 9) / .62;
      const isRevival = f2c ? /^rev/.test(f2c) : !isRedButton && ru < (F2 ? OKA : 0.45);
      if (isRevival) {
        if (window.Fx2) Fx2.challengeLose();
        await playGlassShatterFail(tok); if (window.Fx2) Fx2.endChallenge();
        setLcdNiziiroBack(false);      // 本当の失敗ルートと同じく虹背景を消す（背景が残るかどうかでRUSHと分かってしまうのを防ぐ）
        const useOnigakariRevive = F2 || Math.random() < 0.62;
        const f2r = F2 ? await Fx2.failTotal(tok, useOnigakariRevive) : null;     // ★v19 ここまでは、本当の失敗と全く同じ
        // 鬼がかってますね復活の約10%：いったん「通常1,500 終了」画面まで進み、少しフリーズ→暗転→鬼がかってますね
        const viaNormalEnd = useOnigakariRevive && !f2c && Math.random() < 0.10;
        if (f2r) {
          try {
            if (viaNormalEnd) { f2r.close(); setActiveScene('normal'); setReels(7, 3, 7, { init: true }); await waitFreeze(1500, tok); }
            await f2r.lace(tok);
            await Fx2.rushGet(tok, { short: true, onOpen: f2r.close });
          } finally { f2r.close(); }
          enterOnigakariRush(state.currentSpin, false); return;
        }
        await runGoldenPromotionSequence({
          normalEndHook: viaNormalEnd ? async () => {
            clearVisualEffects(); setActiveScene('normal'); setReels(...(window.Fx2 && Fx2.on() ? [7, 3, 7, { init: true }] : [sc.tenpaiNum, sc.tenpaiNum, sc.tenpaiNum]));
            normalTitle.textContent = '通常 1,500 終了'; normalTitle.className = 'text-lg sm:text-xl font-black text-amber-200';
            normalSub.textContent = '通常時へ';
            await waitFreeze(1500, tok);
          } : null,
          fakeSub: '鬼がかりチャレンジ失敗…', fakeTitle: '通常 1,500 BONUS', fakeDesc: 'RUSH非突入（純増 +1,400発獲得）',
          fakeStyle: 'despair', fakeSound: 'fail', fakeIsRush: false, fakeBurstGold: false, rushMode: 'onigakari', iwakanAnswer: '',
          finalSub: useOnigakariRevive ? '鬼がかってますね復活' : '死に戻り復活', finalTitle: '鬼がかりRUSH 突入!!',
          finalExtra: '払出 1,500個（純増 1,400発）＋ ST144回獲得!!', finalSound: '3000', crashType: useOnigakariRevive ? 'freeze3s' : 'slash', token: tok
        });
        enterOnigakariRush(state.currentSpin, false);
      } else {
        if (window.Fx2) await Fx2.challengeWin(tok);
        if (window.Fx2 && Fx2.on()) { await Fx2.rushGet(tok); enterOnigakariRush(state.currentSpin, false); return; }     // ★v19 実機の流れ
        StudioAudio.playSlash(); firePhysicalSplitSlash(); StudioAudio.play1500Jackpot(true);
        setAmbientBg('rainbow'); setSunburst(true);
        showFullscreenOverlay({
          mode: 'rainbow', sub: isRedButton ? '赤ボタン一撃成功!!' : '鬼がかりチャレンジ成功!!',
          main: '鬼がかりRUSH 突入!!', logoKey: 'oniRush', premia: true, extra: '払出 1,500個（純増 1,400発）＋ ST144回獲得!!'
        });
        FxCanvas.burstRainbow(72); await wait(1700, tok); hideFullscreenOverlay();
        enterOnigakariRush(state.currentSpin, false);
      }
    } else {
      if (window.Fx2) Fx2.challengeLose();
      await playGlassShatterFail(tok); if (window.Fx2) Fx2.endChallenge();
      setActiveScene('bonus'); setBonusSceneBackdrop(null); setLcdNiziiroBack(false);
      lcdFrame.classList.add('mode-despair-bg'); setBonusLogo('rezeroPurple');
      bonusSubLabel.textContent = '鬼がかりチャレンジ失敗…'; bonusSubLabel.className = 'text-[10px] font-black text-slate-400 leading-none';
      bonusMainTitle.textContent = '通常 1,500 BONUS'; bonusMainTitle.className = 'text-lg sm:text-2xl font-black text-slate-200';
      bonusDesc.className = 'text-[10px] sm:text-xs font-bold text-slate-300';
      bonusDesc.textContent = 'RUSH非突入（実質純増 +1,400発獲得）';
      if (window.Fx2 && Fx2.on()) { const r = await Fx2.failTotal(tok, f2c ? f2c === 'lace' : Math.random() < 2 / 9 /* ★v19.05 リザルト全体の30%でレース。そのうち1/3が昇格 */); try { await r.away(tok); } finally { setTimeout(r.close, 60); } } else await wait(1280, tok);

      state.balls += SPEC.NET_1500; LiveSlump.record(true);
      try { Records.noteBonus(SPEC.DISP_1500); } catch (e) {}   // 総獲得出玉・最高出玉に反映（RUSH回数には入れない）
      const hitSpin = state.currentSpin; state.currentSpin = 0; state.phase = 'NORMAL'; notifyHamari(hitSpin);
      clearVisualEffects(); setActiveScene('normal'); setReels(...(window.Fx2 && Fx2.on() ? [7, 3, 7, { init: true }] : [sc.tenpaiNum, sc.tenpaiNum, sc.tenpaiNum]));
      normalTitle.textContent = '通常 1,500 終了'; normalTitle.className = 'text-lg sm:text-xl font-black text-amber-200';
      normalSub.textContent = '通常時へ';
      setControlMode('NORMAL'); BgmEngine.resume('normal');
      addLog(`${hitSpin}回`, '初当り(通常)', 'bg-slate-800 text-amber-200 border border-amber-700/60', sc.title, '1,500個 (1,400発)', 'text-amber-200');
      updateStatsUI();
    }
  } catch (e) {}
}// =========================================================================
// 鬼がかりRUSH（青V=300 / 赤V=1500・一体表示＆油断暗転WEDDING 12,000）
// =========================================================================
// spare：いま消化する1回転分の余裕。先読みはST(RUSH)の残り回転数を超えて作らない（ST終了後の当選に予告が反応する先バレを防ぐ）
// ★v11 オート（RUSHオート・スキップ）専用の「遠い先バレ」：当たりの5〜15回転前に、いつもの先バレ系の演出を前倒しで出す
//   出る回数は今までと同じ（当たりの回転で出していた分の半分を前倒しにするだけ）。ST開始から10回転以内・ラスト10回転にかかる当たりでは出さない
//   出たら当たりまで止められない（停止・RUSH選択も不可）。速さはそのまま（スキップなら一気に当たりまで）。ほかの予告は出さない
function longSbEligible() {
  return (state.autoMode === 'RUSH' || !!state.skipping) && !state.longSb && !infiniteRushMode && !state.rushCustNoNotice && state.phase === 'RUSH'
    && state.reserveQueue.length === 0 && !state.kaworuHidden && !state.cmStreak && (SPEC.ST_TOTAL - state.stRemaining) >= 10;
}
// ★v19 保留の丸は画面に出さない（中の抽選はそのまま）。保留だけで見せていた合図と、その待ち時間も出さない
const holdOff = () => !!(window.Fx2 && Fx2.on());
const LONG_SB_KINDS = { pokyun: '先バレ音（役物レム点灯）', rempuru: 'レムぷる', botaburu: 'ボタブル', rainbowbg: '虹背景キープ', resoni: '保留すべて「鬼」' };
function tryLongSb() {
  const forced = TestMode.active && DevForce.longSb; 
  if (!forced && !longSbEligible()) return null;
  const q = state.stLookaheadQueue, i = q.findIndex(s => s.hit);
  if (i < (forced ? 1 : 5) || i > 15) return null;
  const s = q[i];
  if (s.longRolled || s.bonusType === 'RESTART' || (!infiniteRushMode && i >= state.stRemaining - SPEC.KAWORU_LAST)) return null;
  s.longRolled = true;
  let kind = null;
  if (state.rushMode === 'rem') { if (s.remDefer && (forced || Math.random() < 0.5)) kind = 'remlamp'; }
  else if (forced || Math.random() < (state.rushCustIwakan ? 0.68 : 0.24) * 0.5) {
    const W = [['pokyun', 2], ['rempuru', 1], ['botaburu', 1], ['rainbowbg', 1], ['resoni', state.rushMode === 'brain' || holdOff() ? 0 : 1], ['iwakan', 3]];
    if (typeof forced === 'string' && W.some(w => w[0] === forced)) kind = forced;
    else { let r = Math.random() * W.reduce((t, w) => t + w[1], 0); for (const [k, w] of W) { if (r < w) { kind = k; break; } r -= w; } }
  }
  if (TestMode.active) DevForce.longSb = null;
  if (!kind) return null;
  state.longSb = { kind, idx: i, is6000: s.bonusType === 'BONUS_6000' };
  s.longSb = kind;
  if (kind === 'remlamp') { s.remSakibare = true; s.remPat = s.remDefer.pat; delete s.remDefer; state.remSakibareActive = true; }
  return { type: 'MISS', teaser: 'LONG_SB' };
}
// 遠い先バレの演出（出したあとは当たりまで残す。戻すのは当たりの画面に入る時＝clearIwakanEffects）
async function playLongSb(tok) {
  const L = state.longSb; if (!L) return '';
  const n = await playLongSbFx(tok, L); L.label = n; return n;     // 答え合わせ用に言葉を残す
}
async function playLongSbFx(tok, L) {
  let label = LONG_SB_KINDS[L.kind] || '';
  if (L.kind === 'remlamp') {
    const s = state.stLookaheadQueue[L.idx]; label = 'レム先バレ点灯（遠い先読み）';
    triggerRemSakibareBack({ is6000: !!(s && s.bonusType === 'BONUS_6000'), pat: (s && s.remPat) || 'NORMAL', countdownSpins: 3 });
    await wait(900, tok);
  } else if (L.kind === 'pokyun') {
    StudioAudio.playPokyun(L.is6000 && Math.random() < 0.5); triggerLamp('rem', '先バレ!!'); FxCanvas.spawnRing('#38bdf8', 280, 8); await wait(700, tok);
  } else if (L.kind === 'rempuru') {
    try { await showMiniRemPuru(tok, { buzz: true }); } catch (e) { if (e === 'CANCELLED') throw e; }
  } else if (L.kind === 'botaburu') {
    vibe([80, 40, 80, 40, 120]);
    StudioAudio.playSoftHeartbeat(); await wait(700, tok);
  } else if (L.kind === 'rainbowbg') {
    StudioAudio.playKyuin(); FxCanvas.burstRainbow(40); await wait(600, tok);
  } else if (L.kind === 'resoni') {
    StudioAudio.playSlash(); await wait(400, tok);
  } else if (L.kind === 'iwakan') {
    const ks = Object.keys(IWAKAN_HOLD).filter(k => !/^ONI_/.test(k) || state.rushMode === 'onigakari').filter(k => state.rushMode !== 'brain' || !IWAKAN_NOT_BRAIN.includes(k)).filter(k => k !== 'ALL_ONI_RES' || !holdOff())
      .filter(k => L.is6000 || !['COUNT_6000', 'REMAIN_77', 'PT_77777'].includes(k));     // ★v17.03 6000専用の違和感は6000の時だけ（遠い先読みでも）
    label = await playIwakanEffect({ is6000: L.is6000, rushMode: state.rushMode, token: tok, force: ks[Math.floor(Math.random() * ks.length)] });
  }
  return label;
}
// 当たりまで残す見た目（applyRushModeVisuals のあとに掛け直す）
function applyLongSbHold() {
  const L = state.longSb; if (!L) return;
  if (L.kind === 'pokyun') { setCabinetGlow('rem'); setRemLampVisual('lit', { bringFront: false }); }
  else if (L.kind === 'botaburu') { const b = document.getElementById('btnPush'); if (b) { b.classList.add('res-furu'); IwakanHold.add(() => b.classList.remove('res-furu')); } }
  else if (L.kind === 'rainbowbg') { setAmbientBg('rainbow'); setLcdNiziiroBack(true); IwakanHold.add(() => { try { setLcdNiziiroBack(false); } catch (e) {} }); }
  else if (L.kind === 'resoni' && state.rushMode !== 'brain') { window.__resHold = 'ALL_ONI'; updateReserveSlots('NORMAL', 'ALL_ONI'); IwakanHold.add(() => { window.__resHold = null; }); }
  const auto = document.getElementById('btnRushAuto'); if (auto) auto.textContent = '先バレ中';
}
function fillStLookaheadQueue(spare = 0) {
  const cap = infiniteRushMode ? 4 : Math.min(21, Math.max(1, state.stRemaining + spare));     // ★v11 20回転先まで先に決めておく（遠い先バレ用。決める順番が早いだけで確率は同じ）
  while (state.stLookaheadQueue.length < cap) {
    if (state.stLookaheadQueue.some(s => s.hit)) break;
    const isHit = Math.random() < SPEC.ST_PROB;
    const bonusType = isHit ? drawRushBonusType() : null;
    const slot = { hit: isHit, bonusType, isReserve: false, remSakibare: false, remPat: 'NORMAL' };
    state.stLookaheadQueue.push(slot);

    if (isHit && bonusType !== 'RESTART' && state.rushMode === 'rem' && !state.remSakibareActive && !state.rushCustNoNotice) {
      const spinsAhead = state.stLookaheadQueue.length - 1;
      if (spinsAhead >= 1 && (infiniteRushMode || spinsAhead < state.stRemaining - 1 + spare) && Math.random() < 0.85) {
        const is6 = bonusType === 'BONUS_6000';
        let pat = (is6 && Math.random() < 0.45) ? ['SLOW_GLOW', 'CLASSIC_FLASH', 'RAINBOW'][Math.floor(Math.random() * 3)] : 'NORMAL';
        if (pat === 'NORMAL' && bonusType !== 'BONUS_300' && Math.random() < 0.22) pat = Math.random() < 0.5 ? 'SP_BLINK' : 'SILENT';   // ★v9.30 特殊点滅／無音点灯（1500以上濃厚）
        if (spinsAhead > 3) { slot.remDefer = { pat }; state.remSakibareActive = true; }     // ★v10 まだ遠い：点灯はあとで（遠い先バレに回るか、4回転以内に入った時）
        else { slot.remSakibare = true; slot.remPat = pat; state.remSakibareActive = true; triggerRemSakibareBack({ is6000: is6, pat, countdownSpins: spinsAhead }); }
      }
    }
    if (isHit) break;
  }
}


// =========================================================================
// 実機風HUD（RUSH中：連チャン数・累計出玉の小プレート）＋ 連チャン更新スタンプ
// =========================================================================
const RushHud = (() => {
  let plate = null, nEl = null, dEl = null, lastChains = 0, stampBusy = 0;
  function css() {
    if (document.getElementById('rushhud-css')) return;
    const st = document.createElement('style'); st.id = 'rushhud-css';
    st.textContent = `
      #rushHudPlate{position:absolute;left:6px;top:6px;z-index:21;pointer-events:none;padding:3px 8px 3px 7px;border-radius:9px;border:1px solid rgba(251,191,36,.7);
        background:linear-gradient(180deg,rgba(40,16,6,.82),rgba(10,4,4,.86));box-shadow:0 0 8px rgba(251,191,36,.25),inset 0 0 6px rgba(0,0,0,.7);font-variant-numeric:tabular-nums;line-height:1.05;display:none}
      #rushHudPlate .t{font-size:9px;font-weight:900;letter-spacing:.2em;color:#fca5a5}
      #rushHudPlate .n{font-size:21px;font-weight:900;color:#fef3c7;text-shadow:0 0 8px rgba(251,191,36,.8)}
      #rushHudPlate .n small{font-size:9px;color:#fcd34d;margin-left:1px}
      #rushHudPlate .d{font-size:12px;font-weight:900;color:#fde68a;margin-top:1px}
      #rushHudStamp{position:absolute;left:0;right:0;bottom:19%;z-index:52;pointer-events:none;text-align:center;opacity:0;font-weight:900;font-style:italic;
        font-family:'Inter','Noto Sans JP',sans-serif;background:linear-gradient(180deg,#fff7c2,#f5c431 55%,#c2810a);-webkit-background-clip:text;background-clip:text;color:transparent;
        -webkit-text-stroke:1.5px rgba(70,28,4,.9);filter:drop-shadow(0 3px 3px rgba(0,0,0,.9)) drop-shadow(0 0 12px rgba(251,191,36,.8))}
      #lcdFrame [data-glow]{animation:resGlow 1.05s ease-in-out infinite alternate}
      #lcdFrame [data-glow="RED"]{--rg:239,68,68}#lcdFrame [data-glow="BLINK_RED"]{--rg:251,113,133}#lcdFrame [data-glow="RAINBOW"]{--rg:250,204,21}
      #lcdFrame [data-glow="GOLD"]{--rg:253,224,71}#lcdFrame [data-glow="REM_CYAN"]{--rg:56,189,248}#lcdFrame [data-glow="BLINK"]{--rg:125,211,252}
      @keyframes resGlow{from{box-shadow:0 0 4px 1px rgba(var(--rg),.45)}to{box-shadow:0 0 13px 4px rgba(var(--rg),.95)}}
      #lcdFrame [data-glow="RAINBOW"]{animation:resGlow .7s ease-in-out infinite alternate,oniHue 1.6s linear infinite}
    `;
    document.head.appendChild(st);
  }
  function mount() {
    css();
    if (plate || !lcdFrame) return;
    plate = document.createElement('div'); plate.id = 'rushHudPlate';
    plate.innerHTML = '<div class="t">RUSH</div><div class="n"><span id="rhN">1</span><small>連</small></div><div class="d"><span id="rhD">0</span> 個</div>';
    lcdFrame.appendChild(plate);
    nEl = plate.querySelector('#rhN'); dEl = plate.querySelector('#rhD');
  }
  function stamp(n) {
    if (!lcdFrame || stampBusy > performance.now() || (window.Fx2 && Fx2.on())) return;     // ★v19 回数は左上に出ているので、図柄の上には出さない
    stampBusy = performance.now() + 700;
    let el = document.getElementById('rushHudStamp');
    if (!el) { el = document.createElement('div'); el.id = 'rushHudStamp'; lcdFrame.appendChild(el); }
    const big = n % 5 === 0, W = lcdFrame.offsetWidth || 320;
    el.textContent = `RUSH ×${n}`;
    el.style.fontSize = Math.round(W * (big ? 0.17 : 0.12)) + 'px';
    el.getAnimations().forEach(a => a.cancel());
    el.animate([{ opacity: 0, transform: 'scale(2.4)' }, { opacity: 1, transform: 'scale(.92)', offset: .18 }, { transform: 'scale(1)', opacity: 1, offset: .3 }, { opacity: 1, offset: .72 }, { opacity: 0, transform: 'scale(1.06) translateY(-6px)' }],
      { duration: big ? 1200 : 900, easing: 'cubic-bezier(.16,1,.3,1)' });
    if (big) { try { FxCanvas.spawnRing('#fef08a', 260, 7); FxCanvas.burstGold(26); } catch (e) {} }
  }
  function update() {
    mount(); if (!plate) return;
    const on = rushMetaHud && !rushMetaHud.classList.contains('hidden') && state.rushChains > 0;
    plate.style.display = on ? 'block' : 'none';
    if (!on) { lastChains = 0; return; }
    nEl.textContent = state.rushChains; dEl.textContent = state.rushDisp.toLocaleString();
    if (state.rushChains > lastChains) { if (lastChains > 0 && state.rushChains >= 2) stamp(state.rushChains); lastChains = state.rushChains; }
  }
  return { update, stamp };
})();


// =========================================================================
// ★分析用ログ（v9.19）：あらゆる結果を1件ずつ記録し、ファイルに書き出してAIに分析してもらうための仕組み
//   ・実戦ログは端末に自動保存（最新6,000件まで）。テスト中／無限STの記録は別枠（保存されず、書き出し時だけ使う）
//   ・書き出しファイルには「理論値」と「実測との比較」の集計も入る（AIがそのまま読める）
//   ・記録するだけで、抽選や演出には一切関与しない
// =========================================================================
const APP_VERSION = 'v19.23';
const PlayLog = (() => {
  // ★保存方式：IndexedDB に「後ろに足すだけ」（以前は数秒おきにログ全体を書き直していた）。細かいログは90日分、日ごとの集計はずっと残す
  const KEY = 'rezero-oni2:playlog', DKEY = 'rezero-oni2:pldays', SKEY = 'rezero-oni2:plsince', KEEP_MS = 90 * 864e5, NCOL = 19, FB_CAP = 6000;
  let test = [], timer = null, pending = [], nReal = 0, idb = null, mem = [], days = {}, daysDirty = false;
  let since = +(localStorage.getItem(SKEY) || 0) || Date.now(); try { localStorage.setItem(SKEY, String(since)); } catch (e) {}
  try { days = JSON.parse(localStorage.getItem(DKEY) || '{}') || {}; } catch (e) { days = {}; }
  const jk = (t) => { const d = new Date(t + 9 * 3600e3); return d.getUTCFullYear() + String(d.getUTCMonth() + 1).padStart(2, '0') + String(d.getUTCDate()).padStart(2, '0'); };
  // 日ごとの集計（列は records.js の PS_COLS と同じ順）
  function sumAdd(e) {
    if (!e || !e.t) return;
    const k = jk(e.t), a = days[k] || (days[k] = new Array(NCOL).fill(0)); while (a.length < NCOL) a.push(0);
    if (e.k === 'N') { const g = e.gap | 0; a[0]++; a[1] += g; if (e.h === '3000_RUSH') a[2]++; else if (e.h === '1500_RUSH') a[3]++; else a[4]++; if (g > 500) a[14]++; if (g > 1000) a[15]++; if (g > 1500) a[16]++; if (g > 2000) a[17]++; if (g > a[18]) a[18] = g; }
    else if (e.k === 'R' || e.k === 'I') { const b = e.bt; if (b === 'BONUS_6000') a[5]++; else if (b === 'BONUS_1500') a[6]++; else if (b === 'BONUS_300') a[7]++; else a[8]++; }
    else if (e.k === 'W') { a[5]++; a[13]++; }
    else if (e.k === 'E') a[9]++;
    else if (e.k === 'F') { a[10]++; a[11] += (e.ch | 0); }
    else if (e.k === 'RS' && e.prev === 'BONUS_6000') a[12]++;
    daysDirty = true;
  }
  function saveDays() { if (!daysDirty) return; daysDirty = false; try { const ks = Object.keys(days).sort(); while (ks.length > 3000) delete days[ks.shift()]; localStorage.setItem(DKEY, JSON.stringify(days)); } catch (e) {} }
  const req = (r) => new Promise((res, rej) => { r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
  function openDb() {
    return new Promise(res => {
      try {
        const r = indexedDB.open('rezero-oni2-playlog', 1);
        r.onupgradeneeded = () => { const db = r.result; if (!db.objectStoreNames.contains('ev')) db.createObjectStore('ev', { autoIncrement: true }).createIndex('t', 't'); };
        r.onsuccess = () => res(r.result); r.onerror = () => res(null); r.onblocked = () => res(null);
      } catch (e) { res(null); }
    });
  }
  function putMany(arr) {
    return new Promise((res, rej) => {
      if (!idb || !arr.length) return res();
      try { const tx = idb.transaction('ev', 'readwrite'), st = tx.objectStore('ev'); arr.forEach(e => st.add(e)); tx.oncomplete = () => res(); tx.onerror = () => rej(tx.error); tx.onabort = () => rej(tx.error); } catch (e) { rej(e); }
    });
  }
  async function getFrom(t0) {
    if (!idb) return mem.filter(e => e.t >= t0);
    try { return await req(idb.transaction('ev').objectStore('ev').index('t').getAll(IDBKeyRange.lowerBound(t0))); } catch (e) { return []; }
  }
  function prune() {
    if (!idb) return;
    try { const tx = idb.transaction('ev', 'readwrite'); const cur = tx.objectStore('ev').index('t').openCursor(IDBKeyRange.upperBound(Date.now() - KEEP_MS)); cur.onsuccess = () => { const c = cur.result; if (c) { c.delete(); c.continue(); } }; } catch (e) {}
  }
  const ready = openDb().then(async db => {
    idb = db;
    let old = null; try { old = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) {}
    const oldEv = (old && Array.isArray(old.ev)) ? old.ev : [];
    if (old && old.since) { since = Math.min(since, old.since); try { localStorage.setItem(SKEY, String(since)); } catch (e) {} }
    if (!localStorage.getItem(DKEY + ':mig')) { oldEv.forEach(sumAdd); saveDays(); try { localStorage.setItem(DKEY + ':mig', '1'); } catch (e) {} }   // 今までのログも日ごとの集計に反映
    if (!idb) { mem = oldEv.slice(-FB_CAP); nReal = mem.length; return; }
    if (oldEv.length) { try { await putMany(oldEv); localStorage.removeItem(KEY); } catch (e) {} }   // 今までのログを引き継ぐ
    prune();
    try { nReal = await req(idb.transaction('ev').objectStore('ev').count()); } catch (e) {}
  });
  const isTest = () => (typeof TestMode !== 'undefined' && TestMode.active) || infiniteRushMode;
  function flushPend() {
    timer = null;
    const batch = pending.splice(0);
    if (batch.length) {
      if (idb) putMany(batch).catch(() => {});
      else { mem.push(...batch); if (mem.length > FB_CAP) mem.splice(0, mem.length - FB_CAP); try { localStorage.setItem(KEY, JSON.stringify({ since, ev: mem })); } catch (e) {} }
    }
    saveDays();
  }
  function add(k, o) {
    const e = Object.assign({ k, t: Date.now() }, o || {});
    if (isTest()) { test.push(e); if (test.length > 20000) test.splice(0, 2000); return; }
    sumAdd(e); pending.push(e); nReal++;
    if (!timer) timer = setTimeout(() => ready.then(flushPend), 5000);
  }
  window.addEventListener('pagehide', () => { if (timer) { clearTimeout(timer); flushPend(); } });
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden' && timer) { clearTimeout(timer); flushPend(); } });
  const dayStr = (k) => days[k] ? days[k].slice(0, NCOL).map(x => Math.max(0, Math.round(x)) || 0).join(',') : '';

  // 高速シミュレーション（演出なし）。実機どおり：残保留4個→ST計144回転・判定窓はSPEC.WEDDING_WINDOW。出力は実戦ログと同じ形式
  function simulate(n) {
    const ev = [], p = SPEC.ST_PROB, geo = (q) => Math.floor(Math.log(1 - Math.random()) / Math.log(1 - q)) + 1;
    let t = 0;
    const push = (k, o) => ev.push(Object.assign({ k, t: t++ }, o));
    for (let i = 0; i < n; i++) {
      const gap = geo(SPEC.NORMAL_PROB), r = Math.random();
      const h = r < SPEC.H_3000_RUSH ? '3000_RUSH' : r < SPEC.RUSH_ENTRY ? '1500_RUSH' : '1500_NORM';
      push('N', { gap, h });
      if (h === '1500_NORM') continue;
      let prev = h === '3000_RUSH' ? 'INIT_3000' : 'INIT_1500', ch = 1, n6 = 0, wed = 0, disp = h === '3000_RUSH' ? 3000 : 1500;
      for (;;) {
        const pos = geo(p);                                  // ST内で最初に当たる回転（1〜4=残保留）
        const hit = pos <= SPEC.ST_TOTAL;
        const bt = hit ? drawRushBonusType() : null;
        const wedWin = prev === 'BONUS_6000' ? SPEC.WEDDING_WINDOW : SPEC.ST_RESERVE;      // 6000直後だけ判定窓（先読み10保留連）
        const wedNow = hit && prev === 'BONUS_6000' && bt === 'BONUS_6000' && pos <= wedWin;
        const rsIdx = (pos <= SPEC.ST_RESERVE || wedNow) ? pos : 0;
        const initRun = String(prev).startsWith('INIT');     // ★v17.02 RUSH1周目は保留連扱いにしない（ふつうのST当たり）
        if (prev === 'BONUS_6000' || (pos <= SPEC.ST_RESERVE && !initRun)) push('RS', { prev, idx: rsIdx, bt: rsIdx ? bt : null });
        if (!hit) break;
        ch++;
        if (bt === 'BONUS_6000') { n6++; disp += 6000; } else if (bt === 'BONUS_1500') disp += 1500; else if (bt === 'BONUS_300') disp += 300;
        if (wedNow) { wed++; push('W', {}); }
        else if (pos <= SPEC.ST_RESERVE && !initRun && bt !== 'RESTART' && Math.random() < SPEC.HORYUREN_NOTICE_RATE) push('I', { bt, idx: pos });
        else push('R', { bt, st: pos, ch });
        prev = bt;
      }
      push('F', { ch, n6000: n6, wed, disp });
    }
    return ev;
  }

  function analyze(ev) {
    const c = (k) => ev.filter(e => e.k === k);
    const N = c('N'), RS = c('RS'), R = c('R'), I = c('I'), W = c('W'), F = c('F'), P = c('P');
    const spans = N.reduce((a, e) => a + (e.gap || 0), 0);
    const split = (arr, f) => arr.reduce((m, e) => { const k = f(e); m[k] = (m[k] || 0) + 1; return m; }, {});
    const hits = R.concat(I).concat(W.map(() => ({ bt: 'BONUS_6000' })));
    const bt = split(hits, e => e.bt || 'RESTART');
    const rs6 = RS.filter(e => e.prev === 'BONUS_6000');
    const stPos = R.filter(e => typeof e.st === 'number' && e.st > SPEC.ST_RESERVE);
    const pPer = 1 - Math.pow(1 - SPEC.ST_PROB, SPEC.WEDDING_WINDOW);
    const sum = (a, f) => a.reduce((x, e) => x + (f(e) || 0), 0);
    return {
      初当たり: { 件数: N.length, 総回転: spans, 平均ハマり: N.length ? +(spans / N.length).toFixed(1) : null, 理論ハマり: +(1 / SPEC.NORMAL_PROB).toFixed(1),
        種別: split(N, e => e.h), 理論割合: { '3000_RUSH': SPEC.H_3000_RUSH, '1500_RUSH': SPEC.H_1500_RUSH, '1500_NORM': SPEC.H_1500_NORM } },
      RUSH中の当選: { 件数: hits.length, 種別: bt, 理論割合: { BONUS_6000: SPEC.R_6000, BONUS_1500: SPEC.R_1500, BONUS_300: SPEC.R_300, RESTART: SPEC.R_RESTART },
        'ST内5〜144回転目での当選件数': stPos.length },
      ウェディング: { '6000直後の判定回数': rs6.length, 成立: W.length, 実測確率: rs6.length ? +(W.length / rs6.length).toFixed(4) : null,
        理論確率: +(pPer * SPEC.R_6000).toFixed(4), 判定窓: SPEC.WEDDING_WINDOW },
      RUSH終了: { 件数: F.length, 平均連チャン: F.length ? +(sum(F, e => e.ch) / F.length).toFixed(2) : null, '6000合計': sum(F, e => e.n6000), '総出玉': sum(F, e => e.disp),
        ウェディング合計: sum(F, e => e.wed) },
      プレミア演出: split(P, e => e.id)
    };
  }

  const guide = '【読み方】events は時系列。k=N:初当たり(gap=ハマり回転,h=種別,rot=回転率(テスト中だけ),bare=先バレ,ochi/whale/sp/short=演出フラグ) / RS:6000直後または残保留内の当選判定(prev=直前の当選,idx=何個目で当たったか0=なし,bt=当選種) / '
    + 'R:ST中の当選(bt,st=STの何回転目,ch=連チャン目,sak=レム先バレ) / I:残保留で即連荘 / W:ウェディング成立 / E:STが尽きた(rev=復活の当選) / F:RUSH終了(ch,n6000,wed,disp,net) / P:プレミア演出を見た(id) / T:信頼度表示。'
    + ' analysis に「理論値との比較」の集計あり。ST内当選確率=1/99.9、6000=25%・1500=55%・300=6%・RESTART=14%。';
  // 書き出す範囲：range = 1(今日) / 7 / 30 / 0(全部)
  const fromOf = (range) => { if (!range) return 0; const d = new Date(Date.now() + 9 * 3600e3); d.setUTCHours(0, 0, 0, 0); return d.getTime() - 9 * 3600e3 - (range - 1) * 864e5; };
  function extra(ev, from) {
    const N = ev.filter(e => e.k === 'N'), p = SPEC.NORMAL_PROB;
    const big = {}; [1000, 1500, 2000].forEach(g => { const n = N.filter(e => (e.gap | 0) > g).length; big[`${g}回転超え`] = { 実測: n, 理論: +(N.length * Math.pow(1 - p, g)).toFixed(1) }; });
    const cols = ['初当たり', 'ハマり合計', '3000R', '1500R', '1500通常', 'RUSH中6000', 'RUSH中1500', 'RUSH中300', 'RUSH中再始動', 'ST終了', 'RUSH数', '連チャン合計', '6000直後判定', 'ウェディング', '500超', '1000超', '1500超', '2000超', '最大ハマり'];
    const fromK = from ? jk(from) : '0';
    const daily = Object.keys(days).filter(k => k >= fromK).sort().map(k => {
      const a = days[k], o = { 日付: `${k.slice(0, 4)}/${k.slice(4, 6)}/${k.slice(6)}` }; cols.forEach((c, i) => { o[c] = a[i] || 0; });
      o['初当たり確率'] = a[0] ? `1/${(a[1] / a[0]).toFixed(1)}` : '-';
      const hits = a[5] + a[6] + a[7] + a[8]; o['ST継続率'] = (hits + a[9]) ? `${(100 * hits / (hits + a[9])).toFixed(1)}%（理論76.5%）` : '-';
      return o;
    });
    return { 大ハマり: big, 日別: daily };
  }
  async function pack(source, range = 0) {
    let ev;
    if (source === 'sim') ev = simulate(PlayLog._simN);
    else if (source === 'test') ev = test;
    else { await ready; flushPend(); await new Promise(r => setTimeout(r, 120)); ev = (await getFrom(fromOf(range))).concat(pending); ev.sort((a, b) => a.t - b.t); }
    const an = analyze(ev);
    if (source === 'real') Object.assign(an, extra(ev, fromOf(range)));
    return {
      format: 'rezero-oni2-playlog', appVersion: APP_VERSION, source, range: source === 'real' ? (range ? `${range}日` : '全部（最大90日）') : null,
      exportedAt: new Date().toISOString(), timezone: 'Asia/Tokyo', since: source === 'real' ? since : null,
      spec: { NORMAL_PROB: SPEC.NORMAL_PROB, ST_PROB: SPEC.ST_PROB, ST_TOTAL: SPEC.ST_TOTAL, ST_RESERVE: SPEC.ST_RESERVE, WEDDING_WINDOW: SPEC.WEDDING_WINDOW, R_6000: SPEC.R_6000, R_1500: SPEC.R_1500, R_300: SPEC.R_300, R_RESTART: SPEC.R_RESTART,
        H_3000_RUSH: SPEC.H_3000_RUSH, H_1500_RUSH: SPEC.H_1500_RUSH, H_1500_NORM: SPEC.H_1500_NORM },
      note: source === 'test' ? 'テストモード中の記録（強制当選等を含む。統計には使わないこと）' : source === 'sim' ? 'エンジンのみの高速シミュレーション（演出なし）' : '実戦の記録',
      howToRead: guide + ' analysis.日別 は日ごとの集計（細かいログが消えた日も残る）、analysis.大ハマり は理論値つき。G:称号を取った(id)。titles は今までに取った称号の一覧。', analysis: an,
      titles: source === 'real' ? (() => { try { return Records.titleSnapshot(); } catch (e) { return null; } })() : null, events: ev
    };
  }
  async function exportFile(source, { share = false, range = 0 } = {}) {
    const obj = await pack(source, range), name = `rezero-oni2-${source}${source === 'real' ? (range ? '-' + range + 'd' : '-all') : ''}-${new Date().toISOString().slice(0, 16).replace(/[-:T]/g, '')}.json`;
    const blob = new Blob([JSON.stringify(obj)], { type: 'application/json' });
    if (share && navigator.canShare) {
      try { const f = new File([blob], name, { type: 'application/json' }); if (navigator.canShare({ files: [f] })) { await navigator.share({ files: [f], title: 'リゼロ鬼がかり2 分析用データ' }); return { name, n: obj.events.length, shared: true }; } } catch (e) {}
    }
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 4000);
    return { name, n: obj.events.length, shared: false };
  }
  const counts = () => ({ real: nReal, test: test.length, days: Object.keys(days).length });
  const clear = (which) => { if (which === 'test') test = []; };
  return { add, simulate, analyze, pack, exportFile, counts, clear, dayStr, _simN: 10000 };
})();

function notifyHamari(spins, rush = false, is3000 = false) {
  try { Records.noteFirstHit(spins, rush, is3000); } catch (e) {}     // ★v10 称号：連続RUSH突入・連続ハマり・連続早当たり
  try { const r = Records.noteHamari(spins); if (r > 0) showToast(`🕳️ ハマり ${Number(spins).toLocaleString()}回転 → 歴代${r}位に記録`, 3200); } catch (e) {}
}
// ★称号獲得の通知：演出中は出さず、通常時／RUSH待機に戻ってから表示（テスト中・結果画面中は出さない）
setInterval(() => {
  try {
    if (TestMode.active || infiniteRushMode) return;
    if (state.phase !== 'NORMAL' && state.phase !== 'RUSH') return;
    if (resultModal && !resultModal.classList.contains('hidden')) return;
    const nw = Records.checkNewTitles(); if (nw && nw.length) { TitlePop.push(nw); try { nw.forEach(x => PlayLog.add('G', { id: x.id })); } catch (e) {} }     // ★v17.03 称号を取った記録
  } catch (e) {}
}, 1500);
const pmNote = (id) => { try { Records.notePremium(id); } catch (e) {} try { PlayLog.add('P', { id }); } catch (e) {} try { if (state.rushOpen && Array.isArray(state.rushPrem)) state.rushPrem.push(id); } catch (e) {} };   // プレミア演出を見た記録（称号用）＋そのRUSHで出たプレミア（みんなの履歴用）   // プレミア演出を見た記録（称号用）
function enterOnigakariRush(hitSpin, is3000) {
  notifyHamari(hitSpin, true, !!is3000);
  state.rushHits++; state.rushChains = 1; state.rushOpen = true;
  state.rushDisp = is3000 ? SPEC.DISP_3000 : SPEC.DISP_1500;
  state.rushNet = is3000 ? SPEC.NET_3000 : SPEC.NET_1500;
  state.balls += state.rushNet; updateSessionBest(); LiveSlump.record(true);
  state.rush6000Count = 0; state.rushWeddingCount = 0; state.rushHoryurenCount = 0; state.rushRestartCount = 0;
  state.rush1500Count = is3000 ? 0 : 1; state.rush300Count = 0;
  window.__rushT0 = Date.now();
  state.rushIwakanNotes = []; state.rushStartSpin = hitSpin; state.currentSpin = 0; state.excellentFired = false; state.rushPrem = [];
  state.hasVStock = false; state.hasVStockRed = false; state.remSakibareActive = false; state.stLookaheadQueue = []; state.pendingResultRevival = false;
  state.kaworuHidden = null; state.pendingKaworu = null; state.preHead = null; state.preSkip = 0; state.longSb = null; state.ochiSb = false; state.skipResume = false;
  state.rushAya = false; state.rushKwDone = false;

  if (rushMetaHud) rushMetaHud.classList.remove('hidden');
  if (rushModeBar) rushModeBar.classList.remove('hidden');
  if (rushStatusBar) rushStatusBar.classList.remove('hidden');
  setVStockBadge(false);
  state.cmStreak = null; try { OniCM.clear(); } catch (e) {}
  setTimeout(() => { try { if (window.prepWedding && state.phase !== 'NORMAL') window.prepWedding(); } catch (e) {} }, 5000);     // ★v11 ウェディングの画像はRUSHに入ったら裏で先に用意しておく
  const go = () => afterBonusReserveCheck(is3000 ? 'INIT_3000' : 'INIT_1500');
  if (window.__noRushSelect || window.__noRushSelectOnce || typeof RushSelect === 'undefined') { window.__noRushSelectOnce = false; go(); return; }
  state.phase = 'ANIMATING'; setControlMode('BUSY');
  RushSelect.open(state.rushMode || 'onigakari', { autoMs: state.autoMode ? 6000 : 0 }).then(m => { setRushModeUI(m); go(); });   // ★RUSH突入時のRUSHセレクト
}

async function afterBonusReserveCheck(prevType) {
  dropIwAns();
  const tok = ++seqToken;
  // 「最後のシ者」で先に抽選済みの頭があれば使う（skip＝潜伏中に消化済みの回転数。内部確率は変わらない）
  let head = null, skip = 0;
  if (prevType === 'BONUS_6000' && state.preHead) { head = state.preHead; skip = state.preSkip || 0; }
  state.preHead = null; state.preSkip = 0;
  if (!head) head = drawNewStHead(prevType);
  const slots = head.slots;
  let hitSlot = head.hitSlot;

  // ★ウェディング判定窓：6000獲得直後だけ、残保留4個の先（5〜WEDDING_WINDOW回転目）も前倒しで抽選して判定する。
  //   ・6000が当たっていればウェディング（払出は通常の6000と同じ1回分）
  //   ・6000以外の当選は、そのまま通常のST消化キュー(extSlots)に載せて5回転目以降に消化＝内部確率・出玉は不変
  let extSlots = head.extSlots;
  if (TestMode.active && DevForce.wedding && prevType === 'BONUS_6000') {   // テスト専用：ウェディング強制
    DevForce.wedding = false; extSlots = [];
    hitSlot = { hit: true, hitIndex: 1, bonusType: 'BONUS_6000', isReserve: true, remSakibare: false, remPat: 'NORMAL' };
  }
  if (TestMode.active && DevForce.horyu) {     // テスト専用：保留連
    hitSlot = { hit: true, hitIndex: 2, bonusType: DevForce.horyu, isReserve: true, remSakibare: false, remPat: 'NORMAL' };
  }
  const initRun = prevType === 'INIT_1500' || prevType === 'INIT_3000';     // ★v17.02 初当たり直後のRUSH1周目は保留連扱いにしない（告知なし・回数に数えない。ふつうのST当たりとして消化）
  try { if (prevType === 'BONUS_6000' || (hitSlot && hitSlot.isReserve && !initRun)) PlayLog.add('RS', { prev: prevType, idx: hitSlot ? hitSlot.hitIndex : 0, bt: hitSlot ? hitSlot.bonusType : null }); } catch (e) {}
  updateRes4Dots(SPEC.ST_RESERVE);
  state.hasVStock = false; state.hasVStockRed = false; state.remSakibareActive = false; state.stLookaheadQueue = [];
  setVStockBadge(false);

  try {
    if (hitSlot && !initRun) {
      // ★残保留6,000連荘 → 0.85秒だけST＆BGMが始まって油断した瞬間に全画面暗転 WEDDING 12,000!!★
      if (prevType === 'BONUS_6000' && hitSlot.bonusType === 'BONUS_6000') {
        state.rushHoryurenCount++;
        state.reserveQueue = []; state.stRemaining = SPEC.ST_TOTAL;
        state.phase = 'RUSH'; setControlMode('BUSY');
        clearVisualEffects(); setActiveScene('rush-idle'); applyRushModeVisuals(); updateStatsUI();
        await wait(850, tok);

        state.phase = 'ANIMATING';
        await playWeddingLeadIn(tok);
        await playWedding12000Cinema(tok);

        hideFullscreenOverlay();
        state.rushChains++; state.rush6000Count++; state.rushWeddingCount++;
        state.rushDisp += SPEC.DISP_6000; state.rushNet += SPEC.NET_6000; state.balls += SPEC.NET_6000;
        try { Records.noteWedding({ disp: state.rushDisp, chains: state.rushChains, v: window.lastWedVariant }); } catch (e) {}
        try { if (Array.isArray(state.rushPrem) && window.lastWedVariant != null) state.rushPrem.push('wv' + window.lastWedVariant); } catch (e) {}
        try { PlayLog.add('W', { v: window.lastWedVariant == null ? null : window.lastWedVariant, ch: state.rushChains }); } catch (e) {}
        if (window.lastWedVariant === 4) state.rushAya = true;     // ★綾波の余韻：このRUSHが終わるまで
        updateSessionBest(); LiveSlump.record(true); updateStatsUI();
        afterBonusReserveCheck('BONUS_6000');
        return;
      }

      if (hitSlot.bonusType !== 'RESTART') {
        const fHr = TestMode.active && DevForce.horyu; DevForce.horyu = null;
        if (Math.random() < SPEC.HORYUREN_NOTICE_RATE || fHr) {
          state.rushHoryurenCount++; state.reserveQueue = [];
          state.phase = 'ANIMATING'; setControlMode('BUSY'); BgmEngine.cut();
          const isB6 = hitSlot.bonusType === 'BONUS_6000', isB300 = hitSlot.bonusType === 'BONUS_300';
          const f2h = !!(window.Fx2 && Fx2.on());
          if (f2h) await Fx2.horyu(tok); else await wait(520, tok);

          if (f2h && !isB6) {     // ★v19 「保留連」の帯のあと、ふだんと同じ 1500／300 の画面をもう一度出す（虹の画面は使わない）
            showRushFace(hitSlot.bonusType, state.rushMode); triggerLamp('gold', `残保${hitSlot.hitIndex}連!!`);
            await wait(isB300 ? 1200 : 1280, tok); setSunburst(false); setBonusSceneBackdrop(null);
          } else {
          StudioAudio.playFile('niji'); setAmbientBg('rainbow'); setSunburst(true);
          triggerLamp('rainbow', `残保${hitSlot.hitIndex}連!!`); FxCanvas.burstRainbow(68);
          const label = isB6 ? '超・鬼がかり 6,000 BONUS!!' : isB300 ? '鬼がかり 300 BONUS!!' : '鬼がかり 1,500 BONUS!!';
          if (isB6) StudioAudio.play6000Fanfare(false);
          else if (isB300) StudioAudio.play300Sound();
          else StudioAudio.play1500Jackpot(true);

          showFullscreenOverlay({
            mode: 'rainbow', sub: `保留連!!（残保留${hitSlot.hitIndex}個目）`, main: label,
            logoKey: isB6 ? get6000LogoKey(state.rushMode) : (isB300 ? 'rezeroPurple' : 'rezeroChain'), premia: isB6,
            extra: '大当り直後の奇跡の連荘!!'
          });
          await wait(1750, tok); hideFullscreenOverlay();
          }

          try { PlayLog.add('I', { bt: hitSlot.bonusType, idx: hitSlot.hitIndex }); } catch (e) {}
          if (isB6) { state.rushChains++; state.rush6000Count++; state.rushDisp += SPEC.DISP_6000; state.rushNet += SPEC.NET_6000; state.balls += SPEC.NET_6000; }
          else if (!isB300) { state.rushChains++; state.rush1500Count++; state.rushDisp += SPEC.DISP_1500; state.rushNet += SPEC.NET_1500; state.balls += SPEC.NET_1500; }
          else { state.rushChains++; state.rush300Count++; state.rushDisp += SPEC.DISP_300; state.rushNet += SPEC.NET_300; state.balls += SPEC.NET_300; }
          updateSessionBest(); LiveSlump.record(true); updateStatsUI();
          afterBonusReserveCheck(hitSlot.bonusType);
          return;
        } else if (Math.random() < 0.55) {
          state.phase = 'ANIMATING'; setControlMode('BUSY'); BgmEngine.cut();
          // 青V(300以上)は300当選のほか、6000当選の一部(約35%)でも出る：その場合は当選時に300→6000へすぐ昇格
          const blue6000 = hitSlot.bonusType === 'BONUS_6000' && Math.random() < 0.35;
          const isRed = hitSlot.bonusType !== 'BONUS_300' && !blue6000;
          await playVStockNotice({ isRed, token: tok });
          state.hasVStock = true; state.hasVStockRed = isRed; state.vStockBlue6000 = blue6000;
          setVStockBadge(true, isRed);
        }
      }
    }

    state.reserveQueue = skip > 0 ? slots.slice(skip) : slots; updateRes4Dots(state.reserveQueue.length);
    state.stLookaheadQueue = skip > slots.length ? extSlots.slice(skip - slots.length) : extSlots;      // 判定窓で前倒し抽選した5回転目以降（6000以外の当選を含む）をそのまま消化
    state.stRemaining = SPEC.ST_TOTAL - skip;
    // ★v19 Re:ady → GO!：突入・Re:Start・6000のあとだけ。重ねて出すだけで、操作は待たせない（★v19.07 手動でも、出ている間から回せる）
    if (window.Fx2 && Fx2.on()) {
      const gold = !!(hitSlot && !initRun && hitSlot.bonusType !== 'RESTART' && (state.hasVStock || Math.random() < 0.5));     // 保留の中に当たりがある時だけ、金になることがある
      setTimeout(() => { if (tok === seqToken && state.phase === 'RUSH') Fx2.readyGo(prevType, { gold }); }, 0);
    }
    state.phase = 'RUSH';
    state.rgGap = prevType === 'BONUS_1500' || prevType === 'BONUS_300' ? 0 : 700;
    clearVisualEffects(); setActiveScene('rush-idle'); applyRushModeVisuals(); setControlMode('RUSH'); state.rgGap = 0; updateStatsUI();
  } catch (e) {}
}

function applyRushModeVisuals() {
  // 予告・演出で付いた虹の縁／揺れ／プレミア枠がRUSH通常画面に残らないよう、ここで必ず掃除する
  lcdFrame.classList.remove('fx-gold', 'fx-rainbow', 'shake-burst', 'shake-intense', 'shake-mid', 'bonus-theme-brain', 'bonus-theme-rem', 'aya-bonus');
  try { AyaAfter.set(!!state.rushAya && state.phase === 'RUSH'); } catch (e) {}
  if (state.phase !== 'RUSH') return;
  try { setPremiaFrame(false); setSunburst(false); } catch (e) {}
  syncRushStages(); BgmEngine.resume(state.rushMode);

  if (state.rushMode === 'onigakari') {
    FxCanvas.setAmbient('none'); setAmbientBg('rush'); setCabinetGlow('gold'); setYakumonoColor('gold');
    lcdFrame.classList.add('fx-gold'); 
    updateReserveSlots('NORMAL'); randomOniMissReels(false);
  } else if (state.rushMode === 'brain') {
    FxCanvas.setAmbient('none'); setAmbientBg('brain'); setCabinetGlow('idle'); setYakumonoColor('white');
    
    updateReserveSlots('BRAIN'); setBrainPeteLevel(0, { withFlash: false }); setBrainTextSwarm(0); setBrainButtonState('idle');
    randomBrainMissReels(false);
  } else {
    FxCanvas.setAmbient('none'); setAmbientBg('rem'); 
    if (!state.remSakibareActive) {
      setCabinetGlow('idle'); setYakumonoColor('white');
      updateReserveSlots('NORMAL'); setRemLampVisual('idle', { bringFront: false });
    }
    randomRemMissReels(false);
  }
}

function spinRushOnce() {
  if (state.phase !== 'RUSH' || state.stRemaining <= 0) return null;
  if (!infiniteRushMode) state.stRemaining--;
  else state.stRemaining = SPEC.ST_TOTAL;

  if (state.rushMode === 'onigakari') randomOniMissReels(state.autoMode !== null || handleActive);
  else if (state.rushMode === 'rem') randomRemMissReels(state.autoMode !== null || handleActive);
  else if (state.rushMode === 'brain') randomBrainMissReels(state.autoMode !== null || handleActive);
  // ★鬼チャンス目の連続（金鬼）：1回転ごとに次の鬼へ。続きが無ければ止まっていた鬼を消す
  if (state.cmStreak) { state.cmStreak.pos++; if (state.cmStreak.pos >= state.cmStreak.seq.length || state.rushMode !== 'onigakari') state.cmStreak = null; }
  if (!state.cmStreak) { try { OniCM.clear(); } catch (e) {} }

  // ★最後のシ者：当たりを潜伏中。ここで消化している回転は、実は「次のSTの最初の数回転」（ハズレ）。見た目はST残りの消化
  if (state.kaworuHidden) {
    if (!infiniteRushMode && state.stRemaining <= 0) return { type: 'ST_END', kaworu: true, akirame: !!state.kaworuHidden.akirame, revival: 'BONUS_6000' };
    return { type: 'MISS', teaser: null };
  }
  let slot = null;
  if (state.reserveQueue.length > 0) {
    slot = state.reserveQueue.shift();
    updateRes4Dots(state.reserveQueue.length);
    if (slot.hit) { state.vPromoNow = !!(state.hasVStock && state.vStockBlue6000 && slot.bonusType === 'BONUS_6000'); state.vStockBlue6000 = false; state.reserveQueue = []; if (state.hasVStock) { state.hasVStock = false; state.hasVStockRed = false; setVStockBadge(false); } }
  } else {
    fillStLookaheadQueue(1);
    slot = state.stLookaheadQueue.shift();
    if (state.stRemaining > 0) fillStLookaheadQueue();
  }

  if (TestMode.active && DevForce.nextRushHit) {            // テスト専用：次の当選を強制
    slot = { hit: true, bonusType: DevForce.nextRushHit, isReserve: false, remSakibare: false, remPat: 'NORMAL' };
    DevForce.nextRushHit = null; state.reserveQueue = []; state.stLookaheadQueue = [];
    if (state.hasVStock) { state.hasVStock = false; state.hasVStockRed = false; setVStockBadge(false); }
  }

  // ★最後のシ者（超超プレミア）：RUSH累計払出3万発以上で、ST残り10回転以内に6000が当たったら当たりを潜伏し、結果画面→「通常時へ戻る」で復活
  //   内部確率は不変：潜伏中の回転は「新しいSTの最初のk回転(ハズレ確定分)」として消化し、復活後の残りは144−k。先頭にk回転以内の当選／6000があれば潜伏せず通常どおり
  const kwElig = !!(slot && slot.hit && slot.bonusType === 'BONUS_6000' && !infiniteRushMode && state.stRemaining < SPEC.KAWORU_LAST
      && (state.rushDisp >= SPEC.KAWORU_DISP || (TestMode.active && DevForce.kaworu)));
  const litRem = !!(slot && slot.remSakibare && state.stRemaining > 0);     // ★v19 もうレムの先バレが光っている当たりは、隠さずそのまま当てる（光ったのにハズレに見えないように）
  if (kwElig) {
    DevForce.kaworu = false;
    const head = drawNewStHead('BONUS_6000'), k = state.stRemaining;
    const eh = head.extSlots.find(x => x.hit);
    if (!litRem && !head.hitSlot && !(eh && eh.hitIndex <= k)) {
      state.kaworuHidden = { head, k };
      state.stLookaheadQueue = []; state.reserveQueue = []; state.remSakibareActive = false;
      if (state.hasVStock) { state.hasVStock = false; state.hasVStockRed = false; setVStockBadge(false); }
      if (k <= 0) return { type: 'ST_END', kaworu: true, revival: 'BONUS_6000' };
      return { type: 'MISS', teaser: null };
    }
    state.preHead = head; state.preSkip = 0;     // 潜伏しない場合も、抽選済みの頭をそのまま使う（引き直さない）
  } else if (slot && slot.hit && slot.bonusType === 'BONUS_6000' && !infiniteRushMode && state.stRemaining < SPEC.AKIRAME_LAST) {
    // ★諦め注意：ラスト3回転の6000は当たりを隠してハズレのまま回し、結果画面のあとで「諦め注意!!」から6000で復活（最後のシ者と同じ仕組み・内部確率は不変）
    const head = drawNewStHead('BONUS_6000'), k = state.stRemaining;
    const eh = head.extSlots.find(x => x.hit);
    const forced = TestMode.active && DevForce.akirame; DevForce.akirame = false;
    if (k <= 0 || forced || (!litRem && !head.hitSlot && !(eh && eh.hitIndex <= k))) {
      state.kaworuHidden = { head, k, akirame: true };
      state.stLookaheadQueue = []; state.reserveQueue = []; state.remSakibareActive = false; state.cmStreak = null;
      if (state.hasVStock) { state.hasVStock = false; state.hasVStockRed = false; setVStockBadge(false); }
      if (k <= 0) return { type: 'ST_END', kaworu: true, akirame: true, revival: 'BONUS_6000' };
      return { type: 'MISS', teaser: null };
    }
    state.preHead = head; state.preSkip = 0;
  }

  // ★v10 遠い所で決めたレム点灯：遠い先バレに回らなかったものは、いつも通り4回転以内に入ったら点灯
  if (state.rushMode === 'rem' && slot && !slot.hit) {
    const j = state.stLookaheadQueue.findIndex(s => s.hit && s.remDefer);
    if (j >= 0 && j <= 3) { const t = state.stLookaheadQueue[j]; t.remSakibare = true; t.remPat = t.remDefer.pat; delete t.remDefer; triggerRemSakibareBack({ is6000: t.bonusType === 'BONUS_6000', pat: t.remPat, countdownSpins: j }); }
  }
  if (state.rushMode === 'rem' && state.remSakibareActive && !slot.hit) {
    const idx = state.stLookaheadQueue.findIndex(s => s.hit && s.remSakibare);
    if (idx >= 0) {
      const target = state.stLookaheadQueue[idx];
      const is6 = target.bonusType === 'BONUS_6000' && REM6_PATS.includes(target.remPat);
      if (idx >= 0 && idx <= 3) updateReserveSlots('NORMAL', is6 ? 'RAINBOW' : 'REM_CYAN', idx);
    }
  }

  if (slot && slot.hit && !infiniteRushMode && state.stRemaining <= 0 && slot.bonusType !== 'RESTART') {
    // ST最終回転での実当選：結果画面を挟んで「復活」として獲得（当選・出玉は通常と同じ）
    state.stLookaheadQueue = []; state.reserveQueue = []; state.remSakibareActive = false;
    if (slot.bonusType === 'BONUS_6000') {      // 最終回転の6000はすべて「諦め注意」（最後のシ者の条件で隠せなかった時も）
      state.kaworuHidden = { head: state.preHead || drawNewStHead('BONUS_6000'), k: 0, akirame: true }; state.preHead = null; state.preSkip = 0;
      return { type: 'ST_END', kaworu: true, akirame: true, revival: 'BONUS_6000' };
    }
    return { type: 'ST_END', revival: slot.bonusType };
  }

  if (slot && slot.hit) {
    state.stLookaheadQueue = [];
    const fromSakibare = !!slot.remSakibare; state.remSakibareActive = false;
    const lastRe = !infiniteRushMode && state.stRemaining <= 0 && slot.bonusType === 'RESTART';     // ★v16 ST最終回転のRe:Start（称号「Re:」）
    return { type: slot.bonusType, fromRemSakibare: fromSakibare, remPat: slot.remPat, cmSudden: slot.cmSudden || null, lastRe };
  }

  if (!infiniteRushMode && state.stRemaining <= 0) return { type: 'ST_END' };
  if (state.longSb) return { type: 'MISS', teaser: null };     // ★v10 遠い先バレ中は、ほかの予告を出さない
  if (state.ochiSb) return { type: 'MISS', teaser: null };     // 先バレの落ちブルが出たあとは、当たりまで何も出さない
  { const lt = tryLongSb(); if (lt) return lt; }
  // ★v19.20 先バレの落ちブル：1〜4回転先に6000がある時だけ、回っている途中でボタンが落ちる（6000濃厚）。レム告知では、点灯のあとに落ちる
  if (!infiniteRushMode && !state.skipping && !state.rushCustNoNotice && !state.cmStreak && !state.kaworuHidden && !state.reserveQueue.length && window.Fx2 && Fx2.on()) {
    const i = state.stLookaheadQueue.findIndex(s => s.hit), s = state.stLookaheadQueue[i];
    if (s && s.bonusType === 'BONUS_6000' && i >= 1 && i <= 4 && !s.remDefer && !s.longSb && i < state.stRemaining - SPEC.KAWORU_LAST) {
      if (s.ochiAt == null) s.ochiAt = Math.random() < OCHI_SB ? 1 + Math.floor(Math.random() * 4) : 0;
      if (i <= s.ochiAt) { state.ochiSb = true; return { type: 'MISS', teaser: 'OCHI_SB' }; }
    }
  }
  // ★Excellent予告（超プレミア）：RUSH残り50回以下で、先読みで確定している「6000」当選(死に戻り以外)が4回転以内にある時、その6000ごとに2%だけ（全6000の約0.4%＝約1/300ラッシュ。一番出やすいウェディングより少し珍しい）（1つの6000につき抽選は1回）
  if (!state.excellentFired && !infiniteRushMode && state.stRemaining <= 50 && state.stRemaining >= 1) {     // ★v10 全モードで出る
    const i6 = state.stLookaheadQueue.findIndex((s, i) => s.hit && s.bonusType === 'BONUS_6000' && i <= 4 && i < state.stRemaining - 1);
    if (i6 >= 0 && !state.stLookaheadQueue[i6].exRolled) {
      state.stLookaheadQueue[i6].exRolled = true;
      if (Math.random() < 0.02) { state.excellentFired = true; return { type: 'MISS', teaser: 'EXCELLENT' }; }
    }
  }
  if (state.rushCustNoNotice || state.rushMode === 'rem') return { type: 'MISS', teaser: null };
  // ★鬼図柄（銅・銀・金・鬼がかり6000）：1回転に1個ずつ 左→右→中 に止まり、同じ鬼が3つ揃えば当たり（数字は揃え直さない）
  //   始まりは「2回転先に当たりがある時」か、ガセ（1個か2個で止まる）。ガセの割合は、1個目・2個目の期待度に合わせて逆算
  //   期待度：銅 1個15%・2個35%／銀 25%・50%／金 40%・65%／6000 30%・50%（6000が3つ揃えば6000）
  if (state.rushMode === 'onigakari') {
    if (state.cmStreak) return { type: 'MISS', teaser: 'ONI_CM_STREAK' };
    const q = state.stLookaheadQueue;
    if (state.reserveQueue.length === 0 && state.stRemaining > 12 && q[0] && !q[0].hit && q[1]) {
      if (q[1].hit && q[1].bonusType !== 'RESTART' && !q[1].cmRolled) {
        q[1].cmRolled = true;
        const is6 = q[1].bonusType === 'BONUS_6000', r = Math.random();
        const kind = (is6 && r < 0.03) ? '6000' : (r2 => r2 < 0.03 ? 'bronze' : r2 < 0.055 ? 'silver' : r2 < 0.07 ? 'gold' : null)(Math.random());
        if (kind && Math.random() < 0.15) { q[1].cmSudden = kind; }     // ★v11 突発の鬼図柄（鬼図柄で当たる分の15%）：当たりの回転で3つが一気に揃う
        else if (kind) { state.cmStreak = { seq: [kind, kind, kind], pos: 0, hit: true, sb: Math.random() < 0.3 }; return { type: 'MISS', teaser: 'ONI_CM_STREAK' }; }     // sb：1個ごとに先バレ音（当たりの3割）
      } else if (!q[1].hit && !state.skipping) {     // ★v11 スキップ中はガセの鬼図柄を出さない
        let r = Math.random();
        for (const [k, g1, g2] of CM_GASE) {
          if (r < g1) { state.cmStreak = { seq: [k], pos: 0, hit: false }; return { type: 'MISS', teaser: 'ONI_CM_STREAK' }; }
          r -= g1;
          if (r < g2) { state.cmStreak = { seq: [k, k], pos: 0, hit: false }; return { type: 'MISS', teaser: 'ONI_CM_STREAK' }; }
          r -= g2;
        }
      }
    }
  }

  let teaser = null;
  if (state.rushMode === 'brain') {
    const r = Math.random();
    if (r < 0.003) teaser = 'BRAIN_HANDS_GAZE'; else if (r < 0.012) teaser = 'BRAIN_NOGA_GAZE';     // ★v19 ガセを約1/3に（3.8%→1.2%）
  } else if (state.rushMode === 'onigakari') {
    // ★v9.30 ハズレ時の予告。当たり時に出す割合から逆算して、本家の信頼度に合わせてある
    //   点滅保留 約35%／特殊点滅 約35%（当たれば6000）／アルヒューマ 約30%
    const r = Math.random();
    // ★v19 テンポのため、ガセを約1/3に（1.66%→0.5%）。当たりの確率は同じで、出た時の期待度が上がる
    if (r < 0.0015) teaser = 'ONI_CD_GAZE'; else if (r < 0.0035) teaser = 'ONI_TENPAI_GAZE';
    else if (r < 0.0042) teaser = holdOff() ? null : 'ONI_BLINK_GAZE';
    else if (r < 0.0045) teaser = holdOff() ? null : 'ONI_BLINK_SP_GAZE';
    else if (r < 0.0050) teaser = 'ONI_ARU_GAZE1';     // 刺さって終わる短い方だけ
  }
  if (TestMode.active && DevForce.missFx) { teaser = DevForce.missFx; DevForce.missFx = null; }   // テスト専用
  // ★v19 信頼度を出すだけのガセ（TRUST_GAZE）は廃止。信頼度が出たら当たりなので、数字も99%だけにする
  return { type: 'MISS', teaser };
}

// 信頼度は「50%以上」だけ（1%・25%は廃止）。出したら一拍おいてから結果へ（当たりもハズレも同じ間）
const TRUST_PAUSE = 1100;
function pickTrustPercent({ isHit }) {
  const r = Math.random();
  if (!isHit) return r < 0.7 ? { txt: '50%', cls: 'border-amber-400 text-amber-300' } : { txt: '80%!', cls: 'border-rose-400 text-rose-200' };   // ハズレ時
  if (isHit) return { txt: '99%!!', cls: 'border-amber-300 text-amber-200' };
}
// ★プレミア信頼度（6000濃厚）：6000当選ごとに 77% が約1%、6000% が約0.5%。出た時点で6000確定なので必ず6000
function pickPremiumTrust() {
  const r = Math.random();
  if (r < 0.005) return { txt: '6000%!!', id: 't6000' };
  if (r < 0.015) return { txt: '77%!!', id: 't77' };
  return null;
}
async function showTrustBadge(txt, { prem = false, cls = '', tok } = {}) {
  rushTopBadge.classList.remove('hidden'); rushTopBadge.textContent = `信頼度 ${txt.replace(/!+$/, '')}`;
  rushTopBadge.className = prem
    ? 'pointer-events-none absolute top-[44px] left-1/2 -translate-x-1/2 z-[28] px-4 py-1 rounded-full text-base font-black bg-black/95 border-2 border-yellow-200 shadow-lg pop-in whitespace-nowrap rainbow-grad-text'
    : `pointer-events-none absolute top-[44px] left-1/2 -translate-x-1/2 z-[28] px-3 py-0.5 rounded-full text-xs font-black bg-black/95 border shadow-lg pop-in whitespace-nowrap ${cls}`;
  await wait(prem ? 900 : TRUST_PAUSE, tok);                       // 一拍の間
  if (prem) {
    try { StudioAudio.playFile('ban'); FxCanvas.burstGold(70); FxCanvas.burstRainbow(30); FxCanvas.spawnRing('#fde68a', 320, 9); } catch (e) {}
    if (window.NewFx && NewFx.img('ci77')) { rushTopBadge.classList.add('hidden'); await NewFx.cutin(/^6000/.test(txt) ? 'ci6000' : 'ci77', 1400, tok, txt); }     // ★v16.02 プレビュー：カットイン
    await wait(700, tok);
  }
  rushTopBadge.classList.add('hidden');
}

async function playRushTeaserAndResume(teaser, resumeAuto = false) {
  const tok = ++seqToken;
  state.phase = 'ANIMATING'; setControlMode('BUSY');
  try {
    if (state.rushCustTrust && teaser === 'TRUST_GAZE') {
      const tr = pickTrustPercent({ isHit: false }); try { PlayLog.add('T', { v: tr.txt, hit: 0 }); } catch (e) {}
      await showTrustBadge(tr.txt, { cls: tr.cls, tok });
    } else if (teaser === 'BRAIN_HANDS_GAZE' || teaser === 'BRAIN_NOGA_GAZE') {
      await playBrainModeSequence({ isHit: false, is6000: false, bonusType: null, isHands: teaser === 'BRAIN_HANDS_GAZE', token: tok });
    } else if (teaser === 'ONI_CD_GAZE') {
      await playOnigakariCountdown({ isHit: false, is6000: false, token: tok });
    } else if (teaser === 'ONI_TENPAI_GAZE') {
      await playOniTenpaiAori({ isHit: false, is6000: false, token: tok });
    } else if (teaser === 'EXCELLENT') {
      state.rushIwakanNotes.push('Excellent予告'); pmNote('excellent'); await playExcellentYokoku(tok);
    } else if (teaser === 'ONI_BLINK_GAZE') {
      updateReserveSlots('NORMAL', 'BLINK', 0); await wait(480, tok); updateReserveSlots('NORMAL', null);
    } else if (teaser === 'ONI_BLINK_SP_GAZE') {                 // ★v9.30 特殊点滅（ハズレ）
      updateReserveSlots('NORMAL', 'BLINK_SP', 0); await wait(560, tok); updateReserveSlots('NORMAL', null);
    } else if (teaser === 'ONI_ARU_GAZE' || teaser === 'ONI_ARU_GAZE2' || teaser === 'ONI_ARU_GAZE1') {   // アルヒューマ（ハズレ：7割は刺さって終わり、3割は大きくなってから溶ける）
      await playAruhyuma({ isHit: false, phase2: teaser === 'ONI_ARU_GAZE2' || (teaser === 'ONI_ARU_GAZE' && Math.random() < 0.3), token: tok });
    } else if (teaser === 'OCHI_SB') {
      await Fx2.ochi(tok); state.rushIwakanNotes.push('先バレの落ちブル');
      state.phase = 'RUSH'; applyRushModeVisuals(); setCabinetGlow('rainbow'); setControlMode('RUSH'); updateStatsUI(); if (resumeAuto && state.autoResume) startRushAutoLoop(); return;
    } else if (teaser === 'LONG_SB') {                           // ★v10 遠い先バレ：出したら当たりまで止めずに回す
      const n = await playLongSb(tok); if (n) state.rushIwakanNotes.push(n);
      state.phase = 'RUSH'; applyRushModeVisuals(); applyLongSbHold(); setControlMode('RUSH'); updateStatsUI();
      if (state.skipResume === 'long') { state.skipResume = false; setTimeout(runRushSkip, 120); } else startRushAutoLoop(); return;
    } else if (teaser === 'ONI_CM_STREAK') {                     // 鬼図柄（左→右→中）
      const sk = state.cmStreak; if (sk) { const p = Math.min(2, sk.pos); await OniCM.drop(CM_POS[p], sk.seq[p], tok, p === 1, !!sk.sb); }
    }
    state.phase = 'RUSH'; clearIwakanEffects(); applyRushModeVisuals(); setControlMode('RUSH'); updateStatsUI();
    if (resumeAuto) { if (state.autoResume) startRushAutoLoop(); }     // 演出中に「停止」を押していたら、そこで止まる
    else if (state.skipResume) { state.skipResume = false; setTimeout(runRushSkip, 220); }     // ★v10 スキップ中の鬼図柄：見せ終わったらスキップに戻る
  } catch (e) {}
}

// ★v19 前の違和感の答えを、関係ない画面に残さない
function dropIwAns() { window.__iwAns = ''; }
promoTestMenuCapture();
function promoTestMenuCapture() { const m = document.getElementById('promoTestMenu'); if (m) m.addEventListener('click', dropIwAns, true); }

function award6000AndContinue() {
  StudioAudio.newHit();
  window.__iwAns = '';
  state.rushChains++; state.rush6000Count++;
  state.rushDisp += SPEC.DISP_6000; state.rushNet += SPEC.NET_6000; state.balls += SPEC.NET_6000;
  updateSessionBest(); LiveSlump.record(true); updateStatsUI();
  afterBonusReserveCheck('BONUS_6000');
}

// ★鬼がかりRUSHの当たり時の予告（本家）。1回の当たりで出るのは多くて1つ。どれも出た時点で当たり確定なので、このあとは揃った図柄を出すだけ（confirm）
//   言質とりました 0.5%（プレミア）／6000群 6000の1%（プレミア）／アルヒューマ 10%（2割で氷にレムの顔）
//   鬼図柄は spinRushOnce で2回転前から始まっていて、ここで3つ目（中）が止まって揃う
async function playOniHitYokoku({ is6000, tok }) {
  if (state.cmStreak) {
    const sk = state.cmStreak; state.cmStreak = null;
    const kind = sk.seq[2] || sk.seq[0] || 'gold';
    if (sk.sudden) {     // ★v11 突発：左→右→中が一気に落ちてくる
      try { OniCM.clear(); } catch (e) {}
      await OniCM.drop(CM_POS[0], kind, tok, false, false, true); await OniCM.drop(CM_POS[1], kind, tok, false, false, true);
    }
    await OniCM.drop(CM_POS[2], kind, tok, false, !!sk.sb);
    await OniCM.align(kind, tok);
    if (kind === '6000') pmNote('cm6000'); else if (kind === 'gold') pmNote('cmgold');
    return { note: ONI_CM_NOTE[kind] || '', reveal6000: kind === '6000', confirm: true, oniAligned: true };
  }
  let pick = null, forced = false;
  if (TestMode.active && DevForce.hitFx) { pick = DevForce.hitFx; DevForce.hitFx = null; forced = true; }
  else if (!state.rushCustNoNotice && !(TestMode.active && (DevForce.hold || DevForce.cdMode))) {
    const T = [['gen', 0.005], ['swarm', is6000 ? 0.01 : 0], ['aru', 0.10]];
    let r = Math.random();
    for (const [k, w] of T) { if (r < w) { pick = k; break; } r -= w; }
  }
  if (!pick) return { note: '' };
  if (pick === 'aru' || pick === 'aru_r') {
    const refl = pick === 'aru_r' || (!forced && Math.random() < 0.2);
    const n = await playAruhyuma({ isHit: true, phase2: true, reflect: refl, onBreak: () => { if (window.__preAlign) window.__preAlign(); }, token: tok });
    if (refl && n.includes('レム')) pmNote('aru_r');
    return { note: n, confirm: true };
  }
  if (pick === 'gen') { pmNote('gen'); if (window.__preAlign) window.__preAlign(); return { note: await playGensituYokoku(tok), confirm: true }; }
  if (pick === 'swarm') { pmNote('swarm'); return { note: await play6000Swarm(tok, () => { if (window.__preAlign) window.__preAlign(7); }), reveal6000: true, confirm: true }; }
  return { note: '' };
}

// ★v12 演出が明けた時に図柄が揃っているように（鬼がかりRUSHのリール）
function alignAfterFx(d) { if (state.rushMode !== 'onigakari') return; try { setOniReels(d, d, d, { spinning: false, hitLock: true }); if (d === 0 || d === 7) setPremiaFrame(true); } catch (e) {} }
const OCHI_SB = .05;     // 先バレの落ちブル（近くで見つかった6000のうち）
const OCHI_P = { onigakari: .236, brain: .195, rem: .194 };     // 落ちブルの割合（切り裂きにならなかった6000のうち）
const RIP_P = { onigakari: .41, brain: .363, rem: .585 };     // 切り裂きの割合（v19.17）
async function handleRushHitSequence(bonusType, { fromRemSakibare = false, remPat = null, cmSudden = null, lastRe = false } = {}) {
  if (state.rushAya) { try { AyaAfter.hitFlash(); } catch (e) {} }     // ★綾波の余韻：当たりの瞬間だけ赤く
  const tok = ++seqToken;
  if (!state.ochiSb) StudioAudio.newHit();     // 先バレで落ちブル済みの時は、その音を1回目と数える
  const is6000 = bonusType === 'BONUS_6000';
  state.phase = 'ANIMATING'; state.pendingRushHit = { type: bonusType };
  setControlMode('BUSY'); updateStatsUI();

  let currentIwakan = window.__iwAns = '', direct6000AlreadyAnnounced = false, alarmAlreadyPlaying = false, alignedDig = null, cntStraight = false;
  const fromLong = !!state.longSb; if (fromLong) currentIwakan = window.__iwAns = state.longSb.label || ''; state.longSb = null;     // ★v19 遠い先バレの答えも、当たりの画面で見せる
  if (cmSudden && state.rushMode === 'onigakari' && !fromRemSakibare) state.cmStreak = { seq: [cmSudden, cmSudden, cmSudden], pos: 2, hit: true, sudden: true };     // ★v11 突発の鬼図柄     // ★v10 遠い先バレで前倒しした分、当たりの回転の違和感は出さない

  try {
    if (bonusType === 'RESTART') {
      clearIwakanEffects(); state.pendingRushHit = null; window.__iwAns = '';
      if (lastRe) { pmNote('lastRestart'); try { await runReRewind(tok); } catch (e) { if (e === 'CANCELLED') throw e; } }     // ★v16 「Re:」巻き戻し 1→144
      await runNormalRushBonusSequence('RESTART', '', lastRe);
      return;
    }

    if (is6000 && state.vPromoNow) {   // 青V保留から当選：すぐ300→6000へ昇格
      state.vPromoNow = false; clearIwakanEffects(); state.pendingRushHit = null;
      await runRush6000Sequence({ forceFake: '300', crash: 'slash', iwakanAnswer: '' }); return;
    }
    state.vPromoNow = false;
    if (state.ochiSb) {     // ★v19.20 先バレで落ちブル済み：もう6000と分かっているので、揃えてそのまま6000へ
      state.ochiSb = false;
      if (is6000) {
        clearIwakanEffects(); state.pendingRushHit = null; if (state.cmStreak) { state.cmStreak = null; try { OniCM.clear(); } catch (e) {} }
        alignAfterFx(7); await runSuddenOchiburu6000({ sub: state.rushMode === 'brain' ? '脳が震えるRUSH' : '鬼がかりRUSH', rushMode: state.rushMode, skipAlarm: true, iwakanAnswer: currentIwakan, token: tok });
        award6000AndContinue(); return;
      }
    }
    // ★v19.06 ミニランプ：当たりの時だけ点く。点いた時は、ほかの違和感は出さない
    if (window.Fx2 && !currentIwakan && !fromRemSakibare && !fromLong && !state.cmStreak && !state.rushCustNoNotice && Fx2.rushLamp()) {
      currentIwakan = window.__iwAns = 'ミニランプ点灯'; state.rushIwakanNotes.push(currentIwakan); await wait(520, tok);
    }
    // ★v17 鬼がかりRUSHの新演出（当たりの入り口）：鬼文字が虹（6000の3%・先バレ）／レムが消える（当たりの3%・違和感）。演出の振り分けだけで当否・出玉には関与しない
    if (window.NewFx && NewFx.isOn() && state.rushMode === 'onigakari' && !infiniteRushMode && !state.cmStreak && !fromRemSakibare && !fromLong) {
      let k = NewFx.takeQueued(['kanji', 'vanish', 'walkR', 'rev', 'revL']);
      // ★v17.02 レムの違和感を追加（当たりのうち）：右へ歩き去る1%／逆向き1%／逆向きのまま左へ0.4%
      if (!k && !currentIwakan) { if (is6000 && Math.random() < 0.03) k = 'kanji'; else { const r = Math.random(); k = r < 0.03 ? 'vanish' : r < 0.04 ? 'walkR' : r < 0.05 ? 'rev' : r < 0.054 ? 'revL' : null; } }
      if (k) {
        pmNote({ kanji: 'nfKanji', vanish: 'nfVanish', walkR: 'nfWalkOut', rev: 'nfReverse', revL: 'nfReverseOut' }[k]);
        const nr = await NewFx.play(k, tok);
        if (nr && nr.note) { currentIwakan = window.__iwAns = nr.note; state.rushIwakanNotes.push(nr.note); }
      }
    }
    // ★超プレミア（RUSH中の6000獲得時だけ）：虹レム1.0%／ボタン長押し1.0%／PUSH0.4%／引っ込められません0.3%（6000当選ごと。Excellent0.4%と合わせて1日回して2個見られるくらい）
    const forcingT = TestMode.active && !!(DevForce.hitFx || DevForce.hold || DevForce.cdMode || DevForce.surprise);     // テスト：演出を指定した時は、ほかの抽選で横取りしない
    const forcing = forcingT || (!!state.cmStreak && state.rushMode === 'onigakari');   // 金鬼の連続中は、ほかの抽選（突発など）で横取りしない
    // ★v17 超プレミアは鬼図柄の連続中でも抽選する（鬼がかりRUSHだけ超プレミアが約1割少なかったのを、他のモードと同じに）
    const dropCm = () => { if (state.cmStreak) { state.cmStreak = null; try { OniCM.clear(); } catch (e) {} } };
    if (is6000 && !infiniteRushMode && !forcingT) {     // ★v10 全モード（レム告知の先バレ当たりも）で出る
      let prem = null;
      if (TestMode.active && DevForce.prem) { prem = DevForce.prem; DevForce.prem = null; }
      else { const r = Math.random(); prem = r < 0.010 ? 'rainrem' : r < 0.014 ? 'push' : r < 0.017 ? 'hikkome' : r < 0.027 ? 'holdbtn' : null; }
      if (prem) {
        clearIwakanEffects(); state.pendingRushHit = null; dropCm();
        pmNote(prem); state.rushIwakanNotes.push({ rainrem: '虹レム', push: 'PUSH', hikkome: 'もう引っ込められませんよ', holdbtn: 'ボタン長押し' }[prem]);
        if (prem === 'holdbtn') {   // 普通の1500当選と同じ入り（1・5揃い→1500画面）から、長押しで6000へ
          if (state.rushMode === 'onigakari') { try { await playOniTotsuAtariPause({ is6000: true, bonusType: 'BONUS_6000', fixedDig: Math.random() < 0.5 ? 1 : 5, token: tok }); } catch (e) { return; } }
          await runRush6000Sequence({ forceFake: '1500', crash: 'hold', iwakanAnswer: currentIwakan }); return;
        }
        if (prem === 'rainrem') await playRainbowRemPremium(tok);
        else if (prem === 'push') await playPushPremium(tok);
        else await playHikkomePremium(tok);
        alignAfterFx(7); award6000AndContinue(); return;
      }
    }
    // ★落ちブルATTACK（超プレミア）：6000の0.5%（全モード）。タイトル→長押し→落ちブル→拍手→6000
    const fAtk = TestMode.active && DevForce.hitFx === 'atk'; if (fAtk) DevForce.hitFx = null;
    if (is6000 && (fAtk || (!forcingT && !infiniteRushMode && Math.random() < 0.005))) {     // ★v10 6000の0.5%・全モード（★v17 鬼図柄の連続中も）
      clearIwakanEffects(); state.pendingRushHit = null; dropCm();
      pmNote('atk'); state.rushIwakanNotes.push('落ちブルATTACK');
      await playOchiburuAttack(tok);
      await runSuddenOchiburu6000({ sub: '落ちブルATTACK', rushMode: state.rushMode, skipAlarm: true, token: tok });
      award6000AndContinue(); return;
    }
    // ★v17 レムが迫る（鬼がかりRUSHの6000の3%）：真ん中のレムが迫ってきて、7・7・7が一発で揃う
    if (is6000 && window.NewFx && NewFx.isOn() && state.rushMode === 'onigakari' && !forcing && !fromRemSakibare && !infiniteRushMode) {
      const qa = NewFx.takeQueued(['approach']);
      if (qa || Math.random() < 0.03) {
        clearIwakanEffects(); state.pendingRushHit = null;
        pmNote('nfApproach'); state.rushIwakanNotes.push('レムが迫る');
        await NewFx.play('approach', tok);
        alignAfterFx(7); award6000AndContinue(); return;
      }
    }
    const forcedSurprise = (TestMode.active && DevForce.surprise) ? DevForce.surprise : null; DevForce.surprise = null;
    // ★v19.17 6000の主役は切り裂き：どのモードも6000の約35%。昇格元は 1500／Re:Start／300。1500と300は、本物と同じ前ぶれ（リーチやレムの点灯）を通ってから、その場で裂ける
    //   RIP_P は「ここまで来た6000のうち」の割合（超プレミア・鬼図柄・レムの虹点灯に取られる分を足してある。数えて35%に合わせた値）
    let ripKind = null;
    if (is6000 && !forcedSurprise && !forcing && !infiniteRushMode && !(fromRemSakibare && REM6_PATS.includes(remPat)) && Math.random() < RIP_P[state.rushMode]) {
      const q = Math.random();
      if (fromRemSakibare) ripKind = q < 0.10 ? 'restart' : q < 0.35 && remPat === 'NORMAL' ? '300' : '1500';     // 点灯のあとのRe:Startは、本物では出ない＝6000へ昇格濃厚。特殊点滅・無音点灯は1500以上濃厚なので300は出さない
      else if (state.rushMode === 'rem') ripKind = q < 0.50 ? 'restart' : q < 0.70 ? '300' : '1500';
      else ripKind = q < 0.30 ? 'restart' : q < 0.55 ? '300' : '1500';
      if (ripKind === 'restart') {
        clearIwakanEffects(); state.pendingRushHit = null; const roll = Math.random() < 0.08; if (roll) state.rushIwakanNotes.push('Re:Start中に残り回数が回る');
        if (fromRemSakibare) state.rushIwakanNotes.push('レム点灯からRe:Start');
        await runRush6000Sequence({ forceFake: 'restart', crash: 'slash', iwakanAnswer: currentIwakan, remainRoll: roll }); return;
      }
    }
    // ★v19.18 落ちブル：切り裂きの次に多い6000（どのモードも約12%）。solo＝回っている所でいきなり落ちる／count＝鬼がかりのカウントダウンの途中／brain＝脳が震えるのボタン待ちの途中
    if (is6000 && !ripKind && !infiniteRushMode && (forcedSurprise ? /^ochi/.test(forcedSurprise) : !forcing && Math.random() < OCHI_P[state.rushMode])) {
      const k = forcedSurprise === 'ochi2' ? (state.rushMode === 'brain' ? 'brain' : 'count') : forcedSurprise || fromRemSakibare || state.rushMode === 'rem' || Math.random() < 0.5 ? 'solo' : state.rushMode === 'brain' ? 'brain' : 'count';
      clearIwakanEffects(); state.pendingRushHit = null; state.rushIwakanNotes.push('突発落ちブル警報');
      if (k === 'count') await playOnigakariCountdown({ isHit: true, is6000: true, bonusType: 'BONUS_6000', fixedDig: 0, ochi: true, token: tok });
      else if (k === 'brain') await playBrainModeSequence({ isHit: true, is6000: true, bonusType: 'BONUS_6000', isHands: false, custOchiburu: true, plan: { kind: 'direct', dig: 7 }, ochi: true, token: tok });
      else await Fx2.ochi(tok);
      alignAfterFx(k === 'count' ? 0 : 7);
      await runSuddenOchiburu6000({ sub: state.rushMode === 'brain' ? '脳が震えるRUSH' : '鬼がかりRUSH', rushMode: state.rushMode, skipAlarm: true, iwakanAnswer: currentIwakan, token: tok });
      award6000AndContinue(); return;
    }
    if (is6000 && !ripKind && !fromRemSakibare && (forcedSurprise || !forcing)) {
      const surpriseRoll = forcedSurprise ? 0 : Math.random();
      const surpriseCap = state.rushMode === 'brain' ? 0.10 : state.rushMode === 'rem' ? 0.17 : 0.45;
      if (surpriseRoll < surpriseCap) {
        // 先に何も出さずに6000へ向かう「突発」系（300／1500／Re:Startからの突発の昇格は、上の切り裂きにまとめた）
        const W = [['oniRem', state.rushMode === 'onigakari' ? 0.09 : 0], ['freeze', 0.10], ['countup', 0.08]];
        let q = Math.random() * W.reduce((t, w) => t + w[1], 0), kind = 'countup';
        for (const w of W) { if (q < w[1]) { kind = w[0]; break; } q -= w[1]; }
        if (forcedSurprise) kind = forcedSurprise.replace('_roll', '');
        if (kind === 'oniRem') {
          state.rushIwakanNotes.push('鬼レム接近'); clearIwakanEffects(); state.pendingRushHit = null;
          await playOniRemApproach6000(tok); alignAfterFx(7); award6000AndContinue(); return;
        }
        if (kind === 'restart' || kind === 'c300' || kind === 'c1500') {
          clearIwakanEffects(); state.pendingRushHit = null;
          let roll = false;
          if (kind === 'restart') {     // ★v9.30 本家の法則：点滅保留からのRe:Start／残り回数が回り続けるRe:Start は6000へ昇格濃厚（本物のRe:Startでは出ない）
            if (!holdOff() && state.rushMode === 'onigakari' && (forcedSurprise === 'restart_roll' || Math.random() < 0.08)) {
              updateReserveSlots('NORMAL', 'BLINK', 0); await wait(560, tok); updateReserveSlots('NORMAL', null); state.rushIwakanNotes.push('点滅保留からRe:Start');
            }
            roll = forcedSurprise === 'restart_roll' || Math.random() < 0.08;     // ★v19 昇格前に分かってしまう合図は、たまに出る違和感くらいまで減らす
            if (roll) state.rushIwakanNotes.push('Re:Start中に残り回数が回る');
          }
          await runRush6000Sequence({ forceFake: kind === 'restart' ? 'restart' : kind === 'c300' ? '300' : '1500', iwakanAnswer: currentIwakan, remainRoll: roll }); return;
        }
        if (kind === 'freeze') {
          state.rushIwakanNotes.push('液晶暗転フリーズ'); clearIwakanEffects(); state.pendingRushHit = null;
          await runSudden3sFreeze6000(tok); alignAfterFx(7); award6000AndContinue(); return;
        }
        state.rushIwakanNotes.push('出玉カウントアップ突破'); clearIwakanEffects(); state.pendingRushHit = null;
        await runCountUpBreak6000({ rushMode: state.rushMode, iwakanAnswer: currentIwakan, token: tok });
        award6000AndContinue(); return;
      }
    }

    const cmHit = !!state.cmStreak && state.rushMode === 'onigakari' && !fromRemSakibare;     // 鬼図柄が揃う回転：ほかの演出は挟まない
    const pTrust = (is6000 && !cmHit && !ripKind) ? pickPremiumTrust() : null;
    if (pTrust) {   // プレミア信頼度：一拍おいて金の花火。出た時点で6000濃厚
      pmNote(pTrust.id); try { PlayLog.add('T', { v: pTrust.txt, hit: 1, prem: 1 }); } catch (e) {}
      await showTrustBadge(pTrust.txt, { prem: true, tok });
    } else if (!cmHit && Math.random() < 0.03) {   // 通常の信頼度（50%以上）：当選時にごくたまに
      const tr = pickTrustPercent({ isHit: true }); try { PlayLog.add('T', { v: tr.txt, hit: 1 }); } catch (e) {}
      await showTrustBadge(tr.txt, { cls: tr.cls, tok });
    }

    const iwakanChance = state.rushCustIwakan ? 0.68 : 0.24;
    if (!currentIwakan && !fromRemSakibare && !cmHit && !fromLong && Math.random() < iwakanChance) {
      currentIwakan = await playIwakanEffect({ is6000, rushMode: state.rushMode, token: tok });
      if (currentIwakan) { window.__iwAns = currentIwakan; state.rushIwakanNotes.push(currentIwakan); }
    }

    if (state.rushCustNoNotice && !is6000) {
      clearIwakanEffects(); state.pendingRushHit = null;
      await runNormalRushBonusSequence(bonusType, currentIwakan);
      return;
    }

    // ★6000の昇格プラン：当たった瞬間の図柄・音・光り方を、本物の300／1500と同じにそろえるため、演出の前に決める
    //   direct＝そのまま6000／'300'＝偶数揃い→300から昇格／'1500'＝1・5揃い→1500から昇格（全モード共通）
    let plan = null;
    if (is6000) {
      const sakiRainbow = fromRemSakibare && remPat && REM6_PATS.includes(remPat);     // レムの先バレ点灯が6000用（虹など）なら、そのまま6000
      plan = pick6000Plan({ allowDirect: !fromRemSakibare || sakiRainbow });
      if (sakiRainbow && plan.kind !== 'direct') plan = { ...plan, kind: 'direct', dig: 7 };
      if ((cmHit || pTrust) && plan.kind !== 'direct') plan = { ...plan, kind: 'direct', dig: 7 };     // ★v12 鬼図柄・6000濃厚の信頼度のあとは、300や1500を挟まずそのまま6000
    }

    if (ripKind) plan = { kind: ripKind, dig: ripKind === '300' ? [2, 4, 6, 8][Math.floor(Math.random() * 4)] : Math.random() < 0.5 ? 1 : 5, after1500: 'fake' };

    // ★v10 言質とりました・6000群は全モードで出る（鬼がかりは playOniHitYokoku の中で抽選）。出たら当たり確定なので、モードの演出は挟まない
    let pmConfirm = null;
    if (state.rushMode !== 'onigakari' && !state.rushCustNoNotice) {
      let pk = null;
      if (TestMode.active && (DevForce.hitFx === 'gen' || DevForce.hitFx === 'swarm')) { pk = DevForce.hitFx; DevForce.hitFx = null; }
      else { const r = Math.random(); pk = r < 0.005 ? 'gen' : (is6000 && !ripKind && r < 0.015) ? 'swarm' : null; }
      if (pk === 'gen') { pmNote('gen'); pmConfirm = await playGensituYokoku(tok); }
      else if (pk === 'swarm') { pmNote('swarm'); pmConfirm = await play6000Swarm(tok); if (plan) plan = { ...plan, kind: 'direct', dig: 7 }; }
      if (pmConfirm) { state.rushIwakanNotes.push(pmConfirm); if (!currentIwakan) currentIwakan = window.__iwAns = pmConfirm; }
    }
    if (pmConfirm) {
      // 確定演出のあと：揃った図柄を出すだけ（6000濃厚なら下でそのまま6000のV）
    } else if (state.rushMode === 'rem') {
      const remNote = await playRemTougaiBurst({ is6000, bonusType, fromSakibare: fromRemSakibare, forcePat: remPat, plan, token: tok });
      if (remNote) { if (!currentIwakan) currentIwakan = window.__iwAns = remNote; state.rushIwakanNotes.push(remNote); }
    } else if (state.rushMode === 'brain') {
      // ★v9.30 隠し先バイブ（ハンドルを長押ししている時だけ・大当り濃厚）
      if ((handleActive && Math.random() < 0.4) || (TestMode.active && DevForce.hitFx === 'vibe')) {
        if (DevForce.hitFx === 'vibe') DevForce.hitFx = null;
        const vn = await playHiddenPreVibe(tok); state.rushIwakanNotes.push(vn); if (!currentIwakan) currentIwakan = window.__iwAns = vn;
      }
      const isHands = is6000 && plan.kind === 'direct' && Math.random() < 0.44;
      const bRes = await playBrainModeSequence({ isHit: true, is6000, bonusType, isHands, custOchiburu: state.custOchiburu, plan, token: tok });
      if (bRes.note) { if (!currentIwakan) currentIwakan = window.__iwAns = bRes.note; state.rushIwakanNotes.push(bRes.note); }
      if (bRes.triggeredOchiburu) alarmAlreadyPlaying = true;
    } else {
      // ★本家の予告（当たり時）：鬼チャンス目／アルヒューマ／言質とりました／6000群
      // ★v12 確定系の予告は、明けた時にはもう図柄が揃っているように（予告の中で揃える）
      const preDig = is6000 ? (plan ? plan.dig : 7) : pickRushRuleDigit(bonusType, true);
      window.__preAligned = null;
      window.__preAlign = (d) => { const g = d == null ? preDig : d; window.__preAlign = null; window.__preAligned = g; try { setOniReels(g, g, g, { spinning: false, hitLock: true }); if (g === 0 || g === 7) setPremiaFrame(true); } catch (e) {} };
      const nt = await playOniHitYokoku({ is6000: is6000 && !ripKind, tok });
      window.__preAlign = null;
      if (nt.note) { if (!currentIwakan) currentIwakan = window.__iwAns = nt.note; state.rushIwakanNotes.push(nt.note); }
      if (nt.reveal6000 && plan && plan.kind !== 'direct') plan = { ...plan, kind: 'direct', dig: 7 };   // 6000濃厚の予告を見せたら、1500や300の画面は挟まない
      if (nt.confirm) {
        // 当たり確定の演出のあと：次の演出にはつながず、揃った図柄を出すだけ（鬼図柄はそれ自体が揃った図柄。6000濃厚ならそのまま6000のV）
        if (!nt.oniAligned && !(is6000 && plan.kind === 'direct')) alignedDig = await playOniTotsuAtariPause({ is6000, bonusType, fixedDig: window.__preAligned != null ? window.__preAligned : (is6000 && plan) ? plan.dig : null, hadNotice: true, quick: window.__preAligned != null, token: tok });
      } else {
      const fHold = (TestMode.active && DevForce.hold) ? DevForce.hold : null; DevForce.hold = null;
      if (holdOff()) { /* 保留の点滅は出さず、そのまま次へ */ }
      else if (!fHold && is6000 && plan.kind === 'direct' && Math.random() < 0.28) { updateReserveSlots('NORMAL', 'BLINK_RED', 0); await wait(420, tok); }
      else if (fHold === 'BLINK_SP' || (!fHold && is6000 && Math.random() < (plan.kind === 'direct' ? 0.35 : 0.05))) { updateReserveSlots('NORMAL', 'BLINK_SP', 0); await wait(560, tok); state.rushIwakanNotes.push('特殊点滅保留'); }   // ★v9.30 特殊点滅（当たれば6000）
      else if (!fHold && !is6000 && Math.random() < 0.12) { updateReserveSlots('NORMAL', 'BLINK', 0); await wait(480, tok); }    // ★v9.30 点滅保留（約35%）
      const fd = (is6000 && plan) ? plan.dig : null;
      const r = (TestMode.active && DevForce.cdMode) ? 0.5 : Math.random();     // テスト：カウントダウンを指定
      if (r < 0.38) {
        const tp = await playOniTenpaiAori({ isHit: true, is6000, bonusType, fixedDig: fd, token: tok });
        alignedDig = tp.winDig;
        if (tp.note) { if (!currentIwakan) currentIwakan = window.__iwAns = tp.note; state.rushIwakanNotes.push(tp.note); }
      } else if (r < 0.72) {
        const cd = await playOnigakariCountdown({ isHit: true, is6000, bonusType, fixedDig: fd, token: tok });
        alignedDig = cd.winDig; cntStraight = !!cd.straight; if (is6000 && plan && (cd.straight || cd.big)) plan = { ...plan, kind: 'direct' };     // 6000濃厚のカウントのあとは、300や1500を挟まない
        if (cd.note) { if (!currentIwakan) currentIwakan = window.__iwAns = cd.note; state.rushIwakanNotes.push(cd.note); }
      } else {
        alignedDig = await playOniTotsuAtariPause({ is6000, bonusType, fixedDig: fd, hadNotice: !!currentIwakan, token: tok });
      }
      }
    }
    // ★v11 演出は飛ばさない（昇格演出はそのまま）
    if (is6000 && plan.kind === 'direct') { direct6000AlreadyAnnounced = true; alarmAlreadyPlaying = alarmAlreadyPlaying; }

    clearIwakanEffects(); state.pendingRushHit = null;

    if (is6000) {
      if (direct6000AlreadyAnnounced) {
        if (!cntStraight) await triggerYakumonoDrop({ color: 'rainbow', holdMs: 650, withNiziiroBack: true, withSound: !alarmAlreadyPlaying, token: tok });
        await runSuddenOchiburu6000({ sub: state.rushMode === 'brain' ? '脳が震えるRUSH' : '鬼がかりRUSH', rushMode: state.rushMode, skipAlarm: alarmAlreadyPlaying, iwakanAnswer: currentIwakan, token: tok });     // ★v16.02 6000直撃でも違和感の答え合わせを出す
        award6000AndContinue();
      } else if (plan.kind === '300') {
        await runRush6000Sequence({ forceFake: '300', crash: ripKind ? 'slash' : null, iwakanAnswer: currentIwakan });
      } else if (plan.after1500 === 'countup') {
        await runCountUpBreak6000({ rushMode: state.rushMode, iwakanAnswer: currentIwakan, token: tok });
        award6000AndContinue();
      } else {
        await runRush6000Sequence({ forceFake: '1500', crash: ripKind ? 'slash' : null, iwakanAnswer: currentIwakan });
      }
    } else {
      await runNormalRushBonusSequence(bonusType, currentIwakan);
    }
  } catch (e) {
    state.pendingRushHit = null; clearGlobalChaosEffects();
  }
}

function handleRushEvent(ev, { fromAuto = false } = {}) {
  if (window.Fx2) Fx2.rgSkip();
  if (!ev) return;
  dropIwAns();
  if (window.Fx2) Fx2.tension(ev.type === 'MISS' && !infiniteRushMode ? state.stRemaining : 0);
  if (ev.type === 'MISS') {
    if ((window.__uiHold && window.__uiHold.hudRushRemain !== undefined) || hudRushRemain.classList.contains('iwakan-fade-remain')) { /* 違和感で残り回数を変えている／消している間は触らない */ }
    else if (!infiniteRushMode && state.stRemaining <= 10) {
      hudRushRemain.className = 'text-lg sm:text-xl font-black crimson-grad-text leading-none animate-pulse num-fixed';
      setAmbientBg('redbare');
      if (state.stRemaining === 10 || state.stRemaining <= 3) StudioAudio.playSoftHeartbeat();
    } else if (state.stRemaining <= 15) {
      hudRushRemain.className = 'text-lg sm:text-xl font-black crimson-grad-text leading-none num-fixed';
    } else {
      hudRushRemain.className = 'text-lg sm:text-xl font-black gold-grad-text leading-none num-fixed';
    }
    updateStatsUI();
    if (ev.teaser) { stopAuto(); stopHandleHold(true); playRushTeaserAndResume(ev.teaser, fromAuto); }
    return;
  }
  stopAuto(); stopHandleHold(true);
  const useLast = !!(window.Fx2 && Fx2.on()) && !infiniteRushMode && (ev.type === 'ST_END' || !!ev.lastRe);     // ★v19 最終回転は毎回 LAST
  try { if (ev.type === 'ST_END') PlayLog.add('E', { rev: ev.revival || null, kw: ev.kaworu ? 1 : 0 }); else PlayLog.add('R', { bt: ev.type, st: infiniteRushMode ? null : SPEC.ST_TOTAL - state.stRemaining, ch: state.rushChains + 1, mode: state.rushMode, sak: ev.fromRemSakibare ? 1 : 0, pat: ev.remPat || null }); } catch (e) {}
  if (ev.type === 'ST_END') state.autoResume = false;     // ★v17.07 リザルトで止める
  if (ev.type === 'ST_END') { if (ev.revival && !infiniteRushMode) { try { Records.noteRushHit(ev.revival); } catch (e) {} } if (ev.revival && !infiniteRushMode && !ev.kaworu) pmNote({ BONUS_300: 'last300', BONUS_1500: 'last1500', BONUS_6000: 'last6000', RESTART: 'lastRestart' }[ev.revival] || 'lastRestart'); if (useLast) runLastSpin(ev); else finishRush(ev.revival || null, !!ev.kaworu); return; }
  if (!infiniteRushMode) { try { Records.noteRushHit(ev.type); } catch (e) {} }     // ★v16 6000・Re:Start・300 の連続
  if (useLast) { runLastSpin(ev); return; }
  handleRushHitSequence(ev.type, { fromRemSakibare: !!ev.fromRemSakibare, remPat: ev.remPat || null, cmSudden: ev.cmSudden || null, lastRe: !!ev.lastRe });
}

// ★v19 最終回転：LAST → ハズレ目 → 結果。最後の1回転で 1500／300 を引いていた時は、半分は結果を出さずに、その場で復活する（当たりの中身は変えない）
async function runLastSpin(ev) {
  const tok = ++seqToken; state.phase = 'ANIMATING'; setControlMode('BUSY'); updateStatsUI();
  try {
    await Fx2.lastSpin(tok);
    if (ev.lastRe) { Fx2.tension(0); handleRushHitSequence(ev.type, { fromRemSakibare: !!ev.fromRemSakibare, remPat: ev.remPat || null, cmSudden: ev.cmSudden || null, lastRe: true }); return; }
    await Fx2.lastStop(tok);
  } catch (e) { return; }
  const now = ev.revival && !ev.kaworu && (DevForce.f2rev || Math.random() < 0.5); DevForce.f2rev = false;
  if (now) { Fx2.tension(0); state.pendingKaworu = null; state.pendingResultRevival = ev.revival; document.getElementById('btnCloseResult').click(); return; }
  finishRush(ev.revival || null, !!ev.kaworu);
}

// ★v19.11 レディーゴーの途中で引き裂く：本物と同じようにRUSHの画面で『Re:ady → GO!』を見せる。回そうとして押したら、その瞬間に引き裂く
async function promoReadyGo(tok) {
  const s = state; setSunburst(false); setBonusSceneBackdrop(null); lcdFrame.classList.remove('fx-restart');
  s.hasVStock = s.hasVStockRed = false; setVStockBadge(false); updateRes4Dots(SPEC.ST_RESERVE); s.stRemaining = SPEC.ST_TOTAL; s.phase = 'RUSH';
  clearVisualEffects(); setActiveScene('rush-idle'); applyRushModeVisuals(); setControlMode('RUSH');
  try { RushHud.update(); UiBatch.text('hudRushRemain', s.stRemaining); } catch (e) {}
  s.phase = 'ANIMATING'; Fx2.readyGo('RESTART'); let hit = null;     // 裂けるのは『Re:ady』か『GO!』の文字が出ている間（文字の無いすき間では裂けない）
  const press = (e) => { if (e.target.closest && e.target.closest('#rushControls, #btnPush')) { e.preventDefault(); e.stopPropagation(); if (hit) hit(); } };
  ['pointerdown', 'click'].forEach(v => window.addEventListener(v, press, true));
  try { await Promise.race([wait(Math.random() < .4 ? 200 + Math.random() * 120 : 520 + Math.random() * 90, tok), new Promise(r => { hit = r; })]);
    lcdFrame.querySelectorAll(':scope > .f2-rg').forEach(e => { e.hold = true; e.getAnimations({ subtree: true }).forEach(x => x.pause()); }); } finally { setTimeout(() => ['pointerdown', 'click'].forEach(v => window.removeEventListener(v, press, true)), 400); }
}

async function runRush6000Sequence({ forceFake = null, iwakanAnswer = '', crash = null, remainRoll = false } = {}) {
  const tok = ++seqToken;
  state.phase = 'ANIMATING'; setControlMode('BUSY');

  const rm = state.rushMode;
  const modePrefix = rm === 'brain' ? '脳が震える' : rm === 'rem' ? '鬼化レム' : '鬼がかり';
  const pick = forceFake || '1500';   // 偶数揃い＝300から昇格（偶数なのに最初から1500は違和感＝ネタバレ）

  let opts;
  if (pick === '300') {
    opts = {
      fakeSub: '右打ち 6%', fakeTitle: `${modePrefix} 300 BONUS`, fakeDesc: '純増 +280発 ＆ ST144回リセット！',
      fakeStyle: 'despair', fakeSound: '300', fakeRestart: false, fakeIsRush: true, fakeBurstGold: false, rushMode: rm,
      iwakanAnswer, finalSub: rm === 'brain' ? '脳が震えるRUSH' : '鬼がかりRUSH',
      finalTitle: '超・鬼がかり 6,000 BONUS!!', finalExtra: '払出 6,000個（実質純増 5,600発）獲得!!', finalSound: '6000', crashType: 'auto'
    };
  } else if (pick === 'restart') {
    opts = {
      fakeSub: '死に戻り', fakeTitle: 'Re:Start', fakeDesc: '出玉なし・ST144回へ巻き戻し',
      fakeStyle: 'despair', fakeSound: 'restart', fakeRestart: true, fakeIsRush: true, fakeBurstGold: false, rushMode: rm,
      iwakanAnswer: '', finalSub: 'Re:Start 引き裂き昇格', finalTitle: '超・鬼がかり 6,000 BONUS!!',
      finalExtra: '払出 6,000個（実質純増 5,600発）獲得!!', finalSound: '6000', crashType: 'slash'
    };
  } else {
    opts = {
      fakeSub: rm === 'brain' ? '脳が震えるRUSH' : rm === 'rem' ? 'レム告知モード' : '右打ち 55%',
      fakeTitle: '1,500 BONUS!!', fakeDesc: '払出 1,500個（実質純増 +1,400発）獲得！',
      fakeStyle: 'gold', fakeSound: '1500', fakeRestart: false, fakeIsRush: true, fakeBurstGold: true, rushMode: rm,
      iwakanAnswer, finalSub: rm === 'brain' ? '脳が震えるRUSH' : '鬼がかりRUSH',
      finalTitle: '超・鬼がかり 6,000 BONUS!!', finalExtra: '払出 6,000個（実質純増 5,600発）獲得!!', finalSound: '6000', crashType: 'auto'
    };
  }

  if (crash) opts.crashType = crash;
  if (remainRoll) opts.remainRoll = true;
  try {
    await runGoldenPromotionSequence({ ...opts, token: tok });
    award6000AndContinue();
  } catch (e) {}
}

// ★当たった直後の画面（300／1500／Re:Start）。本物と、6000へ昇格する時の「昇格前」は必ずこの1つを通す
//   ＝割れる瞬間まで、絵・音・光・粒が本物とまったく同じ（昇格かどうかは見分けられない）
function showRushFace(type, rm) {
  setActiveScene('bonus'); hideIwakanAnswer();
  const modePrefix = rm === 'brain' ? '脳が震える' : rm === 'rem' ? '鬼化レム' : '鬼がかり';
  const modeSub = rm === 'brain' ? '脳が震えるRUSH' : rm === 'rem' ? 'レム告知モード' : '鬼がかりRUSH';
  if (type === 'BONUS_1500') {
    StudioAudio.playVImpact(true); StudioAudio.play1500Jackpot(true);
    setAmbientBg(rm === 'brain' ? 'brain' : rm === 'rem' ? 'rem' : 'rainbow'); setSunburst(true);
    const th = applyBonusModeTheme(rm, { isDespair: false });
    setBonusSceneBackdrop('1500');
    setBonusLogo(Assets.getVStock('v1500') ? 'v1500' : (rm === 'brain' ? 'rezeroPurple' : 'rezeroChain'));
    if (rm === 'brain') FxCanvas.spawnLightning('#e879f9', 5);
    else if (rm === 'rem') FxCanvas.spawnRing('#38bdf8', 300, 8);
    else FxCanvas.burstFlames(44);

    bonusSubLabel.className = th.subCls + ' drop-shadow-[0_2px_6px_rgba(0,0,0,0.95)]';
    bonusSubLabel.textContent = modeSub;
    bonusMainTitle.className = 'text-lg sm:text-2xl font-black gold-grad-text drop-shadow-[0_3px_10px_rgba(0,0,0,0.98)] pop-in';
    bonusMainTitle.textContent = `${modePrefix} 1,500 BONUS!!`;
    bonusDesc.className = 'text-[10px] sm:text-xs font-black text-amber-100 bg-black/55 px-2.5 py-0.5 rounded-full';
    bonusDesc.textContent = '払出 1,500個（純増 +1,400発）獲得！';
  } else if (type === 'BONUS_300') {
    StudioAudio.playVImpact(false); StudioAudio.play300Sound();
    const th = applyBonusModeTheme(rm, { isDespair: true });
    setBonusSceneBackdrop('300');
    setBonusLogo(Assets.getVStock('v300') ? 'v300' : 'rezeroPurple');
    FxCanvas.spawnRing('#38bdf8', 300, 9);

    bonusSubLabel.className = th.subCls + ' drop-shadow-[0_2px_6px_rgba(0,0,0,0.95)]';
    bonusSubLabel.textContent = '右打ち 6%';
    bonusMainTitle.className = 'text-lg sm:text-2xl font-black cyan-grad-text drop-shadow-[0_3px_10px_rgba(0,0,0,0.98)] pop-in';
    bonusMainTitle.textContent = `${modePrefix} 300 BONUS`;
    bonusDesc.className = 'text-[10px] sm:text-xs font-black text-sky-100 bg-black/55 px-2.5 py-0.5 rounded-full';
    bonusDesc.textContent = '純増 +280発 ＆ ST144回リセット！';
  } else {
    StudioAudio.playReStart(); setBonusLogo(null); if (window.Fx2) Fx2.restartIn();
    setBonusSceneBackdrop('restart');
    if (Assets.getVStock('restart')) {
      bonusSubLabel.textContent = ''; bonusMainTitle.textContent = ''; bonusDesc.textContent = '';
      FxCanvas.burstFlames(38);
    } else {
      lcdFrame.classList.add('fx-restart', 'mode-despair-bg');
      bonusSubLabel.textContent = '死に戻り'; bonusSubLabel.className = 'text-[10px] font-black tracking-[0.18em] text-slate-400 leading-none';
      bonusMainTitle.textContent = 'Re:Start'; bonusMainTitle.className = 'text-4xl font-black text-slate-200 pop-in';
      bonusDesc.textContent = '出玉なし・ST144回へ巻き戻し';
    }
  }
}

async function runNormalRushBonusSequence(type, iwakanAnswer = '', lastRe = false) {
  window.__iwAns = '';
  const tok = ++seqToken;
  state.phase = 'ANIMATING'; setControlMode('BUSY'); BgmEngine.cut();

  const rm = state.rushMode;

  try {
    if (type === 'BONUS_1500') {
      showRushFace(type, rm);
      if (iwakanAnswer) showIwakanAnswer(iwakanAnswer, false);
      await wait(1280, tok); setSunburst(false); setBonusSceneBackdrop(null);
      state.rushChains++; state.rush1500Count++; state.rushDisp += SPEC.DISP_1500; state.rushNet += SPEC.NET_1500; state.balls += SPEC.NET_1500;
      updateSessionBest(); LiveSlump.record(true); updateStatsUI();
      afterBonusReserveCheck('BONUS_1500');
    } else if (type === 'BONUS_300') {
      showRushFace(type, rm);
      if (iwakanAnswer) showIwakanAnswer(iwakanAnswer, false);
      await wait(1200, tok); setBonusSceneBackdrop(null);
      state.rushChains++; state.rush300Count++; state.rushDisp += SPEC.DISP_300; state.rushNet += SPEC.NET_300; state.balls += SPEC.NET_300;
      updateSessionBest(); LiveSlump.record(true); updateStatsUI();
      afterBonusReserveCheck('BONUS_300');
    } else {
      if (lastRe && window.Fx2 && Fx2.on()) setActiveScene('bonus');      // 最終回転は、全画面の巻き戻しをもう見せている
      else { showRushFace('RESTART', rm); await wait(window.Fx2 && Fx2.on() ? 900 : 1260, tok); if (window.Fx2 && Fx2.on()) await Fx2.restartGo(tok); }
      setBonusSceneBackdrop(null); lcdFrame.classList.remove('fx-restart');
      state.rushRestartCount++; updateStatsUI();
      afterBonusReserveCheck('RESTART');
    }
  } catch (e) { setBonusSceneBackdrop(null); }
}

function finishRush(revivalType = null, kaworu = false) {
  dropIwAns();
  BgmEngine.cut(); StudioAudio.playFail();
  state.phase = 'ANIMATING'; setControlMode('BUSY');
  setAmbientBg(''); setCabinetGlow('idle'); setSunburst(false); setVStockBadge(false); setPremiaFrame(false); FxCanvas.setAmbient('ember');
  // 死に戻り復活：最後(ST最終回転)に実際に当たっていた当選(6000/1500/300)を「終了→復活」に見せるだけ。独自の抽選は一切しない（内部確率は不変）
  state.pendingResultRevival = revivalType || false;
  state.pendingKaworu = null;
  if (kaworu && state.kaworuHidden) { state.pendingKaworu = state.kaworuHidden; }
  state.kaworuHidden = null;
  try { const cb = document.getElementById('btnCloseResult'); if (cb) cb.classList.toggle('kaworu-rainbow', !!(state.pendingKaworu && !state.pendingKaworu.akirame)); } catch (e) {}   // 最後のシ者：ボタンの輪郭だけが虹色に
  try { PlayLog.add('F', { kw: state.pendingKaworu ? 1 : 0, ch: state.rushChains, n6000: state.rush6000Count, wed: state.rushWeddingCount, disp: state.rushDisp, net: state.rushNet, mode: state.rushMode, rev: revivalType || null, notes: state.rushIwakanNotes.slice(0, 12) }); } catch (e) {}

  const logoHolder = document.getElementById('resModalLogoHolder');
  if (logoHolder) {
    const logoUrl = state.rushMode === 'brain' ? (Assets.getLogo('brainRush') || Assets.getLogo('oniRush')) : Assets.getLogo('oniRush');
    logoHolder.innerHTML = logoUrl ? `<div class="logo-alive-wrap"><div class="logo-alive-halo"></div><img src="${logoUrl}" alt="RUSH RESULT" class="logo-alive-img max-h-24"></div>` : '';
  }
  document.getElementById('resChains').textContent = `${state.rushChains} 連`;
  document.getElementById('res6000').textContent = `${state.rush6000Count} 回`;
  document.getElementById('resSpecial').textContent = `${state.rushRestartCount}回 / ${state.rushHoryurenCount}回`;
  document.getElementById('res1500').textContent = `${state.rush1500Count}回 / ${state.rush300Count}回`;
  { const rn = document.getElementById('resNet');     // ★v11.1 ウェディングかカヲルくんがあったRUSHは、総獲得数をダイヤの数字で
    const dh = (state.rushWeddingCount > 0 || state.rushKwDone) && typeof DiaNum !== 'undefined' ? DiaNum.html(state.rushDisp, 'min(10vw,46px)', '個') : null;
    rn.classList.toggle('gold-grad-text', !dh); rn.classList.toggle('py-1', !!dh);
    if (dh) rn.innerHTML = dh; else rn.textContent = `${state.rushDisp.toLocaleString()} 個`; }
  try { AyaAfter.set(false); } catch (e) {}
  { const card = resultModal.firstElementChild;     // ★綾波の余韻：リザルトの背景を月に
    if (card) { card.classList.toggle('aya-result', !!state.rushAya); card.style.setProperty('--aya-bg', state.rushAya ? 'url(aya_ep4.webp)' : 'none'); } }
  const cashEst = Math.round(state.rushNet * exchangeRate);
  const lastIwakan = state.rushIwakanNotes.length > 0 ? `\n見た演出：${rareNotes(state.rushIwakanNotes, 3).map(iwaSay).join(' / ')}` : '';     // ★v17.03 珍しい順に3つまで
  document.getElementById('resSummaryText').textContent =
    `獲得純増 ${state.rushNet.toLocaleString()}発（換金目安 ${cashEst.toLocaleString()}円）` +
    (state.rushWeddingCount > 0 ? `\nWEDDING 12,000 ×${state.rushWeddingCount}回!!` : '') + lastIwakan;
  // 記録：復活(死に戻り)が確定していない＝このRUSHが本当に終わった時だけ書き込む
  const rkEl = document.getElementById('resRank');
  if (rkEl) rkEl.classList.add('hidden');
  if (!state.pendingResultRevival) {
    let rk = null;
    try { rk = Records.commitRush({ disp: state.rushDisp, net: state.rushNet, chains: state.rushChains, n6000: state.rush6000Count, wed: state.rushWeddingCount, spin: state.rushStartSpin, pm: state.rushPrem || [], rr: state.rushRestartCount, n3: state.rush300Count }); } catch (e) {}
    state.rushOpen = false; lifeSync();   // RUSH記録の確定と同時に、この払出を収支へ反映
    if (rk && rkEl) {
      // 自己ベスト（端末内）は即表示、オンライン順位（本日／歴代）は取得でき次第そっと差し込む（リザルトのテンポは落とさない）
      const myTok = ++rankTok;
      const paint = (on) => {
        if (myTok !== rankTok) return;
        const parts = [];
        if (on && on.day > 0) parts.push(`本日 ${on.day} 位`); else if (on && on.day === 0) parts.push('本日 100位圏外');
        if (on && on.all > 0) parts.push(`🏆 歴代 ${on.all} 位`);
        if (rk.selfRank > 0 && rk.selfRank <= 10) parts.push(`🎖 自己ベスト ${rk.selfRank} 位`);
        if (!parts.length) return;
        rkEl.textContent = parts.join('　/　');
        if (on && on.all > 0 && on.all <= 10) {   // オンライン歴代TOP10入り：お祝い
          const c = document.createElement('div'); c.className = 'gold-grad-text text-base font-black mt-1';
          c.textContent = on.all === 1 ? '歴代1位！ おめでとうございます' : '歴代TOP10入り！ おめでとう';
          rkEl.appendChild(c);
          try { FxCanvas.burstRainbow(60); StudioAudio.playFile('charin'); } catch (e) {}
        }
        rkEl.classList.remove('hidden');
      };
      paint(null);
      try { Records.fetchRanks(state.rushDisp, rk.id).then(paint).catch(() => {}); } catch (e) {}
    }
  }
  if (window.Fx2) Fx2.door();
  resultModal.classList.remove('hidden'); updateStatsUI();
  if (state.pendingKaworu && state.pendingKaworu.akirame) { const my = ++akiTimerTok; setTimeout(() => { if (my === akiTimerTok) runAkirameRevival(); }, 1600); }   // 諦め注意
}

// ★諦め注意：結果画面の上に下から「諦め注意!!」→ 6000獲得してRUSH継続（残りST＝144−潜伏で消化した回転）
let akiBusy = false, akiTimerTok = 0;
async function runAkirameRevival() {
  dropIwAns();
  const kw = state.pendingKaworu;
  if (akiBusy || !kw || !kw.akirame) return;
  akiBusy = true; akiTimerTok++;
  state.pendingKaworu = null; state.pendingResultRevival = false;
  const tok = ++seqToken; state.phase = 'ANIMATING'; setControlMode('BUSY');
  try {
    pmNote('akirame'); state.rushIwakanNotes.push('諦め注意');
    const ov = await playAkirameOnResult(tok);
    resultModal.classList.add('hidden');
    try { ov.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 320, fill: 'forwards' }); setTimeout(() => ov.remove(), 340); } catch (e) {}
    await sp6000Finale(tok, '諦め注意');
    state.preHead = kw.head; state.preSkip = kw.k;
    award6000AndContinue();
  } catch (e) {} finally { akiBusy = false; }
}

// =========================================================================
// スマホ親指＆PCスペース共通「長押しハンドル」
// =========================================================================
let handleActive = false, handleDelay = null, handleLoop = null, handleLocked = false;

function setHandleVisual(on) {
  ['btnTouchHandle', 'btnRushTouchHandle'].forEach(id => { const el = document.getElementById(id); if (el) el.classList.toggle('handle-btn-active', on); });
}
function stopHandleHold(lockUntilRelease = false) {
  if (handleDelay) { clearTimeout(handleDelay); handleDelay = null; }
  if (handleLoop) { clearInterval(handleLoop); handleLoop = null; }
  if (lockUntilRelease) handleLocked = true;
  setHandleVisual(false);
  if (state.phase === 'NORMAL' && !state.autoMode && !(window.Fx2 && Fx2.isInit())) randomMissReels();
  else if (state.phase === 'RUSH' && !state.autoMode) {
    if (state.rushMode === 'onigakari') randomOniMissReels(false);
    else if (state.rushMode === 'rem') randomRemMissReels(false);
    else if (state.rushMode === 'brain') randomBrainMissReels(false);
  }
}
function stepHandleSpin(isContinuous) {
  if (!resultModal.classList.contains('hidden') || !settingsModal.classList.contains('hidden') || !dataModal.classList.contains('hidden')) { stopHandleHold(true); return; }
  if (state.phase === 'NORMAL') {
    stopAuto();
    const res = drawNormalSpin();
    if (res.bareType || res.isHit) { stopHandleHold(true); startNormalReach(res); }
    else {
      clearVisualEffects(); setActiveScene('normal');
      if (isContinuous) {
        setReels(Math.floor(Math.random()*8)+1, Math.floor(Math.random()*8)+1, Math.floor(Math.random()*8)+1, { spinning: [true, true, true] });
        normalTitle.textContent = `${state.currentSpin.toLocaleString()} 回転`; normalTitle.className = 'text-lg sm:text-2xl font-black text-white num-fixed';
        normalSub.textContent = '連続回転中';
      } else {
        randomMissReels();
        normalTitle.textContent = `${state.currentSpin.toLocaleString()} 回転`; normalTitle.className = 'text-lg sm:text-2xl font-black text-white num-fixed';
        normalSub.textContent = '通常変動中';
      }
      updateStatsUI();
    }
    return;
  }
  if (state.phase === 'RUSH') {
    if (state.longSb) return;     // 遠い先バレ中は自動で回る
    stopAuto();
    const ev = spinRushOnce();
    if (!ev) { stopHandleHold(true); return; }
    if (ev.type !== 'MISS' || ev.teaser) stopHandleHold(true);
    handleRushEvent(ev, { fromAuto: false });
    return;
  }
  stopHandleHold(true);
}
function beginHandlePress() {
  if (handleActive || handleLocked) return;
  handleActive = true; setHandleVisual(true);
  if (canTapUniBotan()) { handleLocked = true; triggerUniBotanTap(); setHandleVisual(false); return; }
  if (state.phase === 'REACH') {
    if (!pushButtonArea.classList.contains('hidden')) { handleLocked = true; btnOniPush.click(); setHandleVisual(false); }
    return;
  }
  stepHandleSpin(false);
  if (!handleLocked) {
    handleDelay = setTimeout(() => {
      if (!handleActive || handleLocked) return;
      handleLoop = setInterval(() => { if (!handleActive || handleLocked) { stopHandleHold(false); return; } stepHandleSpin(true); }, 60);
    }, 210);
  }
}
function endHandlePress() { handleActive = false; handleLocked = false; stopHandleHold(false); }

['btnTouchHandle', 'btnRushTouchHandle'].forEach(id => {
  const el = document.getElementById(id); if (!el) return;
  el.addEventListener('pointerdown', (e) => { e.preventDefault(); beginHandlePress(); });
  el.addEventListener('pointerup', endHandlePress);
  el.addEventListener('pointercancel', endHandlePress);
  el.addEventListener('pointerleave', endHandlePress);
});

window.addEventListener('keydown', (e) => {
  const tag = (e.target && e.target.tagName) || '';
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
  if (e.code !== 'Space') return;
  e.preventDefault();
  if (typeof RushSelect !== 'undefined' && RushSelect.isOpen()) return;
  const st = window.__spaceTarget;     // ★v11 画面に押せるボタン（PUSH・長押し・ATTACKなど）が出ていればそれを押す
  if (st && st.el && st.el.isConnected) { if (!e.repeat) st.down(); return; }
  if (!e.repeat) beginHandlePress();
});
window.addEventListener('keyup', (e) => { if (e.code !== 'Space') return; const st = window.__spaceTarget; if (st && st.up && st.el && st.el.isConnected) { st.up(); return; } endHandlePress(); });
window.addEventListener('blur', endHandlePress);

// =========================================================================
// 🧪 テストモード（記録されない別枠）＆設定モーダル
//   ・通常時（待機中）にだけ入れる。入った瞬間の遊技データをスナップショット保存し、終了時に完全復元する
//   ・テスト中の出玉・履歴・差玉グラフ・ランキング記録は一切残さない（records.js 側も TestMode.active を見て書き込みを拒否）
//   ・無限ST／強制当選などの開発用機能は、テストモード中だけ有効
// =========================================================================
const promoTestMenu = document.getElementById('promoTestMenu');

const DevForce = { nextRushHit: null, wedding: false, cleanReserve: false, normalHit: null, fx: null, prem: null, kaworu: false,
  hitFx: null, missFx: null, hold: null, cdMode: null, surprise: null, furu: false, akirame: false };   // v9.30：本家演出のテスト用
function resetDevForce() { DevForce.nextRushHit = null; DevForce.wedding = false; DevForce.cleanReserve = false; DevForce.normalHit = null; DevForce.fx = null; DevForce.prem = null; DevForce.kaworu = false;
  DevForce.hitFx = null; DevForce.missFx = null; DevForce.hold = null; DevForce.cdMode = null; DevForce.surprise = null; DevForce.furu = false; DevForce.akirame = false; DevForce.f2chal = null; DevForce.f2reach = null; DevForce.horyu = null; }

const TEST_DATA_KEYS = [
  'phase', 'activeScene', 'currentSpin', 'totalNormalSpins', 'firstHits', 'rushHits', 'sakibareTotal', 'sakibareWins',
  'totalInvestYen', 'balls', 'unspentFrac', 'spentBalls', 'rushOpen', 'pendingReach', 'pendingRushHit', 'pendingResultRevival', 'kaworuHidden', 'pendingKaworu', 'preHead', 'preSkip', 'rushAya', 'rushKwDone', 'hasVStock', 'hasVStockRed',
  'reserveQueue', 'stLookaheadQueue', 'remSakibareActive', 'stRemaining', 'rushChains', 'rushDisp', 'rushNet', 'rush6000Count',
  'rushWeddingCount', 'rushHoryurenCount', 'rushRestartCount', 'rush1500Count', 'rush300Count', 'rushIwakanNotes', 'rushStartSpin', 'sessionGraphPoints',
  'sessionMaxChains', 'sessionMaxOneShot', '_spinsSinceGraphSample', 'history', 'sitBalls'
];

function showToast(msg, ms = 2300) {
  let el = document.getElementById('appToast');
  if (!el) {
    el = document.createElement('div'); el.id = 'appToast';
    el.style.cssText = 'position:fixed;left:50%;bottom:16%;transform:translateX(-50%);z-index:1100;padding:8px 14px;border-radius:999px;'
      + 'font-size:11px;font-weight:900;background:rgba(0,0,0,.92);border:1px solid rgba(251,191,36,.8);color:#fef3c7;'
      + 'box-shadow:0 8px 24px rgba(0,0,0,.6);pointer-events:none;opacity:0;transition:opacity .3s;max-width:92vw;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;';
    document.body.appendChild(el);
  }
  el.textContent = msg; el.style.opacity = '1';
  clearTimeout(el._t); el._t = setTimeout(() => { el.style.opacity = '0'; }, ms);
}

// 通常時の画面へ強制的に戻す（テストモード専用の内部処理。実戦データには触れない）
function devReturnToNormal() {
  dropIwAns();
  seqToken++; stopAuto(); stopHandleHold(false); resetDevForce();
  hideFullscreenOverlay(); resultModal.classList.add('hidden');
  state.phase = 'NORMAL'; state.pendingReach = null; state.pendingRushHit = null; state.pendingResultRevival = false;
  state.kaworuHidden = null; state.pendingKaworu = null; state.preHead = null; state.preSkip = 0; state.longSb = null; state.ochiSb = false; state.skipResume = false;
  state.reserveQueue = []; state.stLookaheadQueue = []; state.remSakibareActive = false; state.hasVStock = false; state.hasVStockRed = false; state.stRemaining = 0;
  clearVisualEffects(); FxCanvas.clearAll(); FxCanvas.setAmbient('ember'); updateReserveSlots('NORMAL');
  if (rushMetaHud) rushMetaHud.classList.add('hidden');
  if (rushModeBar) rushModeBar.classList.add('hidden');
  if (rushStatusBar) rushStatusBar.classList.add('hidden');
  if (rushTopBadge) rushTopBadge.classList.add('hidden');
  pushButtonArea.classList.add('hidden');
  setVStockBadge(false); setActiveScene('normal'); setReels(7, 3, 7, { init: true });
  normalTitle.textContent = 'STANDBY'; normalTitle.className = 'text-lg sm:text-2xl font-black text-white';
  normalSub.textContent = 'ハンドルで開始';
  setControlMode('NORMAL'); BgmEngine.resume('normal'); updateStatsUI();
}

const TestMode = (() => {
  let active = false, snapJson = null;

  function paint() {
    document.documentElement.classList.toggle('is-test-mode', active); if (window.Fx2) { Fx2.sync(); Fx2.preload(); }
    const pill = document.getElementById('testPill'); if (pill) pill.classList.toggle('hidden', !active);
    const btn = document.getElementById('btnToggleTestMode');
    if (btn) {
      btn.textContent = active ? '🧪 テストモードを終了して元に戻す' : '🧪 テストモードに入る';
      btn.className = active
        ? 'w-full py-2.5 rounded-xl text-[11px] font-black bg-emerald-600 border border-emerald-200 text-white shadow active:scale-95 transition'
        : 'w-full py-2.5 rounded-xl text-[11px] font-black bg-slate-900 border border-emerald-500/70 text-emerald-300 active:scale-95 transition';
    }
    const st = document.getElementById('testModeState');
    if (st) st.textContent = active ? '🟢 テスト中：出玉・履歴・ランキングには一切記録されません' : '⚪ 通常：実戦データを記録しています';
    const tools = document.getElementById('btnOpenTestTools'); if (tools) tools.classList.toggle('hidden', !active);
    const rp = document.getElementById('ratePanelTest'); if (rp) rp.classList.toggle('hidden', !active);
    const rn = document.getElementById('ratePanelNote'); if (rn) rn.classList.toggle('hidden', active);
    const simTab = document.querySelector('.data-tab[data-dtab="sim"]'); if (simTab) simTab.classList.toggle('hidden', !active);
    const inf = document.getElementById('btnDevInfRush');
    if (inf) {
      inf.textContent = `♾️ 無限ST: ${infiniteRushMode ? 'ON' : 'OFF'}`;
      inf.className = infiniteRushMode
        ? 'py-2 px-2 rounded-xl font-black bg-emerald-600 border border-yellow-200 text-white shadow active:scale-95 transition'
        : 'py-2 px-2 rounded-xl font-black bg-slate-900 border border-emerald-500/60 text-emerald-300 active:scale-95 transition';
    }
  }

  function enter() {
    if (active) return true;
    if (state.phase !== 'NORMAL' || !resultModal.classList.contains('hidden')) { showToast('通常時（待機中）にだけ切り替えできます'); return false; }
    stopAuto(); stopHandleHold(false);
    const snap = {}; TEST_DATA_KEYS.forEach(k => { snap[k] = state[k]; });
    snapJson = JSON.stringify(snap);
    active = true; infiniteRushMode = false; resetDevForce(); paint();
    return true;
  }

  function exit() {
    if (!active) return;
    devReturnToNormal();                                   // 進行中の演出を止めて通常画面へ
    try { Object.assign(state, JSON.parse(snapJson)); } catch (e) { console.error('test snapshot restore failed', e); }
    active = false; snapJson = null; infiniteRushMode = false; resetDevForce();
    promoTestMenu.classList.add('hidden');
    exchangeRate = 4.0; rotRate = RateEngine.current;            // テストで変えた換金率・回転率は通常に戻す（通常は等価固定＋日替わり回転率）
    if (window.Fx2) Fx2.setOn(true); paint(); if (typeof DataPanel !== 'undefined' && DataPanel.isOpen('sim')) DataPanel.setTab('stats');
    state.phase = 'NORMAL'; setActiveScene('normal'); setControlMode('NORMAL');
    updateStatsUI(); LiveSlump.draw(); DataPanel.refresh();
  }

  paint();
  return { get active() { return active; }, enter, exit, paint };
})();

document.getElementById('btnOpenSettings').addEventListener('click', () => settingsModal.classList.remove('hidden'));
document.getElementById('btnCloseSettings').addEventListener('click', () => settingsModal.classList.add('hidden'));
settingsModal.addEventListener('click', (e) => { if (e.target === settingsModal) settingsModal.classList.add('hidden'); });
document.getElementById('btnClosePromoMenu').addEventListener('click', () => promoTestMenu.classList.add('hidden'));
document.getElementById('testPill').addEventListener('click', () => promoTestMenu.classList.toggle('hidden'));
document.getElementById('btnOpenTestTools').addEventListener('click', () => { settingsModal.classList.add('hidden'); promoTestMenu.classList.remove('hidden'); });
// ★テストモードのパスワード（0218）。一度解除したら、このページを開いている間は聞かない
let testUnlocked = false;
function askTestPass() {
  return new Promise((resolve) => {
    if (testUnlocked) return resolve(true);
    const ov = document.createElement('div');
    ov.style.cssText = 'position:fixed;inset:0;z-index:3000;background:rgba(0,0,0,.82);display:flex;align-items:center;justify-content:center;padding:16px;';
    ov.innerHTML = '<div style="width:100%;max-width:300px;background:#12070a;border:2px solid #f59e0b;border-radius:16px;padding:16px;text-align:center;color:#fde68a;font-weight:900;">'
      + '<div style="font-size:13px;margin-bottom:10px;">🧪 テストモード パスワード</div>'
      + '<input id="tpIn" type="password" inputmode="numeric" autocomplete="off" maxlength="8" style="width:100%;padding:10px;border-radius:10px;background:#000;border:1px solid #92400e;color:#fff;text-align:center;font-size:20px;letter-spacing:.4em;">'
      + '<div id="tpMsg" style="min-height:16px;font-size:10px;color:#fca5a5;margin-top:6px;"></div>'
      + '<div style="display:flex;gap:8px;margin-top:8px;"><button id="tpNo" style="flex:1;padding:9px;border-radius:10px;background:#1f2937;color:#e5e7eb;border:1px solid #4b5563;font-size:12px;font-weight:900;">キャンセル</button>'
      + '<button id="tpOk" style="flex:1;padding:9px;border-radius:10px;background:#b45309;color:#fff;border:1px solid #fcd34d;font-size:12px;font-weight:900;">OK</button></div></div>';
    document.body.appendChild(ov);
    const inp = ov.querySelector('#tpIn'), msg = ov.querySelector('#tpMsg');
    const done = (ok) => { ov.remove(); resolve(ok); };
    const go = () => { if (inp.value === '0218') { testUnlocked = true; done(true); } else { msg.textContent = 'パスワードが違います'; inp.value = ''; inp.focus(); } };
    ov.querySelector('#tpOk').addEventListener('click', go);
    ov.querySelector('#tpNo').addEventListener('click', () => done(false));
    inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') go(); });
    setTimeout(() => { try { inp.focus(); } catch (e) {} }, 50);
  });
}
document.getElementById('btnToggleTestMode').addEventListener('click', async () => {
  if (TestMode.active) { TestMode.exit(); showToast('テストモードを終了しました（元の状態に戻りました）'); return; }
  if (!(await askTestPass())) return;
  if (TestMode.enter()) { settingsModal.classList.add('hidden'); promoTestMenu.classList.remove('hidden'); showToast('🧪 テストモード開始：記録されません'); }
});
document.getElementById('btnDevExitTest').addEventListener('click', () => { TestMode.exit(); showToast('テストモードを終了しました（元の状態に戻りました）'); });

function devGuard() { if (!TestMode.active) { showToast('テストモード中のみ使えます'); return false; } return true; }

document.getElementById('btnDevToNormal').addEventListener('click', () => {
  if (!devGuard()) return;
  promoTestMenu.classList.add('hidden'); devReturnToNormal(); showToast('通常時へ移行しました');
});
function devForceInitialHit(kind) {
  if (!devGuard()) return;
  promoTestMenu.classList.add('hidden'); devReturnToNormal();
  DevForce.normalHit = kind; window.__noRushSelectOnce = true;
  stepHandleSpin(false);                                   // 強制された初当たりを通常の流れで再生
  handleLocked = false; handleActive = false;              // ボタン操作なのでハンドルの長押しロックは残さない
}
document.getElementById('btnDevHit1500R').addEventListener('click', () => devForceInitialHit('1500R'));
document.getElementById('btnDevHit1500N').addEventListener('click', () => devForceInitialHit('1500N'));
document.getElementById('btnDevHit3000').addEventListener('click', () => devForceInitialHit('3000'));
document.getElementById('btnDevInstantRush').addEventListener('click', () => {
  if (!devGuard()) return;
  promoTestMenu.classList.add('hidden'); devReturnToNormal();
  window.__noRushSelectOnce = true; enterOnigakariRush(state.currentSpin || 1, false);
});
document.getElementById('btnDevInfRush').addEventListener('click', () => {
  if (!devGuard()) return;
  infiniteRushMode = !infiniteRushMode;
  TestMode.paint();
  if (infiniteRushMode && state.phase === 'RUSH') { state.stRemaining = SPEC.ST_TOTAL; updateStatsUI(); }
});

// ★テストツール用：RUSH突入→実際に6,000を獲得→（その直後に）ウェディング演出へ入るまでの本番どおりの流れを自動再生
//   テストモードへ自動で入り（記録されない）、終了は画面上部の「TEST」から。メニューには一切表示しない。
async function runRealFlowTest() {
  if (!TestMode.active) { if (!(await askTestPass())) return; if (!TestMode.enter()) return; }
  settingsModal.classList.add('hidden'); promoTestMenu.classList.add('hidden');
  devReturnToNormal();
  DevForce.cleanReserve = true; DevForce.nextRushHit = 'BONUS_6000'; DevForce.wedding = true;
  showToast('🧪 TEST', 1400);
  window.__noRushSelectOnce = true; enterOnigakariRush(1, false);
  const t0 = Date.now();
  while (state.phase !== 'RUSH' && Date.now() - t0 < 4000) await new Promise(r => setTimeout(r, 60));
  if (state.phase !== 'RUSH') return;
  await new Promise(r => setTimeout(r, 900));              // RUSH突入直後の「いつもの間」
  if (state.phase !== 'RUSH') return;
  handleRushEvent(spinRushOnce(), { fromAuto: false });    // 以降は本番と同じ：6,000獲得演出 → 加算 → ST開始 → 0.85秒後に暗転ウェディング
  handleLocked = false; handleActive = false;
}

// ★テストツール用：RUSH突入→6000当選を強制→（超プレミア／最後のシ者）の本番どおりの流れ。記録・ランキングには一切残らない
//   最後のシ者は「ST残り10回転・累計払出3万発超え」の状態から開始（最初の1回転が潜伏する6000。あと9回転回すとリザルト→虹ボタン）
async function runRushFlowTest({ prem = null, kaworu = false, reLast = false } = {}) {
  if (!TestMode.active) { if (!(await askTestPass())) return; if (!TestMode.enter()) return; }
  settingsModal.classList.add('hidden'); promoTestMenu.classList.add('hidden');
  devReturnToNormal();
  DevForce.cleanReserve = true; DevForce.nextRushHit = reLast ? 'RESTART' : 'BONUS_6000';
  if (prem) DevForce.prem = prem;
  if (kaworu) DevForce.kaworu = true;
  showToast('🧪 TEST', 1400);
  window.__noRushSelectOnce = true; enterOnigakariRush(1, false);
  const t0 = Date.now();
  while (state.phase !== 'RUSH' && Date.now() - t0 < 4000) await new Promise(r => setTimeout(r, 60));
  if (state.phase !== 'RUSH') return;
  if (kaworu) {
    state.stRemaining = SPEC.KAWORU_LAST; state.rushDisp = 36000; state.rushNet = 33600; state.rushChains = 7; state.rush6000Count = 5;
    updateStatsUI(); showToast('🧪 ラスト10回転・累計3万発超えから開始。最初の1回転で6000が潜伏します（あと9回転回してください）', 4200);
  }
  if (reLast) { state.stRemaining = 1; updateStatsUI(); showToast('🧪 ST最終回転でRe:Start（記録には残りません）', 2600); }     // ★v16.01 テスト：「Re:」
  await new Promise(r => setTimeout(r, 900));
  if (state.phase !== 'RUSH') return;
  handleRushEvent(spinRushOnce(), { fromAuto: false });
  handleLocked = false; handleActive = false;
}

// ★更新情報：設定からいつでも見られる。大きな更新の時だけ、その行に big: 1 を付けると、初めて開いた時に自動で出る（小さい直しは書かなくてよい）
const CHANGELOG = [      // ★更新情報：最新の1件だけ（更新日時と短い内容）
  { v: 'v19.00', date: '2027/01', items: ['演出を大幅にリニューアルしました。筐体・通常時・リーチ・RUSH・終了画面が、実機に近い見た目になりました', 'PUSHボタンは真ん中です。押せる時に大きく光ります', 'RUSHオートを速くして、スキップをなくしました', '確率と出玉は変わりません'] },
  { v: 'v18.10', date: '2027/01', items: ['初当たり・RUSH突入・3000の背景を、液晶いっぱいの虹に戻しました', 'リーチのペテルギウスの絵を外しました', 'リーチのカットインを短くして、テンポを上げました'] },
  { v: 'v18.09', date: '2026/12', items: ['1月1日から「1日10万円勝負」が始まります。全員同じ10万円分で、その日の収支を競います。残りは画面に出ます'] },
  { v: 'v18.08', date: '2026/12', items: ['回転率は、台の画面の数字パネルの上に出るようになりました（今日その台で自分が打った分の実測）'] },
  { v: 'v18.04', date: '2026/12', items: ['当たり画面を新しくしました。300・1500はVを大きく、6000は入り方で背景が変わります', 'リーチの絵を明るく大きくして、緑・赤・金のカットインを追加しました', '6000の演出を軽くしました（確率・出玉は変わりません）'] },
  { v: 'v18.02', date: '2026/12', items: ['上の帯とボタンの並びを3台でそろえました（ホールへは左上から）。遊び方のページを追加しました', '裏ボタンをやめて、普通のPUSHボタンにしました（裏ボタンの称号もなくしました）', 'ハンドルと1回転をひとつにまとめました（タップで1回転・長押しで連続）'] },
  { v: 'v18.01', date: '2026/12', items: ['飾りだけの光や動きを減らして、さらに軽くしました（当たりの合図になる演出・確率・出玉は変わりません）'] },
  { v: 'v18.00', date: '2026/12', items: ['大幅に軽くしました。開いた直後の固まりをなくし、通常時・RUSH・当たりの演出の動きをなめらかにしました（確率・出玉は変わりません）'] },
  { v: 'v17.11', date: '2026/12', items: ['長押しで文字や画像が選択されないようにしました'] },
  { v: 'v17.10', date: '2026/12', items: ['ホールの「みんなの履歴」に、当たり・RUSHが出るように'] },
  { v: 'v17.09', date: '2026/12', items: ['ダイヤの数字からコンマをなくしました（数字だけで見やすく）'] },
  { v: 'v17.08', date: '2026/12', items: ['動作を軽くしました（見た目・確率・出玉は変わりません）'] },
  { v: 'v17.07', date: '2026/12', items: ['設定に「自動ボタン」を追加（PUSHボタンが出てから約1秒で自動で押します。虹のボタンは手で押します）', 'RUSHオート：先読みや当たりのあとも、自動で回り続けるように（リザルトで止まります）'] },
  { v: 'v17.06', date: '2026/12', items: ['マイデータ・ランキングに「先月」を追加'] },
  { v: 'v17.05', date: '2026/12', items: ['ホール「KingAndoサウザンド」がオープンしました。ホールで台番号を選んで座ります', '持ち玉はホールで共通です。日付が変わると自動で精算され、前日の収支報告が出ます', '回転率は台ごと・日ごとに変わります。台選びも楽しんでください', '「リセット」は「🏠 ホール」ボタンに変わりました', '台データに「🏠 ホール」タブ（全台の生涯収支・ホールのランキング）を追加'] },
  { v: 'v17.00', date: '2026/12/11', items: ['演出をたくさん追加しました'] },
  { v: 'v16.01', date: '2026/12/10 21:00', items: ['「頂への道」の称号を少し見直しました', '称号を大きく見直し、たくさん追加しました（プラチナ称号も登場）', '称号の画面を「頂への道」と「やりこみ称号」に分けました', '一部の称号が取れない不具合を直しました'] },
  { v: 'v13', date: '2026/12/09 21:00', items: ['台データを4つのタブに整理（直近／マイデータ／ランキング／称号）', 'マイデータで今日・昨日・今月・通算を切り替え', 'ランキングに回転数・連チャンなどを追加', 'ウェディングの演出を強化', '一部のプレミア演出を強化'] },
];
function showUpdateInfo(onClose) {
  const old = document.getElementById('updInfo'); if (old) old.remove();
  const ov = document.createElement('div'); ov.id = 'updInfo';
  ov.style.cssText = 'position:fixed;inset:0;z-index:9985;display:flex;align-items:center;justify-content:center;background:rgba(0,0,0,.6);padding:16px;';
  const list = CHANGELOG.slice(0, 1).map(c => `<div><div style="font-size:12px;font-weight:900;color:#fcd34d;">${c.v}（${c.date} 更新）</div>${c.items.map(t => `<div style="margin-top:6px;font-size:15px;font-weight:900;color:#fff;">・${t}</div>`).join('')}</div>`).join('');
  ov.innerHTML = `<div style="width:min(340px,92vw);max-height:80vh;overflow:auto;border-radius:16px;border:2px solid #fbbf24;background:linear-gradient(180deg,#2a0c06,#120604);box-shadow:0 0 30px rgba(251,191,36,.45);padding:18px 18px 14px;">
    <div style="text-align:center;font-size:17px;font-weight:900;color:#fde68a;margin-bottom:12px;">📢 更新情報</div>${list}
    <button id="updInfoOk" style="margin-top:16px;width:100%;padding:10px;border-radius:12px;font-weight:900;background:#b45309;color:#fff;border:1px solid #fcd34d;">OK</button></div>`;
  document.body.appendChild(ov);
  let done = false;
  const close = () => { if (done) return; done = true; ov.remove(); if (onClose) setTimeout(onClose, 250); };
  ov.addEventListener('click', (e) => { if (e.target === ov) close(); });
  document.getElementById('updInfoOk').addEventListener('click', close);
}
(() => {
  try { const k = 'rezero-oni2:seenVer', LV = CHANGELOG[0].v; if (CHANGELOG[0].big && localStorage.getItem(k) !== LV) { localStorage.setItem(k, LV); setTimeout(() => showUpdateInfo(() => { try { Records.askTitleOnce(); } catch (e) {} }), 1400); } } catch (e) {}   // ★v10 更新情報のあとに一度だけ「称号を設定できます」（称号が無い人には出さない）
  const b = document.getElementById('btnUpdInfo'); if (b) b.addEventListener('click', () => { settingsModal.classList.add('hidden'); showUpdateInfo(); });
})();

// ★v9.30 テスト：本家演出。RUSHに入って（入っていなければ）モードを合わせ、当たり／ハズレを指定して1回転だけ回す
async function runRushFxTest({ hit = null, mode = 'onigakari', setup = null } = {}) {
  if (!TestMode.active) { if (!(await askTestPass())) return; if (!TestMode.enter()) return; }
  settingsModal.classList.add('hidden'); promoTestMenu.classList.add('hidden');
  stopAuto();
  if (state.phase !== 'RUSH') {
    devReturnToNormal(); window.__noRushSelectOnce = true; enterOnigakariRush(1, false);
    const t0 = Date.now();
    while (state.phase !== 'RUSH' && Date.now() - t0 < 6000) await new Promise(r => setTimeout(r, 60));
    if (state.phase !== 'RUSH') return;
    await new Promise(r => setTimeout(r, 900));
  }
  if (state.rushMode !== mode) { setRushModeUI(mode); await new Promise(r => setTimeout(r, 450)); }
  if (state.stRemaining < 5) { state.stRemaining = 40; updateStatsUI(); }
  state.cmStreak = null; try { OniCM.clear(); } catch (e) {}
  state.longSb = null; state.ochiSb = false; state.skipResume = false; try { clearIwakanEffects(); } catch (e) {}
  state.reserveQueue = []; state.remSakibareActive = false;
  state.stLookaheadQueue = [{ hit: false, bonusType: null, isReserve: false, remSakibare: false, remPat: 'NORMAL' }];
  
  if (hit) DevForce.nextRushHit = hit;
  if (setup) setup();
  showToast('🧪 TEST', 900);
  handleRushEvent(spinRushOnce(), { fromAuto: false });
  handleLocked = false; handleActive = false;
}
// ★v16.02 新演出プレビュー（テストモード専用）。押すとプレビューもONになる
function nfTest(k) {
  if (!window.NewFx) return;
  if (k === 'nf_toggle') { NewFx.setOn(!NewFx.isOn()); showToast(NewFx.isOn() ? '🆕 新演出ON' : '新演出OFF（旧演出で見比べ）', 1800); return; }
  if (!NewFx.isOn()) NewFx.setOn(true);
  if (k === 'nf_kanji') { NewFx.queue('kanji'); runRushFxTest({ hit: 'BONUS_6000', mode: 'onigakari' }); return; }
  if (k === 'nf_vanish') { NewFx.queue('vanish'); runRushFxTest({ hit: 'BONUS_1500', mode: 'onigakari' }); return; }
  if (k === 'nf_walkR' || k === 'nf_rev' || k === 'nf_revL') { NewFx.queue(k.slice(3)); runRushFxTest({ hit: 'BONUS_1500', mode: 'onigakari' }); return; }
  if (k === 'nf_approach') { NewFx.queue('approach'); runRushFxTest({ hit: 'BONUS_6000', mode: 'onigakari' }); return; }
  if (k === 'nf_pass') { devReturnToNormal(); DevForce.nfPass = true; setTimeout(() => devForceInitialHit('3000'), 300); return; }
  if (k === 'nf_shiro') { devReturnToNormal(); DevForce.shiro = true; setTimeout(() => devForceInitialHit('3000'), 300); return; }
  if (k === 'nf_oni' || k === 'nf_brain' || k === 'nf_rem') { runRushFxTest({ mode: k === 'nf_oni' ? 'onigakari' : k.slice(3) }); return; }
  if (k === 'nf_normal') { devReturnToNormal(); showToast('通常時の背景（初当たり後・300回転ごとに切り替わります）', 2400); return; }
}
const NEW_FX_TESTS = {
  n_ochi2:    { hit: 'BONUS_6000', setup: () => { DevForce.surprise = 'ochi2'; } },
  n_ochib:    { hit: 'BONUS_6000', mode: 'brain', setup: () => { DevForce.surprise = 'ochi2'; } },
  n_ochisb:   { setup: () => { ochiSbTest(); } },
  n_ochisbr:  { mode: 'rem', setup: () => { ochiSbTest(true); } },
  n_ochi:     { hit: 'BONUS_6000', setup: () => { DevForce.surprise = 'ochi'; } },
  n_atk:      { hit: 'BONUS_6000', setup: () => { DevForce.hitFx = 'atk'; } },
  n_batk:     { hit: 'BONUS_6000', mode: 'brain', setup: () => { DevForce.hitFx = 'atk'; } },
  n_aru:      { hit: 'BONUS_1500', setup: () => { DevForce.hitFx = 'aru'; } },
  n_arur:     { hit: 'BONUS_6000', setup: () => { DevForce.hitFx = 'aru_r'; } },
  n_aruf:     { setup: () => { DevForce.missFx = 'ONI_ARU_GAZE2'; } },
  n_arus:     { setup: () => { DevForce.missFx = 'ONI_ARU_GAZE1'; } },
  n_cmb:      { setup: () => { cmStreakTest(['bronze', 'bronze', 'bronze'], 'BONUS_1500'); } },
  n_cms:      { setup: () => { cmStreakTest(['silver', 'silver', 'silver'], 'BONUS_1500'); } },
  n_cmg:      { setup: () => { cmStreakTest(['gold', 'gold', 'gold'], 'BONUS_6000'); } },
  n_cm6:      { setup: () => { cmStreakTest(['6000', '6000', '6000'], 'BONUS_6000'); } },
  n_cmgase1:  { setup: () => { cmStreakTest(['bronze'], null); } },
  n_cmgase2:  { setup: () => { cmStreakTest(['6000', '6000'], null); } },
  n_gen:      { hit: 'BONUS_1500', setup: () => { DevForce.hitFx = 'gen'; } },
  n_swarm:    { hit: 'BONUS_6000', setup: () => { DevForce.hitFx = 'swarm'; } },
  n_cd1:      { setup: () => { DevForce.missFx = 'ONI_CD_GAZE'; DevForce.cdMode = 'stop1'; } },
  n_cdsmall:  { hit: 'BONUS_6000', setup: () => { DevForce.cdMode = 'small'; } },
  n_cd36:     { hit: 'BONUS_6000', setup: () => { DevForce.cdMode = 'prem'; } },
  n_blinksp:  { hit: 'BONUS_6000', setup: () => { DevForce.hold = 'BLINK_SP'; } },
  n_horyu:    { hit: 'BONUS_1500', setup: () => { DevForce.horyu = 'BONUS_1500'; } },
  n_horyu6:   { hit: 'BONUS_1500', setup: () => { DevForce.horyu = 'BONUS_6000'; } },
  n_restart:  { hit: 'BONUS_6000', setup: () => { DevForce.surprise = 'restart_roll'; } },
  n_furu:     { hit: 'BONUS_1500', mode: 'brain', setup: () => { DevForce.furu = true; } },
  n_vibe:     { hit: 'BONUS_1500', mode: 'brain', setup: () => { DevForce.hitFx = 'vibe'; } },
  n_long:     { setup: () => { longSbTest('pokyun'); } },
  n_longiw:   { setup: () => { longSbTest('iwakan', 'BONUS_1500'); } },
  n_longbg:   { setup: () => { longSbTest('rainbowbg'); } },
  n_longoni:  { setup: () => { longSbTest('resoni', 'BONUS_1500'); } },
  n_longpuru: { setup: () => { longSbTest('rempuru'); } },
  n_longbota: { mode: 'brain', setup: () => { longSbTest('botaburu'); } },
  n_longrem:  { mode: 'rem', setup: () => { longSbTest('remlamp'); } },
  n_cmsb:     { setup: () => { cmStreakTest(['6000', '6000', '6000'], 'BONUS_6000', true); } },
  n_skipcm:   { setup: () => { cmStreakTest(['gold', 'gold', 'gold'], 'BONUS_1500'); setTimeout(() => { if (state.phase === 'RUSH') { state.skipResume = false; runRushSkip(); } }, 2600); } },
  n_cmsud:    { setup: () => { state.stLookaheadQueue = [{ hit: true, bonusType: 'BONUS_1500', isReserve: false, remSakibare: false, remPat: 'NORMAL', cmSudden: 'gold' }]; } },
  n_cmsud6:   { setup: () => { state.stLookaheadQueue = [{ hit: true, bonusType: 'BONUS_6000', isReserve: false, remSakibare: false, remPat: 'NORMAL', cmSudden: '6000' }]; } },
  n_akirame:  { hit: 'BONUS_6000', setup: () => { state.stRemaining = 3; state.rushDisp = Math.min(state.rushDisp, 20000); DevForce.akirame = true; updateStatsUI(); setTimeout(() => showToast('🧪 ハズレのまま あと2回転 回してください', 3200), 900); } },
};
// テスト：鬼図柄。いまの回転から始めて、当たりがあれば3回転目で揃う（あと2回転は手で回す）
// テスト：遠い先バレ。10回転先に当たりを置いて、先バレを出したら当たりまで自動で回る
function longSbTest(kind, hitType = 'BONUS_6000') {
  const M = () => ({ hit: false, bonusType: null, isReserve: false, remSakibare: false, remPat: 'NORMAL' });
  const q = []; for (let i = 0; i < 11; i++) q.push(M());
  const h = { hit: true, bonusType: hitType, isReserve: false, remSakibare: false, remPat: 'NORMAL', cmRolled: true };
  if (kind === 'remlamp') { h.remDefer = { pat: hitType === 'BONUS_6000' ? 'RAINBOW' : 'NORMAL' }; state.remSakibareActive = true; }
  q.push(h); state.stLookaheadQueue = q; if (state.stRemaining < 40) state.stRemaining = 60;
  DevForce.longSb = kind === 'remlamp' ? true : kind;
}
// テスト：先バレの落ちブル。次の回転で落ちて、その3回転先で6000（手で回す）
function ochiSbTest(rem) {
  const M = () => ({ hit: false, bonusType: null, isReserve: false, remSakibare: false, remPat: 'NORMAL' });
  state.stLookaheadQueue = [M(), M(), M(), { hit: true, bonusType: 'BONUS_6000', isReserve: false, remSakibare: !!rem, remPat: 'NORMAL', cmRolled: true, exRolled: true, longRolled: true, ochiAt: 4 }];
  if (rem) { state.remSakibareActive = true; triggerRemSakibareBack({ is6000: true, pat: 'NORMAL', countdownSpins: 3 }); }
  if (state.stRemaining < 40) state.stRemaining = 60; setTimeout(() => showToast('🧪 回してください', 2600), 900);
}
function cmStreakTest(seq, hitType, sb = false) {
  state.cmStreak = { seq, pos: -1, hit: !!hitType, sb };
  const M = () => ({ hit: false, bonusType: null, isReserve: false, remSakibare: false, remPat: 'NORMAL' });
  state.stLookaheadQueue = hitType ? [M(), M(), { hit: true, bonusType: hitType, isReserve: false, remSakibare: false, remPat: 'NORMAL', cmRolled: true }] : [M(), M(), M()];
  if (state.stRemaining < 20) state.stRemaining = 40;
  setTimeout(() => showToast(seq.length > 1 || hitType ? '🧪 あと2回転 回してください' : '🧪 1個で止まります', 2600), 900);
}

// ★全演出チェック（テストモードのテストツール）
document.querySelectorAll('[data-fx]').forEach(btn => {
  btn.addEventListener('click', async () => {
    if (!devGuard()) return;
    if (state.phase === 'ANIMATING' || state.phase === 'REACH') { showToast('演出中です。終わってから押してください'); return; }
    const k = btn.dataset.fx;
    if (k === 'sp') { DevForce.fx = { premier: true }; devForceInitialHit('1500R'); return; }
    if (k === 'push' || k === 'hikkome' || k === 'rainrem' || k === 'hold') {     // 超プレミア：RUSH突入→6000当選→演出→6000獲得→RUSH継続（本番どおりの流れ）
      promoTestMenu.classList.add('hidden'); runRushFlowTest({ prem: k === 'hold' ? 'holdbtn' : k }); return;
    }
    if (k === 'kaworu') { promoTestMenu.classList.add('hidden'); runRushFlowTest({ kaworu: true }); return; }
    if (k === 're_last') { promoTestMenu.classList.add('hidden'); runRushFlowTest({ reLast: true }); return; }     // ★v16.01
    if (k === 'n_ttl') { promoTestMenu.classList.add('hidden'); settingsModal.classList.add('hidden'); try { Records.openTitlePicker({ intro: '称号を設定できます' }); } catch (e) {} return; }
    if (k === 'n_select') { promoTestMenu.classList.add('hidden'); settingsModal.classList.add('hidden'); RushSelect.open(state.rushMode || 'onigakari').then(m => { if (state.phase === 'RUSH' || state.phase === 'ANIMATING') setRushModeUI(m); showToast(`選択：${m}`, 1200); }); return; }
    if (k === 'n_upd') { promoTestMenu.classList.add('hidden'); settingsModal.classList.add('hidden'); showUpdateInfo(); return; }
    if (k.startsWith('f2_')) { Fx2.test(k); return; }     // ★v19 大幅アップデートのお試し
    if (k.startsWith('nf_')) { promoTestMenu.classList.add('hidden'); nfTest(k); return; }     // ★v16.02 新演出プレビュー
    if (NEW_FX_TESTS[k]) { promoTestMenu.classList.add('hidden'); runRushFxTest(NEW_FX_TESTS[k]); return; }
    if (k === 'lite') {     // 軽量版／従来版の見比べ（この端末だけ）
      FxLite.set(!FxLite.on); const b = document.getElementById('btnLiteToggle'); if (b) b.textContent = FxLite.on ? '表示：軽量版' : '表示：従来版';
      showToast(FxLite.on ? '軽量版の表示にしました' : '従来版の表示にしました（見比べ用）', 2400); return;
    }
    if (k === 'ttl1' || k === 'ttl3') {     // 称号獲得表示の確認（見本。実際の記録は変わらない）
      promoTestMenu.classList.add('hidden');
      if (k === 'ttl1') TitlePop.push([{ n: '十連', d: 'RUSHで10連' }, { n: '最後のシ者', d: '超超プレミア「最後のシ者」を見る', secret: true }]);
      else TitlePop.push([{ n: '三万発', d: '一撃3万個' }, { n: '十連', d: 'RUSHで10連' }, { n: '紅の花嫁', d: '赤ウェディングを獲得', secret: true }, { n: '6000使い', d: '6000を100回' }]);
      return;
    }
    if (k === 'rbow') { DevForce.fx = { rainbow: true }; devForceInitialHit('3000'); return; }
    if (k === 'whale') { devForceInitialHit('3000'); return; }
    if (/^w[0-4]$/.test(k)) { promoTestMenu.classList.add('hidden'); window.forceWedVariant = Number(k[1]); runRealFlowTest(); return; }
    promoTestMenu.classList.add('hidden'); stopAuto();
    const prev = state.phase, tok = ++seqToken;
    state.phase = 'ANIMATING'; setControlMode('BUSY');
    try {
      if (k === 'exc') await playExcellentYokoku(tok);
      else if (k === 't50') await showTrustBadge('50%', { cls: 'border-amber-400 text-amber-300', tok });
      else if (k === 't80') await showTrustBadge('80%!', { cls: 'border-rose-400 text-rose-200', tok });
      else if (k === 't99') await showTrustBadge('99%!!', { cls: 'border-amber-300 text-amber-200', tok });
      else if (k === 't77') await showTrustBadge('77%!!', { prem: true, tok });
      else if (k === 't6000') await showTrustBadge('6000%!!', { prem: true, tok });
      else if (k === 'rv1500' || k === 'rv300') {     // ★v16.02 新演出プレビュー：リザルト死に戻りの1500／300（見た目だけ）
        if (window.NewFx && !NewFx.isOn()) NewFx.setOn(true);
        await runResultRevivalSequence(tok, k === 'rv1500' ? 'BONUS_1500' : 'BONUS_300');
        setActiveScene(prev === 'RUSH' ? 'rush-idle' : 'normal');     // 演出のあと元の画面へ（RUSH中に押すと紫の画面のまま残っていた）
      }
      else if (k === 'n_rempuru') await showMiniRemPuru(tok);
      else if (k === 'n_remsp' || k === 'n_remsil') {          // レム告知：特殊点滅／無音点灯（先バレ点灯→当該）
        const was = state.rushMode; state.rushMode = 'rem'; remTestOverride = true;
        try {
          clearVisualEffects(); setActiveScene('rush-idle'); setAmbientBg('rem'); setRemLampVisual('idle', { bringFront: false }); randomRemMissReels(false);
          await wait(450, tok);
          triggerRemSakibareBack({ is6000: false, pat: k === 'n_remsp' ? 'SP_BLINK' : 'SILENT', countdownSpins: 2 });
          for (let step = 2; step >= 1; step--) { await wait(700, tok); randomRemMissReels(true); updateReserveSlots('NORMAL', 'REM_CYAN', step - 1); }
          await playRemTougaiBurst({ is6000: false, bonusType: 'BONUS_1500', fromSakibare: true, token: tok });
        } finally { remTestOverride = false; state.rushMode = was; }
      }
    } catch (e) {
    } finally {
      rushTopBadge.classList.add('hidden');
      state.phase = prev; setControlMode(prev === 'RUSH' ? 'RUSH' : 'NORMAL');
      if (prev === 'RUSH') { applyRushModeVisuals(); } else { BgmEngine.resume('normal'); }
    }
  });
});

let randomCrashIdx = 0, brainTestLvIdx = 0, vTestCycleIdx = 0, yakumonoTestIdx = 0;

document.querySelectorAll('.promo-test-item').forEach(btn => {
  btn.addEventListener('click', async () => {
    if (!devGuard()) return;
    if (state.phase === 'ANIMATING' || state.phase === 'REACH') return;
    promoTestMenu.classList.add('hidden');
    stopAuto();

    const kind = btn.dataset.test;
    const prevPhase = state.phase, prevScene = state.activeScene, prevRMode = state.rushMode;
    const tok = ++seqToken;
    state.phase = 'ANIMATING'; setControlMode('BUSY');

    try {
      if (kind === 'yakumonoDrop') {
        const cols = ['red', 'gold', 'rainbow'];
        const col = cols[yakumonoTestIdx++ % cols.length];
        await triggerYakumonoDrop({ color: col, holdMs: 1200, withNiziiroBack: col === 'rainbow', token: tok });
      } else if (kind === 'restartRip') {
        await runGoldenPromotionSequence({
          fakeSub: '死に戻り', fakeTitle: 'Re:Start', fakeDesc: '出玉なし・ST144回へ巻き戻し',
          fakeStyle: 'despair', fakeSound: 'restart', fakeRestart: true, fakeIsRush: true, fakeBurstGold: false, rushMode: prevRMode,
          iwakanAnswer: '', finalSub: 'Re:Start 引き裂き昇格', finalTitle: '超・鬼がかり 6,000 BONUS!!',
          finalExtra: '払出 6,000個（実質純増 5,600発）獲得!!', finalSound: '6000', crashType: 'slash', token: tok
        });
      } else if (kind === 'vstockCycle') {
        const isRed = (vTestCycleIdx++ % 2) === 1;
        await playVStockNotice({ isRed, token: tok });
      } else if (kind === 'freeze3s') {
        await runSudden3sFreeze6000(tok);
      } else if (kind === 'countup6000') {
        await runCountUpBreak6000({ rushMode: prevPhase === 'RUSH' ? prevRMode : 'onigakari', iwakanAnswer: '残り回数巻き戻り(+1)', token: tok });
      } else if (kind === 'brain4') {
        brainTestOverride = true; state.rushMode = 'brain';
        clearVisualEffects(); setActiveScene('rush-idle'); setAmbientBg('brain'); 
        setBrainPeteLevel(0, { withFlash: false }); setBrainTextSwarm(0); setBrainButtonState('idle');
        await wait(800, tok);
        const lvs = [5, 4, 3];
        await playBrainModeSequence({ isHit: true, is6000: true, bonusType: 'BONUS_6000', isHands: brainTestLvIdx % 3 === 0, custOchiburu: true, forceTargetLv: lvs[brainTestLvIdx++ % lvs.length], token: tok });
        await runSuddenOchiburu6000({ sub: '脳が震えるRUSH', rushMode: 'brain', skipAlarm: true, token: tok });
        brainTestOverride = false;
      } else if (kind === 'remLamp') {
        remTestOverride = true; state.rushMode = 'rem';
        clearVisualEffects(); setActiveScene('rush-idle'); setAmbientBg('rem'); setRemLampVisual('idle', { bringFront: false }); randomRemMissReels(false);
        await wait(450, tok);
        triggerRemSakibareBack({ is6000: true, pat: 'RAINBOW', countdownSpins: 3 });
        for (let step = 3; step >= 1; step--) { randomRemMissReels(true); updateReserveSlots('NORMAL', 'RAINBOW', step); await wait(360, tok); }
        await playRemTougaiBurst({ is6000: true, bonusType: 'BONUS_6000', fromSakibare: true, token: tok });
        remTestOverride = false;
      } else if (kind === 'oniApproach') {
        oniTestOverride = true; state.rushMode = 'onigakari';
        clearVisualEffects(); setActiveScene('rush-idle'); setAmbientBg('rush'); 
        await playOniTenpaiAori({ isHit: true, is6000: true, bonusType: 'BONUS_6000', fixedDig: 7, token: tok });
        await playOniRemApproach6000(tok);
        oniTestOverride = false;
      } else if (kind === 'zeroAlign') {
        oniTestOverride = true; state.rushMode = 'onigakari';
        clearVisualEffects(); setActiveScene('rush-idle'); setAmbientBg('rush'); 
        await playOniTenpaiAori({ isHit: true, is6000: true, bonusType: 'BONUS_6000', fixedDig: 0, token: tok });
        await runSuddenOchiburu6000({ sub: '0揃い特別違和感!!', rushMode: 'onigakari', token: tok });
        oniTestOverride = false;
      } else if (kind === 'glassFail') {
        await playGlassShatterFail(tok);
      } else if (kind === 'revivalResult') {
        await runResultRevivalSequence(tok);
      } else {
        const modes = ['slash', 'botan', 'drop', 'shatter', 'quake'];
        await runGoldenPromotionSequence({
          fakeSub: '右打ち 55%', fakeTitle: '鬼がかり 1,500 BONUS!!', fakeDesc: '払出 1,500個（実質純増 +1,400発）獲得！',
          fakeStyle: 'gold', fakeSound: '1500', fakeRestart: false, fakeIsRush: true, fakeBurstGold: true, rushMode: prevRMode,
          iwakanAnswer: 'ひょっこり隠れレム', finalSub: '鬼がかりRUSH',
          finalTitle: '超・鬼がかり 6,000 BONUS!!', finalExtra: '払出 6,000個（実質純増 5,600発）獲得!!',
          finalSound: '6000', crashType: modes[randomCrashIdx++ % modes.length], token: tok
        });
      }
    } catch (e) {
    } finally {
      brainTestOverride = false; remTestOverride = false; oniTestOverride = false;
      state.rushMode = prevRMode; state.phase = prevPhase;
      clearVisualEffects(); setActiveScene(prevScene);
      if (prevPhase === 'RUSH') { applyRushModeVisuals(); setControlMode('RUSH'); }
      else { FxCanvas.setAmbient('ember'); setControlMode('NORMAL'); BgmEngine.resume('normal'); }
    }
  });
});

// =========================================================================
// 実戦操作ボタン
// =========================================================================
document.getElementById('btnCloseResult').addEventListener('click', async () => {
  dropIwAns();
  if (state.pendingKaworu && state.pendingKaworu.akirame) { runAkirameRevival(); return; }   // 諦め注意：閉じるを押してもそのまま復活へ
    resultModal.classList.add('hidden');
  const kwBtn = document.getElementById('btnCloseResult'); if (kwBtn) kwBtn.classList.remove('kaworu-rainbow');
  if (state.pendingResultRevival) {
    const rvType = typeof state.pendingResultRevival === 'string' ? state.pendingResultRevival : 'BONUS_6000';
    const kw = state.pendingKaworu; state.pendingKaworu = null;
    state.pendingResultRevival = false; if (!kw) pmNote('revive');
    const tok = ++seqToken; state.phase = 'ANIMATING'; setControlMode('BUSY');
    try {
      if (kw) {      // ★最後のシ者：暗転→無音フリーズ→カヲル君。6000獲得してRUSH継続（残りST＝144−潜伏消化分）
        pmNote('kaworu'); state.rushIwakanNotes.push('最後のシ者'); state.rushKwDone = true;
        // ★v11.1 いったん通常画面に戻ったように見せる → ロンギヌスの槍 → カヲルくん
        const bars = [rushMetaHud, rushModeBar, rushStatusBar].filter(Boolean);
        let release = null;
        try {
          clearVisualEffects(); FxCanvas.setAmbient('ember'); updateReserveSlots('NORMAL'); bars.forEach(b => b.classList.add('hidden'));
          setActiveScene('normal'); if (window.Fx2 && Fx2.on()) setReels(7, 3, 7, { init: true }); normalTitle.textContent = '通常時'; normalTitle.className = 'text-lg sm:text-2xl font-black text-white'; normalSub.textContent = 'RUSH終了';
          setControlMode('NORMAL'); BgmEngine.resume('normal'); updateStatsUI();     // ★左上の連チャンの札も、本当の通常時と同じように消す
          release = await playLonginusIntro(tok);
          setControlMode('BUSY');
        } finally { bars.forEach(b => b.classList.remove('hidden')); }
        await playKaworuSequence(tok, { onDark: release });
        state.preHead = kw.head; state.preSkip = kw.k;
        award6000AndContinue();
        return;
      }
      await runResultRevivalSequence(tok, rvType);
      state.rushIwakanNotes.push('リザルト死に戻り復活');
      if (rvType === 'BONUS_6000') award6000AndContinue();
      else {
        const is1500 = rvType === 'BONUS_1500';
        state.rushChains++; if (is1500) state.rush1500Count++; else state.rush300Count++; state.rushDisp += is1500 ? SPEC.DISP_1500 : SPEC.DISP_300; state.rushNet += is1500 ? SPEC.NET_1500 : SPEC.NET_300; state.balls += is1500 ? SPEC.NET_1500 : SPEC.NET_300;
        updateSessionBest(); LiveSlump.record(true); updateStatsUI();
        afterBonusReserveCheck(rvType);
      }
      return;
    } catch (e) {}
  }

  const tags = [];
  if (state.rush6000Count > 0) tags.push(`鬼6000×${state.rush6000Count}`);
  if (state.rushWeddingCount > 0) tags.push(`WEDDING12000×${state.rushWeddingCount}`);
  if (state.rushHoryurenCount > 0) tags.push(`保留連×${state.rushHoryurenCount}`);
  if (state.rushRestartCount > 0) tags.push(`Re:Start×${state.rushRestartCount}`);
  addLog(
    `${state.rushStartSpin}回`, '鬼がかりRUSH', 'bg-amber-900/80 text-amber-200 border border-amber-400/60',
    `${state.rushChains}連${tags.length ? ` (${tags.join('/')})` : ''}`,
    `${state.rushDisp.toLocaleString()}個 (${state.rushNet.toLocaleString()}発)`, 'text-amber-300'
  );

  state.phase = 'NORMAL'; state.reserveQueue = []; state.stLookaheadQueue = []; state.remSakibareActive = false;
  clearVisualEffects(); FxCanvas.setAmbient('ember'); updateReserveSlots('NORMAL');
  if (rushMetaHud) rushMetaHud.classList.add('hidden');
  if (rushModeBar) rushModeBar.classList.add('hidden');
  if (rushStatusBar) rushStatusBar.classList.add('hidden');
  setVStockBadge(false);
  setActiveScene('normal'); if (window.Fx2 && Fx2.on()) setReels(7, 3, 7, { init: true });
  normalTitle.textContent = '通常時'; normalTitle.className = 'text-lg sm:text-2xl font-black text-white';
  normalSub.textContent = 'RUSH終了';
  setControlMode('NORMAL'); BgmEngine.resume('normal'); updateStatsUI(); LiveSlump.record(true);
});


document.getElementById('btnAutoSakibare').addEventListener('click', () => {
  if (state.phase !== 'NORMAL') return;
  if (state.autoMode === 'SAKIBARE') { stopAuto(); randomMissReels(); return; }
  stopAuto(); state.autoMode = 'SAKIBARE'; setActiveScene('normal');
  document.getElementById('btnAutoSakibare').textContent = '停止';
  state.autoTimer = setInterval(() => {
    for (let i = 0; i < 5; i++) { const res = drawNormalSpin(); if (res.bareType || res.isHit) { startNormalReach(res); return; } }
    setReels(Math.floor(Math.random()*8)+1, Math.floor(Math.random()*8)+1, Math.floor(Math.random()*8)+1, { spinning: [true, true, true] });
    normalTitle.textContent = `${state.currentSpin.toLocaleString()} 回転`; normalTitle.className = 'text-lg sm:text-2xl font-black text-white num-fixed';
    normalSub.textContent = '高速回転中'; updateStatsUI();
  }, 36);
});

document.getElementById('btnAutoHit').addEventListener('click', () => {
  if (state.phase !== 'NORMAL') return;
  if (state.autoMode === 'HIT') { stopAuto(); randomMissReels(); return; }
  stopAuto(); state.autoMode = 'HIT'; setActiveScene('normal');
  document.getElementById('btnAutoHit').textContent = '停止';
  state.autoTimer = setInterval(() => {
    for (let i = 0; i < 14; i++) {
      const res = drawNormalSpin();
      if (res.isHit) { startNormalReach(res); return; }
      else if (res.bareType) { state.sakibareTotal++; addLog(`${state.currentSpin}回`, '先バレ', 'bg-rose-950 text-rose-300 border border-rose-700', '当りオート中スキップ', 'ハズレ', 'text-slate-400'); }
    }
    setReels(Math.floor(Math.random()*8)+1, Math.floor(Math.random()*8)+1, Math.floor(Math.random()*8)+1, { spinning: [true, true, true] });
    normalTitle.textContent = `${state.currentSpin.toLocaleString()} 回転`; normalTitle.className = 'text-lg sm:text-2xl font-black text-white num-fixed';
    normalSub.textContent = '高速オート中'; updateStatsUI();
  }, 36);
});

// ★v18.02 左上の「‹ 🏠」：ホールに戻る
(function () {
  const btn = document.getElementById('btnResetPlay');
  if (window.KA && KA.unit) { KA.mountHome(btn); btn.addEventListener('click', () => { try { stopAuto(); } catch (e) {} }, true); } else btn.onclick = () => { location.href = '/'; };
  btn.textContent = '‹ 🏠';
})();

function resetPlayData() {
  lifeSync();                                           // リセット直前までの収支を通算に確定（通算はリセットで消えない）
  seqToken++; stopAuto(); stopHandleHold(false); hideFullscreenOverlay(); resultModal.classList.add('hidden');
  if (rushModeBar) rushModeBar.classList.add('hidden');
  if (rushStatusBar) rushStatusBar.classList.add('hidden');
  if (rushMetaHud) rushMetaHud.classList.add('hidden');
  setVStockBadge(false);
  state.dayBase = { diff: 0, inv: 0, spins: 0, mc: 0, top: 0 };
  Object.assign(state, {
    phase: 'NORMAL', currentSpin: 0, totalNormalSpins: 0, firstHits: 0, rushHits: 0, sakibareTotal: 0, sakibareWins: 0,
    totalInvestYen: 0, balls: 0, sitBalls: 0, unspentFrac: 0, spentBalls: 0, rushOpen: false, pendingReach: null, pendingRushHit: null, pendingResultRevival: false, kaworuHidden: null, pendingKaworu: null, preHead: null, preSkip: 0, longSb: null, skipResume: false, rushAya: false, rushKwDone: false,
    hasVStock: false, hasVStockRed: false, reserveQueue: [], stLookaheadQueue: [], remSakibareActive: false, stRemaining: 0,
    rushChains: 0, rushDisp: 0, rushNet: 0, rush6000Count: 0, rushWeddingCount: 0, rushHoryurenCount: 0, rushRestartCount: 0, rush1500Count: 0, rush300Count: 0,
    rushIwakanNotes: [], sessionGraphPoints: [0], sessionMaxChains: 0, sessionMaxOneShot: 0, _spinsSinceGraphSample: 0, history: []
  });
  clearVisualEffects(); FxCanvas.clearAll(); FxCanvas.setAmbient('ember');
  updateReserveSlots('NORMAL'); setActiveScene('normal'); setReels(7, 3, 7, { init: true });
  normalTitle.textContent = 'STANDBY'; normalTitle.className = 'text-lg sm:text-2xl font-black text-white';
  normalSub.textContent = 'リセットしました';
  try { Records.lifeRebase(); } catch (e) {}
  renderHistoryTable(); DataPanel.refresh();
  setControlMode('NORMAL'); BgmEngine.resume('normal'); updateStatsUI(); LiveSlump.draw();
}

function startRushAutoLoop() {
  if (state.phase !== 'RUSH') return;
  stopAuto(); state.autoMode = 'RUSH'; state.autoResume = true;
  document.getElementById('btnRushAuto').textContent = state.longSb ? '先バレ中' : '停止';
  let last = 0;
  state.autoTimer = setInterval(() => {
    if (state.phase !== 'RUSH') { stopAuto(); return; }
    // ★v19 ふだんは約2倍速。先バレ・レム点灯・鬼図柄の間は今までの速さ、残り10回転は今までどおりゆっくり
    const now = performance.now(), gap = window.Fx2 && Fx2.on() && !infiniteRushMode && state.stRemaining <= 10 ? 105 : (state.longSb || state.cmStreak || state.stLookaheadQueue.slice(0, 5).some(q => q.hit && q.remSakibare)) ? 50 : 0;
    if (now - last < gap) return; last = now;
    handleRushEvent(spinRushOnce(), { fromAuto: true });
  }, 28);
}

document.getElementById('btnRushAuto').addEventListener('click', () => { if (state.phase === 'ANIMATING' && !state.longSb) { state.autoResume = !state.autoResume; paintDock(); return; } if (state.phase !== 'RUSH' || state.longSb) return; if (state.autoMode === 'RUSH') { stopAuto(); state.autoResume = false; return; } startRushAutoLoop(); });
// スキップ：当たりまで一気に回す。鬼図柄と遠い先バレだけは止めて見せる（鬼図柄は見せ終わったらスキップに戻る）
function runRushSkip() {
  if (state.phase !== 'RUSH') return;
  stopAuto(); let guard = 0; state.skipping = true;
  try {
    while (state.phase === 'RUSH' && state.stRemaining > 0 && guard < 1500) {
      guard++; const ev = spinRushOnce();
      if (!ev || ev.type !== 'MISS') { state.skipResume = false; state.skipping = false; handleRushEvent(ev, { fromAuto: false }); return; }
      if ((ev.teaser === 'ONI_CM_STREAK' && state.cmStreak && state.cmStreak.hit) || ev.teaser === 'LONG_SB') { state.skipping = false; state.skipResume = ev.teaser === 'LONG_SB' ? 'long' : true; handleRushEvent(ev, { fromAuto: false }); return; }     // ★v11 ガセの鬼図柄では止めない
    }
  } finally { state.skipping = false; }
  updateStatsUI();
}
// ★v19 スキップのボタンは廃止（オートを速くした）。戻す時は test.html に #btnRushSkip を置けば動く
if (document.getElementById('btnRushSkip')) document.getElementById('btnRushSkip').addEventListener('click', () => { if (state.longSb) return; state.skipResume = false; state.autoResume = false; runRushSkip(); });

// （通常時／RUSH中カスタムのON/OFFボタンは廃止。既定値＝先バレ40%・落ちブルUP・違和感UP＝ON、他＝OFF で固定）
const RUSH_MODE_NAME = { onigakari: '鬼がかり', brain: '脳が震える', rem: 'レム告知' };
function setRushModeUI(mode) {
  if (!RUSH_MODE_NAME[mode]) return;
  state.rushMode = mode;
  const nm = document.getElementById('rushSelName'); if (nm) nm.textContent = `（${RUSH_MODE_NAME[mode]}）`;
  applyRushModeVisuals();
}
// 「RUSH選択」ボタン：押すとRUSHセレクト画面が開く（今のモードが真ん中）
(() => {
  const b = document.getElementById('btnRushSelect'); if (!b) return;
  b.addEventListener('click', () => {
    if (typeof RushSelect !== 'undefined' && RushSelect.isOpen()) { RushSelect.confirmNow(); return; }     // ★v17.03 セレクト画面が開いている時は「決定」
    if (state.phase !== 'RUSH' || typeof RushSelect === 'undefined' || state.longSb) { if (state.longSb) showToast('先バレ中はRUSH選択できません', 1400); return; }
    stopAuto(); stopHandleHold(true);
    state.phase = 'ANIMATING'; setControlMode('BUSY');
    RushSelect.open(state.rushMode || 'onigakari').then(pick => { state.phase = 'RUSH'; setRushModeUI(pick); setControlMode('RUSH'); updateStatsUI(); });
  });
})();


// ---- 分析用データの書き出し（設定→テストモード欄）
(() => {
  const $ = (id) => document.getElementById(id);
  const refresh = () => { const c = PlayLog.counts(); const el = $('alogCounts'); if (el) el.textContent = `実戦ログ ${c.real.toLocaleString()}件（90日分）・日ごとの集計 ${c.days}日分 ／ テスト中の記録 ${c.test.toLocaleString()}件`; };
  const run = async (src, share) => {
    try { const range = Number(($('alogRange') || {}).value || 7); const r = await PlayLog.exportFile(src, { share, range }); showToast(r.shared ? '共有メニューを開きました' : `書き出しました：${r.name}（${r.n.toLocaleString()}件）`, 3600); }
    catch (e) { showToast('書き出しに失敗しました'); }
    refresh();
  };
  const bind = (id, fn) => { const b = $(id); if (b) b.addEventListener('click', fn); };
  bind('btnAlogReal', () => run('real', false));
  bind('btnAlogRealShare', () => run('real', true));
  bind('btnAlogTest', () => run('test', false));
  bind('btnAlogSim', () => { const n = Number(($('alogSimN') || {}).value) || 10000; PlayLog._simN = n; showToast(`${n.toLocaleString()}回分を計算中…`); setTimeout(() => run('sim', false), 60); });
  bind('btnAlogClearTest', () => { PlayLog.clear('test'); refresh(); showToast('テスト中の記録を消しました'); });
  bind('btnAlogPrompt', async () => {
    const txt = 'このJSONはパチンコシミュレーターの記録です。howToRead と analysis を読み、理論値（spec）と実測のズレが偶然の範囲か、偏りがないかを統計的に（信頼区間・二項検定など）検証してください。気になる出来事（ウェディング・6000の連続など）があれば、起こる確率も計算してください。';
    try { await navigator.clipboard.writeText(txt); showToast('コピーしました'); } catch (e) { showToast('コピーできませんでした'); }
  });
  const d = document.querySelector('#btnToggleTestMode'); if (d) d.addEventListener('click', () => setTimeout(refresh, 300));
  setInterval(refresh, 4000); refresh();
})();

// =========================================================================
// タブ2：初当たり100回高速シミュレーター
// =========================================================================
let lastSimPoints = [];
function runSim100() {
  const HITS = 100;
  const simRot = parseFloat(document.getElementById('simRotSlider').value) || 16.5;     // ★v18.08 つまみの値で計算（今の台の回転率は使わない）
  let totalSpins = 0, maxHamari = 0, whaleCount = 0, rushCount = 0;
  let totalRushWins = 0, count6000 = 0, horyurenCount = 0, weddingReal = 0, weddingSim = 0;
  let maxPayoutDisp = 0, maxPayoutNet = 0, cumDiff = 0;
  const points = [0], diffs = [];
  const densa140Prob = 1 - Math.pow(1 - SPEC.ST_PROB, SPEC.ST_DENSA);

  for (let i = 0; i < HITS; i++) {
    const spins = Math.floor(Math.log(1 - Math.random()) / Math.log(1 - SPEC.NORMAL_PROB)) + 1;
    totalSpins += spins; if (spins > maxHamari) maxHamari = spins;
    const investBalls = spins * (250 / simRot);
    let payoutDisp = 0, payoutNet = 0, inRush = false, prevType = null;

    const rH = Math.random();
    if (rH < SPEC.H_3000_RUSH) { whaleCount++; payoutDisp = SPEC.DISP_3000; payoutNet = SPEC.NET_3000; inRush = true; prevType = 'INIT_3000'; }
    else if (rH < SPEC.RUSH_ENTRY) { payoutDisp = SPEC.DISP_1500; payoutNet = SPEC.NET_1500; inRush = true; prevType = 'INIT_1500'; }
    else { payoutDisp = SPEC.DISP_1500; payoutNet = SPEC.NET_1500; }

    if (inRush) {
      rushCount++; let active = true;
      while (active) {
        const r4 = drawReserve4(); let hitBonus = null;
        if (r4.hit) {
          hitBonus = r4.bonusType;
          const isWed = (prevType === 'BONUS_6000' && hitBonus === 'BONUS_6000');
          if (isWed) { weddingReal++; weddingSim++; horyurenCount++; }          // 実機確率（残保留4個）でも、シミュレーター（判定窓10）でも成立
          else if (hitBonus !== 'RESTART' && !String(prevType).startsWith('INIT') && Math.random() < SPEC.HORYUREN_NOTICE_RATE) horyurenCount++;     // ★v17.02 RUSH1周目は保留連扱いにしない
        } else if (prevType === 'BONUS_6000') {
          // 6000の直後だけ、5〜10回転目（判定窓）を前倒し抽選。窓で6000なら「シミュレーター上のウェディング」（実機では通常の6000連チャン）
          let got = null;
          for (let w = SPEC.ST_RESERVE + 1; w <= SPEC.WEDDING_WINDOW_SIM; w++) { if (Math.random() < SPEC.ST_PROB) { got = drawRushBonusType(); break; } }
          if (got) { hitBonus = got; if (got === 'BONUS_6000') { weddingSim++; horyurenCount++; } }
          else if (Math.random() < 1 - Math.pow(1 - SPEC.ST_PROB, SPEC.ST_DENSA - (SPEC.WEDDING_WINDOW_SIM - SPEC.ST_RESERVE))) hitBonus = drawRushBonusType();
          else { active = false; break; }
        } else if (Math.random() < densa140Prob) hitBonus = drawRushBonusType();
        else { active = false; break; }
        totalRushWins++;
        if (hitBonus === 'BONUS_6000') { count6000++; payoutDisp += SPEC.DISP_6000; payoutNet += SPEC.NET_6000; }
        else if (hitBonus === 'BONUS_1500') { payoutDisp += SPEC.DISP_1500; payoutNet += SPEC.NET_1500; }
        else if (hitBonus === 'BONUS_300') { payoutDisp += SPEC.DISP_300; payoutNet += SPEC.NET_300; }
        prevType = hitBonus;
      }
    }
    if (payoutDisp > maxPayoutDisp) { maxPayoutDisp = payoutDisp; maxPayoutNet = payoutNet; }
    const oneDiff = payoutNet - investBalls;
    diffs.push(oneDiff); cumDiff += oneDiff; points.push(Math.round(cumDiff));
  }

  lastSimPoints = points;
  const mean = diffs.reduce((a, b) => a + b, 0) / HITS;
  const stdDev = Math.round(Math.sqrt(diffs.reduce((acc, v) => acc + Math.pow(v - mean, 2), 0) / HITS));

  document.getElementById('simTotalSpins').textContent = `${totalSpins.toLocaleString()} (1/${(totalSpins / HITS).toFixed(1)})`;
  document.getElementById('simMaxHamari').textContent = `${maxHamari.toLocaleString()} 回`;
  document.getElementById('simWhaleCount').textContent = `${whaleCount} 回 (理論10)`;
  document.getElementById('simRushRate').textContent = `${rushCount}% (${rushCount}回)`;
  const pct6000 = totalRushWins > 0 ? ((count6000 / totalRushWins) * 100).toFixed(1) : '0.0';
  document.getElementById('sim6000Count').textContent = `${count6000}回 (${pct6000}%)`;
  document.getElementById('simHoryurenCount').textContent = `${horyurenCount} 回`;
  document.getElementById('simWeddingReal').textContent = `${weddingReal} 回`;
  document.getElementById('simWeddingSim').textContent = `${weddingSim} 回`;
  document.getElementById('simMaxPayout').textContent = `${maxPayoutDisp.toLocaleString()} (${maxPayoutNet.toLocaleString()})`;
  document.getElementById('simStdDev').textContent = `±${stdDev.toLocaleString()}発`;

  const finalBalls = points[points.length - 1], finalYen = Math.round(finalBalls * exchangeRate);
  const balEl = document.getElementById('simFinalBalance');
  balEl.textContent = `${finalBalls >= 0 ? '+' : ''}${finalBalls.toLocaleString()}発 (${finalYen >= 0 ? '+' : ''}${finalYen.toLocaleString()}円)`;
  balEl.className = `text-xs sm:text-sm font-black mt-0.5 num-fixed ${finalBalls >= 0 ? 'text-emerald-400' : 'text-rose-400'}`;
  const peak = Math.max(...points), bottom = Math.min(...points);
  document.getElementById('simPeakBottom').textContent = `最高: ${peak >= 0 ? '+' : ''}${peak.toLocaleString()} / 最低: ${bottom >= 0 ? '+' : ''}${bottom.toLocaleString()}`;
  const exp6000 = totalRushWins * SPEC.R_6000, diff6000 = count6000 - exp6000;
  document.getElementById('simDiagnosis').innerHTML = `
    <div class="font-black text-amber-300 mb-1">🎯 鬼がかり6000＆残保留WEDDING 12,000 診断</div>
    <p>右打ち総当選 <strong>${totalRushWins}回</strong> 中、鬼がかり6000は <strong>${count6000}回（${pct6000}%）</strong>（理論 ${exp6000.toFixed(1)}回 ／ 差 <strong class="${diff6000 >= 0 ? 'text-emerald-300' : 'text-rose-400'}">${diff6000 >= 0 ? '+' : ''}${diff6000.toFixed(1)}回</strong>）。保留連告知 <strong>${horyurenCount}回</strong>、WEDDING 12,000は <strong>実機確率 ${weddingReal}回</strong> ／ <strong>シミュレーター確率（判定窓10） ${weddingSim}回</strong> でした。</p>
  `;
  drawSlumpChart(points);
}

function drawSlumpChart(points) {
  const canvas = document.getElementById('slumpChartCanvas');
  if (!canvas || !points || points.length === 0) return;
  const dpr = Math.min(window.devicePixelRatio || 1, 2), rect = canvas.parentElement.getBoundingClientRect();
  canvas.width = rect.width * dpr; canvas.height = rect.height * dpr;
  const ctx = canvas.getContext('2d'); ctx.scale(dpr, dpr);
  const w = rect.width, h = rect.height, padL = 48, padR = 12, padT = 16, padB = 22, chartW = w - padL - padR, chartH = h - padT - padB;
  ctx.clearRect(0, 0, w, h);

  const minVal = Math.min(0, ...points), maxVal = Math.max(0, ...points), range = Math.max(25000, maxVal - minVal);
  const yMin = minVal - range * 0.08, yMax = maxVal + range * 0.08;
  const toX = i => padL + (i / (points.length - 1)) * chartW, toY = v => padT + ((yMax - v) / (yMax - yMin)) * chartH, zeroY = toY(0);

  ctx.strokeStyle = 'rgba(250, 204, 21, 0.12)'; ctx.lineWidth = 1; ctx.font = '10px Inter, sans-serif'; ctx.fillStyle = '#94a3b8'; ctx.textAlign = 'right';
  for (let i = 0; i <= 4; i++) { const val = yMin + ((yMax - yMin) / 4) * i, y = toY(val); ctx.beginPath(); ctx.moveTo(padL, y); ctx.lineTo(w - padR, y); ctx.stroke(); ctx.fillText(`${Math.round(val / 1000)}k`, padL - 5, y + 3); }
  ctx.strokeStyle = 'rgba(250, 204, 21, 0.55)'; ctx.setLineDash([4, 4]); ctx.beginPath(); ctx.moveTo(padL, zeroY); ctx.lineTo(w - padR, zeroY); ctx.stroke(); ctx.setLineDash([]);
  ctx.textAlign = 'center'; [0, 25, 50, 75, 100].forEach(idx => ctx.fillText(`${idx}回`, toX(idx), h - 5));

  function fillArea(pos) {
    ctx.save(); ctx.beginPath();
    if (pos) ctx.rect(padL, padT, chartW, Math.max(0, zeroY - padT)); else ctx.rect(padL, zeroY, chartW, Math.max(0, (h - padB) - zeroY));
    ctx.clip(); ctx.beginPath(); points.forEach((v, i) => { const x = toX(i), y = toY(v); i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y); });
    ctx.lineTo(toX(points.length - 1), zeroY); ctx.lineTo(toX(0), zeroY); ctx.closePath();
    const grad = ctx.createLinearGradient(0, padT, 0, h - padB);
    if (pos) { grad.addColorStop(0, 'rgba(250, 204, 21, 0.50)'); grad.addColorStop(1, 'rgba(250, 204, 21, 0.05)'); }
    else { grad.addColorStop(0, 'rgba(225, 29, 72, 0.12)'); grad.addColorStop(1, 'rgba(225, 29, 72, 0.52)'); }
    ctx.fillStyle = grad; ctx.fill(); ctx.restore();
  }
  fillArea(true); fillArea(false);

  ctx.lineWidth = 2.2;
  for (let i = 1; i < points.length; i++) {
    ctx.beginPath(); ctx.moveTo(toX(i - 1), toY(points[i - 1])); ctx.lineTo(toX(i), toY(points[i]));
    ctx.strokeStyle = (points[i] >= 0 && points[i - 1] >= 0) ? '#facc15' : (points[i] < 0 && points[i - 1] < 0) ? '#f43f5e' : '#fb923c';
    ctx.stroke();
  }
}

// =========================================================================
// 設定・サウンド・タブ同期
// =========================================================================
document.getElementById('btnTestPokyun').addEventListener('click', () => {
  StudioAudio.playPokyun(false); setAmbientBg('redbare'); triggerLamp('red', 'ポキュ↑ーン↓');
  lcdFrame.classList.remove('fx-redbare', 'shake-burst'); void lcdFrame.offsetWidth;
  lcdFrame.classList.add('fx-redbare', 'shake-burst'); FxCanvas.burstFlames(34);
  setTimeout(() => { if (state.phase === 'NORMAL') { setAmbientBg(''); setCabinetGlow('idle'); setYakumonoColor('white'); } }, 1100);
});
document.getElementById('btnTest1500').addEventListener('click', () => StudioAudio.play1500Jackpot(true));
document.getElementById('btnTestOchiburu').addEventListener('click', () => StudioAudio.playOchiburu(true));
document.getElementById('btnTestPuchun').addEventListener('click', () => { BgmEngine.cut(); StudioAudio.playPuchun(); });
[['Don', 'playDon'], ['Jakin', 'playJakin'], ['Shara', 'playShara'], ['Whoosh', 'playWhoosh'], ['Gashan', 'playGashan'], ['Cursor', 'playCursor']].forEach(([id, fn]) => { const b = document.getElementById('btnTest' + id); if (b) b.addEventListener('click', () => { try { StudioAudio[fn](); } catch (e) {} }); });     // ★v15 新しい効果音の試し聞き

document.getElementById('btnToggleBgm').addEventListener('click', e => {
  const on = BgmEngine.toggle();
  e.target.textContent = on ? '🎵 BGM：ON' : '🔇 BGM：OFF';
  e.target.className = on ? 'py-3 rounded-xl text-xs font-black bg-emerald-700 text-white border-2 border-emerald-300 shadow active:scale-95' : 'py-3 rounded-xl text-xs font-black bg-slate-900 text-slate-400 border-2 border-slate-600 active:scale-95';
});
document.getElementById('sliderReverbWet').addEventListener('input', e => { const v = parseInt(e.target.value, 10); document.getElementById('valReverbWet').textContent = `${v}%`; StudioAudio.setReverbWet(v / 100); });
document.getElementById('sliderPeakBright').addEventListener('input', e => { const v = parseFloat(e.target.value); document.getElementById('valPeakBright').textContent = `${v.toFixed(2)}x`; StudioAudio.setPeakBright(v); });
document.getElementById('sliderDownBend').addEventListener('input', e => { const v = parseInt(e.target.value, 10); document.getElementById('valDownBend').textContent = `${v}%`; StudioAudio.setDownBend(v / 100); });
document.getElementById('sliderPoEmphasis').addEventListener('input', e => { const v = parseInt(e.target.value, 10); document.getElementById('valPoEmphasis').textContent = `${v}%`; StudioAudio.setPoEmphasis(v / 100); });
document.getElementById('sliderGrit').addEventListener('input', e => { const v = parseInt(e.target.value, 10); document.getElementById('valGrit').textContent = `${v}%`; StudioAudio.setGrit(v / 100); });
document.getElementById('sliderVolume').addEventListener('input', e => { const v = parseInt(e.target.value, 10); document.getElementById('valVolume').textContent = `${v}%`; StudioAudio.setVolume(v / 100); });
document.getElementById('sliderBgmVolume').addEventListener('input', e => { const v = parseInt(e.target.value, 10); document.getElementById('valBgmVolume').textContent = `${v}%`; BgmEngine.setVolume(v / 100); });

document.getElementById('btnResetTuner').addEventListener('click', () => {
  document.getElementById('sliderReverbWet').value = 44; document.getElementById('valReverbWet').textContent = '44%'; StudioAudio.setReverbWet(AUDIO_DEFAULTS.reverbWet);
  document.getElementById('sliderPeakBright').value = 0.73; document.getElementById('valPeakBright').textContent = '0.73x'; StudioAudio.setPeakBright(AUDIO_DEFAULTS.peakBright);
  document.getElementById('sliderDownBend').value = 115; document.getElementById('valDownBend').textContent = '115%'; StudioAudio.setDownBend(AUDIO_DEFAULTS.downBend);
  document.getElementById('sliderPoEmphasis').value = 160; document.getElementById('valPoEmphasis').textContent = '160%'; StudioAudio.setPoEmphasis(AUDIO_DEFAULTS.poEmphasis);
  document.getElementById('sliderGrit').value = 115; document.getElementById('valGrit').textContent = '115%'; StudioAudio.setGrit(AUDIO_DEFAULTS.grit);
  document.getElementById('sliderVolume').value = 80; document.getElementById('valVolume').textContent = '80%'; StudioAudio.setVolume(AUDIO_DEFAULTS.volume);
  document.getElementById('sliderBgmVolume').value = 65; document.getElementById('valBgmVolume').textContent = '65%'; BgmEngine.setVolume(0.65);
  StudioAudio.playFile('cutin');
});
(() => {     // ★v17.07 自動ボタン ON/OFF（リコリコと共通の設定）
  const b = document.getElementById('btnAutoBtn'); if (!b) return;
  const paint = () => { const on = autoBtnOn(); b.textContent = on ? '🤖 自動ボタン：ON' : '🤖 自動ボタン：OFF'; b.classList.toggle('bg-violet-700', on); b.classList.toggle('bg-slate-800', !on); };
  paint();
  b.addEventListener('click', () => { try { localStorage.setItem('dayan:autoBtn', autoBtnOn() ? '0' : '1'); } catch (e) {} paint(); });
})();
(() => {     // ★v11.1 振動 ON/OFF
  const b = document.getElementById('btnVibe'); if (!b) return;
  const paint = () => { b.textContent = window.__vibeOff ? '📳 振動：OFF' : '📳 振動：ON'; b.classList.toggle('bg-violet-700', !window.__vibeOff); b.classList.toggle('bg-slate-800', !!window.__vibeOff); };
  paint();
  b.addEventListener('click', () => { window.__vibeOff = !window.__vibeOff; try { localStorage.setItem('rezero-oni2:vibe', window.__vibeOff ? '0' : '1'); } catch (e) {} paint(); if (!window.__vibeOff) vibe([60]); });
})();
document.getElementById('btnMute').addEventListener('click', e => {
  const m = StudioAudio.toggleMute(); BgmEngine.setGlobalMute(m);
  e.target.textContent = m ? '🔇 全音：OFF（消音中）' : '🔊 全音：ON';
  e.target.className = m ? 'py-3 rounded-xl text-xs font-black bg-rose-900 text-rose-100 border-2 border-rose-400 shadow active:scale-95' : 'py-3 rounded-xl text-xs font-black bg-sky-700 text-white border-2 border-sky-300 shadow active:scale-95';
});
// ---- 📊 台データ（データ／履歴／100回シミュ）。開いている間だけ描画する軽量実装 ----
const DataPanel = (() => {
  let tab = 'stats', opened = false, timer = null;
  const $ = (id) => document.getElementById(id);
  const num = (n) => Math.round(n).toLocaleString();
  const signed = (n) => `${n >= 0 ? '+' : ''}${num(n)}`;

  const groupOf = (t) => ['life', 'records', 'titles'].includes(t) ? 'my' : 'unit';
  function paintTabs() {
    $('dataTitle').textContent = groupOf(tab) === 'my' ? '💰 マイデータ' : '📊 台データ';
    document.querySelectorAll('.data-tab').forEach(b => {
      const on = b.dataset.dtab === tab;
      b.className = 'data-tab flex-1 py-2 rounded-xl text-[11px] sm:text-xs font-black border transition whitespace-nowrap '
        + (on ? 'bg-gradient-to-r from-rose-700 via-amber-600 to-yellow-600 text-white border-yellow-200/60 shadow'
              : 'bg-[#1e0d08]/90 text-amber-200/70 border-amber-900/60')
        + (groupOf(b.dataset.dtab) !== groupOf(tab) ? ' hidden' : '')      // ★v18.02 台データとマイデータを分けた
        + ((b.dataset.dtab === 'sim' && !TestMode.active) ? ' hidden' : '')
        + ((b.dataset.dtab === 'hall' && !(window.KA && KA.unit)) ? ' hidden' : '');
      if (b.dataset.dtab === 'titles') {     // ★v13 新しく取った称号があれば NEW の印
        let nw = false; try { nw = tab !== 'titles' && Records.hasNewTitle(); } catch (e) {}
        b.innerHTML = '🎖 称号' + (nw ? '<span style="display:inline-block;margin-left:3px;font-size:8px;line-height:12px;padding:0 4px;border-radius:6px;background:#e11d48;color:#fff;vertical-align:middle">NEW</span>' : '');
      }
    });
    document.querySelectorAll('.data-pane').forEach(p => p.classList.toggle('hidden', p.id !== `dataPane-${tab}`));
  }

  function renderStats() {
    const s = state;
    const set = (id, v, cls) => { const el = $(id); if (!el) return; el.textContent = v; if (cls) el.className = cls; };
    const hitProb = s.firstHits > 0 ? `1/${(s.totalNormalSpins / s.firstHits).toFixed(1)}` : '-';
    const rushRate = s.firstHits > 0 ? `${Math.round((s.rushHits / s.firstHits) * 100)}%` : '-';
    const sb = s.sakibareTotal > 0 ? `${s.sakibareWins}/${s.sakibareTotal} (${Math.round((s.sakibareWins / s.sakibareTotal) * 100)}%)` : '0/0 (-)';
    const diff = Math.round(s.balls - s.sitBalls - (s.totalInvestYen / 500) * 125);
    const bal = Math.round((s.balls - s.sitBalls) * exchangeRate) - s.totalInvestYen;
    set('dtSpins', num(s.totalNormalSpins));
    set('dtHits', `${s.firstHits}回 (${hitProb})`);
    set('dtRush', `${s.rushHits}回 (${rushRate})`);
    set('dtSakibare', sb);
    set('dtMaxChain', `${s.sessionMaxChains}連`);
    set('dtMaxShot', `${num(s.sessionMaxOneShot)}個`);
    set('dtInvest', `${num(s.totalInvestYen)}円`);
    { // ★v18.08 回転率は、テスト中だけ出す（ふだんは枠ごと隠す）
      const R = s.spentBalls > 0 ? s.totalNormalSpins / (s.spentBalls / 250) : 0, show = TestMode.active || infiniteRushMode, box = document.getElementById('dtRotBox');
      if (box) box.style.display = show ? '' : 'none';
      set('dtRot', show && R > 0 ? `${R.toFixed(1)} 回/1k` : '-');
    }
    set('dtDiff', `${signed(diff)}発`, `text-sm font-black num-fixed ${diff > 0 ? 'text-emerald-400' : diff < 0 ? 'text-rose-400' : 'text-white'}`);
    set('dtBalance', `${signed(bal)}円`, `text-sm font-black num-fixed ${bal > 0 ? 'text-emerald-400' : bal < 0 ? 'text-rose-400' : 'text-white'}`);
  }

  function refresh() {
    if (!opened) return;
    if (tab === 'stats') { renderStats(); if (histOpen()) renderHistoryTable(); }
    else if (tab === 'records') Records.render();
    else if (tab === 'life') Records.lifeRender();
    else if (tab === 'titles') Records.titlesRender();
  }

  function setTab(t) {
    if (t === 'sim' && !TestMode.active) t = 'stats';        // 100回シミュはテストモード専用
    if (t === 'history') t = 'stats';                        // 実戦履歴ログは「データ」タブに統合
    tab = t; paintTabs();
    clearInterval(timer); timer = null;
    if (t === 'stats') { renderStats(); if (histOpen()) renderHistoryTable(); timer = setInterval(renderStats, 1000); }
    else if (t === 'records') { Records.mount(document.getElementById('recordsRoot')); }
    else if (t === 'life') { lifeSync(); Records.mountLife(document.getElementById('lifeRoot')); }
    else if (t === 'titles') { lifeSync(); Records.mountTitles(document.getElementById('titlesRoot')); paintTabs(); }
    else if (t === 'hall') { lifeSync(); try { if (typeof Hall !== 'undefined') Hall.summary(); KA.mountHallPane(document.getElementById('hallRoot')); } catch (e) {} }
    else if (t === 'sim') { if (lastSimPoints.length === 0) runSim100(); else setTimeout(() => drawSlumpChart(lastSimPoints), 30); }
  }
  function open(t) {
    opened = true; stopAuto(); stopHandleHold(false);
    dataModal.classList.remove('hidden');
    setTab(t && groupOf(t) !== groupOf(tab) ? t : tab);
  }
  function close() {
    opened = false; dataModal.classList.add('hidden');
    clearInterval(timer); timer = null;
  }
  return { open, close, setTab, refresh, isOpen: (t) => opened && (!t || tab === t) };
})();

document.getElementById('btnOpenData').addEventListener('click', () => DataPanel.open('stats'));
document.getElementById('btnOpenMy').addEventListener('click', () => DataPanel.open('life'));
{ const hm = document.getElementById('howModal'), off = () => hm.classList.add('hidden');
  document.getElementById('btnOpenHow').addEventListener('click', () => { stopAuto(); stopHandleHold(false); hm.classList.remove('hidden'); });
  document.getElementById('btnCloseHow').addEventListener('click', off); hm.addEventListener('click', (e) => { if (e.target === hm) off(); }); }
document.getElementById('btnCloseData').addEventListener('click', () => DataPanel.close());
dataModal.addEventListener('click', (e) => { if (e.target === dataModal) DataPanel.close(); });
document.querySelectorAll('.data-tab').forEach(b => b.addEventListener('click', () => DataPanel.setTab(b.dataset.dtab)));
window.addEventListener('rec-goto', (e) => { try { DataPanel.setTab(e.detail); } catch (er) {} });     // ★v13 マイデータ→称号タブ
setTimeout(() => { try { Records.syncServerTime(); } catch (e) {} }, 3000);     // ★v13 日付はサーバーの時刻で
{ const lb = document.getElementById('btnLiteToggle'); if (lb) lb.textContent = FxLite.on ? '表示：軽量版' : '表示：従来版'; }
{ const hd = document.getElementById('histDetails'); if (hd) hd.addEventListener('toggle', () => { if (hd.open) renderHistoryTable(); }); }
document.getElementById('btnRunSim100').addEventListener('click', runSim100);

function syncRotRate(v) {
  rotRate = parseFloat(v);
  document.getElementById('rotRateSlider').value = rotRate; document.getElementById('simRotSlider').value = rotRate;
  document.getElementById('rotRateDisplay').textContent = `${rotRate.toFixed(1)} 回/1k`;
  document.getElementById('simRotDisplay').textContent = `${rotRate.toFixed(1)} 回/1k`;
}
document.getElementById('rotRateSlider').addEventListener('input', e => syncRotRate(e.target.value));
document.getElementById('simRotSlider').addEventListener('input', e => syncRotRate(e.target.value));

function syncExchangeRate(rate) {
  exchangeRate = parseFloat(rate);
  document.querySelectorAll('.rate-btn, .sim-rate-btn').forEach(b => {
    const active = Math.abs(parseFloat(b.dataset.rate) - exchangeRate) < 0.01;
    b.className = `${b.classList.contains('sim-rate-btn') ? 'sim-rate-btn py-1.5' : 'rate-btn py-1.5'} rounded-lg text-[10px] border transition ${active ? 'font-black bg-rose-700/75 border-amber-400 text-white' : 'font-bold bg-slate-900 border-slate-700 text-slate-400'}`;
  });
  updateStatsUI();
}
document.querySelectorAll('.rate-btn, .sim-rate-btn').forEach(btn => btn.addEventListener('click', () => syncExchangeRate(btn.dataset.rate)));
window.addEventListener('resize', () => {
  LiveSlump.draw();
  if (lastSimPoints.length > 0 && DataPanel.isOpen('sim')) drawSlumpChart(lastSimPoints);
});

// =========================================================================
// ★ウェディング12,000 超プレミア完全版（全画面暗転ジャック維持）★
// =========================================================================
(function initWeddingCinemaV70() {
  const SCENE_FILES = [      // ★v11 軽い webp に作り直し（無い時は元の jpg を探す）
    { name: 'wd_pur.webp', old: 'pur.jpg', portrait: true,  dur: 1450, pan: 'panUp',   harp: 0, bell: true },
    { name: 'wd_kur.webp', old: 'kur.jpg', portrait: true,  dur: 1450, pan: 'zoomOut', harp: 1     },
    { name: 'wd_mur.webp', old: 'mur.jpg', portrait: true,  dur: 1450, pan: 'panUp',   harp: 2     },
    { name: 'wd_bea.webp', old: 'bea.jpg', portrait: true,  dur: 1450, pan: 'zoomIn',  harp: 3     },
    { name: 'wd_ram.webp', old: 'ram.jpg', portrait: true,  dur: 1550, pan: 'panUp',   harp: 4     },
    { name: 'wd_rem.webp', old: 'rem.jpg', portrait: true,  dur: 1850, pan: 'zoomIn',  harp: 5     },
    { name: 'wd_emi.webp', old: 'emi.jpg', portrait: true,  dur: 1950, pan: 'zoomIn',  harp: 6     }
  ];

  const loadedScenes = new Array(SCENE_FILES.length).fill(null);
  let directWedBtn = null;

  // ★v11 読み込みは画面を開いてすぐではなく、少し後に裏で（ゲームの画像の読み込みを邪魔しない）。webp が無ければ元の jpg
  const loadOne = (list, done) => { const tryN = (i) => { if (i >= list.length) return; const im = new Image(); im.onload = () => done(list[i]); im.onerror = () => tryN(i + 1); im.src = encodeURI(list[i]); }; tryN(0); };
  LoadQ.afterNormal(() => {
    SCENE_FILES.forEach((item, idx) => loadOne([item.name, item.old], (u) => { loadedScenes[idx] = encodeURI(u); }));
    loadOne(['wd_botan.webp', 'wed_botan.jpg'], (u) => { directWedBtn = u; });
  });

  const WeddingAudio = (() => {
    let ctx = null, padNodes = [];
    function getVol() {
      const muteBtn = document.getElementById('btnMute');
      if (muteBtn && muteBtn.textContent.includes('OFF')) return 0;
      const sl = document.getElementById('sliderVolume');
      return Math.max(0, Math.min(1, sl ? parseInt(sl.value, 10) / 100 : 0.80));
    }
    function ensure() {
      if (!ctx) { const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return null; ctx = new AC(); }
      if (ctx.state === 'suspended') ctx.resume();
      return ctx;
    }
    function startHolyPad() {
      stopPad(); const v = getVol(); if (v <= 0.01) return; const c = ensure(); if (!c) return;
      const now = c.currentTime + 0.02;
      const master = c.createGain(); master.gain.setValueAtTime(0.001, now); master.gain.linearRampToValueAtTime(v * 0.22, now + 2.2);
      const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.setValueAtTime(1150, now); lp.connect(master).connect(c.destination);
      const oscs = [174.61, 220.00, 261.63, 329.63, 392.00].map((hz, i) => {
        const o = c.createOscillator(); o.type = i % 2 === 0 ? 'triangle' : 'sine'; o.frequency.setValueAtTime(hz, now); o.detune.value = (i - 2) * 4;
        const g = c.createGain(); g.gain.value = i === 0 ? 0.30 : 0.16; o.connect(g).connect(lp); o.start(now); return o;
      });
      padNodes.push({ master, oscs, ctx: c });
    }
    function stopPad(fadeSec = 0.8) {
      padNodes.forEach(p => {
        try {
          const now = p.ctx.currentTime;
          p.master.gain.cancelScheduledValues(now); p.master.gain.setValueAtTime(Math.max(0.001, p.master.gain.value), now);
          p.master.gain.exponentialRampToValueAtTime(0.0001, now + fadeSec);
          p.oscs.forEach(o => { try { o.stop(now + fadeSec + 0.05); } catch (e) {} });
        } catch (e) {}
      });
      padNodes = [];
    }
    function playBell(pitchMul = 1.0) {
      const v = getVol(); if (v <= 0.01) return; const c = ensure(); if (!c) return;
      const now = c.currentTime + 0.01, base = 523.25 * pitchMul;
      [1, 2, 2.4, 3.0, 4.2].forEach((ratio, idx) => {
        const o = c.createOscillator(), g = c.createGain(); o.type = 'sine'; o.frequency.setValueAtTime(base * ratio, now);
        const amp = (v * 0.20) / (idx + 1), decay = 2.6 / (1 + idx * 0.55);
        g.gain.setValueAtTime(0.0001, now); g.gain.linearRampToValueAtTime(amp, now + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, now + decay);
        o.connect(g).connect(c.destination); o.start(now); o.stop(now + decay + 0.05);
      });
    }
    function playHarpStep(stepIdx = 0) {
      const v = getVol(); if (v <= 0.01) return; const c = ensure(); if (!c) return;
      const now = c.currentTime + 0.01;
      const roots = [349.23, 392.00, 440.00, 466.16, 523.25, 587.33, 698.46];
      const root = roots[Math.min(roots.length - 1, Math.max(0, stepIdx))];
      [root, root * 1.25, root * 1.5, root * 2.0].forEach((hz, i) => {
        const st = now + i * 0.065, o = c.createOscillator(), g = c.createGain();
        o.type = 'triangle'; o.frequency.setValueAtTime(hz, st);
        g.gain.setValueAtTime(0.0001, st); g.gain.linearRampToValueAtTime(v * 0.16, st + 0.014); g.gain.exponentialRampToValueAtTime(0.0001, st + 1.25);
        o.connect(g).connect(c.destination); o.start(st); o.stop(st + 1.30);
      });
    }
    return { startHolyPad, stopPad, playBell, playHarpStep };
  })();

  if (!document.getElementById('wedding-v70-css')) {
    const st = document.createElement('style');
    st.id = 'wedding-v70-css';
    st.textContent = `
      @keyframes wedCamZoomIn  { 0% { transform: scale(1.00); } 100% { transform: scale(1.09); } }
      @keyframes wedCamZoomOut { 0% { transform: scale(1.10); } 100% { transform: scale(1.01); } }
      @keyframes wedCamPanUp   { 0% { transform: scale(1.08) translateY(2.2%); } 100% { transform: scale(1.08) translateY(-2.2%); } }
      @keyframes wedRainbowBorderFlow { 0% { background-position: 0% 50%; } 50% { background-position: 100% 50%; } 100% { background-position: 0% 50%; } }
      @keyframes wedHolyFlashSlow { 0% { opacity: 0.92; } 35% { opacity: 0.45; } 100% { opacity: 0; } }
      @keyframes wedFeatherFall { 0% { transform: translate3d(0, -10vh, 0) rotate(0deg); opacity: 0; } 12% { opacity: 0.95; } 88% { opacity: 0.92; } 100% { transform: translate3d(var(--dx), 112vh, 0) rotate(var(--rot)); opacity: 0; } }
      @keyframes wedGensituIn { 0% { opacity: 0; transform: scale(0.94) translateY(10px); filter: brightness(1.6) blur(3px); } 55% { opacity: 0.85; transform: scale(1.00) translateY(0); filter: brightness(1.18) blur(0px); } 100% { opacity: 1; transform: scale(1.02) translateY(0); filter: brightness(1.04) blur(0px); } }
      @keyframes wedCrystalPulse { 0%, 100% { opacity: 0.45; transform: translate(-50%, -50%) scale(0.92); } 50% { opacity: 0.94; transform: translate(-50%, -50%) scale(1.08); } }
      @keyframes wedShockRing { 0% { opacity: 0.95; transform: translate(-50%, -50%) scale(0.55); border-width: 3px; } 100% { opacity: 0; transform: translate(-50%, -50%) scale(1.58); border-width: 1px; } }
      @keyframes wedPushFloat { 0%, 100% { transform: translate(-50%, -50%) scale(1.00); } 50% { transform: translate(-50%, -50%) scale(1.09); } }

      .wed-cam-zoomIn  { animation: wedCamZoomIn  4.2s ease-out forwards; }
      .wed-cam-zoomOut { animation: wedCamZoomOut 4.2s ease-out forwards; }
      .wed-cam-panUp   { animation: wedCamPanUp   4.2s ease-out forwards; }
      .wed-gensitu-in  { animation: wedGensituIn  2.2s cubic-bezier(0.22, 1, 0.36, 1) forwards; }
      .wed-layer { position: absolute; inset: 0; display: flex; align-items: center; justify-content: center; overflow: hidden; opacity: 0; transition: opacity 0.65s cubic-bezier(0.37, 0, 0.63, 1); }
      .wed-layer.wed-active { opacity: 1; }
      .wed-rainbow-shell { position: relative; z-index: 10; padding: 0; border-radius: 0; display: flex; align-items: center; justify-content: center; }   /* 縁は画面固定の金縁(#wedGoldFrame)が担当。画像の縦横が切り替わっても縁は動かない */
      .wed-rainbow-inner { position: relative; width: 100%; height: 100%; border-radius: 0; overflow: hidden; background: #140804; }
      /* 額縁型の金縁：画像は縁の内側(#wedHole)にぴったり収める（縁と画像は重ならない）。背景は金ピカ。縁と背景は最初にふわっと浮かび上がる */
      #wedStage { position: absolute; left: 50%; top: 50%; transform: translate(-50%,-50%); width: 100vw; height: 100dvh; z-index: 10; }
      @media (min-width: 640px) { #wedStage { width: auto; height: 96vh; aspect-ratio: 9 / 17; } }
      #wedGoldBg, #wedGoldFrame { opacity: 0; transition: opacity .9s ease; }
      #wedStage.gf-on #wedGoldBg, #wedStage.gf-on #wedGoldFrame { opacity: 1; }
      #wedStage .gfx { transition: opacity .9s ease; }
      #wedStage.gf-on .gfx { opacity: 1 !important; }
      #wedStage.final .gfx { opacity: 0 !important; }
      #wedGoldBg { z-index: 0; }
      #wedHole { position: absolute; left: 0; top: 0; right: 0; bottom: 0; z-index: 2; overflow: hidden; background: #0b0603; }     /* ★v11 金縁なし：画面いっぱい */
      #wedHole .wed-layer { position: absolute; inset: 0; }
      #wedGoldFrame { position: absolute; inset: 0; width: 100%; height: 100%; z-index: 5; pointer-events: none; object-fit: fill; filter: drop-shadow(0 0 10px rgba(253,224,71,.5)); }
      #wedHole .wed-shell-portrait { width: 100% !important; height: 100% !important; max-width: none !important; max-height: none !important; aspect-ratio: auto !important; }
      #wedHole .wed-shell-landscape { max-width: 100% !important; max-height: 100% !important; }
      #wedHole .wed-shell-landscape img { max-height: 100% !important; }
      /* 最後の12,000画面だけは元の虹枠（金縁と金背景は消え、画面いっぱいに広がる） */
      #wedHole { transition: left .9s ease, top .9s ease, right .9s ease, bottom .9s ease, border-radius .9s ease; }
      #wedStage.final #wedGoldFrame, #wedStage.final #wedGoldBg { opacity: 0 !important; transition: opacity .7s ease; }
      #wedStage.final #wedHole { left: 4px; top: 4px; right: 4px; bottom: 4px; border-radius: 14px; }
      .wed-final-rb { position: absolute; inset: 0; z-index: 6; pointer-events: none; opacity: 0; transition: opacity .9s ease; padding: 4px; border-radius: 18px; background: linear-gradient(125deg, #fffbeb, #fef08a, #f472b6, #c084fc, #7dd3fc, #6ee7b7, #facc15, #fffbeb); background-size: 300% 300%; animation: wedRainbowBorderFlow 2.2s linear infinite; -webkit-mask: linear-gradient(#000 0 0) content-box, linear-gradient(#000 0 0); -webkit-mask-composite: xor; mask-composite: exclude; }
      .wed-final-glow { position: absolute; inset: 0; z-index: 1; pointer-events: none; opacity: 0; transition: opacity .9s ease; border-radius: 18px; box-shadow: 0 0 28px rgba(254,240,138,0.85), 0 0 60px rgba(244,114,182,0.55), 0 0 90px rgba(125,211,252,0.45); }
      #wedStage.final .wed-final-rb, #wedStage.final .wed-final-glow { opacity: 1; }
      #wedStage.final .wed-final-rb { animation: none; }     /* ★v12 軽量化：虹のふちは動かさない */
      .wed-sweep { position: absolute; inset: 0; z-index: 12; pointer-events: none; background: linear-gradient(110deg,transparent 35%,rgba(255,255,255,.55) 48%,transparent 60%); background-size: 260% 100%; background-position: 130% 0; mix-blend-mode: screen; animation: wedSweep 1.6s ease-in-out .5s 1 forwards; }
      #wedStage.pt-glitch #wedHole { animation: ptGlitch .22s steps(2) infinite; }
      @keyframes ptGlitch { 0% { filter: hue-rotate(70deg) saturate(1.6) contrast(1.2); transform: translate(3px,-2px); } 50% { filter: hue-rotate(-30deg) saturate(2) contrast(1.4); transform: translate(-4px,2px); } 100% { filter: hue-rotate(90deg) saturate(1.4); transform: translate(2px,1px); } }
      #wedStage.pt-shake #wedHole { animation: ptShake .12s linear infinite; }
      @keyframes ptShake { 0% { transform: translate(0,0); } 25% { transform: translate(-6px,4px); } 50% { transform: translate(5px,-5px); } 75% { transform: translate(-4px,-3px); } 100% { transform: translate(0,0); } }
      .pt-noise { position:absolute; inset:0; pointer-events:none; mix-blend-mode:screen; opacity:.5; background: repeating-linear-gradient(0deg, rgba(163,230,53,.25) 0 2px, transparent 2px 5px); animation: ptNoise .18s steps(3) infinite; }
      @keyframes ptNoise { 0% { background-position:0 0; } 100% { background-position:0 15px; } }
      .pt-strobe { position:absolute; inset:0; pointer-events:none; background:#fff; animation: ptStrobe .5s steps(1) infinite; }
      @keyframes ptStrobe { 0%,100% { opacity:0; } 40% { opacity:.35; } 60% { opacity:0; } }
      .pt-line { animation: ptLine .1s linear infinite; }
      @keyframes ptLine { 0% { transform: translate(0,0) rotate(-1deg); } 50% { transform: translate(3px,-2px) rotate(1deg); } 100% { transform: translate(-2px,1px) rotate(-.5deg); } }
      @keyframes wedSweep { from { background-position: 130% 0; } to { background-position: -130% 0; } }
      .aya-main { position: absolute; left: 50%; top: 40%; width: 118%; max-width: none !important; transform: translate(-50%,-50%); animation: ayaPull 9s cubic-bezier(.2,.6,.2,1) forwards; }
      @keyframes ayaPull { from { transform: translate(-50%,-50%) scale(1.18); filter: brightness(1.4); } to { transform: translate(-50%,-50%) scale(1); filter: brightness(1); } }
      .aya-glow { position: absolute; left: -10%; right: -10%; top: 15%; height: 55%; border-radius: 50%; background: radial-gradient(ellipse at center, rgba(186,230,253,.55), transparent 70%); filter: blur(12px); animation: spHalo 2.6s ease-in-out infinite alternate; }
      .wed-shell-portrait { width: calc(100vw - 12px); height: calc(100dvh - 12px); max-width: 100vw; max-height: 100dvh; }
      @media (min-width: 640px) { .wed-shell-portrait { width: auto; height: 94vh; aspect-ratio: 9 / 16; max-width: 92vw; } }
      .wed-shell-landscape { max-width: calc(100vw - 14px); max-height: 86dvh; }
      @media (min-width: 640px) { .wed-shell-landscape { max-width: 88vw; max-height: 90vh; } }
      .wed-btn-tap-zone { position: absolute; bottom: 0; left: 0; right: 0; height: 55%; border: none; background: transparent; padding: 0; z-index: 25; cursor: pointer; outline: none; -webkit-tap-highlight-color: transparent; }
      .wed-btn-visual-anchor { position: absolute; top: 44%; left: 50%; transform: translate(-50%, -50%); width: 72%; aspect-ratio: 1.25 / 1; pointer-events: none; transition: transform 0.08s ease; }
      .wed-btn-tap-zone:active .wed-btn-visual-anchor { transform: translate(-50%, -50%) scale(0.94); }
      .wed-btn-visual-anchor.wed-btn-small { width: 43%; top: 62%; }     /* ★v12.1 金のボタンは今の約60%（青は絵の中のボタンなのでそのまま） */
      .wed-btn-tap-zone:active .wed-btn-visual-anchor.wed-btn-small { transform: translate(-50%, -50%) scale(0.9); }
      .wed-btn-crystal-glow { position: absolute; top: 50%; left: 50%; width: 72%; aspect-ratio: 1.45 / 1; border-radius: 50%; background: radial-gradient(ellipse at center, rgba(255,255,255,0.95) 0%, rgba(254,249,195,0.62) 45%, rgba(250,204,21,0.18) 72%, transparent 100%); mix-blend-mode: screen; pointer-events: none; animation: wedCrystalPulse 1.1s ease-in-out infinite; }
      .wed-btn-wave { position: absolute; top: 50%; left: 50%; width: 78%; aspect-ratio: 1.35 / 1; border-radius: 50%; border: 3px solid rgba(254, 249, 195, 0.95); box-shadow: 0 0 18px rgba(253, 224, 71, 0.85), inset 0 0 12px rgba(255, 255, 255, 0.6); pointer-events: none; animation: wedShockRing 1.35s cubic-bezier(0.16, 1, 0.3, 1) infinite; }
      @keyframes wedBtnPulse { 0%,100% { transform: scale(1); filter: drop-shadow(0 6px 14px rgba(120,80,10,.45)) brightness(1); } 50% { transform: scale(1.04); filter: drop-shadow(0 0 22px rgba(255,236,170,.95)) brightness(1.15); } }
      .wed-btn-wave-2 { animation-delay: 0.67s; }
      .wed-btn-push-text { position: absolute; top: 50%; left: 50%; font-family: 'Inter', 'Noto Sans JP', sans-serif; font-size: clamp(22px, 6.8vw, 34px); font-weight: 900; letter-spacing: 0.14em; color: #fffbeb; text-shadow: 0 2px 0 #78350f, 0 -1px 0 #78350f, 2px 0 0 #78350f, -2px 0 0 #78350f, 0 0 16px rgba(245, 158, 11, 1), 0 4px 12px rgba(0, 0, 0, 0.78); pointer-events: none; animation: wedPushFloat 1.1s ease-in-out infinite; }
      .wed-feather { position: absolute; top: -6vh; pointer-events: none; z-index: 22; border-radius: 50%; background: radial-gradient(ellipse at center, #ffffff 30%, #fef9c3 85%, transparent 100%); box-shadow: 0 0 12px rgba(254, 240, 138, 0.9); animation: wedFeatherFall var(--dur) linear var(--delay) infinite; }
      .wed-flash-veil { position: absolute; inset: 0; z-index: 35; pointer-events: none; background: radial-gradient(circle at center, #ffffff 0%, #fef9c3 60%, rgba(254,240,138,0.85) 100%); animation: wedHolyFlashSlow 0.85s ease-out forwards; }
    `;
    document.head.appendChild(st);
  }

  function buildFeathersHtml(count = 28) {
    let html = '';
    for (let i = 0; i < count; i++) {
      const left = (Math.random() * 100).toFixed(1), w = (10 + Math.random() * 14).toFixed(0), h = (w * 0.34).toFixed(0);
      const dur = (3.8 + Math.random() * 3.4).toFixed(2), delay = (-Math.random() * 5.0).toFixed(2);
      const dx = ((Math.random() - 0.5) * 150).toFixed(0) + 'px', rot = (160 + Math.random() * 280).toFixed(0) + 'deg';
      html += `<div class="wed-feather" style="left:${left}%;width:${w}px;height:${h}px;--dur:${dur}s;--delay:${delay}s;--dx:${dx};--rot:${rot};"></div>`;
    }
    return html;
  }
  function buildPremiaLayerHtml() { return ''; }   // 金縁は画面固定の #wedGoldFrame に一本化

  function buildSlideInnerHtml(src, { portrait = true, pan = 'zoomIn' } = {}) {
    const shellCls = portrait ? 'wed-rainbow-shell wed-shell-portrait' : 'wed-rainbow-shell wed-shell-landscape';
    const imgCls = portrait ? 'w-full h-full object-cover' : 'block max-w-full max-h-[84dvh] w-auto h-auto object-contain';
    return `
      ${(typeof SpBlur !== 'undefined' && SpBlur.get(src)) ? `<div class="absolute pointer-events-none" style="inset:-6%;opacity:.55;background:#000 url(${SpBlur.get(src)}) center/cover no-repeat"></div>` : `<div class="absolute inset-0 pointer-events-none" style="background:radial-gradient(ellipse at center,rgba(253,230,138,.25),rgba(0,0,0,.85) 75%)"></div>`}
      <div class="${shellCls}"><div class="wed-rainbow-inner"><img src="${src}" class="${imgCls} ${pan ? `wed-cam-${pan}` : ''}" alt="" decoding="async"></div></div>
    `;
  }

  // ★ウェディング前の「溜め」：BGM断→下の表示が"祝福"に変わる→ゆっくり暗転→暗闇から大きく「おめでとう」(エヴァ風)★
  window.playWeddingLeadIn = async function (token, opts = {}) {
    const KW = !!opts.kaworu;   // 最後のシ者：💍なし・鐘も心音もなし（無音）
    const prepW = (!KW && window.prepWedding) ? window.prepWedding() : null;   // ★暗転とおめでとうの間に、使う画像を全部読み込んでおく
    const AYA_OM = !!(prepW && prepW.vi === 4);     // ★綾波：おめでとうはカヲル君と同じ画像で
    const omImg = AYA_OM ? new Promise(r => { const im = new Image(); im.onload = () => r('kw_omedeto.webp'); im.onerror = () => r(null); im.src = 'kw_omedeto.webp'; setTimeout(() => r(null), 3000); }) : null;
    const el = weddingCinemaOverlay;
    if (!el) return;
    const bn = busyNotice, bnHtml = bn ? bn.innerHTML : '';
    const setBn = (html, cls) => { if (!bn) return; bn.classList.remove('wed-bn-quiet', 'wed-bn-omedeto'); bn.innerHTML = html; if (cls) bn.classList.add(cls); };
    let done = false, fade = null;
    try {
      BgmEngine.cut();
      if (opts.fromDark) {     // ★槍のあと：すでに真っ黒。前置きを省いて黒い幕を引き継ぐ
        el.className = 'fixed inset-0 z-[1002] bg-black flex items-center justify-center overflow-hidden'; el.innerHTML = ''; el.classList.remove('hidden');
        try { opts.fromDark(); } catch (e) {}
        await wait(900, token);
      } else {
      setBn(KW ? '・・・' : '💍 ・・・ 💍', 'wed-bn-quiet');
      await wait(KW ? 1100 : 650, token);
      if (!KW) { try { WeddingAudio.playBell(0.9); setCabinetGlow('gold'); } catch (e) {} }
      setBn(KW ? 'おめでとう' : '💍 おめでとう 💍', 'wed-bn-omedeto');
      await wait(KW ? 1800 : 1250, token);

      // ゆっくり暗転
      if (!KW) { try { StudioAudio.playSoftHeartbeat(); } catch (e) {} }
      el.className = 'fixed inset-0 z-[1002] bg-black flex items-center justify-center overflow-hidden';
      el.innerHTML = '';
      el.classList.remove('hidden');
      fade = el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 1100, easing: 'ease-in', fill: 'forwards' });
      await wait(1150, token);
      try { fade.cancel(); } catch (e) {}
      fade = null;
      await wait(700, token);                       // 完全な静寂
      }

      // 暗闇から「おめでとう」：ハードカット＋明滅（エヴァ風の黒背景・明朝・縦長）
      const omSrc = omImg ? await omImg : null;
      if (omSrc) {
        el.innerHTML = `<img id="wedOmImg" src="${omSrc}" alt="" style="max-width:96vw;max-height:78dvh;width:min(96vw,calc(78dvh * 4 / 3));object-fit:contain;display:block;opacity:0;">`;
        if (!KW) try { StudioAudio.playSoftHeartbeat(); setTimeout(() => { try { StudioAudio.playSoftHeartbeat(); } catch (e) {} }, 180); setTimeout(() => { try { WeddingAudio.playBell(0.75); } catch (e) {} }, 520); } catch (e) {}
        document.getElementById('wedOmImg').animate([{ opacity: 0, offset: 0 }, { opacity: 1, offset: .1 }, { opacity: 0, offset: .18 }, { opacity: 1, offset: .26 }, { opacity: 0, offset: .3 }, { opacity: 1, offset: .36 }, { opacity: 1, offset: 1 }], { duration: 600, fill: 'forwards' });
        await wait(3200, token);
      } else {
      el.innerHTML = `<div class="wed-eva"><div class="wed-eva-sub" id="wedEvaSub1">C O N G R A T U L A T I O N S</div>
        <div class="wed-eva-main" id="wedEvaMain" style="margin:4.2vh 0 4.8vh">おめでとう</div>
        <div class="wed-eva-rule" id="wedEvaRule"></div>
        <div class="wed-eva-sub" id="wedEvaSub2" style="margin-top:2.6vh">祝　福　の　刻</div></div>`;
      const main = document.getElementById('wedEvaMain'), s1 = document.getElementById('wedEvaSub1'), s2 = document.getElementById('wedEvaSub2'), rule = document.getElementById('wedEvaRule');
      if (!KW) try { StudioAudio.playSoftHeartbeat(); setTimeout(() => { try { StudioAudio.playSoftHeartbeat(); } catch (e) {} }, 180); setTimeout(() => { try { WeddingAudio.playBell(0.75); } catch (e) {} }, 520); } catch (e) {}
      main.animate([{ opacity: 0, offset: 0 }, { opacity: 0, offset: .08 }, { opacity: 1, offset: .0801 }, { opacity: 1, offset: .15 }, { opacity: 0, offset: .1501 }, { opacity: 0, offset: .22 }, { opacity: 1, offset: .2201 }, { opacity: 1, offset: .30 }, { opacity: 0, offset: .3001 }, { opacity: 0, offset: .34 }, { opacity: 1, offset: .3401 }, { opacity: 1, offset: 1 }], { duration: 560, easing: 'linear', fill: 'forwards' });
      main.animate([{ transform: 'scale(.92,1.65)' }, { transform: 'scale(.98,1.76)' }], { duration: 3200, easing: 'linear', fill: 'forwards' });
      [s1, s2].forEach(n => n.animate([{ opacity: 0 }, { opacity: .9 }], { duration: 900, delay: 520, easing: 'ease-out', fill: 'forwards' }));
      rule.animate([{ opacity: .85, transform: 'scaleX(0)' }, { opacity: .85, transform: 'scaleX(1)' }], { duration: 700, delay: 380, easing: 'cubic-bezier(.2,.8,.2,1)', fill: 'forwards' });
      await wait(3200, token);
      }

      // 一瞬で黒へ（ここから本編の暗転演出に入る）
      el.innerHTML = '';
      await wait(380, token);
      done = true;
    } finally {
      try { if (fade) fade.cancel(); } catch (e) {}
      if (bn) { bn.classList.remove('wed-bn-quiet', 'wed-bn-omedeto'); bn.innerHTML = bnHtml; }
      try { setCabinetGlow('idle'); } catch (e) {}
      if (!done) { el.classList.add('hidden'); el.innerHTML = ''; }
    }
  };

  // ウェディングの種類（見た目と演出だけ。12,000の当たり自体は共通）。配分：青50／赤20／紫15／脳震え10／綾波5
  const WED_VARIANTS = [
    { k: 'blue',   name: '青ウェディング',   w: 50, tint: 'rgba(56,130,255,.30)',  col: '#7dd3fc', sub: 'BLUE WEDDING' },
    { k: 'red',    name: '赤ウェディング',   w: 20, tint: 'rgba(239,68,68,.32)',   col: '#fca5a5', sub: 'RED WEDDING' },
    { k: 'purple', name: '紫ウェディング',   w: 15, tint: 'rgba(168,85,247,.32)',  col: '#d8b4fe', sub: 'PURPLE WEDDING' },
    { k: 'pete',   name: '脳震えウェディング', w: 10, tint: 'rgba(250,204,21,.28)',  col: '#fde68a', sub: 'BRAIN WEDDING' },
    { k: 'ayanami', name: '綾波ウェディング', w: 5,  tint: 'rgba(186,215,255,.22)', col: '#bfdbfe', sub: 'AYANAMI WEDDING' }
  ];
  // 画像の読み込み：読み込み＋展開まで待つ（以前は0.7秒で諦めていたため、初回の通信で画像が出ないことがあった）
  const tryImg = (url, ms = 9000) => new Promise(res => { const im = new Image(); let done = false; const fin = (v) => { if (!done) { done = true; res(v); } }; setTimeout(() => fin(null), ms); im.onload = () => { (im.decode ? im.decode().catch(() => {}) : Promise.resolve()).then(() => fin(url)); }; im.onerror = () => fin(null); im.src = url; });
  // ★ウェディングの先読み：種類を先に決めて、その種類で使う画像（花嫁・ボタン・月・金縁・金背景）と、ぼかし背景の作り置きを準備
  window.prepWedding = function () {
    if (window.__wedPrep && window.forceWedVariant != null && window.__wedPrep.vi !== window.forceWedVariant) window.__wedPrep = null;   // ★テストで種類を指定した時は、先の抽選を捨てる
    if (window.__wedPrep) return window.__wedPrep;
    const vi = (window.forceWedVariant != null) ? window.forceWedVariant : window.pickWedVariant(); window.forceWedVariant = null;
    const V = WED_VARIANTS[vi];
    const bride = vi === 0 ? 'blue' : V.k;
    const tryEither = (a, b) => tryImg(a, 6000).then(v => v || tryImg(b, 6000));
    const ayaP = vi === 4 ? Promise.all(AYA_FILES.map(f => tryImg(f, 8000))) : Promise.resolve([]);
    // ★v12 色ごとの素材：赤＝ラム、紫＝エミリアの1枚目（ボタンにも使う）／脳震え＝乗っ取りの6枚
    const vk = WED_VARIANTS[vi] && WED_VARIANTS[vi].k;
    const openP = (vk === 'red' || vk === 'purple') ? tryImg(`wd_open_${vk}.webp`, 8000).then(v => { if (v) WED_IMG_OK[`wd_open_${vk}.webp`] = v; return v; }) : Promise.resolve(null);
    const ptP = vk === 'pete' ? Promise.all(PT_FILES.map(f => tryImg(f, 8000))) : Promise.resolve([]);
    const p = Promise.all([tryEither(`wd_bride_${bride}.webp`, `wed_bride_${bride}.jpg`), Promise.resolve(null), vi === 4 ? tryEither('aya_ep4.webp', 'ayanami_moon.jpg') : Promise.resolve(null), ayaP])
      .then(async ([b, bt, mo, aya]) => {
        const [op, pt] = await Promise.all([openP, ptP]);
        // ★v10.01 軽量化：ウェディングで使う画像は先に全部「ぼかし背景」を作り、絵も先にデコードしておく（切り替えの瞬間に重い処理をしない）
        const more = [Assets.getWedding('bg1'), Assets.getWedding('stairs'), Assets.getWedding('arch'), Assets.getWedding('onigakari'), directWedBtn, b].concat(SCENE_FILES.map((c, i) => loadedScenes[i]));
        const all = [b, bt, mo, op].concat(vi === 4 ? aya : more).concat(pt || []).filter(x => typeof x === 'string' && x);
        try { await Promise.race([Promise.all(all.map(x => SpBlur.make(x))), new Promise(r => setTimeout(r, 2500))]); } catch (e) {}
        try { await Promise.race([Promise.all(all.filter(x => !/^data:/.test(x)).map(x => { const im = new Image(); im.src = x; return im.decode ? im.decode().catch(() => {}) : null; })), new Promise(r => setTimeout(r, 2500))]); } catch (e) {}
        return { b, bt, mo, aya, op, pt };
      });
    return (window.__wedPrep = { vi, p });
  };
  // ★綾波ウェディングのエピソード画像（後ろ姿・見上げる・影の顔・横顔とエヴァ・月・笑顔2枚）
  // ★v12 ボタンの押し方：tap＝1回／twice＝2回（1回目はかわされる）／hold＝長押し1.6秒（氷が溶ける）／mash＝連打でゲージ満タン
  function waitWedPress(mode, token) {
    return new Promise((resolve, reject) => {
      const hs = document.getElementById('weddingTapHotspot'), hint = document.getElementById('wedPressHint');
      let fin = false, n = 0, gauge = 0, holdT0 = 0, raf = 0, decay = 0;
      const done = () => { if (fin) return; fin = true; uniBotanTapResolver = null; cancelAnimationFrame(raf); clearInterval(decay); if (token !== seqToken) reject('CANCELLED'); else resolve(); };
      const shellOf = () => hs && hs.closest('.wed-rainbow-shell');
      const press = () => {
        if (fin) return;
        if (token !== seqToken) return done();
        if (mode === 'tap') return done();
        uniBotanTapResolver = press;     // Spaceで押した時は受け口が外れるので、つけ直す
        if (mode === 'twice') {
          n++;
          if (n === 1) {
            const sh = shellOf(); if (sh) sh.animate([{ transform: 'translateX(0)' }, { transform: 'translateX(-14%) rotate(-3deg)' }, { transform: 'translateX(8%) rotate(2deg)' }, { transform: 'translateX(0)' }], { duration: 520, easing: 'ease-out' });
            if (hint) { hint.textContent = '……まだよ'; hint.style.color = '#fbcfe8'; hint.style.borderColor = '#f472b6'; }
            try { WeddingAudio.playBell(1.6); } catch (e) {}
            return;
          }
          return done();
        }
        if (mode === 'mash') {
          gauge = Math.min(100, gauge + 12); const bar = document.getElementById('wedMashBar'); if (bar) bar.style.width = gauge + '%';
          const sh = shellOf(); if (sh) sh.animate([{ transform: 'scale(1)' }, { transform: 'scale(.97)' }, { transform: 'scale(1)' }], { duration: 120 });
          try { if (gauge % 24 === 0) StudioAudio.playCrackNoise(); } catch (e) {}
          if (gauge >= 100) done();
        }
      };
      if (mode === 'mash') decay = setInterval(() => { if (gauge > 0 && gauge < 100) { gauge = Math.max(0, gauge - 3); const bar = document.getElementById('wedMashBar'); if (bar) bar.style.width = gauge + '%'; } }, 160);
      if (mode === 'hold') {     // ★v13 長押し：ボタンのまわりの光の輪が一周すると成立（離すと0に戻る）
        const HOLD = 1600, anc = hs && hs.querySelector('.wed-btn-visual-anchor');
        let ring = null;
        if (false && anc) {     // ★v16.02 まわりの円は出さない（目立ってダサいため）。押している間はボタンが沈んで光が強まる
          ring = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); ring.setAttribute('viewBox', '0 0 100 100');
          ring.style.cssText = 'position:absolute;left:50%;top:50%;width:118%;height:auto;aspect-ratio:1/1;transform:translate(-50%,-50%) rotate(-90deg);pointer-events:none;overflow:visible;filter:drop-shadow(0 0 6px rgba(253,224,71,.9));';
          ring.innerHTML = '<circle cx="50" cy="50" r="46" fill="none" stroke="rgba(0,0,0,.45)" stroke-width="5"/><circle id="wedHoldArc" cx="50" cy="50" r="46" fill="none" stroke="#fde68a" stroke-width="5" stroke-linecap="round" pathLength="100" stroke-dasharray="100" stroke-dashoffset="100"/>';
          anc.appendChild(ring);
        }
        const arc = ring && ring.querySelector('#wedHoldArc');
        let gFill = null;     // ★v16.05 目立たない細いゲージ（ボタンの下）。円をやめたら進み具合がわかりにくくなったため
        if (anc) {
          const g = document.createElement('div');
          g.style.cssText = 'position:absolute;left:22%;right:22%;top:calc(100% + 6px);height:4px;border-radius:3px;background:rgba(255,255,255,.16);overflow:hidden;pointer-events:none;box-shadow:0 0 0 1px rgba(0,0,0,.35)';
          gFill = document.createElement('div'); gFill.style.cssText = 'height:100%;width:0%;border-radius:3px;background:linear-gradient(90deg,#fde68a,#fff7d6);box-shadow:0 0 6px rgba(253,224,71,.7)';
          g.appendChild(gFill); anc.appendChild(g);
        }
        const tick = () => {
          if (fin) return;
          const k = holdT0 ? Math.min(1, (performance.now() - holdT0) / HOLD) : 0;
          if (arc) arc.setAttribute('stroke-dashoffset', String(100 - k * 100));
          if (gFill) gFill.style.width = (k * 100) + '%';
          if (anc) { anc.style.transform = holdT0 ? 'translate(-50%,-50%) scale(.92)' : ''; anc.style.filter = holdT0 ? `brightness(${1 + k * .6}) drop-shadow(0 0 ${6 + k * 22}px rgba(253,224,71,${.35 + k * .55}))` : ''; }
          if (k >= 1) { if (ring) ring.animate([{ opacity: 1, filter: 'drop-shadow(0 0 6px #fde68a)' }, { opacity: 0, filter: 'drop-shadow(0 0 30px #fff)' }], { duration: 400, fill: 'forwards' }); try { WeddingAudio.playBell(1.6); } catch (e) {} done(); return; }
          raf = requestAnimationFrame(tick);
        };
        const down = (e) => { if (e && e.cancelable) e.preventDefault(); if (!holdT0) holdT0 = performance.now(); };
        const up = () => { if (!fin) holdT0 = 0; };
        if (hs) { hs.addEventListener('pointerdown', down); hs.addEventListener('pointerup', up); hs.addEventListener('pointerleave', up); hs.addEventListener('pointercancel', up); hs.addEventListener('contextmenu', e => e.preventDefault()); }
        const kd = (e) => { if (e.code === 'Space') { e.preventDefault(); e.stopPropagation(); if (!e.repeat) down(); } };
        const ku = (e) => { if (e.code === 'Space') { e.preventDefault(); up(); } };
        window.addEventListener('keydown', kd, true); window.addEventListener('keyup', ku, true);
        const clean = () => { window.removeEventListener('keydown', kd, true); window.removeEventListener('keyup', ku, true); };
        raf = requestAnimationFrame(tick);
        uniBotanTapResolver = () => {};
        const iv = setInterval(() => { if (fin) { clean(); clearInterval(iv); } }, 200);
        return;
      }
      if (hs) hs.addEventListener('click', press);
      uniBotanTapResolver = press;
    });
  }
  const PT_FILES = ['wd_pt1.webp', 'wd_pt2.webp', 'wd_pt3.webp', 'wd_pt4.webp', 'wd_pt5.webp', 'wd_pt6.webp'];
  const WED_IMG_OK = {};
  const AYA_FILES = ['aya_ep1.webp', 'aya_look.webp', 'aya_ep2.webp', 'aya_ep3.webp', 'aya_ep4.webp', 'aya_smile1.webp', 'aya_smile2.webp'];
  window.pickWedVariant = function () {
    let r = Math.random() * WED_VARIANTS.reduce((a, v) => a + v.w, 0);
    for (let i = 0; i < WED_VARIANTS.length; i++) { r -= WED_VARIANTS[i].w; if (r < 0) return i; }
    return 0;
  };
  window.playWedding12000Cinema = async function (token) {
    const el = weddingCinemaOverlay;
    if (!el) return;
    const prep = window.prepWedding(); window.__wedPrep = null;
    const vi = prep.vi; window.lastWedVariant = vi;
    const V = WED_VARIANTS[vi];
    const got = await prep.p;
    document.body.dataset.wed = '1';     // ★v12 ウェディング中はレールのRe:ゼロのロゴを隠す（重なり防止）
    const brideImg = got.b, botanImg = got.bt, moonPre = got.mo, AYA = got.aya || [];
    el.className = 'fixed inset-0 z-[1002] bg-black flex items-center justify-center overflow-hidden';
    el.innerHTML = `
      <div id="wedStage">
        <div id="wedHole">
          <div id="wedSlot0" class="wed-layer" style="z-index: 10;"></div>
          <div id="wedSlot1" class="wed-layer" style="z-index: 10;"></div>
          <div id="wedFeatherHost" class="pointer-events-none absolute inset-0 overflow-hidden z-[22] opacity-0 transition-opacity duration-1000"></div>
          <div class="pointer-events-none absolute inset-0 z-[23]" style="box-shadow:inset 0 0 26px 6px rgba(80,50,5,.55)"></div>
        </div>
        <div class="wed-final-glow"></div><div class="wed-final-rb"></div>
      </div>
      <div id="wedTopUiHost" class="pointer-events-none absolute inset-0 z-[28] flex items-center justify-center"></div>
      <div id="wedFlashHost" class="pointer-events-none absolute inset-0 z-[35]"></div>
      <div id="wedTintHost" class="pointer-events-none absolute inset-0 z-[34]" style="background:${V.tint};mix-blend-mode:soft-light;opacity:0;transition:opacity 1.2s"></div>
    `;
    el.classList.remove('hidden');

    const slots = [document.getElementById('wedSlot0'), document.getElementById('wedSlot1')];
    const ambientRays = null, featherHost = document.getElementById('wedFeatherHost');
    const topUiHost = document.getElementById('wedTopUiHost'), flashHost = document.getElementById('wedFlashHost');
    let curSlot = 0;

    function fireSoftFlash(strong = false) {
      const f = document.createElement('div'); f.className = 'wed-flash-veil';
      if (!strong) f.style.opacity = '0.55';
      flashHost.appendChild(f); setTimeout(() => f.remove(), 900);
    }
    function crossfadeTo(innerHtml, { flash = true, strongFlash = false } = {}) {
      const nextSlot = 1 - curSlot;
      slots[nextSlot].innerHTML = innerHtml; slots[nextSlot].style.zIndex = '12'; slots[curSlot].style.zIndex = '10';
      void slots[nextSlot].offsetWidth;
      slots[nextSlot].classList.add('wed-active'); slots[curSlot].classList.remove('wed-active');
      if (flash) fireSoftFlash(strongFlash); curSlot = nextSlot;
    }

    try {
      BgmEngine.cut(); StudioAudio.playPuchun(); setAmbientBg(''); setSunburst(false);
      if (vi === 4) {
        // ★綾波ウェディング（約28秒・BGMなし）：後ろ姿→見上げる→影の顔「……」→横顔とエヴァ「あなたは死なないわ」→月「私が守るもの」→笑顔2枚→鐘→花嫁＋ボタン
        const [A_BACK, A_LOOK, A_SHADE, A_EVA, A_MOON0, A_SMILE1, A_SMILE2] = AYA;
        const A_MOON = A_MOON0 || moonPre;
        topUiHost.innerHTML = '';
        // 場面：同じ画像のぼかしを敷き、その上に縁を溶かした4:3の絵。kb＝ゆっくり寄る／引く
        const scene = (src, { kb = ['scale(1.10)', 'scale(1.02)'], ms = 9000, tint = '', extra = '', gold = false, pos = '50% 50%' } = {}) => {
          if (!src) return `<div class="relative w-full h-full" style="background:#02040c">${extra}</div>`;
          const bl = SpBlur.get(src);
          return `<div class="relative w-full h-full overflow-hidden" style="background:#02040c">
            ${bl ? `<div style="position:absolute;inset:-8%;background:#000 url(${bl}) center/cover no-repeat;opacity:.55"></div>` : ''}
            <div style="position:absolute;inset:0;background:radial-gradient(ellipse at 50% 45%,transparent 30%,rgba(2,6,23,.75) 85%)"></div>
            ${o_gold({ gold })}
            <div class="sp-feather" style="position:absolute;left:50%;top:44%;width:min(100vw,62dvh);aspect-ratio:1/1;transform:translate(-50%,-50%);overflow:hidden;z-index:3">
              <img src="${src}" alt="" data-kb="1" style="width:100%;height:100%;object-fit:cover;object-position:${pos};display:block;transform:${kb[0]};transform-origin:${pos}">
            </div>
            ${tint ? `<div style="position:absolute;inset:0;z-index:4;pointer-events:none;${tint}"></div>` : ''}
            ${extra}
          </div>`;
        };
        function o_gold(o) { return o && o.gold ? '<div data-gold="1" style="position:absolute;inset:0;z-index:2;opacity:0;background:#7a5200 url(gold_bg.jpg) center/cover no-repeat;clip-path:circle(0% at 50% 44%);"></div>' : ''; }
        const kbRun = (kb, ms) => { const im = slots[curSlot] && slots[curSlot].querySelector('img[data-kb]'); if (im) im.animate([{ transform: kb[0] }, { transform: kb[1] }], { duration: ms, easing: 'cubic-bezier(.25,.1,.25,1)', fill: 'forwards' }); };
        const show = (src, o = {}) => { const kb = o.kb || ['scale(1.10)', 'scale(1.02)']; crossfadeTo(scene(src, o), { flash: !!o.flash, strongFlash: !!o.strong }); kbRun(kb, o.ms || 9000); };
        const typeLine = async (txt, big) => {
          topUiHost.innerHTML = `<div class="font-mincho font-black text-center px-4" id="ayaLine" style="color:#e0f2fe;font-size:${big ? 'min(9vw,46px)' : 'min(8vw,40px)'};letter-spacing:.18em;text-shadow:0 0 14px #38bdf8,0 0 4px #000;position:absolute;left:0;right:0;bottom:12%;"></div>`;
          const ln = document.getElementById('ayaLine'); let cur = '';
          if (ln) {   // 1行に収める：画面幅を超えるなら文字を小さくする
            ln.style.whiteSpace = 'nowrap'; ln.style.display = 'inline-block'; ln.style.left = '50%'; ln.style.right = 'auto'; ln.style.transform = 'translateX(-50%)'; ln.style.padding = '0';
            ln.textContent = txt; const max = (topUiHost.clientWidth || window.innerWidth) * 0.92;
            if (ln.scrollWidth > max) ln.style.fontSize = (parseFloat(getComputedStyle(ln).fontSize) * max / ln.scrollWidth) + 'px';
            ln.textContent = '';
          }
          for (const ch of txt) { cur += ch; if (ln) ln.textContent = cur; await waitFreeze(ch === '…' ? 420 : 190, token); }
        };
        const veil = (color, from, to, ms) => { const v = document.createElement('div'); v.style.cssText = `position:absolute;inset:0;background:${color};opacity:${from};pointer-events:none;`; flashHost.appendChild(v); const a = v.animate([{ opacity: from }, { opacity: to }], { duration: ms, easing: 'ease-in-out', fill: 'forwards' }); a.finished.then(() => { if (to === 0) v.remove(); }).catch(() => {}); return v; };
        const SPK = '<div class="sp-sparkle" style="z-index:5"></div><div class="sp-sparkle b" style="z-index:5"></div>';

        // ② 白い光の中の後ろ姿：ほぼ白い画面から、ゆっくり浮かび上がる（無音）
        const w0 = veil('#fff', 1, 1, 10);
        show(A_BACK, { kb: ['scale(1.06)', 'scale(1.0)'], ms: 11500, pos: '88% 50%' });
        await waitFreeze(700, token);
        w0.animate([{ opacity: 1 }, { opacity: .7, offset: .45 }, { opacity: 0 }], { duration: 7900, easing: 'ease-in-out', fill: 'forwards' });
        setTimeout(() => { try { w0.remove(); } catch (e) {} }, 8000);
        await waitFreeze(8900, token);
        // ③ 見上げる綾波：青い光の中、下からゆっくり寄る
        show(A_LOOK, { kb: ['scale(1.14) translateY(5%)', 'scale(1.04) translateY(0)'], ms: 5200, tint: 'background:radial-gradient(ellipse at 50% 30%,rgba(125,211,252,.22),transparent 70%);mix-blend-mode:screen;' });
        await waitFreeze(3600, token);
        // ④ 影の落ちた顔：心音が1回「……」
        show(A_SHADE, { kb: ['scale(1.02)', 'scale(1.12)'], ms: 6000 });
        await waitFreeze(900, token);
        try { StudioAudio.playSoftHeartbeat(); } catch (e) {}
        await typeLine('……', false); await waitFreeze(1500, token);
        topUiHost.innerHTML = '';
        // ⑤ 横顔とエヴァ：一瞬白く光ってから。決意の場面
        fireSoftFlash(true);
        show(A_EVA, { kb: ['scale(1.08) translateX(2%)', 'scale(1.0) translateX(0)'], ms: 6000, strong: true });
        await waitFreeze(900, token);
        await typeLine('あなたは死なないわ', true); await waitFreeze(1500, token);
        topUiHost.innerHTML = '';
        // ⑥ 月と手すり：月の光の粒、ゆっくり引いていく
        show(A_MOON, { kb: ['scale(1.18)', 'scale(1.0)'], ms: 8000, gold: true, extra: SPK + '<div class="aya-glow" style="z-index:2"></div>' });
        try { SoftSparkle.start(); } catch (e) {}
        await waitFreeze(2600, token);     // ゆっくり引いていく間
        { const gd = slots[curSlot] && slots[curSlot].querySelector('[data-gold]');     // 「私」が出る瞬間に金の背景がじわっと広がる（試し）
          if (gd) gd.animate([{ opacity: 0, clipPath: 'circle(0% at 50% 44%)' }, { opacity: .95, clipPath: 'circle(40% at 50% 44%)', offset: .45 }, { opacity: 1, clipPath: 'circle(85% at 50% 44%)' }], { duration: 2600, easing: 'cubic-bezier(.3,.1,.3,1)', fill: 'forwards' }); }
        await typeLine('私が守るもの', false); await waitFreeze(1800, token);
        topUiHost.innerHTML = '';
        // ⑦ 笑顔：白い光が満ちて、やさしく。ここだけ暖かい色に（セリフなし）
        const w1 = veil('#fff', 0, 1, 1100);
        await waitFreeze(1150, token);
        const WARM = 'background:linear-gradient(180deg,rgba(255,214,170,.20),rgba(255,180,150,.12));mix-blend-mode:soft-light;';
        crossfadeTo(scene(A_SMILE1, { tint: WARM, extra: SPK }), { flash: false }); kbRun(['scale(1.04)', 'scale(1.0)'], 4000);
        w1.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 1600, easing: 'ease-out', fill: 'forwards' });
        setTimeout(() => { try { w1.remove(); } catch (e) {} }, 1700);
        await waitFreeze(1000, token);
        await typeLine('おめでとう', false); await waitFreeze(1500, token);
        topUiHost.innerHTML = '';
        // ★v12.1 笑顔2枚目（ありがとう）はなくして、そのまま花嫁とボタンへ
        // ⑧ 鐘 → 花嫁へ
        try { WeddingAudio.playBell(1.0); } catch (e) {}
        { const th = document.getElementById('wedTintHost'); if (th) th.style.opacity = '1'; }
      } else {
      // ★v12 脳震え：青のふり → 一瞬の割り込み → 色ずれとノイズ → 乗っ取り → 狂気の山場 → 発表
      const peteHijack = async (PT) => {
        const [P_STUN, P_HEAD, P_CHEEK, P_CRY, P_GRIN, P_EYE] = PT;
        const st = document.getElementById('wedStage');
        const img = (src, extra = '') => `<div class="relative w-full h-full overflow-hidden" style="background:#000">${SpBlur.get(src) ? `<div style="position:absolute;inset:-8%;background:#000 url(${SpBlur.get(src)}) center/cover no-repeat;opacity:.6"></div>` : ''}<img src="${src}" alt="" style="position:absolute;inset:0;width:100%;height:100%;max-width:none;object-fit:cover;object-position:50% 35%">${extra}</div>`;
        const noise = '<div class="pt-noise"></div>';
        // ③ 一瞬の割り込み（0.2秒）
        if (P_STUN) { const f = document.createElement('div'); f.style.cssText = 'position:absolute;inset:0;z-index:40;background:#000;'; f.innerHTML = `<img src="${P_STUN}" alt="" style="width:100%;height:100%;object-fit:cover;filter:contrast(1.3)">`; flashHost.appendChild(f); await waitFreeze(200, token); f.remove(); }
        // ★v12.1 すぐ乗っ取らず、普通の場面をもう1枚（「今の何？」と思わせる）→ BGMが止まって1秒の静寂
        { const nx = order.slice(2).map(i => loadedScenes[i]).find(Boolean); if (nx) { crossfadeTo(buildSlideInnerHtml(nx, { portrait: true, pan: 'zoomIn' }), { flash: true, strongFlash: false }); await waitFreeze(2500, token); } }
        try { WeddingAudio.stopPad(.2); } catch (e) {}
        featherHost.style.transition = 'opacity .4s'; featherHost.style.opacity = '0';
        await waitFreeze(1000, token);
        // ④ 乱れ始める：色ずれとノイズ → 頭を抱える → ほおに手
        try { WeddingAudio.stopPad(.3); StudioAudio.playPuchun(); } catch (e) {}
        if (st) st.classList.add('pt-glitch');
        featherHost.style.opacity = '0';
        if (P_HEAD) { crossfadeTo(img(P_HEAD, noise), { flash: true, strongFlash: false }); try { StudioAudio.playCrackNoise(); } catch (e) {} await waitFreeze(1500, token); }
        if (P_CHEEK) { crossfadeTo(img(P_CHEEK, noise), { flash: false }); await waitFreeze(1300, token); }
        // ⑤ 乗っ取り完了：ニヤリ＋「脳が……震えるぅ！」
        if (st) { st.classList.remove('pt-glitch'); st.classList.add('pt-shake'); }
        try { StudioAudio.playSlash(); } catch (e) {}
        if (P_GRIN) crossfadeTo(img(P_GRIN), { flash: true, strongFlash: true });
        topUiHost.innerHTML = `<div class="font-mincho font-black text-center pt-line" style="position:absolute;left:0;right:0;bottom:14%;font-size:min(10vw,54px);white-space:nowrap;color:#f3e8ff;-webkit-text-stroke:1px #3b0764;text-shadow:0 0 16px #a855f7,0 0 4px #000,0 3px 8px #000">脳が……震えるぅ！</div>`;
        await waitFreeze(2400, token);
        topUiHost.innerHTML = '';
        // ⑥ 狂気の山場：泣き叫ぶ（心音と明滅）→ 目を指で広げる
        if (P_CRY) { crossfadeTo(img(P_CRY, '<div class="pt-strobe"></div>'), { flash: true, strongFlash: true }); try { StudioAudio.playSoftHeartbeat(); setTimeout(() => { try { StudioAudio.playSoftHeartbeat(); } catch (e) {} }, 260); } catch (e) {} await waitFreeze(1700, token); }
        if (P_EYE) { crossfadeTo(img(P_EYE), { flash: false }); await waitFreeze(1500, token); }
        if (st) st.classList.remove('pt-shake');
        try { WeddingAudio.startHolyPad(); } catch (e) {}
      };
      await waitFreeze(700, token);
      SoftSparkle.start(); WeddingAudio.startHolyPad(); await waitFreeze(950, token);

      // ★v12 色ごとに展開を変える：赤＝ラムで始まる／紫＝エミリアで始まる／脳震え＝青のふりをして途中で乗っ取られる
      const K = V.k, OPEN = K === 'red' ? 'wd_open_red.webp' : K === 'purple' ? 'wd_open_purple.webp' : null;
      const bg1 = (OPEN && WED_IMG_OK[OPEN]) ? OPEN : Assets.getWedding('bg1'), gensitu = Assets.getWedding('gensitu');
      const LINE = { red: ['特別に、祝ってあげるわ', '#fbcfe8', '#ec4899'], purple: ['来てくれて、ありがとう', '#ede9fe', '#a855f7'] }[K];
      WeddingAudio.playBell(1.0);
      setTimeout(() => { const st = document.getElementById('wedStage'); if (st) st.classList.add('gf-on'); }, 150);   // 金縁と金の背景はふわっと浮かび上がる
      crossfadeTo(bg1 ? buildSlideInnerHtml(bg1, { portrait: true, pan: 'zoomIn' }) : `<div class="w-full h-full overlay-wedding"></div>`, { flash: true, strongFlash: true });
      await waitFreeze(1350, token);

      fireSoftFlash(false);
      if (LINE && OPEN === bg1) {     // 赤・紫は専用の一言（綾波と同じ雰囲気の文字）
        topUiHost.innerHTML = `<div class="wed-gensitu-in" style="position:absolute;left:0;right:0;bottom:13%;padding:10px 0 12px;background:linear-gradient(90deg,transparent,rgba(20,6,12,.62) 15%,rgba(20,6,12,.62) 85%,transparent)"><div class="font-mincho font-black text-center px-3" style="font-size:min(7vw,40px);letter-spacing:.06em;white-space:nowrap;color:#fff;-webkit-text-stroke:1px ${LINE[2]};paint-order:stroke fill;text-shadow:0 0 12px ${LINE[2]},0 0 3px #000,0 2px 6px #000">${LINE[0]}</div></div>`;
      } else {
        topUiHost.innerHTML = gensitu
          ? `<div class="logo-alive-wrap wed-gensitu-in px-3"><div class="logo-alive-halo"></div><img src="${gensitu}" class="logo-alive-img max-w-[90vw] sm:max-w-[540px] max-h-[38vh]" alt="言質、取りました"></div>`
          : `<div class="font-mincho text-3xl sm:text-5xl font-black gold-grad-text wed-gensitu-in text-center px-4">言質、取りました<br>もう引っ込められませんよ？</div>`;
      }
      await waitFreeze(3800, token);

      topUiHost.innerHTML = ''; featherHost.innerHTML = buildFeathersHtml(12); featherHost.style.opacity = '0.85';
      featherHost.style.filter = K === 'red' ? 'sepia(1) saturate(5) hue-rotate(-40deg) brightness(1.1)' : K === 'purple' ? 'sepia(1) saturate(3) hue-rotate(220deg) brightness(1.15)' : '';
      // 場面の順番：赤はラム、紫はエミリアで締める
      let order = SCENE_FILES.map((c, i) => i);
      const lastKey = K === 'red' ? 'ram' : K === 'purple' ? 'emi' : null;
      if (lastKey) { const li = SCENE_FILES.findIndex(c => (c.name || '').includes(lastKey)); if (li >= 0) order = order.filter(i => i !== li).concat(li); }
      const PT = K === 'pete' ? (got.pt || []) : [];
      const HIJACK = K === 'pete' && PT.filter(Boolean).length >= 3;
      let shown = 0;
      for (const i of order) {
        const cfg = SCENE_FILES[i], src = loadedScenes[i] || null;     // 読み込めていない場面は飛ばす（待たない）
        if (!src) continue;
        if (HIJACK && shown >= 2) break;     // 脳震え：2枚見せたところで乗っ取り
        const pc = SCENE_FILES[Math.min(shown, SCENE_FILES.length - 1)];     // ★v13 音程と長さは「何枚目か」で決める（入れ替えても音の上がり方は崩れない）
        if (pc.bell) WeddingAudio.playBell(1.25);
        if (typeof pc.harp === 'number') WeddingAudio.playHarpStep(pc.harp);
        crossfadeTo(buildSlideInnerHtml(src, { portrait: cfg.portrait, pan: cfg.pan }), { flash: true, strongFlash: shown === 0 || i === order[order.length - 1] });
        shown++;
        await waitFreeze(pc.dur, token);
      }
      if (HIJACK) await peteHijack(PT);

      // ★ウェディングの種類を明かす（ボタンの直前）：専用の花嫁絵があればそれを、無ければ文字カードで
      { const th = document.getElementById('wedTintHost'); if (th) th.style.opacity = '1';
        if (brideImg || vi !== 0) {
          WeddingAudio.playBell(1.35); WeddingAudio.playHarpStep(6);
          const banner = `<div class="pointer-events-none absolute inset-x-0 bottom-[10%] z-30 text-center"><div class="font-mincho text-3xl sm:text-5xl font-black" style="color:${V.col};text-shadow:0 0 14px rgba(0,0,0,.9),0 0 26px ${V.col}">${V.name}</div><div class="mt-1 text-[11px] sm:text-xs font-black tracking-[0.3em] text-white/90" style="text-shadow:0 0 8px #000">${V.sub}</div></div>`;
          crossfadeTo(brideImg
            ? `<div class="relative w-full h-full">${buildSlideInnerHtml(brideImg, { portrait: true, pan: 'zoomIn' })}${banner}</div>`
            : `<div class="relative w-full h-full overlay-wedding flex items-center justify-center">${banner.replace('bottom-[10%]', 'top-1/2 -translate-y-1/2')}</div>`, { flash: true, strongFlash: true });
          await waitFreeze(2600, token);
        } }
      if (!HIJACK) {
      const stairs = Assets.getWedding('stairs');
      if (stairs) { WeddingAudio.playBell(1.12); crossfadeTo(buildSlideInnerHtml(stairs, { portrait: false, pan: 'panUp' }), { flash: true, strongFlash: true }); await waitFreeze(2100, token); }
      const arch = Assets.getWedding('arch');
      if (arch) { WeddingAudio.playHarpStep(6); crossfadeTo(buildSlideInnerHtml(arch, { portrait: false, pan: 'zoomIn' }), { flash: true, strongFlash: true }); await waitFreeze(2300, token); }
      }
      featherHost.style.filter = '';

      }   // ← 綾波以外のウェディングの共通演出ここまで
      if (vi === 4) { try { SoftSparkle.start(); } catch (e) {} }
      WeddingAudio.stopPad(1.2); StudioAudio.playSoftHeartbeat();
      const VK = WED_VARIANTS[vi] && WED_VARIANTS[vi].k;
      const wedBtn = vi === 4 ? (brideImg || 'wd_bride_ayanami.webp')
        : ((VK === 'red' || VK === 'purple') && got.op) ? got.op     // ★v12 ボタンの絵も色ごとに
        : (VK === 'pete' && brideImg) ? brideImg
        : botanImg || directWedBtn || Assets.getWedding('btn') || 'wed_botan.jpg';
      const PRESS = VK === 'red' ? 'twice' : (VK === 'purple' || VK === 'pete') ? 'hold' : 'tap';     // ★v13 紫・脳震えはシンプルな長押し
      const PRESS_TXT = { twice: 'ボタンをタップ / Spaceで誓いを結べ!!', hold: 'ボタンを長押し!!（Space長押しでもOK）', tap: 'ボタンをタップ / Spaceで誓いを結べ!!' }[PRESS];
      crossfadeTo(`
        ${SpBlur.get(wedBtn) ? `<div class="absolute pointer-events-none" style="inset:-6%;opacity:.55;background:#000 url(${SpBlur.get(wedBtn)}) center/cover no-repeat"></div>` : ''}
        <div class="absolute inset-0 bg-gradient-to-b from-amber-300/15 via-transparent to-amber-300/20 pointer-events-none"></div>
        <div class="wed-rainbow-shell wed-shell-portrait"><div class="wed-rainbow-inner">
          <img src="${wedBtn}" class="w-full h-full object-cover" alt="ウェディングボタン">${buildPremiaLayerHtml()}
          <button id="weddingTapHotspot" class="wed-btn-tap-zone" aria-label="ウェディングボタンを押す">
            <div class="wed-btn-visual-anchor${(vi === 4 || PRESS !== 'tap') ? ' wed-btn-small' : ''}">${(vi === 4 || PRESS !== 'tap') ? '<span style="position:absolute;left:-6%;right:-6%;top:0;bottom:-10%;border-radius:50%;background:radial-gradient(ellipse at center,rgba(255,250,225,.95),rgba(253,224,71,.45) 45%,transparent 72%);filter:blur(10px);"></span><img src="btn_gold.png" alt="" draggable="false" style="position:absolute;inset:0;width:100%;height:100%;object-fit:contain;filter:drop-shadow(0 6px 14px rgba(120,80,10,.45));animation:wedBtnPulse 1.1s ease-in-out infinite;" onerror="this.src=\'btn.png\'">' : ''}<span class="wed-btn-wave"></span><span class="wed-btn-wave wed-btn-wave-2"></span><span class="wed-btn-crystal-glow"></span><span class="wed-btn-push-text">PUSH</span></div>
          </button>
        </div></div>
        <div id="wedPressHint" class="pointer-events-none absolute bottom-4 left-1/2 -translate-x-1/2 z-30 px-4 py-1 rounded-full bg-black/75 border border-yellow-200/90 text-[11px] sm:text-xs font-black text-amber-200 whitespace-nowrap shadow-xl">${PRESS_TXT}</div>
      `, { flash: true, strongFlash: true });

      await waitWedPress(PRESS, token);

      if (window.Fx2) Fx2.drop(true); StudioAudio.playOchiburu(true); StudioAudio.playFile('niji'); WeddingAudio.playBell(1.5);
      // ★v12 軽量化：ウェディングの画面は全画面を覆っているので、うしろの虹背景・サンバーストは描かない（見えないのに重い）
      triggerLamp('rainbow', '12,000!!');
      featherHost.innerHTML = buildFeathersHtml(10); featherHost.style.opacity = '1';

      if (vi === 4) {
        // ★綾波のウェディングボーナス：3,000・6,000・9,000で場面が変わり、12,000で笑顔。青白い光の粒
        featherHost.innerHTML = ''; featherHost.style.opacity = '0';
        const [A_BACK, , , A_EVA, A_MOON0, , A_SMILE2] = AYA; const A_MOON = A_MOON0 || moonPre;
        const bl = SpBlur.get(brideImg || 'wd_bride_ayanami.webp');
        let dust = ''; for (let i = 0; i < 26; i++) { const z = 3 + Math.random() * 5; dust += `<i class="aya-dust" style="left:${Math.random() * 100}%;width:${z}px;height:${z}px;--dx:${(Math.random() - .5) * 80}px;animation-duration:${6 + Math.random() * 6}s;animation-delay:${-Math.random() * 10}s"></i>`; }
        crossfadeTo(`<div class="relative w-full h-full overflow-hidden" style="background:#06122a">
            ${bl ? `<div style="position:absolute;inset:-8%;background:#000 url(${bl}) center/cover no-repeat;opacity:.5"></div>` : ''}
            <div id="ayaBnScene" style="position:absolute;inset:0;"></div>
            <div style="position:absolute;inset:0;background:linear-gradient(180deg,rgba(240,249,255,.18),rgba(14,40,80,.15) 40%,rgba(2,6,23,.75));pointer-events:none"></div>
            <div style="position:absolute;inset:0;pointer-events:none;overflow:hidden">${dust}</div>
            <div style="position:absolute;left:0;right:0;bottom:9%;z-index:8;text-align:center">
              <div style="font-size:min(3.2vw,14px);font-weight:900;letter-spacing:.34em;color:#e0f2fe;text-shadow:0 0 8px #0369a1,0 0 3px #000">WEDDING BONUS</div>
              <div id="ayaBnNum" class="num-fixed" style="font-size:min(17vw,96px);font-weight:900;line-height:1.05;color:#f0f9ff;text-shadow:0 0 18px rgba(125,211,252,.95),0 0 4px #0c4a6e,0 3px 10px #000">0</div>
              <div id="ayaBnDesc" style="margin-top:4px;font-size:min(3.4vw,14px);font-weight:900;color:#e0f2fe;text-shadow:0 0 6px #000"></div>
            </div>
          </div>`, { flash: true, strongFlash: true });
        const scH = document.getElementById('ayaBnScene'), numEl = document.getElementById('ayaBnNum'), descEl = document.getElementById('ayaBnDesc');
        let curImg = null;
        const setScene = (src) => {
          if (!scH || !src) return;
          const pos = src === A_BACK ? '88% 50%' : '50% 50%';
          const d = document.createElement('div'); d.className = 'sp-feather';
          d.style.cssText = 'position:absolute;left:50%;top:40%;width:min(100vw,56dvh);aspect-ratio:1/1;transform:translate(-50%,-50%);overflow:hidden;opacity:0;';
          d.innerHTML = `<img src="${src}" alt="" style="width:100%;height:100%;object-fit:cover;object-position:${pos};display:block">`;
          scH.appendChild(d);
          d.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 900, easing: 'ease-out', fill: 'forwards' });
          d.firstChild.animate([{ transform: 'scale(1.08)' }, { transform: 'scale(1.0)' }], { duration: 4000, easing: 'ease-out', fill: 'forwards' });
          const old = curImg; curImg = d; if (old) { old.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 900, fill: 'forwards' }); setTimeout(() => old.remove(), 950); }
        };
        const countTo = (from, to, ms) => new Promise(res => { const t0 = performance.now(); const step = (t) => { const k = Math.min(1, (t - t0) / ms); if (numEl) numEl.textContent = Math.round(from + (to - from) * (1 - Math.pow(1 - k, 2))).toLocaleString(); if (k < 1) requestAnimationFrame(step); else res(); }; requestAnimationFrame(step); });
        const STAGES = [[3000, A_BACK], [6000, A_EVA], [9000, A_MOON], [12000, A_SMILE2]];     // 届いたら、その場面に変わる
        let prev = 0;
        for (const [v, img] of STAGES) {
          await countTo(prev, v, 1300); prev = v;
          if (token !== seqToken) throw 'CANCELLED';
          setScene(img);
          if (v < 12000) {
            try { WeddingAudio.playBell(1.0 + v / 12000 * .4); } catch (e) {}
            if (numEl) numEl.animate([{ transform: 'scale(1.18)' }, { transform: 'scale(1)' }], { duration: 380, easing: 'ease-out' });
            await waitFreeze(650, token);
          }
        }
        // 12,000到達：数字が一瞬だけ赤く光る→笑顔が白い光の中で
        StudioAudio.play6000Fanfare(true); WeddingAudio.playBell(1.0);
        setTimeout(() => WeddingAudio.playBell(1.25), 420); setTimeout(() => WeddingAudio.playBell(1.50), 860);
        if (numEl) numEl.animate([{ color: '#fff', textShadow: '0 0 30px #ff1f3d,0 0 12px #ff1f3d,0 3px 10px #000', transform: 'scale(1.3)' }, { color: '#fecaca', textShadow: '0 0 24px #ff1f3d,0 3px 10px #000', transform: 'scale(1.05)', offset: .4 }, { color: '#f0f9ff', textShadow: '0 0 18px rgba(125,211,252,.95),0 0 4px #0c4a6e,0 3px 10px #000', transform: 'scale(1)' }], { duration: 1400, easing: 'ease-out' });
        fireSoftFlash(true);
        if (descEl) descEl.textContent = '鬼がかり6,000＋6,000 ＝ 計12,000個（実質純増 +11,200発）!!';
        await waitFreeze(4200, token);
      } else {
      const wedOni = Assets.getWedding('onigakari');
      crossfadeTo(wedOni ? buildSlideInnerHtml(wedOni, { portrait: true, pan: 'zoomIn' }) : `<div class="font-mincho text-4xl font-black rainbow-grad-text">鬼がかってますね</div>`, { flash: true, strongFlash: true });
      await waitFreeze(4400, token);

      StudioAudio.play6000Fanfare(true); WeddingAudio.playBell(1.0);
      setTimeout(() => WeddingAudio.playBell(1.25), 420); setTimeout(() => WeddingAudio.playBell(1.50), 860);
      const wedLogo = Assets.getLogo('wedding');
      { const st = document.getElementById('wedStage'); if (st) st.classList.add('final'); }   // 最後の画面は元の虹枠に
      // ★v12 軽量化：回る巨大な光線と、重ね合わせの虹枠画像をやめて、止まった光と虹のふち（動かない）に。花びらとロゴの光は残す
      try { SoftSparkle.stop(); } catch (e) {}
      // ★v12.1 最後の画面も色ごとに（赤＝ピンク／紫＝白と紫／脳震え＝紫）
      const FT = { red: ['rgba(251,207,232,.45)', 'rgba(244,114,182,.3)', '#be185d', 'sepia(1) saturate(5) hue-rotate(-40deg) brightness(1.1)'], purple: ['rgba(255,255,255,.6)', 'rgba(196,181,253,.35)', '#6d28d9', 'sepia(1) saturate(3) hue-rotate(220deg) brightness(1.15)'], pete: ['rgba(233,213,255,.45)', 'rgba(147,51,234,.32)', '#7e22ce', 'sepia(1) saturate(4) hue-rotate(230deg) brightness(1)'] }[VK] || ['rgba(254,240,138,.3)', 'rgba(244,114,182,.16)', '#e11d48', ''];
      featherHost.style.filter = FT[3];
      crossfadeTo(`
        <div class="relative w-full h-full overlay-wedding flex flex-col items-center justify-center text-center p-4 overflow-hidden">
          <div class="pointer-events-none absolute inset-0" style="background:radial-gradient(circle at 50% 45%,rgba(255,255,255,.55),${FT[0]} 30%,${FT[1]} 55%,transparent 75%)"></div>
          <div class="relative z-10 text-xs sm:text-base font-black tracking-[0.28em] mb-2" style="color:${FT[2]}">${vi !== 0 || brideImg ? V.name : 'WEDDING BONUS'}</div>
          ${wedLogo ? `<div class="relative z-10 logo-alive-wrap"><div class="logo-alive-halo"></div><img src="${wedLogo}" class="logo-alive-img max-w-[94vw] sm:max-w-[580px] max-h-[48vh]" alt="WEDDING 12000"></div>` : `<div class="relative z-10 font-mincho text-4xl sm:text-6xl font-black text-rose-700 pop-in">WEDDING 12,000 BONUS!!</div>`}
          <div class="relative z-10 mt-4 text-sm sm:text-base font-black bg-white/80 px-5 py-2 rounded-full border-2 border-amber-300 shadow-lg" style="color:${FT[2]}">鬼がかり6,000＋6,000 ＝ 計12,000個（実質純増 +11,200発）!!</div>
        </div>
      `, { flash: true, strongFlash: true });
      await waitFreeze(5000, token);
      }   // ← 綾波以外の12,000画面ここまで
    } finally {
      WeddingAudio.stopPad(0.6); SoftSparkle.stop();
      el.classList.add('hidden'); el.innerHTML = ''; uniBotanTapResolver = null; delete document.body.dataset.wed; featherHost.style.filter = '';
    }
  };
})();

// 初期表示
LiveSlump.mount();
LiveSlump.draw();
setActiveScene('normal');
setReels(7, 3, 7, { init: true });
updateStatsUI();

// iPhone：長押しの文字選択・メニュー表示を抑止（入力欄だけは除く）
['contextmenu', 'selectstart'].forEach(t => document.addEventListener(t, (e) => {
  const el = e.target && e.target.nodeType === 1 ? e.target : (e.target && e.target.parentElement);
  if (el && el.closest && el.closest('input, textarea')) return;
  e.preventDefault();
}, { capture: true }));


// ★v17.03 新しいバージョンが出ていたらお知らせ（アプリに戻った時と5分ごと）。タップで読み込み直し
(() => {
  const vNum = (v) => String(v || '').replace(/^v/, '').split('.').map(x => parseInt(x, 10) || 0);
  const newer = (a, b) => { const x = vNum(a), y = vNum(b); for (let i = 0; i < Math.max(x.length, y.length); i++) { if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0); } return false; };
  let shown = false, last = 0;
  async function check() {
    if (shown || Date.now() - last < 60000) return; last = Date.now();
    try {
      const r = await fetch(location.pathname + '?vchk=' + Date.now(), { cache: 'no-store' }); if (!r.ok) return;
      const m = /<meta name="app-version" content="(v[\d.]+)"/.exec(await r.text()); if (!m || !newer(m[1], APP_VERSION)) return;
      shown = true;
      const b = document.createElement('div'); b.id = 'updBanner'; b.textContent = `新しい${m[1]}があります　タップで更新`;
      const idle = () => { b.style.display = state.phase === 'NORMAL' && !state.rushOpen && !state.pendingRushHit ? '' : 'none'; }; idle(); setInterval(idle, 300);      // 演出やRUSHの途中では出さない（途中で押すとRUSHが消えるため）
      b.addEventListener('click', () => { try { lifeSync(); if (Records.flushNow) Records.flushNow(); } catch (e) {} setTimeout(() => location.reload(), 150); });
      document.body.appendChild(b);
    } catch (e) {}
  }
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') check(); });
  setInterval(check, 5 * 60 * 1000);
  setTimeout(check, 20000);
})();

// ★v17.03 イコライザーのつまみ（音の細かい調整）。「初期値戻し」で0dBに戻す
(() => {
  if (!window.AudioEQ) return;
  const map = { low: ['sliderEqLow', 'valEqLow'], mid: ['sliderEqMid', 'valEqMid'], high: ['sliderEqHigh', 'valEqHigh'] };
  const fmt = (v) => (v > 0 ? '+' : '') + v + 'dB';
  const sync = () => { const g = AudioEQ.get(); Object.keys(map).forEach(k => { const sl = document.getElementById(map[k][0]), lb = document.getElementById(map[k][1]); if (sl) sl.value = g[k]; if (lb) lb.textContent = fmt(g[k]); }); };
  Object.keys(map).forEach(k => { const sl = document.getElementById(map[k][0]); if (sl) sl.addEventListener('input', () => { AudioEQ.set(k, +sl.value); sync(); }); });
  const rb = document.getElementById('btnResetTuner'); if (rb) rb.addEventListener('click', () => { ['low', 'mid', 'high'].forEach(k => AudioEQ.set(k, 0)); sync(); });
  sync();
})();

// ★v17.03 リザルトの「見た演出」を珍しい順に並べる（大きいほど珍しい）。表にないものは普通の違和感・先バレ扱い
const NOTE_RANK = {
  '最後のシ者': 100, 'もう引っ込められませんよ': 96, 'Excellent予告': 95, 'PUSH': 94, '落ちブルATTACK': 93, '諦め注意': 91, 'ボタン長押し': 90, '虹レム': 90, 'リザルト死に戻り復活': 88,
  'レムが来た道へ消えた': 82, 'レムが逆向きに歩いた': 80, 'レムが歩き去った': 80, 'レムが迫る': 79, '鬼レム接近': 78, '鬼の文字が虹色に': 77, '6000群予告': 76, '言質とりました予告': 75,
  '突発落ちブル警報': 70, '液晶暗転フリーズ': 70, '出玉カウントアップ突破': 70, 'Re:Start中に残り回数が回る': 66, '点滅保留からRe:Start': 65,
  '残り回数「6000」変化': 62, '残り回数「77」変化': 62, '累計払出「77,777個」変化': 62, 'レム＆役物一瞬虹発光': 62, '画面のひび': 58, '無音＋ロゴ一瞬点灯': 58, '画面モザイク': 56, 'レムが消えた': 55
};
function noteRank(n) {
  n = String(n || ''); if (NOTE_RANK[n] != null) return NOTE_RANK[n];
  if (/^特殊/.test(n)) return 60;
  if (/遠い先読み/.test(n)) return 40;
  return 10;
}
function rareNotes(list, max) {
  const seen = new Set(), arr = [];
  (list || []).forEach((n, i) => { const k = String(n || ''); if (!k || seen.has(k)) return; seen.add(k); arr.push({ k, r: noteRank(k), i }); });
  return arr.sort((a, b) => (b.r - a.r) || (b.i - a.i)).slice(0, max).map(x => x.k);
}


// ★v17.05 ホールとのつなぎ（財布・みんなのデータ・まとめ・日付の精算・RUSH記録の台番号・名前）は hall-link.js に移しました。
//   hall-link.js と records.js はホールのチャットだけが直します（約束ごと v5）。このファイルからは Hall.sync()・Hall.summary() を try の中で呼ぶだけ
