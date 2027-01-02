// ★v11.1 振動：当たりが確定した場面だけで鳴らす。設定でOFFにできる（Androidのみ。iPhoneのブラウザは振動できない）
window.__vibeOff = (() => { try { return localStorage.getItem('rezero-oni2:vibe') === '0'; } catch (e) { return false; } })();
function vibe(pat) { try { if (window.__vibeOff) return; if (navigator && navigator.vibrate) navigator.vibrate(pat); } catch (e) {} }
// =========================================================================
// effects.js (v7.0) : 筐体盤面ズーム・ロゴ役物落下＆色変化・液晶内鬼がかってますね
// =========================================================================

// -------------------------------------------------------------------------
// 1. 強化サウンドエンジン（役物落下金属SE・重低音V・バックグラウンド自動停止）
// -------------------------------------------------------------------------
const ExtraAudioV70 = (() => {
  let ctx = null;
  let noiseBuf = null;
  let muted = false;
  let vol = 0.80;

  function ensure() {
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
      const len = Math.floor(ctx.sampleRate * 0.6);
      noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
      const d = noiseBuf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    }
    if (ctx.state === 'suspended' && !document.hidden) ctx.resume();
    return ctx;
  }

  document.addEventListener('visibilitychange', () => {
    if (!ctx) return;
    if (document.hidden) {
      if (ctx.state === 'running') ctx.suspend().catch(() => {});
    } else {
      if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    }
  });

  // ★ロゴ役物「ガシャーン!!」落下SE：落下ヒュッ → 着地(290ms)の重低音＋金属音 → バウンド2回 → 残響★
  function playYakumonoDrop(color = 'rainbow') {
    if (muted || vol <= 0.01) return;
    const c = ensure(); if (!c) return;
    const now = c.currentTime + 0.005, T = now + 0.29;           // T = 着地の瞬間
    const master = c.createGain(); master.gain.value = Math.min(1.7, vol * 1.55);
    const comp = c.createDynamicsCompressor(); comp.threshold.value = -20; comp.ratio.value = 14; comp.knee.value = 6;
    comp.connect(master).connect(c.destination);
    // 残響（フィードバックディレイ）
    const dl = c.createDelay(0.5); dl.delayTime.value = 0.11;
    const fb = c.createGain(); fb.gain.value = 0.34;
    const wet = c.createGain(); wet.gain.value = 0.30;
    comp.connect(dl); dl.connect(fb).connect(dl); dl.connect(wet).connect(master);

    const noise = (t, dur, type, hz, q, gain) => {
      const n = c.createBufferSource(); n.buffer = noiseBuf;
      const f = c.createBiquadFilter(); f.type = type; f.frequency.value = hz; f.Q.value = q;
      const g = c.createGain(); g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
      n.connect(f).connect(g).connect(comp); n.start(t); n.stop(t + dur + 0.02);
    };
    const thud = (t, hz0, hz1, dur, gain, type = 'sine') => {
      const o = c.createOscillator(), g = c.createGain(); o.type = type;
      o.frequency.setValueAtTime(hz0, t); o.frequency.exponentialRampToValueAtTime(hz1, t + dur * 0.8);
      g.gain.setValueAtTime(0.001, t); g.gain.linearRampToValueAtTime(gain, t + 0.006); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
      o.connect(g).connect(comp); o.start(t); o.stop(t + dur + 0.02);
    };

    // 0. 落下中の風切り（ヒュッ→加速）
    { const n = c.createBufferSource(); n.buffer = noiseBuf;
      const f = c.createBiquadFilter(); f.type = 'highpass'; f.frequency.setValueAtTime(500, now); f.frequency.exponentialRampToValueAtTime(5200, T);
      const g = c.createGain(); g.gain.setValueAtTime(0.001, now); g.gain.exponentialRampToValueAtTime(0.55, T - 0.01); g.gain.exponentialRampToValueAtTime(0.001, T + 0.03);
      n.connect(f).connect(g).connect(comp); n.start(now); n.stop(T + 0.05); }

    // 1. 着地の重低音（ドスン！）
    thud(T, 210, 24, 0.85, 2.8);
    thud(T, 120, 44, 0.36, 1.5, 'triangle');
    thud(T, 70, 30, 0.6, 1.8);

    // 2. 金属ロック音「ガシャーン!!」＋きらめく金属の余韻
    noise(T, 0.34, 'bandpass', 2850, 1.6, 1.4);
    noise(T, 0.60, 'bandpass', 5200, 3.0, 0.8);
    noise(T, 0.22, 'lowpass', 900, 0.8, 1.1);
    // 3. 鎖の跳ね返りジャラジャラ
    [0.04, 0.075, 0.11, 0.15].forEach((d, i) => noise(T + d, 0.07, 'highpass', 3500, 1.0, 0.32 - i * 0.05));

    // 4. バウンド2回（小さくなる着地音）
    thud(T + 0.20, 150, 38, 0.22, 1.0); noise(T + 0.20, 0.10, 'bandpass', 2400, 1.4, 0.35);
    thud(T + 0.34, 160, 42, 0.18, 0.55); noise(T + 0.34, 0.07, 'bandpass', 2600, 1.4, 0.2);

    // 5. 色別ハーモニー閃光音
    const notes = color === 'rainbow'
      ? [587.33, 880.00, 1174.66, 1760.00, 2349.32]
      : color === 'gold'
        ? [523.25, 783.99, 1046.50, 1567.98]
        : [440.00, 659.25, 880.00];
    notes.forEach((hz, idx) => {
      const st = T + 0.02 + idx * 0.028;
      const o = c.createOscillator(), g = c.createGain();
      o.type = idx % 2 === 0 ? 'triangle' : 'sawtooth';
      o.frequency.setValueAtTime(hz * 0.94, st);
      o.frequency.exponentialRampToValueAtTime(hz, st + 0.04);
      g.gain.setValueAtTime(0.001, st);
      g.gain.linearRampToValueAtTime(0.26 - idx * 0.03, st + 0.012);
      g.gain.exponentialRampToValueAtTime(0.001, st + (color === 'rainbow' ? 0.9 : 0.5));
      o.connect(g).connect(comp); o.start(st); o.stop(st + 0.95);
    });
    // 6. 虹だけシンバル風クラッシュ
    if (color === 'rainbow') noise(T + 0.01, 1.3, 'highpass', 5500, 0.7, 0.75);
  }

  function play1500(isRush = false) {
    if (muted || vol <= 0.01) return;
    const c = ensure(); if (!c) return;
    const now = c.currentTime + 0.01;
    const master = c.createGain(); master.gain.value = vol * 0.62;
    const comp = c.createDynamicsCompressor(); comp.threshold.value = -12; comp.ratio.value = 6;
    comp.connect(master).connect(c.destination);

    const sub = c.createOscillator(), subG = c.createGain();
    sub.type = 'sine'; sub.frequency.setValueAtTime(175, now); sub.frequency.exponentialRampToValueAtTime(34, now + 0.42);
    subG.gain.setValueAtTime(0.001, now); subG.gain.linearRampToValueAtTime(1.25, now + 0.006); subG.gain.exponentialRampToValueAtTime(0.001, now + 0.50);
    sub.connect(subG).connect(comp); sub.start(now); sub.stop(now + 0.52);

    const nSrc = c.createBufferSource(); nSrc.buffer = noiseBuf;
    const hp = c.createBiquadFilter(); hp.type = 'bandpass'; hp.frequency.value = 3200; hp.Q.value = 2.2;
    const nG = c.createGain(); nG.gain.setValueAtTime(0.62, now); nG.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
    nSrc.connect(hp).connect(nG).connect(comp); nSrc.start(now); nSrc.stop(now + 0.30);

    [1760, 2637, 3520].forEach((hz, idx) => {
      const m = c.createOscillator(), mg = c.createGain();
      m.type = 'triangle'; m.frequency.setValueAtTime(hz * 0.92, now); m.frequency.exponentialRampToValueAtTime(hz, now + 0.04);
      mg.gain.setValueAtTime(0.001, now); mg.gain.linearRampToValueAtTime(0.26 - idx * 0.05, now + 0.008); mg.gain.exponentialRampToValueAtTime(0.001, now + 0.38);
      m.connect(mg).connect(comp); m.start(now); m.stop(now + 0.40);
    });

    const seq = isRush
      ? [
          { t: 0.05, notes: [293.66, 440.00, 587.33], dur: 0.14 },
          { t: 0.18, notes: [369.99, 554.37, 739.99], dur: 0.14 },
          { t: 0.31, notes: [440.00, 659.25, 880.00], dur: 0.16 },
          { t: 0.45, notes: [587.33, 739.99, 880.00, 1174.66], dur: 0.80 }
        ]
      : [
          { t: 0.06, notes: [261.63, 392.00, 523.25], dur: 0.15 },
          { t: 0.20, notes: [329.63, 493.88, 659.25], dur: 0.15 },
          { t: 0.34, notes: [392.00, 587.33, 783.99], dur: 0.16 },
          { t: 0.49, notes: [523.25, 659.25, 783.99, 1046.50], dur: 0.82 }
        ];

    seq.forEach((step, sIdx) => {
      const st = now + step.t;
      const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.Q.value = 1.6;
      lp.frequency.setValueAtTime(1400, st);
      lp.frequency.exponentialRampToValueAtTime(sIdx === 3 ? 6600 : 4400, st + 0.09);
      lp.frequency.exponentialRampToValueAtTime(2200, st + step.dur);
      const env = c.createGain();
      env.gain.setValueAtTime(0.001, st);
      env.gain.linearRampToValueAtTime(sIdx === 3 ? 0.34 : 0.25, st + 0.018);
      env.gain.setValueAtTime(sIdx === 3 ? 0.28 : 0.19, st + step.dur * 0.65);
      env.gain.exponentialRampToValueAtTime(0.001, st + step.dur + 0.08);
      lp.connect(env).connect(comp);
      step.notes.forEach(hz => {
        [-10, 0, 10].forEach(dt => {
          const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.setValueAtTime(hz, st); o.detune.value = dt;
          o.connect(lp); o.start(st); o.stop(st + step.dur + 0.10);
        });
      });
    });

    const sparkNotes = isRush ? [1174.66, 1479.98, 1760.00, 2349.32] : [1046.50, 1318.51, 1567.98, 2093.00];
    sparkNotes.forEach((hz, i) => {
      const st = now + 0.46 + i * 0.055;
      const o = c.createOscillator(), g = c.createGain();
      o.type = 'sine'; o.frequency.setValueAtTime(hz, st);
      g.gain.setValueAtTime(0.001, st); g.gain.linearRampToValueAtTime(0.17, st + 0.01); g.gain.exponentialRampToValueAtTime(0.001, st + 0.56);
      o.connect(g).connect(comp); o.start(st); o.stop(st + 0.60);
    });
  }

  function play300() {
    if (muted || vol <= 0.01) return;
    const c = ensure(); if (!c) return;
    const now = c.currentTime + 0.01;
    const master = c.createGain(); master.gain.value = vol * 0.48;
    master.connect(c.destination);

    const th = c.createOscillator(), thG = c.createGain();
    th.type = 'sine'; th.frequency.setValueAtTime(125, now); th.frequency.exponentialRampToValueAtTime(44, now + 0.22);
    thG.gain.setValueAtTime(0.75, now); thG.gain.exponentialRampToValueAtTime(0.001, now + 0.26);
    th.connect(thG).connect(master); th.start(now); th.stop(now + 0.28);

    [392.00, 523.25].forEach((hz, i) => {
      const st = now + 0.05 + i * 0.14;
      const o = c.createOscillator(), g = c.createGain();
      o.type = 'triangle'; o.frequency.setValueAtTime(hz, st);
      g.gain.setValueAtTime(0.001, st); g.gain.linearRampToValueAtTime(0.30, st + 0.015); g.gain.exponentialRampToValueAtTime(0.001, st + 0.36);
      o.connect(g).connect(master); o.start(st); o.stop(st + 0.38);
    });
  }

  function playGlassBreak() {
    if (muted || vol <= 0.01) return;
    const c = ensure(); if (!c) return;
    const now = c.currentTime + 0.005;
    const master = c.createGain(); master.gain.value = vol * 0.64;
    master.connect(c.destination);

    const sub = c.createOscillator(), subG = c.createGain();
    sub.type = 'triangle'; sub.frequency.setValueAtTime(140, now); sub.frequency.exponentialRampToValueAtTime(34, now + 0.22);
    subG.gain.setValueAtTime(0.95, now); subG.gain.exponentialRampToValueAtTime(0.001, now + 0.25);
    sub.connect(subG).connect(master); sub.start(now); sub.stop(now + 0.26);

    const n1 = c.createBufferSource(); n1.buffer = noiseBuf;
    const hp = c.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 2600;
    const g1 = c.createGain(); g1.gain.setValueAtTime(0.85, now); g1.gain.exponentialRampToValueAtTime(0.001, now + 0.32);
    n1.connect(hp).connect(g1).connect(master); n1.start(now); n1.stop(now + 0.34);

    [2950, 3820, 4650, 5400, 3310, 4120].forEach((hz, i) => {
      const st = now + i * 0.024 + Math.random() * 0.015;
      const o = c.createOscillator(), g = c.createGain();
      o.type = 'sine'; o.frequency.setValueAtTime(hz, st); o.frequency.exponentialRampToValueAtTime(hz * 0.88, st + 0.12);
      g.gain.setValueAtTime(0.001, st); g.gain.linearRampToValueAtTime(0.22, st + 0.005); g.gain.exponentialRampToValueAtTime(0.001, st + 0.14);
      o.connect(g).connect(master); o.start(st); o.stop(st + 0.16);
    });
  }

  function playVImpact(isRed = false) {
    if (muted || vol <= 0.01) return;
    const c = ensure(); if (!c) return;
    const now = c.currentTime + 0.005;
    const master = c.createGain(); master.gain.value = vol * 0.72;
    const comp = c.createDynamicsCompressor(); comp.threshold.value = -10; comp.ratio.value = 8;
    comp.connect(master).connect(c.destination);

    const sub = c.createOscillator(), subG = c.createGain();
    sub.type = 'sine'; sub.frequency.setValueAtTime(isRed ? 160 : 130, now); sub.frequency.exponentialRampToValueAtTime(30, now + 0.45);
    subG.gain.setValueAtTime(0.001, now); subG.gain.linearRampToValueAtTime(1.4, now + 0.008); subG.gain.exponentialRampToValueAtTime(0.001, now + 0.55);
    sub.connect(subG).connect(comp); sub.start(now); sub.stop(now + 0.58);

    const ns = c.createBufferSource(); ns.buffer = noiseBuf;
    const bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = isRed ? 2400 : 1800; bp.Q.value = 1.4;
    const ng = c.createGain(); ng.gain.setValueAtTime(0.75, now); ng.gain.exponentialRampToValueAtTime(0.001, now + 0.30);
    ns.connect(bp).connect(ng).connect(comp); ns.start(now); ns.stop(now + 0.32);

    const chord = isRed ? [220, 329.63, 440, 659.25] : [196, 293.66, 392, 587.33];
    const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.setValueAtTime(5200, now); lp.frequency.exponentialRampToValueAtTime(1400, now + 0.65);
    const cg = c.createGain(); cg.gain.setValueAtTime(0.001, now); cg.gain.linearRampToValueAtTime(0.32, now + 0.015); cg.gain.exponentialRampToValueAtTime(0.001, now + 0.72);
    lp.connect(cg).connect(comp);
    chord.forEach(hz => {
      [-9, 9].forEach(dt => {
        const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.setValueAtTime(hz, now); o.detune.value = dt;
        o.connect(lp); o.start(now); o.stop(now + 0.75);
      });
    });
  }

  function playMiniPokyun() {
    if (muted || vol <= 0.01) return;
    const c = ensure(); if (!c) return;
    const now = c.currentTime + 0.01;
    const o = c.createOscillator(), g = c.createGain();
    o.type = 'sine';
    o.frequency.setValueAtTime(920, now); o.frequency.exponentialRampToValueAtTime(1950, now + 0.06); o.frequency.exponentialRampToValueAtTime(1280, now + 0.24);
    g.gain.setValueAtTime(0.001, now); g.gain.linearRampToValueAtTime(vol * 0.14, now + 0.015); g.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
    o.connect(g).connect(c.destination); o.start(now); o.stop(now + 0.30);
  }

  // ★v15 応急の効果音（キュイン・プチュンの使いすぎを差し替え）
  function bus(k, wet = 0) {     // 出力：音量＋（任意で）短い残響
    const c = ctx, m = c.createGain(); m.gain.value = vol * k; m.connect(c.destination);
    if (wet > 0) { const d = c.createDelay(0.6); d.delayTime.value = 0.13; const fb = c.createGain(); fb.gain.value = 0.38; const w = c.createGain(); w.gain.value = wet; m.connect(d); d.connect(fb).connect(d); d.connect(w).connect(c.destination); }
    return m;
  }
  function tone(out, t, type, f0, f1, dur, g0, att = 0.004) {
    const o = ctx.createOscillator(), g = ctx.createGain(); o.type = type;
    o.frequency.setValueAtTime(f0, t); if (f1 && f1 !== f0) o.frequency.exponentialRampToValueAtTime(f1, t + dur * 0.8);
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(g0, t + att); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(out); o.start(t); o.stop(t + dur + 0.02);
  }
  function nz(out, t, dur, type, hz, q, g0, hz1 = 0, att = 0.003) {
    const n = ctx.createBufferSource(); n.buffer = noiseBuf; n.loop = true;
    const f = ctx.createBiquadFilter(); f.type = type; f.frequency.setValueAtTime(hz, t); if (hz1) f.frequency.exponentialRampToValueAtTime(hz1, t + dur); f.Q.value = q;
    const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(g0, t + att); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    n.connect(f).connect(g).connect(out); n.start(t); n.stop(t + dur + 0.02);
  }
  // ドンッ：重い低音の衝撃
  function playDon() {
    if (muted || vol <= 0.01) return; const c = ensure(); if (!c) return; const t = c.currentTime + 0.01, o = bus(0.85, 0.18);
    tone(o, t, 'sine', 95, 34, 0.55, 1.0);
    tone(o, t, 'triangle', 190, 60, 0.18, 0.35);
    nz(o, t, 0.16, 'lowpass', 520, 0.8, 0.55);
  }
  // ジャキーン：金属の揃い音（澄んだ高音の余韻つき）
  function playJakin() {
    if (muted || vol <= 0.01) return; const c = ensure(); if (!c) return; const t = c.currentTime + 0.01, o = bus(0.55, 0.32);
    nz(o, t, 0.07, 'highpass', 4200, 0.7, 0.7);
    tone(o, t, 'sine', 120, 55, 0.22, 0.7);
    [[1175, 0.9], [1763, 0.7], [2350, 0.55], [3127, 0.35], [4400, 0.2]].forEach(([f, d], i) => tone(o, t + 0.005, i % 2 ? 'triangle' : 'sine', f, f * 0.995, d, 0.22 - i * 0.03));
  }
  // シャラーン：鈴が上へ流れる（神秘・感動の場面）
  function playShara() {
    if (muted || vol <= 0.01) return; const c = ensure(); if (!c) return; const t = c.currentTime + 0.01, o = bus(0.42, 0.45);
    [1318.5, 1661.2, 1975.5, 2637.0, 3322.4].forEach((f, i) => { const st = t + i * 0.07; tone(o, st, 'sine', f, f, 1.5, 0.2); tone(o, st, 'sine', f * 2.76, f * 2.76, 0.5, 0.05); });
    nz(o, t, 1.3, 'highpass', 6500, 0.5, 0.09, 0, 0.25);
  }
  // ヒュオォォ：低い風切り（遠くから迫る）。dur 秒かけて強くなる
  function playWhoosh(dur = 1.45) {
    if (muted || vol <= 0.01) return; const c = ensure(); if (!c) return; const t = c.currentTime + 0.01, o = bus(0.7, 0.12);
    const n = c.createBufferSource(); n.buffer = noiseBuf; n.loop = true;
    const f = c.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = 2.2; f.frequency.setValueAtTime(220, t); f.frequency.exponentialRampToValueAtTime(1300, t + dur);
    const g = c.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.5, t + dur * 0.85); g.gain.linearRampToValueAtTime(0.9, t + dur); g.gain.exponentialRampToValueAtTime(0.0001, t + dur + 0.08);
    n.connect(f).connect(g).connect(o); n.start(t); n.stop(t + dur + 0.12);
    const r = c.createOscillator(), rg = c.createGain(); r.type = 'sawtooth'; r.frequency.setValueAtTime(42, t); r.frequency.exponentialRampToValueAtTime(70, t + dur);
    const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 180;
    rg.gain.setValueAtTime(0.0001, t); rg.gain.exponentialRampToValueAtTime(0.35, t + dur); rg.gain.exponentialRampToValueAtTime(0.0001, t + dur + 0.1);
    r.connect(lp).connect(rg).connect(o); r.start(t); r.stop(t + dur + 0.14);
  }
  // ガシャン：ボタンがせり出す機械の音
  function playGashan() {
    if (muted || vol <= 0.01) return; const c = ensure(); if (!c) return; const t = c.currentTime + 0.01, o = bus(0.6, 0.15);
    tone(o, t, 'sine', 140, 48, 0.3, 0.9);
    nz(o, t, 0.12, 'bandpass', 1900, 1.2, 0.6);
    tone(o, t + 0.06, 'square', 640, 600, 0.09, 0.08); tone(o, t + 0.11, 'square', 910, 880, 0.12, 0.06);
  }
  // コッ：カーソルの小さな操作音
  function playCursor() {
    if (muted || vol <= 0.01) return; const c = ensure(); if (!c) return; const t = c.currentTime + 0.005, o = bus(0.35);
    tone(o, t, 'triangle', 980, 760, 0.05, 0.5, 0.002);
  }

  // ★v19.05 カコッ：何もない時にPUSHを押した音（押し込みの低い音＋スイッチのクリック）
  function playPush() {
    if (muted || vol <= 0.01) return; const c = ensure(); if (!c) return; const t = c.currentTime + 0.004, o = bus(0.5);
    tone(o, t, 'sine', 210, 90, 0.07, 0.8, 0.002); nz(o, t, 0.025, 'bandpass', 2600, 1.1, 0.5); tone(o, t + 0.035, 'triangle', 1250, 900, 0.03, 0.18, 0.002);
  }
  // ★v19 ほかの台でも使っている録音の音（snd/）。先バレの「ポキューン」は先バレと「鬼がかってますね」だけにして、ほかはこちらを鳴らす
  const FILE = { slam: .75, ban: .75, niji: .9, cutin: .7, glass: .75, vcon: .95, charin: .6, popopo: 1.3, popopo_rb: 1.3 }, raw = {}, smp = {}, on = {};
  const fetchFiles = () => Object.keys(FILE).forEach(k => { raw[k] = fetch(`snd/${k}.mp3`).then(r => r.ok ? r.arrayBuffer() : null).catch(() => null); });
  function decodeFiles(c) { Object.keys(raw).forEach(k => { const p = raw[k]; delete raw[k]; p.then(a => a && c.decodeAudioData(a)).then(b => { if (!b) return; const d = b.getChannelData(0), n = Math.min(d.length, b.sampleRate * .12); let h = 0; while (h < n && Math.abs(d[h]) < .03) h++; smp[k] = { b, h: h >= n ? 0 : h / b.sampleRate }; }).catch(() => {}); }); }
  addEventListener('pointerdown', () => { const c = ensure(); if (c) decodeFiles(c); }, { passive: true });
  if (document.readyState === 'complete') fetchFiles(); else addEventListener('load', fetchFiles, { once: true });
  function playFile(k) {
    if (muted || vol <= 0.01) return; const c = ensure(); if (!c) return; decodeFiles(c);
    const s = smp[k]; if (!s) { playDon(); return; }
    if (on[k]) { try { on[k].stop(); } catch (e) {} }
    const n = on[k] = c.createBufferSource(), g = c.createGain(); n.buffer = s.b; g.gain.value = FILE[k] * vol; n.connect(g); g.connect(c.destination); n.start(c.currentTime, s.h);
  }

  // ポポポキューン：本物の「ポキューン」の「ポ」を、前に2回足した録音（snd/popopo.mp3。_rb は虹の時のきらめき入り）。まだ読めていなければ、いつもの音
  function playPopopo(rb) { const k = rb ? 'popopo_rb' : 'popopo'; if (muted || vol <= 0.01) return; const c = ensure(); if (c) decodeFiles(c); if (smp[k]) playFile(k); else StudioAudio.playPokyun(rb); }
  // ボタブル：低い「ブブブブ」と、上に細い音（ほかの台のレバブルと同じ作り）
  function playBuru(sec = 1.1) {
    if (muted || vol <= 0.01) return; const c = ensure(); if (!c) return;
    const t = c.currentTime + .01, end = t + sec, o = c.createOscillator(), am = c.createOscillator(), ag = c.createGain(), g = c.createGain(), lp = c.createBiquadFilter(), out = bus(1);
    o.type = 'square'; o.frequency.value = 72; am.frequency.value = 34; ag.gain.value = .3; lp.type = 'lowpass'; lp.frequency.value = 900; am.connect(ag); ag.connect(g.gain);
    g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(.4, t + .02); g.gain.setValueAtTime(.4, end - .1); g.gain.exponentialRampToValueAtTime(.0001, end); ag.gain.setValueAtTime(.3, end - .1); ag.gain.linearRampToValueAtTime(0, end);
    o.connect(lp); lp.connect(g); g.connect(out); o.start(t); am.start(t); o.stop(end + .05); am.stop(end + .05);
    tone(out, t + .04, 'sawtooth', 880, 1320, sec, .07); tone(out, t + .04, 'sawtooth', 660, 990, sec, .06);
  }

  return {
    playYakumonoDrop, play1500, play300, playGlassBreak, playVImpact, playMiniPokyun,
    playDon, playJakin, playShara, playWhoosh, playGashan, playCursor, playPush, playFile, playPopopo, playBuru,
    setMuted: (m) => { muted = !!m; },
    setVolume: (v) => { vol = Math.max(0, Math.min(1, v)); }
  };
})();

if (typeof StudioAudio !== 'undefined') {
  StudioAudio.playYakumonoDrop = (col = 'rainbow') => ExtraAudioV70.playYakumonoDrop(col);
  StudioAudio.play1500Jackpot = (isRush = false) => ExtraAudioV70.play1500(isRush);
  StudioAudio.play300Sound = () => ExtraAudioV70.play300();
  StudioAudio.playGlassBreak = () => ExtraAudioV70.playGlassBreak();
  StudioAudio.playVImpact = (isRed = false) => ExtraAudioV70.playVImpact(isRed);
  StudioAudio.playMiniPokyun = () => ExtraAudioV70.playMiniPokyun();
  // ★v19.22 当たりの音：落ちブルの音。ただし1回の当たりで鳴るのは1回だけで、もう鳴ったあと（先バレや途中でボタンが落ちた時など）は、虹の音＋バンに替える。false＝初当たりのロゴ落下など（いつも衝撃音。白バレの昇格で落ちブルの音が2回続かないように）
  { const org = StudioAudio.playOchiburu; let used = false, t = -1e5;
    StudioAudio.playOchiburu = (...a) => { used = true; t = performance.now(); return org(...a); };
    StudioAudio.newHit = () => { used = false; };      // 新しい当たりが始まる時に呼ぶ
    StudioAudio.playAtari = (big = true) => { if (!big) return StudioAudio.playFile('slam'); if (!used || performance.now() - t > 15000) return StudioAudio.playOchiburu(true); StudioAudio.playFile('ban'); StudioAudio.playFile('niji'); }; }
  ['playDon', 'playJakin', 'playShara', 'playWhoosh', 'playGashan', 'playCursor', 'playPush', 'playFile', 'playPopopo', 'playBuru'].forEach(k => { StudioAudio[k] = (...a) => ExtraAudioV70[k](...a); });     // ★v15
  const _origToggleMute = StudioAudio.toggleMute;
  StudioAudio.toggleMute = function () { const m = _origToggleMute(); ExtraAudioV70.setMuted(m); return m; };
  const _origSetVol = StudioAudio.setVolume;
  StudioAudio.setVolume = function (v) { ExtraAudioV70.setVolume(v); return _origSetVol(v); };
}

// -------------------------------------------------------------------------
// 1.9 画像の読み込みの順番（★v18.00 軽量化）
//   段1：座ってすぐ見える絵は、すぐ読む ／ 段2：通常時の演出の絵は、画面が開き終わってから
//   段3：RUSH・ウェディング・めったに出ない絵は、最後に少しずつ
//   ・LoadQ.now(f)：演出で使う時など、順番を待たずにすぐ読む ／ LoadQ.boost()：当たりやRUSHの時、残りを急いで全部読む
//   ・読み終わった絵は keep で持ち続ける（図柄の切り替えのたびに読み直して、ちらつくのを防ぐ）
// -------------------------------------------------------------------------
const LoadQ = (() => {
  const keep = {}, queue = [[], []], hooks = [];
  let active = 0, limit = 3, started = false;
  function now(src, cb) {
    let o = keep[src];
    if (!o) {
      o = keep[src] = { el: new Image(), ok: false, failed: false, cbs: [] };
      const fin = (ok) => { o.ok = ok; o.failed = !ok; const l = o.cbs; o.cbs = []; l.forEach(f => { try { f(ok, src); } catch (e) { console.error(e); } }); };
      o.el.onload = () => fin(true); o.el.onerror = () => fin(false);
      o.el.src = src;
    }
    if (cb) { if (o.ok || o.failed) cb(o.ok, src); else o.cbs.push(cb); }
    return o;
  }
  function pump() {
    if (!started) return;
    while (active < limit) {
      let job = queue[0].shift();
      if (!job) { if (active && hooks.length) return; while (hooks.length) { try { hooks.shift()(); } catch (e) { console.error(e); } } job = queue[1].shift(); }
      if (!job) return;
      active++;
      now(job.src, (ok, src) => { active--; try { if (job.cb) job.cb(ok, src); } catch (e) { console.error(e); } setTimeout(pump, 0); });
    }
  }
  const start = () => { if (!started) { started = true; pump(); } };
  if (document.readyState === 'complete') setTimeout(start, 200); else window.addEventListener('load', () => setTimeout(start, 200));
  setTimeout(start, 6000);                                   // 何かの読み込みが詰まっても、6秒で必ず始める
  return {
    now,
    add(tier, src, cb) { queue[tier === 3 ? 1 : 0].push({ src, cb }); pump(); },
    afterNormal(fn) { hooks.push(fn); pump(); },              // 段2が終わったら呼ぶ
    boost() { limit = 8; started = true; pump(); }
  };
})();

// -------------------------------------------------------------------------
// 2. 画像素材エンジン
//   ★v18.00 白い背景を消す・色を変える・切り分けるは、開くたびにやらず、作り済みの cut_*.webp を読むだけにした
//   （元の絵：rezero_logo.jpg / zugara.jpg / 0.jpg / pete.jpg など。絵を差し替える時の作り方は tools/README.md）
// -------------------------------------------------------------------------
const Assets = (() => {
  const abs = (f) => new URL(encodeURI(f), document.baseURI).href;       // img.src と比べられるように、完全なURLで持つ
  let onigakariSrc = null, remLampUrl = null, premiaFrameUrl = null;
  const yakumono = { white: null, red: null, gold: null, rainbow: null };
  const peteFrames = new Array(6).fill(null);
  const digits = {};
  const wedding = { bg1: null, gensitu: null, stairs: null, arch: null, btn: null, onigakari: null };
  const logos = {
    brainRush: null, wedding: null, brain6000: null, oniRush: null, oni6000: null,
    rezeroChain: null, rezeroPurple: null, furueru: null
  };
  const vstock = { oniHaikei: null, v1500: null, v300: null, bg1500: null, bg300: null, restart: null, niziiro: null, niziiroFx: null };
  const setImg = (ids, url) => ids.forEach(id => { const el = document.getElementById(id); if (el) el.src = url; });
  const sync = () => { if (typeof syncRushStages === 'function') syncRushStages(); };

  const bad = {};      // 読めなかったロゴ
  function get(tier, f, set, ng) {
    const u = abs(f), done = (ok) => { if (ok) set(u); else if (ng) ng(); };
    if (tier === 1) LoadQ.now(u, done); else LoadQ.add(tier, u, done);
  }
  function loadAll() {
    // 段1：座ってすぐ見える絵
    let nDig = 0;
    const digitDone = () => { if (++nDig === 8 && typeof refreshAllDigitDisplays === 'function') refreshAllDigitDisplays(); };
    get(1, 'cut_logo_white.webp', u => { yakumono.white = u; const el = document.getElementById('yakumonoLogoImg'); if (el && !el.src) el.src = u; });
    for (let n = 1; n <= 8; n++) get(1, `cut_d${n}.webp`, u => { digits[n] = u; digitDone(); });
    get(1, 'cut_rem.webp', u => { remLampUrl = u; setImg(['remLampImg', 'oniRemApproachImg', 'railRemImg'], u); sync(); });

    // 段2：通常時・当たりの演出の絵
    get(2, 'cut_d0.webp', u => { digits[0] = u; });
    get(2, 'cut_niziiro.webp', u => { vstock.niziiroFx = u; });      // 動く虹背景用（明るさ・あざやかさを先に付けた絵）
    get(2, 'cut_rim.webp', () => {});                                // 画面のふちだけの虹（真ん中を透明にした絵）
    get(2, 'niziiro.jpg', u => { vstock.niziiro = u; });
    get(2, 'cut_botan.webp', u => setImg(['brainBotanImg', 'reachBotanImg', 'uniBotanImg'], u));
    ['red', 'gold', 'rainbow'].forEach(c => get(2, `cut_logo_${c}.webp`, u => { yakumono[c] = u; }));
    get(2, 'onigakari.jpg', u => { onigakariSrc = u; });
    get(2, '1500.jpg', u => { vstock.bg1500 = u; });
    // ★v19 6000のロゴは、始めてすぐ当たっても間に合うように段2で
    ['oni6000', 'brain6000'].forEach(k => get(2, `cut_${k}.webp`, u => { logos[k] = u; }, () => { bad[k] = true; }));
    get(2, 'cut_v1500.webp', u => { vstock.v1500 = u; });
    get(2, 'cut_oniRush.webp', u => { logos.oniRush = u; });
    get(2, 'cut_premia.webp', u => { premiaFrameUrl = u; setImg(['premiaFrameImg'], u); });

    // 段3：RUSH・ウェディングの絵
    for (let i = 0; i < 6; i++) get(3, `cut_pete${i}.webp`, u => { peteFrames[i] = u; if (i === 0) sync(); });
    ['brainRush', 'rezeroChain', 'rezeroPurple', 'wedding'].forEach(k => get(3, `cut_${k}.webp`, u => { logos[k] = u; }));
    get(3, 'cut_furueru.webp', u => { logos.furueru = u; setImg(['brainFurueruImg'], u); });
    get(3, '300.jpg', u => { vstock.bg300 = u; });
    get(3, 'cut_v300.webp', u => { vstock.v300 = u; });
    get(3, 'restart.jpg', u => { vstock.restart = u; });
    get(3, 'gensitu_bride.jpg', u => { wedding.bg1 = u; });
    get(3, 'gensitu_text.webp', u => { wedding.gensitu = u; });
    get(3, 'wd_kaidan.webp', u => { wedding.stairs = u; });
    get(3, 'wd_hana.webp', u => { wedding.arch = u; });
    get(3, 'wd_botan.webp', u => { wedding.btn = u; });
    get(3, 'wd_onigakari.webp', u => { wedding.onigakari = u; });
    get(3, 'oni_haikei.jpg', u => { vstock.oniHaikei = u; const el = document.getElementById('oniHaikeiImg'); if (el) el.src = u; });
  }

  setTimeout(loadAll, 10);

  return {
    getYakumono: (col = 'white') => yakumono[col] || yakumono.white,
    getOnigakari: () => onigakariSrc,
    getRemLamp: () => remLampUrl,
    getPremiaFrame: () => premiaFrameUrl,
    getPeteFrame: (i) => peteFrames[Math.max(0, Math.min(5, i))] || null,
    hasPete: () => peteFrames.some(Boolean),
    getDigit: (n) => digits[n] || null,
    getLogo: (key) => logos[key] || (/^(oni|brain)6000$/.test(key) && !bad[key] ? LoadQ.now(abs(`cut_${key}.webp`)).el.src : null),      // ★v19 6000のロゴは、まだ届いていなくても場所を返してすぐ読む（文字の画面にしない）
    getWedding: (key) => wedding[key] || null,
    getVStock: (key) => (key === 'restart' && window.Fx2 && Fx2.on() && LoadQ.now('restart_tate.webp').ok ? 'restart_tate.webp' : 0) || vstock[key] || (key === 'niziiroFx' ? vstock.niziiro || LoadQ.now(abs('cut_niziiro.webp')).el.src : null)
  };
})();

// -------------------------------------------------------------------------
// 3. v7.0 追加CSS（画像斜め引き裂き / niziiro背景ズーム / V一体表示）
// -------------------------------------------------------------------------
if (!document.getElementById('v70-fx-css')) {
  const st = document.createElement('style');
  st.id = 'v70-fx-css';
  st.textContent = `
    @keyframes niziiroZoomPulse {
      0%   { transform: scale(1.02) rotate(0deg); }
      50%  { transform: scale(1.12) rotate(1.2deg); }
      100% { transform: scale(1.02) rotate(0deg); }
    }
    @keyframes ripHalfTop {
      0%   { transform: translate(0, 0) rotate(0deg); opacity: 1; }
      18%  { transform: translate(-2%, -2%) rotate(-1.2deg); opacity: 1; }
      100% { transform: translate(-22%, -92%) rotate(-14deg); opacity: 0; }
    }
    @keyframes ripHalfBot {
      0%   { transform: translate(0, 0) rotate(0deg); opacity: 1; }
      18%  { transform: translate(2%, 2%) rotate(1.2deg); opacity: 1; }
      100% { transform: translate(22%, 92%) rotate(14deg); opacity: 0; }
    }
    @keyframes ripSlashLine {
      0%   { opacity: 0; transform: rotate(-11deg) scaleX(0); }
      20%  { opacity: 1; transform: rotate(-11deg) scaleX(1.25); }
      70%  { opacity: 0.95; transform: rotate(-11deg) scaleX(1.25); }
      100% { opacity: 0; transform: rotate(-11deg) scaleX(1.35); }
    }
    @keyframes bonusVSlam {
      0%   { opacity: 0; transform: scale(2.1) rotate(-8deg); filter: brightness(2.4); }
      45%  { opacity: 1; transform: scale(0.94) rotate(2deg); filter: brightness(1.3); }
      75%  { opacity: 1; transform: scale(1.03) rotate(0deg); filter: brightness(1.1); }
      100% { opacity: 1; transform: scale(1.00) rotate(0deg); filter: brightness(1.0); }
    }
    .fx-niziiro-bg { animation: niziiroZoomPulse 5.5s ease-in-out infinite; }
    .rip-half-top {
      position: absolute; inset: 0;
      clip-path: polygon(0 0, 100% 0, 100% 41%, 0 59%);
      animation: ripHalfTop 0.82s cubic-bezier(0.22, 1, 0.36, 1) forwards;
    }
    .rip-half-bot {
      position: absolute; inset: 0;
      clip-path: polygon(0 59%, 100% 41%, 100% 100%, 0 100%);
      animation: ripHalfBot 0.82s cubic-bezier(0.22, 1, 0.36, 1) forwards;
    }
    .rip-slash-beam {
      position: absolute; left: -15%; right: -15%; top: 49%; height: 10px; z-index: 40;
      background: linear-gradient(90deg, transparent, #ffffff 18%, #fef08a 50%, #ffffff 82%, transparent);
      box-shadow: 0 0 24px 8px rgba(254, 240, 138, 0.95), 0 0 48px 14px rgba(244, 114, 182, 0.8);
      animation: ripSlashLine 0.56s ease-out forwards;
    }
    .bonus-v-slam { animation: bonusVSlam 0.48s cubic-bezier(0.16, 1, 0.3, 1) forwards; }
  `;
  document.head.appendChild(st);
}

// -------------------------------------------------------------------------
// 4. サラサラキラキラ専用Canvas（高画質＋裏画面完全停止）
// -------------------------------------------------------------------------
const SoftSparkle = (() => {
  const cv = document.getElementById('softSparkleCanvas');
  const ctx = cv.getContext('2d');
  let w = window.innerWidth, h = window.innerHeight, running = false, rafId = null;
  const motes = []; let skip = false;
  const PALETTE = ['#ffffff', '#fef9c3', '#e0f2fe', '#fef3c7', '#fae8ff'];

  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);     // ★v10.01 軽量化
    w = window.innerWidth; h = window.innerHeight;
    cv.width = w * dpr; cv.height = h * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  function initMotes() {
    motes.length = 0;
    for (let i = 0; i < (window.Fx2 && Fx2.on() ? 24 : 44); i++) {      // ★v10.01 軽量化（88→44）★v19 24
      motes.push({
        x: Math.random() * w, y: Math.random() * h,
        vx: (Math.random() - 0.5) * 0.24, vy: -(0.14 + Math.random() * 0.36),
        r: 0.9 + Math.random() * 2.1, phase: Math.random() * Math.PI * 2,
        twinkleSpd: 0.026 + Math.random() * 0.048, isStar: Math.random() < 0.34,
        color: PALETTE[i % PALETTE.length]
      });
    }
  }
  function draw() {
    if (!running || document.hidden) { rafId = null; return; }
    if (window.Fx2 && Fx2.on() && (skip = !skip)) { rafId = requestAnimationFrame(draw); return; }     // ★v19 1秒30回で足りる
    ctx.clearRect(0, 0, w, h);
    for (let i = 0; i < motes.length; i++) {
      const m = motes[i];
      m.x += m.vx + Math.sin(m.phase * 0.5) * 0.14; m.y += m.vy; m.phase += m.twinkleSpd;
      if (m.y < -12) { m.y = h + 12; m.x = Math.random() * w; }
      if (m.x < -12) m.x = w + 12; if (m.x > w + 12) m.x = -12;
      const alpha = 0.22 + Math.max(0, Math.sin(m.phase)) * 0.74;
      ctx.save(); ctx.globalAlpha = alpha;
      ctx.fillStyle = m.color;
      ctx.globalAlpha = alpha * 0.22; ctx.beginPath(); ctx.arc(m.x, m.y, m.r * 3.2, 0, Math.PI * 2); ctx.fill(); ctx.globalAlpha = alpha;   // にじみは重いshadowBlurの代わりに薄い円
      if (m.isStar) {
        const len = m.r * 3.8;
        ctx.strokeStyle = m.color; ctx.lineWidth = 0.95;
        ctx.beginPath(); ctx.moveTo(m.x - len, m.y); ctx.lineTo(m.x + len, m.y);
        ctx.moveTo(m.x, m.y - len); ctx.lineTo(m.x, m.y + len); ctx.stroke();
      }
      ctx.beginPath(); ctx.arc(m.x, m.y, m.r, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    }
    rafId = requestAnimationFrame(draw);
  }
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && running && !rafId) rafId = requestAnimationFrame(draw);
  });
  window.addEventListener('resize', resize); resize();
  return {
    start() { resize(); if (!running) { initMotes(); running = true; cv.classList.add('sparkle-on'); draw(); } else cv.classList.add('sparkle-on'); },
    stop() {
      cv.classList.remove('sparkle-on');
      setTimeout(() => { if (!cv.classList.contains('sparkle-on')) { running = false; if (rafId) { cancelAnimationFrame(rafId); rafId = null; } ctx.clearRect(0, 0, w, h); } }, 950);
    },
    forceClear() { cv.classList.remove('sparkle-on'); running = false; if (rafId) { cancelAnimationFrame(rafId); rafId = null; } ctx.clearRect(0, 0, w, h); }
  };
})();

// -------------------------------------------------------------------------
// 5. 動的ステージ背景Canvas（通常時ステージ廃止・深紅×黄金統一＋裏画面停止）
// -------------------------------------------------------------------------
const StageBg = (() => {
  const cv = document.getElementById('stageBgCanvas');
  const ctx = cv.getContext('2d');
  let w = 360, h = 360, angle = 0, rafId = null, lastT = 0;

  const goldShards = Array.from({ length: 26 }, (_, i) => ({ x: Math.random(), y: Math.random(), vx: (Math.random() - 0.5) * 0.009, vy: -(0.004 + Math.random() * 0.011), sz: 4 + Math.random() * 8.5, rot: Math.random() * Math.PI * 2, vrot: (Math.random() - 0.5) * 0.16, isKanji: i % 6 === 0, color: i % 3 === 0 ? '#fef9c3' : i % 3 === 1 ? '#facc15' : '#f59e0b' }));
  const rays = Array.from({ length: 20 }, () => ({ a: Math.random() * Math.PI * 2, r: Math.random(), spd: 0.018 + Math.random() * 0.026, len: 0.14 + Math.random() * 0.24 }));
  const remShards = Array.from({ length: 22 }, (_, i) => ({ x: Math.random(), y: Math.random(), vx: (Math.random() - 0.5) * 0.006, vy: (Math.random() - 0.5) * 0.007, sz: 3.5 + Math.random() * 9, rot: Math.random() * Math.PI * 2, vrot: (Math.random() - 0.5) * 0.11, color: ['#e879f9', '#d946ef', '#38bdf8', '#f472b6', '#ffffff', '#a855f7'][i % 6] }));

  function resize() {
    const rect = cv.parentElement.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    w = Math.max(100, rect.width); h = Math.max(100, rect.height);
    cv.width = w * dpr; cv.height = h * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  // ★軽量版：毎フレーム同じ「背景のグラデーション・大きな文字・魔法陣のにじみ」は1回だけ作って貼る（見た目は同じ）
  const cache = {}; let cW = 0, cH = 0, baseKey = null, remDrawn = '';
  const remStageOn = () => { const r = document.getElementById('remRushStage'); return !!(r && r.classList.contains('nf-on') && !r.classList.contains('hidden')); };
  // 動かない背景（グラデーション＋大きな「鬼」）は、キャンバスの「背景画像」として1回だけ貼る → 毎フレームは動く部分だけ描く
  const fk = () => { try { return document.fonts && document.fonts.check('900 40px "Shippori Mincho"') ? 'f' : 'n'; } catch (e) { return 'n'; } };   // 書体の読み込みが終わったら作り直す
  function setBase(key, draw) {
    off('_', () => {});   // 大きさが変わっていれば作り直し
    key += fk();
    if (baseKey === key) return;
    const c = off('base_' + key, draw);
    try { cv.style.backgroundImage = `url(${c.toDataURL('image/png')})`; cv.style.backgroundSize = '100% 100%'; baseKey = key; } catch (e) { baseKey = null; }
  }
  function clearBase() { if (baseKey !== null || cv.style.backgroundImage) { cv.style.backgroundImage = ''; baseKey = null; } }
  function off(key, draw) {
    if (cW !== cv.width || cH !== cv.height) { for (const k in cache) delete cache[k]; cW = cv.width; cH = cv.height; baseKey = null; }
    let c = cache[key];
    if (!c) { c = document.createElement('canvas'); c.setAttribute('lang', document.documentElement.lang || 'ja'); c.width = cv.width; c.height = cv.height;   /* langが無いと文字の書体が変わる */ const g = c.getContext('2d'); const d = cv.width / w; g.setTransform(d, 0, 0, d, 0, 0); draw(g); cache[key] = c; }
    return c;
  }
  try { if (document.fonts) { const rs = () => { for (const k in cache) delete cache[k]; baseKey = null; }; document.fonts.addEventListener('loadingdone', rs); document.fonts.ready.then(rs); } } catch (e) {}   // 書体の読み込み後に作り直す
  function blit(key, draw, alpha = 1) { const c = off(key, draw); ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = alpha; ctx.drawImage(c, 0, 0); ctx.restore(); }
  // 中心の光（鼓動に合わせて明るくなる部分）を重ねて、グラデーションの明るさの変化を再現
  function pulseGlow(key, rgb, cx, cy, r, a) { if (a <= 0.004) return; blit(key, g => { const gr = g.createRadialGradient(cx, cy, 6, cx, cy, r); gr.addColorStop(0, `rgba(${rgb},1)`); gr.addColorStop(1, `rgba(${rgb},0)`); g.fillStyle = gr; g.fillRect(0, 0, w, h); }, Math.min(1, a)); }
  function bigText(key, size, color, cx, cy, alpha) { blit(key + fk(), g => { g.fillStyle = color; g.font = `900 ${size}px "Shippori Mincho", serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('鬼', cx, cy); }, alpha); }
  const circ = {};
  function circleSprite(color, R) {
    const k = color + R; if (circ[k]) return circ[k];
    const d = Math.min(window.devicePixelRatio || 1, 1.5), S = R * 2 + 40, c = document.createElement('canvas'); c.width = Math.ceil(S * d); c.height = Math.ceil(S * d);
    const g = c.getContext('2d'); g.setTransform(d, 0, 0, d, 0, 0); g.translate(S / 2, S / 2);
    g.strokeStyle = color; g.lineWidth = 1.6; g.shadowColor = color; g.shadowBlur = 10;
    g.beginPath(); g.arc(0, 0, R, 0, Math.PI * 2); g.stroke(); g.beginPath(); g.arc(0, 0, R * 0.78, 0, Math.PI * 2); g.stroke();
    for (let kk = 0; kk < 2; kk++) { g.beginPath(); for (let i = 0; i < 3; i++) { const a = (Math.PI * 2 * i) / 3 + (kk * Math.PI / 3); const x = Math.cos(a) * R * 0.92, y = Math.sin(a) * R * 0.92; i === 0 ? g.moveTo(x, y) : g.lineTo(x, y); } g.closePath(); g.stroke(); }
    return (circ[k] = { c, S });
  }
  function drawMagicCircle(cx, cy, radius, color, rot, alpha) {
    if (FxLite.on) {
      const R0 = Math.round(radius / 20) * 20 || 20, sp = circleSprite(color, R0), s = radius / R0;
      ctx.save(); ctx.translate(cx, cy); ctx.rotate(rot); ctx.globalAlpha = alpha; ctx.drawImage(sp.c, -sp.S / 2 * s, -sp.S / 2 * s, sp.S * s, sp.S * s); ctx.restore();
      return;
    }
    ctx.save(); ctx.translate(cx, cy); ctx.rotate(rot);
    ctx.strokeStyle = color; ctx.globalAlpha = alpha; ctx.lineWidth = 1.6;
    ctx.shadowColor = color; ctx.shadowBlur = 10;
    ctx.beginPath(); ctx.arc(0, 0, radius, 0, Math.PI * 2); ctx.stroke();
    ctx.beginPath(); ctx.arc(0, 0, radius * 0.78, 0, Math.PI * 2); ctx.stroke();
    for (let k = 0; k < 2; k++) {
      ctx.beginPath();
      for (let i = 0; i < 3; i++) { const a = (Math.PI * 2 * i) / 3 + (k * Math.PI / 3); const x = Math.cos(a) * radius * 0.92, y = Math.sin(a) * radius * 0.92; i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y); }
      ctx.closePath(); ctx.stroke();
    }
    ctx.restore();
  }
  function drawUnseenTendrils(t, pulse) {
    ctx.save(); ctx.lineCap = 'round';
    for (let i = 0; i < 6; i++) {
      const left = i % 2 === 0, startX = left ? -10 : w + 10, baseY = h * (0.18 + (i % 3) * 0.28);
      ctx.beginPath(); ctx.moveTo(startX, baseY);
      const dir = left ? 1 : -1, reach = w * (0.28 + Math.sin(t * 2.1 + i) * 0.08 + pulse * 0.06);
      ctx.bezierCurveTo(startX + dir * reach * 0.45, baseY + Math.sin(t * 3.0 + i * 1.4) * 38, startX + dir * reach * 0.85, baseY + Math.cos(t * 2.5 + i) * 44, startX + dir * reach, baseY + Math.sin(t * 1.9 + i * 2) * 28);
      ctx.strokeStyle = i % 2 === 0 ? 'rgba(232, 121, 249, 0.44)' : 'rgba(147, 51, 234, 0.56)';
      if (FxLite.on) { ctx.save(); ctx.globalAlpha = 0.28; ctx.strokeStyle = '#d946ef'; ctx.lineWidth = 18 + pulse * 5; ctx.stroke(); ctx.restore(); ctx.lineWidth = 10 + pulse * 5; ctx.stroke(); }   // にじみは太い半透明の線で表現（軽い）
      else { ctx.shadowColor = '#d946ef'; ctx.shadowBlur = 8; ctx.lineWidth = 10 + pulse * 5; ctx.stroke(); }
    }
    ctx.restore();
  }

  function tick(ts) {
    if (document.hidden) { rafId = null; return; }
    if (lcdCovered() || stageHidden()) { rafId = null; setTimeout(() => { if (!rafId && !document.hidden) rafId = requestAnimationFrame(tick); }, 120); return; }   // 覆われている間は描かない
    // ★v18.01 レム告知の背景は1枚描いたら止める（後ろで流れる光の筋・かけらの動きは飾りなので省く）
    const remKey = (FxLite.on && remStageOn()) ? `${cv.width}x${cv.height}${fk()}` : window.Fx2 && Fx2.lite() ? `${cv.width}x${cv.height}${state.phase}${state.activeScene}${state.rushMode}` : '';     // お試し中は、どの場面も1枚描いたら止める
    if (remKey && remKey === remDrawn) { rafId = null; setTimeout(() => { if (!rafId && !document.hidden) rafId = requestAnimationFrame(tick); }, 120); return; }
    const fi = FxLite.on ? 48 : 30;   // 軽量版は約20コマ／秒（背景はゆっくり動くだけなので見た目はほぼ同じ。動きの量は時間で補正）
    if (ts && ts - lastT < fi) { rafId = requestAnimationFrame(tick); return; }
    const K = FxLite.on ? 3 : 2;
    lastT = ts || 0; remDrawn = remKey;
    const pulse = (typeof BgmEngine !== 'undefined') ? BgmEngine.consumePulse() : 0;
    const isCut = (typeof BgmEngine !== 'undefined') ? BgmEngine.isCut() : false;
    const ph = (typeof state !== 'undefined') ? state.phase : 'NORMAL';
    const sc = (typeof state !== 'undefined') ? state.activeScene : 'normal';
    const rm = (typeof state !== 'undefined') ? state.rushMode : 'onigakari';
    const frozen = (isCut && ph === 'ANIMATING') || ((window.__timeStopUntil || 0) > performance.now());
    if (!frozen) angle += (0.006 + pulse * 0.012) * K;

    const cx = w * 0.52, cy = h * 0.50;
    if (!FxLite.on) clearBase();
    ctx.clearRect(0, 0, w, h);

    if (ph === 'RUSH' || (ph === 'ANIMATING' && sc === 'rush-idle')) {
      if (rm === 'onigakari') {
        if (FxLite.on) {
          setBase('oni', g => { const bg = g.createRadialGradient(cx, cy, 10, cx, cy, Math.max(w, h) * 0.78); bg.addColorStop(0, 'rgba(245, 158, 11, 0.62)'); bg.addColorStop(0.42, 'rgba(180, 40, 12, 0.80)'); bg.addColorStop(1, 'rgba(30, 8, 4, 0.96)'); g.fillStyle = bg; g.fillRect(0, 0, w, h);
            g.globalAlpha = 0.16; g.fillStyle = '#fef08a'; g.font = `900 ${Math.round(Math.min(w, h) * 0.74)}px "Shippori Mincho", serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('鬼', cx, cy + 8); g.globalAlpha = 1; });
          if (pulse > 0.02) { pulseGlow('oniPulse', '245,158,11', cx, cy, Math.max(w, h) * 0.45, pulse * 0.3); bigText('oniTxt', Math.round(Math.min(w, h) * 0.74), '#fef08a', cx, cy + 8, pulse * 0.08); }
        } else {
        const bg = ctx.createRadialGradient(cx, cy, 10, cx, cy, Math.max(w, h) * 0.78);
        bg.addColorStop(0, `rgba(245, 158, 11, ${0.62 + pulse * 0.25})`);
        bg.addColorStop(0.42, `rgba(180, 40, 12, ${0.80 + pulse * 0.14})`);
        bg.addColorStop(1, 'rgba(30, 8, 4, 0.96)');
        ctx.fillStyle = bg; ctx.fillRect(0, 0, w, h);
        ctx.save(); ctx.globalAlpha = 0.16 + pulse * 0.08; ctx.fillStyle = '#fef08a';
        ctx.font = `900 ${Math.round(Math.min(w, h) * 0.74)}px "Shippori Mincho", serif`;
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('鬼', cx, cy + 8); ctx.restore();
        }
        drawMagicCircle(cx, cy, 122 + pulse * 14, '#fde047', angle * 1.4, 0.26 + pulse * 0.14);
        rays.forEach((r, idx) => {
          if (!frozen) { r.r += r.spd * (1 + pulse * 0.95) * K; if (r.r > 1.25) { r.r = 0.05; r.a = Math.random() * Math.PI * 2; } }
          const maxD = Math.max(w, h) * 0.80, r1 = r.r * maxD, r2 = (r.r + r.len) * maxD;
          ctx.strokeStyle = idx % 2 === 0 ? '#fef08a' : '#f59e0b'; ctx.globalAlpha = Math.min(0.88, r.r * 0.88); ctx.lineWidth = idx % 3 === 0 ? 3.0 : 1.6;
          ctx.beginPath(); ctx.moveTo(cx + Math.cos(r.a) * r1, cy + Math.sin(r.a) * r1); ctx.lineTo(cx + Math.cos(r.a) * r2, cy + Math.sin(r.a) * r2); ctx.stroke();
        });
        ctx.globalAlpha = 1;
        goldShards.forEach(s => {
          if (!frozen) { s.x += s.vx * K; s.y += s.vy * (1 + pulse * 0.7) * K; s.rot += s.vrot * K; if (s.y < -0.08) { s.y = 1.08; s.x = Math.random(); } if (s.x < -0.08) s.x = 1.08; if (s.x > 1.08) s.x = -0.08; }
          ctx.save(); ctx.translate(s.x * w, s.y * h); ctx.rotate(s.rot); ctx.fillStyle = s.color; ctx.shadowColor = '#facc15'; ctx.shadowBlur = 0;
          if (s.isKanji) { ctx.globalAlpha = 0.66; ctx.font = `900 ${Math.round(s.sz * 2.2)}px "Shippori Mincho", serif`; ctx.fillText('鬼', -s.sz, s.sz); }
          else { ctx.globalAlpha = 0.86; ctx.fillRect(-s.sz, -s.sz * 0.45, s.sz * 2, s.sz * 0.9); }
          ctx.restore();
        });
      } else if (rm === 'brain') {
        if (FxLite.on) {
          setBase('br', g => { const bg = g.createRadialGradient(cx, cy, 12, cx, cy, Math.max(w, h) * 0.76); bg.addColorStop(0, 'rgba(192, 38, 211, 0.46)'); bg.addColorStop(0.48, 'rgba(88, 28, 135, 0.76)'); bg.addColorStop(1, 'rgba(14, 3, 24, 0.98)'); g.fillStyle = bg; g.fillRect(0, 0, w, h); });
          if (pulse > 0.02) pulseGlow('brPulse', '192,38,211', cx, cy, Math.max(w, h) * 0.5, pulse * 0.35);
        } else {
        const bg = ctx.createRadialGradient(cx, cy, 12, cx, cy, Math.max(w, h) * 0.76);
        bg.addColorStop(0, `rgba(192, 38, 211, ${0.46 + pulse * 0.30})`); bg.addColorStop(0.48, `rgba(88, 28, 135, ${0.76 + pulse * 0.14})`); bg.addColorStop(1, 'rgba(14, 3, 24, 0.98)');
        ctx.fillStyle = bg; ctx.fillRect(0, 0, w, h);
        }
        rays.forEach((r, idx) => {
          if (!frozen) { r.r += r.spd * (1.2 + pulse) * K; if (r.r > 1.2) { r.r = 0.08; r.a = Math.random() * Math.PI * 2; } }
          const maxD = Math.max(w, h) * 0.78, r1 = r.r * maxD, r2 = (r.r + r.len) * maxD;
          ctx.strokeStyle = idx % 3 === 0 ? '#f0abfc' : idx % 3 === 1 ? '#e11d48' : '#a855f7'; ctx.globalAlpha = Math.min(0.75, r.r * 0.75); ctx.lineWidth = idx % 2 === 0 ? 2.2 : 1.3;
          ctx.beginPath(); ctx.moveTo(cx + Math.cos(r.a) * r1, cy + Math.sin(r.a) * r1); ctx.lineTo(cx + Math.cos(r.a) * r2, cy + Math.sin(r.a) * r2); ctx.stroke();
        });
        ctx.globalAlpha = 1; drawUnseenTendrils(angle * 4, pulse);
      } else {
        if (FxLite.on) {
          setBase('rem', g => { const bg = g.createRadialGradient(cx, cy * 0.82, 14, cx, cy, Math.max(w, h) * 0.82); bg.addColorStop(0, 'rgba(217, 70, 239, 0.45)'); bg.addColorStop(0.42, 'rgba(88, 28, 135, 0.80)'); bg.addColorStop(0.78, 'rgba(18, 24, 62, 0.92)'); bg.addColorStop(1, 'rgba(8, 6, 26, 0.98)'); g.fillStyle = bg; g.fillRect(0, 0, w, h); });
          if (pulse > 0.02) pulseGlow('remPulse', '217,70,239', cx, cy * 0.82, Math.max(w, h) * 0.45, pulse * 0.3);
        } else {
        const bg = ctx.createRadialGradient(cx, cy * 0.82, 14, cx, cy, Math.max(w, h) * 0.82);
        bg.addColorStop(0, `rgba(217, 70, 239, ${0.45 + pulse * 0.24})`); bg.addColorStop(0.42, `rgba(88, 28, 135, ${0.80 + pulse * 0.14})`); bg.addColorStop(0.78, 'rgba(18, 24, 62, 0.92)'); bg.addColorStop(1, 'rgba(8, 6, 26, 0.98)');
        ctx.fillStyle = bg; ctx.fillRect(0, 0, w, h);
        }
        drawMagicCircle(cx, cy * 0.88, 122 + pulse * 14, '#e879f9', -angle * 1.1, 0.24 + pulse * 0.14);
        rays.forEach((r, idx) => {
          if (!frozen) { r.r += r.spd * 0.95 * K; if (r.r > 1.25) { r.r = 0.06; r.a = Math.random() * Math.PI * 2; } }
          const maxD = Math.max(w, h) * 0.82, r1 = r.r * maxD, r2 = (r.r + r.len) * maxD;
          ctx.strokeStyle = idx % 3 === 0 ? '#38bdf8' : idx % 3 === 1 ? '#f0abfc' : '#f472b6'; ctx.globalAlpha = Math.min(0.74, r.r * 0.74); ctx.lineWidth = idx % 3 === 0 ? 2.4 : 1.5;
          ctx.beginPath(); ctx.moveTo(cx + Math.cos(r.a) * r1, cy + Math.sin(r.a) * r1); ctx.lineTo(cx + Math.cos(r.a) * r2, cy + Math.sin(r.a) * r2); ctx.stroke();
        });
        ctx.globalAlpha = 1;
        remShards.forEach(s => {
          if (!frozen) { s.x += s.vx * K; s.y += s.vy * K; s.rot += s.vrot * K; if (s.y < -0.05) s.y = 1.05; if (s.y > 1.05) s.y = -0.05; if (s.x < -0.05) s.x = 1.05; if (s.x > 1.05) s.x = -0.05; }
          ctx.save(); ctx.translate(s.x * w, s.y * h); ctx.rotate(s.rot); ctx.fillStyle = s.color; ctx.shadowColor = s.color; ctx.shadowBlur = 0; ctx.globalAlpha = 0.78;
          ctx.beginPath(); ctx.moveTo(0, -s.sz); ctx.lineTo(s.sz * 0.65, 0); ctx.lineTo(0, s.sz); ctx.lineTo(-s.sz * 0.65, 0); ctx.closePath(); ctx.fill(); ctx.restore();
        });
      }
    } else {
      if (FxLite.on) {
        setBase('n', g => { const bg = g.createRadialGradient(cx, cy * 0.90, 14, cx, cy, Math.max(w, h) * 0.82); bg.addColorStop(0, '#441118'); bg.addColorStop(0.62, '#1d070c'); bg.addColorStop(1, '#0b0306'); g.fillStyle = bg; g.fillRect(0, 0, w, h);
          const au = g.createRadialGradient(cx, cy, 10, cx, cy, 138); au.addColorStop(0, 'rgba(250, 204, 21, 0.34)'); au.addColorStop(1, 'transparent'); g.fillStyle = au; g.fillRect(0, 0, w, h);
          g.globalAlpha = 0.07; g.fillStyle = '#fef08a'; g.font = `900 ${Math.round(Math.min(w, h) * 0.80)}px "Shippori Mincho", serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('鬼', cx, cy + 8); g.globalAlpha = 1; });
        if (pulse > 0.02) { pulseGlow('nPulse', '250,204,21', cx, cy, 174, pulse * 0.22); bigText('nTxt', Math.round(Math.min(w, h) * 0.80), '#fef08a', cx, cy + 8, pulse * 0.03); }
        drawMagicCircle(cx, cy, 114 + pulse * 8, '#facc15', angle * 0.75, 0.24 + pulse * 0.14);
      } else {
      const bg = ctx.createRadialGradient(cx, cy * 0.90, 14, cx, cy, Math.max(w, h) * 0.82);
      bg.addColorStop(0, '#441118'); bg.addColorStop(0.62, '#1d070c'); bg.addColorStop(1, '#0b0306');
      ctx.fillStyle = bg; ctx.fillRect(0, 0, w, h);
      const aura = ctx.createRadialGradient(cx, cy, 10, cx, cy, 138 + pulse * 36);
      aura.addColorStop(0, 'rgba(250, 204, 21, 0.34)'); aura.addColorStop(1, 'transparent');
      ctx.fillStyle = aura; ctx.fillRect(0, 0, w, h);
      drawMagicCircle(cx, cy, 114 + pulse * 8, '#facc15', angle * 0.75, 0.24 + pulse * 0.14);
      // ---- v7.1 通常時の密度アップ ----
      ctx.save(); ctx.globalAlpha = 0.07 + pulse * 0.03; ctx.fillStyle = '#fef08a';
      ctx.font = `900 ${Math.round(Math.min(w, h) * 0.80)}px "Shippori Mincho", serif`;
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('鬼', cx, cy + 8); ctx.restore();
      }
      drawMagicCircle(cx, cy, 168 + pulse * 10, '#f59e0b', -angle * 0.55, 0.17 + pulse * 0.08);
      const maxD = Math.max(w, h) * 0.78;
      for (let i = 0; i < 9; i++) {
        const r = rays[i];
        r.r += r.spd * 0.45 * K; if (r.r > 1.2) { r.r = 0.08; r.a = Math.random() * Math.PI * 2; }
        const r1 = r.r * maxD, r2 = (r.r + r.len) * maxD;
        ctx.strokeStyle = i % 2 ? '#fef08a' : '#f59e0b'; ctx.globalAlpha = Math.min(0.30, r.r * 0.30); ctx.lineWidth = 1.4;
        ctx.beginPath(); ctx.moveTo(cx + Math.cos(r.a) * r1, cy + Math.sin(r.a) * r1); ctx.lineTo(cx + Math.cos(r.a) * r2, cy + Math.sin(r.a) * r2); ctx.stroke();
      }
      ctx.globalAlpha = 1;
      for (let i = 0; i < 16; i++) {
        const sh = goldShards[i];
        sh.x += sh.vx * 0.6 * K; sh.y += sh.vy * 0.5 * K; sh.rot += sh.vrot * 0.5 * K;
        if (sh.y < -0.08) { sh.y = 1.08; sh.x = Math.random(); } if (sh.x < -0.08) sh.x = 1.08; if (sh.x > 1.08) sh.x = -0.08;
        ctx.save(); ctx.translate(sh.x * w, sh.y * h); ctx.rotate(sh.rot); ctx.fillStyle = sh.color; ctx.globalAlpha = 0.5;
        ctx.fillRect(-sh.sz * 0.6, -sh.sz * 0.25, sh.sz * 1.2, sh.sz * 0.5); ctx.restore();
      }
    }
    rafId = requestAnimationFrame(tick);
  }
  document.addEventListener('visibilitychange', () => { if (!document.hidden && !rafId) rafId = requestAnimationFrame(tick); });
  window.addEventListener('resize', resize); setTimeout(resize, 40); rafId = requestAnimationFrame(tick);
  return { resize };
})();
// -------------------------------------------------------------------------
// 6. 最前面FX Canvas（リッチ画質＋裏画面完全停止）
// -------------------------------------------------------------------------
// ★軽量化の共通部品
//   ・FxLite.on：軽量版（既定）。テストツールで「従来版」と見比べられる
//   ・fxCovered()：画面全体が別の画面（ウェディング・カヲル・台データ・設定）で隠れている間は、下の描画を止める
//   ・lcdCovered()：液晶がプレミア演出の画面で覆われている間は、液晶の背景描画を止める
const FxLite = (() => {
  let on = true; try { on = localStorage.getItem('rezero-oni2:fxlite') !== '0'; } catch (e) {}
  const apply = () => { document.documentElement.classList.toggle('fx-classic', !on); };
  apply();
  return { get on() { return on; }, set(v) { on = !!v; try { localStorage.setItem('rezero-oni2:fxlite', on ? '1' : '0'); } catch (e) {} apply(); } };
})();
// 見えていない場所の「ずっと動くCSSアニメ」を止める（1秒ごとに確認。演出用の一回きりのアニメには触らない）
(function animGuard() {
  const paused = new Set();
  const shown = (el) => { const p = el.parentElement || el; try { return p.checkVisibility ? p.checkVisibility({ opacityProperty: true, visibilityProperty: true }) : true; } catch (e) { return true; } };
  setInterval(() => {
    if (document.hidden) return;
    if (!FxLite.on) { if (paused.size) { paused.forEach(a => { try { a.play(); } catch (e) {} }); paused.clear(); } return; }
    const modal = ['dataModal', 'settingsModal'].map(id => document.getElementById(id)).find(m => m && !m.classList.contains('hidden'));
    const wed = document.getElementById('weddingCinemaOverlay'), wedOn = !!(wed && !wed.classList.contains('hidden'));
    let list; try { list = document.getAnimations(); } catch (e) { return; }
    list.forEach(a => {
      if (!(typeof CSSAnimation !== 'undefined' && a instanceof CSSAnimation)) return;
      const t = a.effect && a.effect.target; if (!t || !(t instanceof Element)) return;
      let it = 1; try { it = a.effect.getComputedTiming().iterations; } catch (e) {} if (it !== Infinity) return;
      const hide = (modal && !modal.contains(t)) || (wedOn && !wed.contains(t)) || !shown(t);
      if (hide && a.playState === 'running') { try { a.pause(); paused.add(a); } catch (e) {} }
      else if (!hide && paused.has(a)) { try { a.play(); } catch (e) {} paused.delete(a); }
    });
    paused.forEach(a => { const t = a.effect && a.effect.target; if (!t || !t.isConnected) paused.delete(a); });
  }, 1000);
})();
function fxCovered() {
  if (!FxLite.on) return false;
  const vis = (id) => { const el = document.getElementById(id); return !!(el && !el.classList.contains('hidden')); };
  return vis('weddingCinemaOverlay') || vis('dataModal') || vis('settingsModal') || document.body.dataset.fullcover === '1';
}
// ★v18.00 新しい背景（通常時・鬼がかり・脳が震える）が上を全部覆っている間は true。レム告知は透けて見えるので対象外
function stageHidden() {
  if (!FxLite.on) return false;
  const on = (id) => { const el = document.getElementById(id); return !!(el && el.classList.contains('nf-on') && !el.classList.contains('hidden')); };
  if (on('oniRushStage') || on('brainRushStage')) return true;
  const n = document.getElementById('nfNorm');
  if (!n || !n.classList.contains('nf-show')) { stageHidden.since = 0; return false; }
  const t = performance.now(); if (!stageHidden.since) stageHidden.since = t;
  return t - stageHidden.since > 1100;                        // 0.9秒かけて現れるので、出きってから止める
}
function lcdCovered() {
  if (fxCovered()) return true;
  if (!FxLite.on) return false;
  const lf = document.getElementById('lcdFrame'); return !!(lf && lf.querySelector(':scope > [data-cover="1"]'));
}
// 光の粒・羽根の「にじみ」は、最初に1回だけ作った画像を貼る（毎回のにじみ計算をしない）
const GlowSprite = (() => {
  const dot = {}, fea = {};
  function mk(w, h, draw) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d')); return c; }
  return {
    dot(color) { return dot[color] || (dot[color] = mk(64, 64, g => { g.shadowColor = color; g.shadowBlur = 20; g.fillStyle = color; g.beginPath(); g.arc(32, 32, 5, 0, Math.PI * 2); g.fill(); g.fill(); })); },
    feather(color) { return fea[color] || (fea[color] = mk(64, 40, g => { g.shadowColor = '#fef08a'; g.shadowBlur = 10; g.fillStyle = color; g.beginPath(); g.ellipse(32, 20, 14, 14 * 0.32, 0, 0, Math.PI * 2); g.fill(); })); }
  };
})();
const FxCanvas = (() => {
  const canvas = document.getElementById('fxCanvas');
  const ctx = canvas.getContext('2d');
  let w = 360, h = 360, ambientMode = 'none', rafId = null;
  const particles = [], rings = [], bolts = [], cracks = [];
  let glassBreakState = null;
  // ★v18.11 お試し中の軽い描き方：粒は約1/3（上限60）、輪は1本、稲妻は2本まで。絵より前に出しゃばらせない
  const lite = () => !!(window.Fx2 && Fx2.lite());

  function resize() {
    const rect = canvas.parentElement.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);   // ★v17.08 軽量化（2→1.5。粒はぼかした光なので見た目は同じ）
    w = Math.max(100, rect.width); h = Math.max(100, rect.height);
    canvas.width = w * dpr; canvas.height = h * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  function clearAll() { particles.length = 0; rings.length = 0; bolts.length = 0; cracks.length = 0; glassBreakState = null; ctx.clearRect(0, 0, w, h); }
  // ★v19 お試し中は、粒・輪・稲妻・漂う火の粉を描かない（ガラス割れと、ウェディングの羽根だけ残す）
  function pushParticle(p) { if (lite() && p.type !== 'feather') return; if (particles.length < (lite() && !p.amb ? 60 : 180)) particles.push(p); wakeNow(); }
  function spawnRing(color = '#ef4444', maxR = 280, lw = 8) { if (lite()) return; rings.push({ x: w / 2, y: h / 2, r: 12, maxR, color, lw, alpha: 1 }); }
  function spawnLightning(color = '#fde047', count = 5) {
    if (lite()) return;
    for (let n = 0; n < count; n++) {
      const pts = []; let x = Math.random() * w, y = 0; pts.push({ x, y });
      for (let i = 1; i <= 7; i++) { x += (Math.random() - 0.5) * 86; y = (h / 7) * i; pts.push({ x, y }); }
      bolts.push({ pts, color, alpha: 1 });
    }
  }
  function spawnPurpleHands(count = 32) {
    if (lite()) count = Math.ceil(count * .36);
    for (let i = 0; i < count; i++) {
      const side = i % 2 === 0 ? 0 : w;
      pushParticle({ type: 'spark', x: side + (side === 0 ? -5 : 5), y: Math.random() * h, vx: (side === 0 ? 1 : -1) * (2.4 + Math.random() * 4.0), vy: (Math.random() - 0.5) * 1.4, size: 3.2 + Math.random() * 4.5, color: i % 3 === 0 ? '#e879f9' : '#7e22ce', alpha: 0.94, decay: 0.018 });
    }
  }
  function spawnRedCracks() {
    cracks.length = 0; const cx = w * 0.5, cy = h * 0.5;
    for (let b = 0; b < 7; b++) {
      const baseA = (Math.PI * 2 * b) / 7 + (Math.random() - 0.5) * 0.4;
      const pts = [{ x: cx, y: cy }]; let px = cx, py = cy;
      for (let s = 1; s <= 6; s++) { const len = 24 + Math.random() * 28, a = baseA + (Math.random() - 0.5) * 0.7; px += Math.cos(a) * len; py += Math.sin(a) * len; pts.push({ x: px, y: py }); }
      cracks.push({ pts, progress: 0 });
    }
  }
  function clearCracks() { cracks.length = 0; }

  function triggerGlassShatter() {
    const cx = w * 0.5, cy = h * 0.5, maxR = Math.hypot(w, h) * 0.75;
    const raysList = [], numRays = 20;
    for (let i = 0; i < numRays; i++) {
      const baseA = (Math.PI * 2 * i) / numRays + (Math.random() - 0.5) * 0.16;
      const pts = [{ x: cx, y: cy }]; let r = 0, a = baseA;
      while (r < maxR) { r += 24 + Math.random() * 38; a += (Math.random() - 0.5) * 0.14; pts.push({ x: cx + Math.cos(a) * r, y: cy + Math.sin(a) * r }); }
      raysList.push({ pts, width: 2.2 + Math.random() * 4.0 });
    }
    const ringsList = [0.20, 0.42, 0.68].map(scale => {
      const pts = [];
      for (let i = 0; i <= numRays; i++) { const a = (Math.PI * 2 * i) / numRays; const rr = maxR * scale * (0.85 + Math.random() * 0.30); pts.push({ x: cx + Math.cos(a) * rr, y: cy + Math.sin(a) * rr }); }
      return pts;
    });
    glassBreakState = { rays: raysList, rings: ringsList, alpha: 1.0, flash: 0.92, age: 0 };
    if (lite()) glassBreakState.img = bakeGlass(glassBreakState);
  }

  const poly = (c, pts) => { c.beginPath(); pts.forEach((pt, i) => i === 0 ? c.moveTo(pt.x, pt.y) : c.lineTo(pt.x, pt.y)); c.stroke(); };
  // ひび割れは最初に1回だけ絵にして、あとは貼るだけ（毎コマ線を引き直さない）
  function bakeGlass(g) {
    const c = document.createElement('canvas'); c.width = canvas.width; c.height = canvas.height;
    const x = c.getContext('2d'); x.scale(c.width / w, c.height / h); x.lineCap = x.lineJoin = 'round';
    x.fillStyle = 'rgba(0,0,0,0.48)'; x.fillRect(0, 0, w, h);
    [['#020205', 2.1, 3.5, 1], ['#ffffff', 1.6, 3.4, .22], ['#f8fafc', .72, 1.4, 1]].forEach(([col, kr, lr, a]) => {
      x.strokeStyle = col; x.globalAlpha = a;
      g.rays.forEach(r => { x.lineWidth = r.width * kr; poly(x, r.pts); }); x.lineWidth = lr; g.rings.forEach(r => poly(x, r));
    });
    return c;
  }

  function burstGold(count = 54) {
    if (lite()) count = Math.ceil(count * .36);
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2, sp = 2.4 + Math.random() * 6.8;
      pushParticle({ type: 'confetti', x: w * 0.5, y: h * 0.48, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 2.0, size: 4 + Math.random() * 5.2, rot: Math.random() * Math.PI, vrot: (Math.random() - 0.5) * 0.25, color: ['#fffbeb', '#fef08a', '#facc15', '#f59e0b', '#fb7185'][i % 5], alpha: 1, decay: 0.012 + Math.random() * 0.008 });
    }
  }
  function burstRainbow(count = 72) {
    if (lite()) count = Math.ceil(count * .36);
    const colors = ['#fffbeb', '#fef08a', '#f472b6', '#c084fc', '#7dd3fc', '#6ee7b7', '#facc15'];
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2, sp = 2.6 + Math.random() * 7.6;
      pushParticle({ type: i % 3 === 0 ? 'spark' : 'confetti', x: w * 0.5, y: h * 0.48, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 2.2, size: 3.8 + Math.random() * 5.2, rot: Math.random() * Math.PI, vrot: (Math.random() - 0.5) * 0.28, color: colors[i % colors.length], alpha: 1, decay: 0.011 + Math.random() * 0.008 });
    }
  }
  function burstFlames(count = 44) {
    if (lite()) count = Math.ceil(count * .36);
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2, sp = 1.8 + Math.random() * 5.6;
      pushParticle({ type: 'spark', x: w * 0.5, y: h * 0.5, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, size: 2.5 + Math.random() * 4.5, color: ['#ef4444', '#f97316', '#fde047'][i % 3], alpha: 1, decay: 0.020 + Math.random() * 0.014 });
    }
  }
  function spawnFeathers(count = 28) {
    for (let i = 0; i < count; i++) {
      pushParticle({ type: 'feather', x: Math.random() * w, y: -15 - Math.random() * h * 0.45, vx: (Math.random() - 0.5) * 1.1, vy: 0.9 + Math.random() * 1.5, size: 7 + Math.random() * 6, rot: Math.random() * Math.PI, vrot: (Math.random() - 0.5) * 0.04, sway: Math.random() * Math.PI * 2, color: i % 3 === 0 ? '#fef08a' : '#ffffff', alpha: 0.95, decay: 0.005 });
    }
  }

  let lastT = 0, sleeping = false, empty = false;
  // ★v18.00 光る線：毎コマのにじみ計算の代わりに、太くて薄い線を重ねる
  function glowStroke(alpha, lw) {
    (lite() ? [[7, 0.22], [0, 1]] : [[16, 0.10], [9, 0.18], [4, 0.30], [0, 1]]).forEach(([add, k]) => { ctx.globalAlpha = alpha * k; ctx.lineWidth = lw + add; ctx.stroke(); });
  }
  const wake = () => { if (sleeping) { sleeping = false; if (!rafId && !document.hidden) rafId = requestAnimationFrame(tick); } };
  // ★v17.08 軽量化：描くものが何もない時（漂う粒もなし）は止めて、何か出た時に起こす
  function wakeNow() { if (empty) { empty = false; if (!rafId && !document.hidden) rafId = requestAnimationFrame(tick); } }
  function tick(ts) {
    if (document.hidden) { rafId = null; return; }
    if (fxCovered()) { rafId = null; sleeping = true; setTimeout(wake, 300); return; }          // 隠れている間は描かない
    if ((window.__timeStopUntil || 0) > performance.now()) { rafId = requestAnimationFrame(tick); return; }
    // 待機中（漂う火の粉・羽根だけ）は30コマ／秒で描いて、動きは2倍で補う（見た目は同じ）
    const idle = FxLite.on && !rings.length && !bolts.length && !cracks.length && !glassBreakState && !particles.some(p => !p.amb);
    if (idle && ts && ts - lastT < 45) { rafId = requestAnimationFrame(tick); return; }   // ★v17.08 待機中は約22コマ／秒（動きは時間で補正）
    const K = idle ? (lastT && ts ? Math.min(4, (ts - lastT) / 16.7) : 2) : 1; lastT = ts || 0;
    const amb = ambientMode === 'ember' && lite() ? 'none' : ambientMode;
    if (amb === 'none' && !particles.length && !rings.length && !bolts.length && !cracks.length && !glassBreakState) { ctx.clearRect(0, 0, w, h); rafId = null; empty = true; return; }
    ctx.clearRect(0, 0, w, h);

    if (amb === 'ember' && particles.length < 22 && Math.random() < 0.34 * K) {
      pushParticle({ amb: 1, type: 'spark', x: Math.random() * w, y: h + 8, vx: (Math.random() - 0.5) * 0.5, vy: -(0.7 + Math.random() * 1.3), size: 1.6 + Math.random() * 2.2, color: Math.random() < 0.55 ? '#facc15' : '#fb923c', alpha: 0.65, decay: 0.008 });
    } else if (ambientMode === 'wedding' && particles.length < 44 && Math.random() < 0.36 * K) {
      spawnFeathers(1); if (particles.length) particles[particles.length - 1].amb = 1;
    }

    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i]; p.x += p.vx * K; p.y += p.vy * K; p.alpha -= p.decay * K;
      if (p.alpha <= 0 || p.y < -60 || p.y > h + 60) { particles.splice(i, 1); continue; }
      ctx.save(); ctx.globalAlpha = Math.max(0, p.alpha); ctx.fillStyle = p.color;
      if (p.type === 'spark') {
        if (FxLite.on) { const d = 64 * p.size / 5; ctx.drawImage(GlowSprite.dot(p.color || '#fde68a'), p.x - d / 2, p.y - d / 2, d, d); }
        else { ctx.shadowColor = p.color; ctx.shadowBlur = 8; ctx.beginPath(); ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2); ctx.fill(); }
      } else if (p.type === 'confetti') {
        p.vy += 0.12 * K; p.rot += p.vrot * K;
        ctx.translate(p.x, p.y); ctx.rotate(p.rot);
        ctx.fillRect(-p.size, -p.size * 0.5, p.size * 2, p.size);
      } else if (p.type === 'feather') {
        p.sway += 0.05 * K; p.x += Math.sin(p.sway) * 0.85 * K; p.rot += p.vrot * K;
        ctx.translate(p.x, p.y); ctx.rotate(p.rot);
        if (FxLite.on) { const s = p.size / 14; ctx.drawImage(GlowSprite.feather(p.color || '#fffbeb'), -32 * s, -20 * s, 64 * s, 40 * s); }
        else { ctx.shadowColor = '#fef08a'; ctx.shadowBlur = 8; ctx.beginPath(); ctx.ellipse(0, 0, p.size, p.size * 0.32, 0, 0, Math.PI * 2); ctx.fill(); }
      }
      ctx.restore();
    }

    for (let i = rings.length - 1; i >= 0; i--) {
      const r = rings[i]; r.r += (r.maxR - r.r) * 0.16 + 4; r.alpha -= 0.036;
      if (r.alpha <= 0 || r.r >= r.maxR) { rings.splice(i, 1); continue; }
      ctx.save(); ctx.globalAlpha = Math.max(0, r.alpha); ctx.strokeStyle = r.color;
      ctx.beginPath(); ctx.arc(r.x, r.y, r.r, 0, Math.PI * 2); glowStroke(Math.max(0, r.alpha), r.lw * r.alpha); ctx.restore();
    }
    for (let i = bolts.length - 1; i >= 0; i--) {
      const b = bolts[i]; b.alpha -= 0.08;
      if (b.alpha <= 0) { bolts.splice(i, 1); continue; }
      ctx.save(); ctx.globalAlpha = b.alpha; ctx.strokeStyle = b.color;
      ctx.beginPath(); b.pts.forEach((pt, idx) => idx === 0 ? ctx.moveTo(pt.x, pt.y) : ctx.lineTo(pt.x, pt.y)); glowStroke(b.alpha, 3.2); ctx.restore();
    }
    if (cracks.length > 0) {
      cracks.forEach(cr => {
        cr.progress = Math.min(cr.pts.length - 1, cr.progress + 0.34);
        const maxIdx = Math.floor(cr.progress);
        ctx.save(); ctx.strokeStyle = '#ef4444'; if (!lite()) { ctx.shadowColor = '#ef4444'; ctx.shadowBlur = 10; } ctx.lineWidth = 2.8;
        ctx.beginPath(); ctx.moveTo(cr.pts[0].x, cr.pts[0].y); for (let i = 1; i <= maxIdx; i++) ctx.lineTo(cr.pts[i].x, cr.pts[i].y); ctx.stroke(); ctx.restore();
      });
    }

    if (glassBreakState) {
      const g = glassBreakState; g.age++;
      if (g.flash > 0) { ctx.save(); ctx.fillStyle = `rgba(255,255,255,${g.flash})`; ctx.fillRect(0, 0, w, h); ctx.restore(); g.flash = Math.max(0, g.flash - 0.14); }
      if (g.img) { ctx.save(); ctx.globalAlpha = Math.max(0, g.alpha); ctx.drawImage(g.img, 0, 0, w, h); ctx.restore(); }
      else {
      ctx.save(); ctx.globalAlpha = g.alpha; ctx.fillStyle = 'rgba(0,0,0,0.48)'; ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = '#020205'; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      g.rays.forEach(r => { ctx.lineWidth = r.width * 2.1; ctx.beginPath(); r.pts.forEach((pt, idx) => idx === 0 ? ctx.moveTo(pt.x, pt.y) : ctx.lineTo(pt.x, pt.y)); ctx.stroke(); });
      g.rings.forEach(ring => { ctx.lineWidth = 3.5; ctx.beginPath(); ring.forEach((pt, idx) => idx === 0 ? ctx.moveTo(pt.x, pt.y) : ctx.lineTo(pt.x, pt.y)); ctx.stroke(); });
      ctx.strokeStyle = '#f8fafc'; ctx.shadowColor = '#ffffff'; ctx.shadowBlur = 6;
      g.rays.forEach(r => { ctx.lineWidth = r.width * 0.72; ctx.beginPath(); r.pts.forEach((pt, idx) => idx === 0 ? ctx.moveTo(pt.x, pt.y) : ctx.lineTo(pt.x, pt.y)); ctx.stroke(); });
      g.rings.forEach(ring => { ctx.lineWidth = 1.4; ctx.beginPath(); ring.forEach((pt, idx) => idx === 0 ? ctx.moveTo(pt.x, pt.y) : ctx.lineTo(pt.x, pt.y)); ctx.stroke(); });
      ctx.restore();
      }
      if (g.age > 26) { g.alpha -= 0.06; if (g.alpha <= 0) glassBreakState = null; }
    }

    rafId = requestAnimationFrame(tick);
  }
  document.addEventListener('visibilitychange', () => { if (!document.hidden && !rafId) rafId = requestAnimationFrame(tick); });
  window.addEventListener('resize', resize); setTimeout(resize, 40); rafId = requestAnimationFrame(tick);
  const W = (f) => (...a) => { const r = f(...a); wakeNow(); return r; };   // ★v17.08 何か出したら描画を起こす
  return { resize, clearAll, setAmbient: m => { ambientMode = (m === 'ember' && FxLite.on) ? 'none' : m; wakeNow(); }     /* ★v18.01 通常時にただよう火の粉はなくした */, spawnRing: W(spawnRing), spawnLightning: W(spawnLightning), spawnPurpleHands: W(spawnPurpleHands), spawnRedCracks: W(spawnRedCracks), clearCracks, triggerGlassShatter: W(triggerGlassShatter), burstGold, burstRainbow, burstFlames, spawnFeathers };
})();

// -------------------------------------------------------------------------
// 7. タイミング制御＆v7.0 筐体DOM参照
// -------------------------------------------------------------------------
let seqToken = 0;

function wait(ms, token = seqToken) {
  return new Promise((resolve, reject) => { setTimeout(() => { token !== seqToken ? reject('CANCELLED') : resolve(); }, Math.max(55, ms)); });
}
function waitFreeze(ms, token = seqToken) {
  return new Promise((resolve, reject) => { setTimeout(() => { token !== seqToken ? reject('CANCELLED') : resolve(); }, ms); });
}

let promoInterruptResolver = null;
function canInterruptPromotion() { return typeof promoInterruptResolver === 'function'; }
function interruptPromotionByOk() {
  if (typeof promoInterruptResolver === 'function') { const fn = promoInterruptResolver; promoInterruptResolver = null; fn('OK_INTERRUPT'); return true; }
  return false;
}
function waitInterruptible(ms, token = seqToken) {
  return new Promise((resolve, reject) => {
    let done = false;
    const timer = setTimeout(() => { if (done) return; done = true; promoInterruptResolver = null; token !== seqToken ? reject('CANCELLED') : resolve('TIMEOUT'); }, Math.max(80, ms));
    promoInterruptResolver = (reason) => { if (done) return; done = true; clearTimeout(timer); promoInterruptResolver = null; token !== seqToken ? reject('CANCELLED') : resolve(reason); };
  });
}

let uniBotanTapResolver = null;
function canTapUniBotan() { return typeof uniBotanTapResolver === 'function'; }
function triggerUniBotanTap() {
  if (typeof uniBotanTapResolver === 'function') { const fn = uniBotanTapResolver; uniBotanTapResolver = null; fn('TAPPED'); return true; }
  return false;
}

const ambientBgLayer = document.getElementById('ambientBgLayer');
const sunburstLayer = document.getElementById('sunburstLayer');
const globalBlackoutCurtain = document.getElementById('globalBlackoutCurtain');
const globalRainbowFlash = document.getElementById('globalRainbowFlash');
const globalCutinOverlay = document.getElementById('globalCutinOverlay');
const weddingCinemaOverlay = document.getElementById('weddingCinemaOverlay');
const pageShakeTargets = [document.querySelector('header'), document.querySelector('main')].filter(Boolean);

const cabinetShell = document.getElementById('cabinetShell');
const cabinetRemGlow = document.getElementById('cabinetRemGlow');
const logoPocketShadow = document.getElementById('logoPocketShadow');
const yakumonoLogoWrap = document.getElementById('yakumonoLogoWrap');
const yakumonoLogoImg = document.getElementById('yakumonoLogoImg');
const yakumonoRail = document.getElementById('yakumonoRail');
const lcdBox = document.getElementById('lcdBox');
const railRemEl = document.getElementById('railRem');
const lcdNiziiroBackLayer = document.getElementById('lcdNiziiroBackLayer');
const lcdOnigakariOverlay = document.getElementById('lcdOnigakariOverlay');

const lcdFrame = document.getElementById('lcdFrame');
const slashHost = document.getElementById('slashHost');
const premiaFrameOverlay = document.getElementById('premiaFrameOverlay');
const fullscreenOverlay = document.getElementById('fullscreenOverlay');
const crtScanLayer = document.getElementById('crtScanLayer');
const fsLogoWrap = document.getElementById('fsLogoWrap');
const fsLogoImg = document.getElementById('fsLogoImg');
const fsSub = document.getElementById('fsSub');
const fsMain = document.getElementById('fsMain');
const fsExtra = document.getElementById('fsExtra');

const rushMetaHud = document.getElementById('rushMetaHud');
const hudRushRemain = document.getElementById('hudRushRemain');
const hudVStockBadge = document.getElementById('hudVStockBadge');
const res4Dots = document.querySelectorAll('.res4-dot');

const oniRushStage = document.getElementById('oniRushStage');
const oniRemApproachWrap = document.getElementById('oniRemApproachWrap');
const oniRemApproachImg = document.getElementById('oniRemApproachImg');
const oniReels = [0,1,2].map(i => document.getElementById(`oniReel${i}`));

const brainRushStage = document.getElementById('brainRushStage');
const brainPetePositions = [document.getElementById('brainPetePos0'), document.getElementById('brainPetePos1')];
const brainPeteImgs = [document.getElementById('brainPeteImg0'), document.getElementById('brainPeteImg1')];
const brainBotanImg = document.getElementById('brainBotanImg');
const brainBotanRing = document.getElementById('brainBotanRing');
const brainBotanGlow = document.getElementById('brainBotanGlow');
const brainTextSwarm = document.getElementById('brainTextSwarm');
const brainEvoFlash = document.getElementById('brainEvoFlash');
const brainFurueruOverlay = document.getElementById('brainFurueruOverlay');
const brainFurueruImg = document.getElementById('brainFurueruImg');
let brainPeteSlot = 0;

const remRushStage = document.getElementById('remRushStage');
const remLampOuter = document.getElementById('remLampOuter');
const remLampImg = document.getElementById('remLampImg');
const remHornGlow = document.getElementById('remHornGlow');
const remDigitsLayer = document.getElementById('remDigitsLayer');
const remReels = [0,1,2].map(i => document.getElementById(`remReel${i}`));

const rushTopBadge = document.getElementById('rushTopBadge');
const hiddenRemBadge = document.getElementById('hiddenRemBadge');
const rushNoiseVeil = document.getElementById('rushNoiseVeil');

const scenePanes = { normal: document.getElementById('scene-normal'), reach: document.getElementById('scene-reach'), 'rush-idle': document.getElementById('scene-rush-idle'), bonus: document.getElementById('scene-bonus') };

const reachActorBg = document.getElementById('reachActorBg');
const reachActorImg = document.getElementById('reachActorImg');
const reelBoxes = [0,1,2].map(i => document.getElementById(`reelBox${i}`));
const reelNums = [0,1,2].map(i => document.getElementById(`reelNum${i}`));
const pushButtonArea = document.getElementById('pushButtonArea');
const btnOniPush = document.getElementById('btnOniPush');
const reachBotanImg = document.getElementById('reachBotanImg');
const reachBotanRing = document.getElementById('reachBotanRing');
const reachBotanGlow = document.getElementById('reachBotanGlow');
const reachBotanText = document.getElementById('reachBotanText');

const universalBotanOverlay = document.getElementById('universalBotanOverlay');
const uniBotanLabel = document.getElementById('uniBotanLabel');
const btnUniBotanTap = document.getElementById('btnUniBotanTap');
const uniBotanImg = document.getElementById('uniBotanImg');
const uniBotanRing = document.getElementById('uniBotanRing');
const uniBotanGlow = document.getElementById('uniBotanGlow');
const uniBotanHint = document.getElementById('uniBotanHint');
if (btnUniBotanTap) btnUniBotanTap.addEventListener('click', () => triggerUniBotanTap());

const bonusLogoWrap = document.getElementById('bonusLogoWrap');
const bonusLogoImg = document.getElementById('bonusLogoImg');
const bonusSubLabel = document.getElementById('bonusSubLabel');
const bonusMainTitle = document.getElementById('bonusMainTitle');
const bonusCountNum = document.getElementById('bonusCountNum');
const bonusDesc = document.getElementById('bonusDesc');
const subtleWhisperSlot = document.getElementById('subtleWhisperSlot');
const subtleWhisperText = document.getElementById('subtleWhisperText');

const lampRippleHost = document.getElementById('lampRippleHost');
const lampStatusText = document.getElementById('lampStatusText');
const reserveLabel = document.getElementById('reserveLabel');
const resSlots = [0,1,2,3,4].map(i => document.getElementById(`resSlot${i}`));

let remTestOverride = false, brainTestOverride = false, oniTestOverride = false;

// -------------------------------------------------------------------------
// 8. ★v7.0 役物落下・色変化・背面niziiro・筐体イルミネーション制御★
// -------------------------------------------------------------------------
// =========================================================================
// 8. 役物モジュール（ロゴ＝レール常時表示→液晶中央へ落下／レム＝レール内発光）
//    発光の強さ上限は index.html の CSS で制御（chance .25 / hit .40 / premium .50）
// =========================================================================
const Yakumono = (() => {
  const REST = 'translateX(-50%) translateY(0px) scale(1)';
  const DUR = 760, IMPACT_MS = 290;      // 落下全体 / 着地までの時間（落下SEと同期）
  const geo = { dy: 200, scale: 2.2 };
  let dropAnim = null, backAnim = null, dropped = false;

  const pose = (y, s) => `translateX(-50%) translateY(${y}px) scale(${s})`;

  // レール上のロゴ中心 → 液晶中心 までの距離と、液晶幅の約55%になる拡大率を実測
  function measure() {
    if (!yakumonoLogoWrap || !lcdBox || !yakumonoRail) return;
    const logoCy = yakumonoRail.offsetTop + yakumonoLogoWrap.offsetTop + yakumonoLogoWrap.offsetHeight / 2;
    const lcdCy = lcdBox.offsetTop + lcdBox.offsetHeight / 2;
    const imgW = (yakumonoLogoImg && yakumonoLogoImg.offsetWidth) || 108;
    geo.dy = Math.max(60, lcdCy - logoCy);
    geo.scale = Math.max(1.0, Math.min(3.2, (lcdBox.offsetWidth * (window.Fx2 && Fx2.on() ? 1.0 : 0.68)) / imgW));
  }
  function dropFrames(g = geo) {
    const { dy, scale } = g;
    return [
      { transform: pose(0, 1), offset: 0, easing: 'cubic-bezier(.5,0,.95,.6)' },
      { transform: pose(dy, scale * 1.22), offset: 0.38, easing: 'cubic-bezier(.2,.6,.4,1)' },   // 着地：一瞬つぶれて大きく
      { transform: pose(dy - 34, scale * 1.04), offset: 0.52, easing: 'cubic-bezier(.5,0,.9,.6)' },
      { transform: pose(dy, scale * 1.10), offset: 0.66, easing: 'ease-out' },
      { transform: pose(dy - 11, scale), offset: 0.80, easing: 'ease-in' },
      { transform: pose(dy, scale), offset: 1 }
    ];
  }
  // 着地の衝撃：フラッシュ(不透明度上限.34)＋衝撃波リング＋筐体シェイク（transform/opacityのみ）
  function impactFx(color) {
    if (!lcdBox) return;
    const col = color === 'rainbow' ? '254,240,138' : color === 'gold' ? '250,204,21' : '239,68,68';
    const flash = document.createElement('div');
    flash.style.cssText = `position:absolute;inset:0;z-index:33;pointer-events:none;background:rgb(${col});opacity:0`;
    const ring = document.createElement('div');
    ring.style.cssText = `position:absolute;left:50%;top:50%;width:120px;height:120px;margin:-60px 0 0 -60px;z-index:33;pointer-events:none;border-radius:50%;border:5px solid rgba(${col},.95);opacity:0`;
    lcdBox.appendChild(flash); if (!(window.Fx2 && Fx2.lite())) lcdBox.appendChild(ring);
    flash.animate([{ opacity: 0.34 }, { opacity: 0 }], { duration: 240, easing: 'ease-out' }).onfinish = () => flash.remove();
    ring.animate([{ transform: 'scale(.3)', opacity: 0.95 }, { transform: 'scale(3.4)', opacity: 0 }], { duration: 580, easing: 'cubic-bezier(.1,.7,.3,1)' }).onfinish = () => ring.remove();
    if (cabinetShell) cabinetShell.animate([
      { transform: 'translate(0,0)' }, { transform: 'translate(-7px,4px)' }, { transform: 'translate(6px,-4px)' },
      { transform: 'translate(-4px,3px)' }, { transform: 'translate(2px,-1px)' }, { transform: 'translate(0,0)' }
    ], { duration: 440 });
  }
  // 時間停止：ロゴ・CSSアニメ・背景/パーティクルのCanvasを一瞬止める（着地の余韻）
  // ※ 全要素に効く `html.time-stop *` のクラス切替は、ページ全体のスタイル再計算を2回起こして着地で引っかかるため、
  //   動いているCSSアニメだけを Web Animations API で一時停止／再開する（対応していない環境のみ従来のクラス方式）
  function holdTime(ms) {
    window.__timeStopUntil = performance.now() + ms;
    const a = dropAnim; if (a) { try { a.pause(); } catch (e) {} }
    let paused = null;
    try {
      if (typeof CSSAnimation !== 'undefined' && document.getAnimations) {
        paused = document.getAnimations().filter(x => x instanceof CSSAnimation && x.playState === 'running');
        paused.forEach(x => { try { x.pause(); } catch (e) {} });
      }
    } catch (e) { paused = null; }
    if (!paused) document.documentElement.classList.add('time-stop');
    setTimeout(() => {
      if (paused) paused.forEach(x => { try { if (x.playState === 'paused') x.play(); } catch (e) {} });
      else document.documentElement.classList.remove('time-stop');
      if (a && dropAnim === a) { try { a.play(); } catch (e) {} }
    }, ms);
  }
  function stopAnims() {
    [dropAnim, backAnim].forEach(a => { if (a) { try { a.cancel(); } catch (e) {} } });
    dropAnim = backAnim = null;
  }
  function setRemGlow(cls = '') { if (cabinetRemGlow) cabinetRemGlow.className = cls; if (cabinetShell) cabinetShell.classList.toggle('rail-rem-show', !!cls); }     // ★v17 ミニレムは光る演出の時だけ出す

  function setColor(color = 'white') {
    if (!yakumonoLogoWrap || !yakumonoLogoImg) return;
    const src = Assets.getYakumono(color === 'chance' ? 'white' : color);
    if (src && yakumonoLogoImg.src !== src) yakumonoLogoImg.src = src;
    yakumonoLogoWrap.classList.remove('yakumono-red', 'yakumono-gold', 'yakumono-rainbow', 'yakumono-off', 'yakumono-chance');
    if (color === 'red') yakumonoLogoWrap.classList.add('yakumono-red');
    else if (color === 'gold') yakumonoLogoWrap.classList.add('yakumono-gold');
    else if (color === 'rainbow') yakumonoLogoWrap.classList.add('yakumono-rainbow');
    else if (color === 'off') yakumonoLogoWrap.classList.add('yakumono-off');
    else if (color === 'chance') yakumonoLogoWrap.classList.add('yakumono-chance');
  }

  // 落下→着地(バウンド)→保持→レールへ滑らかに戻る
  function release() {
    if (lcdNiziiroBackLayer && lcdNiziiroBackLayer.classList.contains('niziiro-armed')) { try { setLcdNiziiroBack(false); } catch (e) {} }
    if (!yakumonoLogoWrap) return;
    if (!dropped) { if (logoPocketShadow) logoPocketShadow.classList.remove('pocket-open'); return; }
    dropped = false;
    const from = getComputedStyle(yakumonoLogoWrap).transform;       // 現在位置から戻す
    stopAnims();
    backAnim = yakumonoLogoWrap.animate(
      [{ transform: (from && from !== 'none') ? from : pose(geo.dy, geo.scale) }, { transform: REST }],
      { duration: 480, easing: 'cubic-bezier(.4,0,.2,1)', fill: 'forwards' });
    const me = backAnim;
    me.onfinish = () => {
      if (backAnim !== me) return;
      try { me.cancel(); } catch (e) {}
      backAnim = null;
      yakumonoLogoWrap.classList.remove('yakumono-dropped');
      if (logoPocketShadow) logoPocketShadow.classList.remove('pocket-open');
    };
  }

  async function drop({ color = 'rainbow', holdMs = 1150, withNiziiroBack = false, withSound = true, landOffset = 0, scaleMul = 1, onImpact = null, timeStop = 0, skipBurst = false, token = seqToken } = {}) {
    if (!yakumonoLogoWrap) return;
    stopAnims();
    if (withNiziiroBack) armNiziiroBack();
    setColor(color);
    measure();
    if (logoPocketShadow) logoPocketShadow.classList.add('pocket-open');
    yakumonoLogoWrap.classList.add('yakumono-dropped');
    dropped = true;
    dropAnim = yakumonoLogoWrap.animate(dropFrames({ dy: geo.dy + landOffset, scale: Math.max(1, geo.scale * scaleMul) }), { duration: DUR, fill: 'forwards' });

    if (withSound) StudioAudio.playYakumonoDrop(color);

    // 着地の瞬間に 発光・パーティクル・筐体の揺れ・虹背景(同時)・時間停止
    setTimeout(() => {
      if (!dropped) return;
      if (withNiziiroBack) setLcdNiziiroBack(true, { instant: true });
      if (onImpact) { try { onImpact(); } catch (e) { console.error('onImpact', e); } }
      // ★v12 タメは落ちきってから（落下とバウンドが終わったあと）。画面全体は止めず、図柄と粒だけ一瞬止める
      if (timeStop > 0) setTimeout(() => { window.__timeStopUntil = performance.now() + timeStop; }, Math.max(0, DUR - IMPACT_MS) + 20);
      impactFx(color);
      // ★v10.01：筐体の揺れは impactFx の1つだけ（クラスでの揺れを重ねない）
      if (color === 'rainbow') vibe([65, 30, 95]);     // 虹（確定）のときだけ
      if (color === 'rainbow') { setTimeout(() => setCabinetGlow('rainbow'), 180); if (!skipBurst) { FxCanvas.burstRainbow(68); FxCanvas.spawnRing('#fef08a', 320, 9); } }
      else if (color === 'gold') { setCabinetGlow('gold'); if (!skipBurst) { FxCanvas.burstGold(48); FxCanvas.spawnRing('#facc15', 280, 8); } }
      else if (color === 'red') { setCabinetGlow('red'); if (!skipBurst) { FxCanvas.burstFlames(40); FxCanvas.spawnRing('#ef4444', 260, 8); } }
    }, IMPACT_MS);

    if (holdMs > 0) {
      await wait(Math.max(holdMs, DUR + 80) + timeStop, token);     // 最低でもバウンド完了まで見せる
      resetYakumono(color === 'rainbow' ? 'rainbow' : 'white');
    }
  }

  // 違和感：ロゴとレムが小さく揺れる
  function shake() {
    if (!yakumonoLogoWrap || dropped) return Promise.resolve();
    const j = x => ({ transform: `translateX(calc(-50% + ${x}px)) translateY(0px) scale(1)` });
    const a = yakumonoLogoWrap.animate([j(0), j(-3), j(3), j(-2), j(2), j(0)], { duration: 380, easing: 'linear' });
    if (cabinetShell) { cabinetShell.classList.add('rail-rem-show'); clearTimeout(shake._t); shake._t = setTimeout(() => { if (!cabinetRemGlow || !cabinetRemGlow.className) cabinetShell.classList.remove('rail-rem-show'); }, 900); }
    if (railRemEl) railRemEl.animate([{ transform: 'rotate(0deg)' }, { transform: 'rotate(-6deg)' }, { transform: 'rotate(6deg)' }, { transform: 'rotate(-3deg)' }, { transform: 'rotate(0deg)' }], { duration: 380 });
    setRemGlow('rem-glow-strobe'); setTimeout(() => setRemGlow(''), 380);
    return a.finished.then(() => {}, () => {});
  }

  // 落下フェイント：全体を少しだけ下げて戻す（落ちかけて戻る。音・揺れなし）
  let lastFeintAt = 0;
  function canFeint() { return !dropped && yakumonoLogoWrap && (performance.now() - lastFeintAt) > 22000; }
  function feint() {
    if (!canFeint()) return Promise.resolve(false);
    lastFeintAt = performance.now();
    const f = (y, sc) => ({ transform: `translateX(calc(-50% + 0px)) translateY(${y}px) scale(${sc})` });
    const a = yakumonoLogoWrap.animate([f(0, 1), f(20, 1.03), f(20, 1.03), f(0, 1)],
      { duration: 900, offset: [0, .38, .55, 1], easing: 'cubic-bezier(.4,0,.3,1)' });
    return a.finished.then(() => true, () => true);
  }

  // 統一入口： 'idle' | 'chance' | 'iwakan' | 'hit' | 'premium' | 'off'
  function fire(kind, opts = {}) {
    switch (kind) {
      case 'idle':    release(); setColor('white'); setCabinetGlow('idle'); return;
      case 'chance':  setColor('chance'); setRemGlow('rem-glow-slow'); return;
      case 'iwakan':  return shake();
      case 'hit':     return drop({ color: 'gold', holdMs: 900, ...opts });
      case 'premium': return drop({ color: 'rainbow', holdMs: 1100, withNiziiroBack: true, ...opts });
      case 'off':     setCabinetGlow('off'); return;
    }
  }
  return { measure, setColor, setRemGlow, drop, release, shake, feint, canFeint, fire, isDropped: () => dropped };
})();

// 既存の呼び出し名を維持（game.js / effects.js の呼び出しは無変更）
function setYakumonoColor(color = 'white') { Yakumono.setColor(color); }
function resetYakumono(color = 'white') { Yakumono.release(); Yakumono.setColor(color); }
async function triggerYakumonoDrop(opts = {}) { return Yakumono.drop(opts); }

// 落下の前に虹背景を「見えない状態」で描画・デコードしておき、着地の瞬間は不透明度を上げるだけにする（着地フレームの重さ対策）
function armNiziiroBack() {
  if (!lcdNiziiroBackLayer) return;
  const src = Assets.getVStock('niziiroFx'); if (!src) return;
  if (!lcdNiziiroBackLayer.querySelector('img')) {
    lcdNiziiroBackLayer.innerHTML = `<img src="${src}" class="w-full h-full object-cover fx-niziiro-bg opacity-75" alt=""><div class="absolute inset-0" style="background:radial-gradient(ellipse at 50% 50%,rgba(0,0,0,.66) 0%,rgba(0,0,0,.46) 48%,rgba(0,0,0,.12) 100%)"></div>`;
  }
  lcdNiziiroBackLayer.classList.add('niziiro-armed');
  lcdNiziiroBackLayer.classList.remove('hidden');
  const im = lcdNiziiroBackLayer.querySelector('img');
  try { if (im && im.decode) im.decode().catch(() => {}); } catch (e) {}
}

function setLcdNiziiroBack(on, { instant = false } = {}) {
  if (!lcdNiziiroBackLayer) return;
  lcdNiziiroBackLayer.classList.remove('niziiro-armed');
  lcdNiziiroBackLayer.classList.toggle('niziiro-instant', !!(on && instant));
  const src = Assets.getVStock('niziiroFx');
  if (on && src) {
    if (!lcdNiziiroBackLayer.querySelector('img')) {
      lcdNiziiroBackLayer.innerHTML = `<img src="${src}" class="w-full h-full object-cover fx-niziiro-bg opacity-75" alt=""><div class="absolute inset-0" style="background:radial-gradient(ellipse at 50% 50%,rgba(0,0,0,.66) 0%,rgba(0,0,0,.46) 48%,rgba(0,0,0,.12) 100%)"></div>`;
    }
    lcdNiziiroBackLayer.classList.remove('hidden');
  } else {
    lcdNiziiroBackLayer.classList.add('hidden');
  }
}

// 発光：液晶の縁（CSS側で上限）＋レール内レムの丸い光のみ。液晶面には被せない
function setCabinetGlow(mode = 'idle') {
  if (cabinetShell) cabinetShell.classList.remove('cabinet-blackout', 'cabinet-red-glow', 'cabinet-rem-glow', 'cabinet-rainbow-glow', 'cabinet-gold-glow');
  Yakumono.setRemGlow('');
  const add = c => { if (cabinetShell) cabinetShell.classList.add(c); };
  if (mode === 'off')            { add('cabinet-blackout'); Yakumono.setColor('off'); }
  else if (mode === 'red')       { add('cabinet-red-glow'); Yakumono.setRemGlow('rem-glow-red'); }
  else if (mode === 'gold')      { add('cabinet-gold-glow'); }
  else if (mode === 'rem')       { add('cabinet-rem-glow'); Yakumono.setRemGlow('rem-glow-rem'); }
  else if (mode === 'rem-slow')  { add('cabinet-rem-glow'); Yakumono.setRemGlow('rem-glow-slow'); }
  else if (mode === 'rem-strobe'){ add('cabinet-rem-glow'); Yakumono.setRemGlow('rem-glow-strobe'); }
  else if (mode === 'rainbow')   { add('cabinet-rainbow-glow'); Yakumono.setRemGlow('rem-glow-rainbow'); }
}

// -------------------------------------------------------------------------
// 9. 3D図柄レンダラー（zugara.jpg 1〜8 + 0.jpg）
// -------------------------------------------------------------------------
let lastNormalVals = [7, 3, 7], lastOniVals = [8, 3, 4], lastRemVals = [3, 4, 7], lastBrainVals = [2, 6, 4];
const brainReels = [0, 1, 2].map(i => document.getElementById(`brainReel${i}`));

function clampDigit08(v) {
  const n = parseInt(v, 10);
  if (isNaN(n)) return 7;
  if (n === 0) return 0;
  return ((Math.abs(n) - 1) % 8) + 1;
}

function renderDigitIntoEl(containerEl, val, imgClass, fallbackCls) {
  if (!containerEl) return;
  const n = clampDigit08(val);
  const url = (imgClass === 'normal-digit-img' && window.Fx2 && Fx2.on() && Fx2.digit(n)) || Assets.getDigit(n);     // 通常時は数字だけの図柄
  if (url) {
    let img = containerEl.querySelector('img');
    if (!img) { containerEl.textContent = ''; img = document.createElement('img'); img.className = imgClass; containerEl.appendChild(img); }
    if (img.getAttribute('src') !== url) img.src = url;
    img.alt = String(n);
  } else {
    containerEl.innerHTML = `<span class="${fallbackCls}">${n}</span>`;
  }
}

function setReels(a, b, c, { spinning = [false, false, false], tenpai = false, init = false, chara = false } = {}) {
  if (window.Fx2) Fx2.face(init ? 'init' : chara ? 'seven' : '');
  lastNormalVals = [a, b, c];
  if (window.Fx2 && spinning[0] && Fx2.roll([a, b, c])) return;     // 連続回転：1つずつ、見える速さで図柄を送る
  [a, b, c].forEach((v, i) => {
    const fb = `text-4xl sm:text-5xl font-black ${v % 2 === 1 ? 'gold-grad-text' : 'crimson-grad-text'}`;
    renderDigitIntoEl(reelNums[i], v, 'normal-digit-img', fb);
    reelNums[i].className = `w-full h-full flex items-center justify-center${spinning[i] ? ' reel-spinning' : ''}`;
    reelBoxes[i].classList.toggle('reel-tenpai', tenpai && (i === 0 || i === 2));
  });
  if (window.Fx2 && !init && !chara) Fx2.slideAll();
}
function randomMissReels() {
  const a = Math.floor(Math.random() * 8) + 1, b = Math.floor(Math.random() * 8) + 1;
  let c = Math.floor(Math.random() * 8) + 1; if (a === c) c = (c % 8) + 1;
  setReels(a, b, c);
}

function setOniReels(a, b, c, { spinning = false, hitLock = false, tenpaiSide = false, midSpin = false } = {}) {
  lastOniVals = [a, b, c];
  [a, b, c].forEach((v, i) => {
    const el = oniReels[i]; if (!el) return;
    const sizeCls = i === 1 ? 'oni-digit-mid' : 'oni-digit-side';
    const fb = `text-5xl font-black ${v === 0 || v % 2 === 1 ? 'gold-grad-text' : 'cyan-grad-text'}`;
    renderDigitIntoEl(el, v, 'oni-digit-img', fb);
    const isSpin = spinning || (midSpin && i === 1);
    const isSideLock = tenpaiSide && (i === 0 || i === 2);
    el.className = `oni-digit-slot ${sizeCls}${isSpin ? ' oni-reel-spin' : ''}${hitLock ? ' oni-digit-hit-lock' : ''}${isSideLock ? ' oni-digit-tenpai-side' : ''}${v === 0 ? ' oni-digit-zero' : ''}`;
  });
}
function randomOniMissReels(spinning = false) {
  const a = Math.floor(Math.random() * 8) + 1, b = Math.floor(Math.random() * 8) + 1;
  let c = Math.floor(Math.random() * 8) + 1; if (a === c) c = (c % 8) + 1;
  setOniReels(a, b, c, { spinning });
}

function setRemReels(a, b, c, { spinning = false, hitLock = false } = {}) {
  lastRemVals = [a, b, c];
  [a, b, c].forEach((v, i) => {
    const el = remReels[i]; if (!el) return;
    const sizeCls = i === 1 ? 'rem-digit-mid' : 'rem-digit-side';
    const fb = `text-5xl font-black ${v === 0 || v % 2 === 1 ? 'gold-grad-text' : 'cyan-grad-text'}`;
    renderDigitIntoEl(el, v, 'rem-digit-img', fb);
    el.className = `oni-digit-slot ${sizeCls}${spinning ? ' oni-reel-spin' : ''}${hitLock ? ' oni-digit-hit-lock' : ''}`;
  });
}
function randomRemMissReels(spinning = false) {
  const a = Math.floor(Math.random() * 8) + 1, b = Math.floor(Math.random() * 8) + 1;
  let c = Math.floor(Math.random() * 8) + 1; if (a === c) c = (c % 8) + 1;
  setRemReels(a, b, c, { spinning });
}

// 脳が震えるRUSH用の小さな図柄（画面左下）。鬼がかり／レムと同じ数字アート・同じ確定ルール
function setBrainReels(a, b, c, { spinning = false, hitLock = false, tenpaiSide = false } = {}) {
  lastBrainVals = [a, b, c];
  [a, b, c].forEach((v, i) => {
    const el = brainReels[i]; if (!el) return;
    const fb = `text-2xl font-black ${v === 0 || v % 2 === 1 ? 'gold-grad-text' : 'cyan-grad-text'}`;
    renderDigitIntoEl(el, v, 'brain-digit-img', fb);
    el.className = `oni-digit-slot brain-digit-slot${spinning ? ' oni-reel-spin' : ''}${hitLock ? ' oni-digit-hit-lock' : ''}${tenpaiSide && i !== 1 ? ' brain-digit-tenpai' : ''}`;
  });
}
function randomBrainTriple() {
  const a = Math.floor(Math.random() * 8) + 1, b = Math.floor(Math.random() * 8) + 1;
  let c = Math.floor(Math.random() * 8) + 1; if (a === c) c = (c % 8) + 1;
  return [a, b, c];
}
function randomBrainMissReels(spinning = false) {
  const a = Math.floor(Math.random() * 8) + 1, b = Math.floor(Math.random() * 8) + 1;
  let c = Math.floor(Math.random() * 8) + 1; if (a === c) c = (c % 8) + 1;
  setBrainReels(a, b, c, { spinning });
}

// ★6000当選時の「昇格プラン」：当たった瞬間の図柄・音・光り方を、本物の300／1500と同じ見た目にそろえるために先に決める。
//   direct＝そのまま6000（7/3/0揃い・落ちブル等の6000濃厚演出）／ '300' ＝偶数揃い→300から昇格／ '1500' ＝1/5揃い→1500から昇格
function pick6000Plan({ allowDirect = true } = {}) {
  const r = Math.random();
  let kind;
  if (allowDirect) kind = r < 0.38 ? 'direct' : r < 0.68 ? '300' : '1500';
  else kind = r < 0.48 ? '300' : '1500';
  let dig;
  if (kind === 'direct') { const q = Math.random(); dig = (q < 0.13 && Assets.getDigit(0)) ? 0 : q < 0.58 ? 7 : 3; }
  else if (kind === '300') dig = [2, 4, 6, 8][Math.floor(Math.random() * 4)];
  else dig = Math.random() < 0.5 ? 1 : 5;
  return { kind, dig, after1500: Math.random() < 0.72 ? 'fake' : 'countup' };
}

function refreshAllDigitDisplays() {
  setReels(...lastNormalVals, { init: !!(window.Fx2 && Fx2.isInit()) }); setOniReels(...lastOniVals); setRemReels(...lastRemVals); setBrainReels(...lastBrainVals);
}

function pickRushRuleDigit(bonusType, hadNotice = false) {
  const evens = [2, 4, 6, 8];
  if (bonusType === 'BONUS_300') return evens[Math.floor(Math.random() * evens.length)];
  if (bonusType === 'BONUS_1500') return Math.random() < 0.5 ? 1 : 5;
  if (hadNotice && Math.random() < 0.55) return evens[Math.floor(Math.random() * evens.length)];
  if (Math.random() < 0.14 && Assets.getDigit(0)) return 0;
  if (Math.random() < 0.56) return 7;
  if (Math.random() < 0.84) return 3;
  return Math.random() < 0.5 ? 1 : 5;
}

// -------------------------------------------------------------------------
// 10. ボーナス背景一体表示＆最前面「本物の画像斜め引き裂き」
// -------------------------------------------------------------------------
function ensureBonusBgLayer() {
  const pane = scenePanes.bonus;
  if (!pane) return null;
  let layer = document.getElementById('bonusCustomBgLayer');
  if (!layer) {
    layer = document.createElement('div');
    layer.id = 'bonusCustomBgLayer';
    layer.className = 'pointer-events-none absolute inset-0 z-0 overflow-hidden hidden';
    layer.style.zIndex = '15';                               // ★v18.04 液晶いっぱいに敷く（文字の枠は z-16 でこの上）
    pane.style.position = 'relative';
    lcdFrame.appendChild(layer);
    Array.from(pane.children).forEach(ch => {
      if (ch !== layer && !ch.classList.contains('absolute')) {
        ch.style.position = 'relative';
        ch.style.zIndex = '5';
      }
    });
  }
  return layer;
}

// ★v18.04 当たり画面の共通部品：背景の絵は濃いまま、虹は画面のふちだけに光らせる（全面に重ねると絵が白っぽくなる）
function artBg(src, { rim = false } = {}) {
  return `<img src="${src}" class="art-bg" alt=""><div class="art-vig"></div>` + (rim ? '<img src="cut_rim.webp" class="art-rim" alt="">' : '');
}

// ★v18.10 虹の背景（初当たり・RUSH突入・3000）：液晶いっぱいに出し、まわりだけ少し暗くして文字を読みやすく
function rainbowBg() {
  return `<img src="${Assets.getVStock('niziiroFx')}" class="art-bg art-rb" alt=""><div class="art-vig art-vig-rb"></div>`;
}

function setBonusSceneBackdrop(kind = null) {
  const layer = ensureBonusBgLayer();
  if (!layer) return;
  if (!kind) { layer.classList.add('hidden'); layer.innerHTML = ''; return; }
  if (kind === '300' && Assets.getVStock('bg300')) {
    layer.innerHTML = artBg(Assets.getVStock('bg300'));
    layer.classList.remove('hidden');
  } else if (kind === '1500' && Assets.getVStock('bg1500')) {
    layer.innerHTML = artBg(Assets.getVStock('bg1500'));
    layer.classList.remove('hidden');
  } else if (kind === 'niziiro' && Assets.getVStock('niziiro')) {
    layer.innerHTML = rainbowBg();     // ★v18.10 初当たりは液晶いっぱいの虹
    layer.classList.remove('hidden');
  } else if (kind === 'restart' && Assets.getVStock('restart')) {
    const src = Assets.getVStock('restart');
    if (src === 'restart_tate.webp') { layer.innerHTML = `<img class="f2-rs" src="${src}" alt="" style="position:absolute;inset:0;width:100%;height:100%;object-fit:cover">`; layer.classList.remove('hidden'); return; }     // ★v19 白黒に止まった画面とロゴ
    const feather = 'style="-webkit-mask-image:radial-gradient(ellipse at 50% 50%,#000 58%,transparent 100%);mask-image:radial-gradient(ellipse at 50% 50%,#000 58%,transparent 100%)"';
    const N = 7;
    const strips = Array.from({ length: N }, (_, i) => `<img data-rs="${i}" src="${src}" ${feather} class="absolute inset-0 w-full h-full object-contain" style="clip-path:inset(${(i / N * 100).toFixed(2)}% 0 ${(100 - (i + 1) / N * 100).toFixed(2)}% 0);opacity:0" alt="">`).join('');
    layer.innerHTML = `
      <div class="absolute inset-0 bg-black"></div>
      <div id="rsZoom" class="absolute inset-0">
        <img id="rsBase" src="${src}" ${feather} class="absolute inset-0 w-full h-full object-contain" style="opacity:0" alt="Re:Start">
        ${strips}
      </div>
      <div id="rsHeart" class="absolute inset-0" style="background:radial-gradient(ellipse at 50% 50%,rgba(0,0,0,0) 38%,rgba(170,0,24,.62) 100%);opacity:0"></div>
      <div id="rsScan" class="absolute inset-0" style="background:repeating-linear-gradient(0deg,rgba(255,255,255,.07) 0 1px,rgba(0,0,0,0) 1px 3px);opacity:.9"></div>
      <div id="rsBar" class="absolute left-0 right-0" style="top:0;height:15%;background:linear-gradient(180deg,rgba(255,255,255,0),rgba(255,255,255,.42) 45%,rgba(120,200,255,.28) 55%,rgba(255,255,255,0));opacity:0"></div>`;
    layer.classList.remove('hidden');
    try {
      const q = id => layer.querySelector('#' + id);
      // 巻き戻しの横ノイズ帯が2回走る
      q('rsBar').animate([{ transform: 'translateY(-110%)', opacity: 1 }, { transform: 'translateY(700%)', opacity: 1 }], { duration: 560, iterations: 2, easing: 'linear' });
      // 画像が横ずれした帯から元の位置へ戻る（巻き戻って揃う）
      layer.querySelectorAll('img[data-rs]').forEach((el, i) => {
        const dx = (Math.random() < .5 ? -1 : 1) * (28 + Math.random() * 70);
        el.animate([{ transform: `translateX(${dx}px)`, opacity: 0 }, { transform: `translateX(${dx * .35}px)`, opacity: 1, offset: .45 }, { transform: 'translateX(0)', opacity: 1 }],
          { duration: 680, delay: 280 + i * 45, easing: 'cubic-bezier(.2,.8,.2,1)', fill: 'both' });
      });
      q('rsBase').animate([{ opacity: 0 }, { opacity: 1 }], { duration: 220, delay: 1250, fill: 'forwards' });
      q('rsZoom').animate([{ transform: 'scale(1)' }, { transform: 'scale(1.08)' }], { duration: 4200, delay: 900, easing: 'ease-out', fill: 'forwards' });
      q('rsHeart').animate([{ opacity: 0 }, { opacity: 1, offset: .15 }, { opacity: .2, offset: .35 }, { opacity: .85, offset: .55 }, { opacity: 0 }], { duration: 1150, delay: 1100, iterations: Infinity });
    } catch (e) { console.error('restart rewind', e); }
  } else {
    layer.classList.add('hidden'); layer.innerHTML = '';
  }
}

function setBonusLogo(logoKey) {
  let url = null, isV = false;
  // ★v18.04 Vの画面は、Vを大きく出して文字は1行だけ（本物の1500／300でも、6000へ昇格する前でも同じ見た目）
  const vPane = scenePanes.bonus; if (vPane) { vPane.classList.toggle('v-art', logoKey === 'v300' || logoKey === 'v1500'); vPane.dataset.pay = logoKey === 'v300' ? '300個 獲得' : '1,500個 獲得'; }
  if (logoKey === 'v300') { url = Assets.getVStock('v300'); isV = true; }
  else if (logoKey === 'v1500') { url = Assets.getVStock('v1500'); isV = true; }
  else if (logoKey) { url = Assets.getLogo(logoKey); }

  if (url && bonusLogoWrap && bonusLogoImg) {
    bonusLogoImg.src = url;
    bonusLogoImg.className = isV ? 'bonus-v-big' : 'logo-alive-img bonus-logo-img';
    void bonusLogoImg.offsetWidth;
    bonusLogoWrap.classList.remove('hidden');
    if (isV) fireVImpactShake();
    return true;
  }
  if (bonusLogoWrap) bonusLogoWrap.classList.add('hidden');
  return false;
}

// V登場時の迫力：着地で画面と本体がドンと揺れ、リングが走る（transformのみ）
function fireVImpactShake() {
  try {
    setTimeout(() => {
      if (bonusLogoWrap) bonusLogoWrap.animate([
        { transform: 'translate(0,0)' }, { transform: 'translate(-9px,5px)' }, { transform: 'translate(8px,-6px)' }, { transform: 'translate(-6px,-3px)' },
        { transform: 'translate(5px,4px)' }, { transform: 'translate(-3px,2px)' }, { transform: 'translate(0,0)' }], { duration: 520, easing: 'ease-out' });
      lcdFrame.classList.add('shake-burst'); setTimeout(() => lcdFrame.classList.remove('shake-burst'), 760);
      FxCanvas.spawnRing('#fef08a', 320, 10);
    }, 190);
  } catch (e) { console.error('fireVImpactShake', e); }
}

function fireImageRipSlash(sourceKind = 'restart') {
  let frontHtml = '';
  if (sourceKind === 'restart' && Assets.getVStock('restart')) {
    const r = Assets.getVStock('restart');
    if (r === 'restart_tate.webp') frontHtml = `<div class="w-full h-full bg-black relative"><img src="${r}" class="w-full h-full object-cover" alt=""></div>`;
    else frontHtml = `<div class="w-full h-full bg-black relative flex items-center justify-center"><img src="${r}" class="relative z-10 w-full h-full object-contain" style="-webkit-mask-image:radial-gradient(ellipse at 50% 50%,#000 58%,transparent 100%);mask-image:radial-gradient(ellipse at 50% 50%,#000 58%,transparent 100%)"><div class="absolute inset-0" style="background:radial-gradient(ellipse at 50% 50%,rgba(0,0,0,0) 40%,rgba(150,0,20,.5) 100%)"></div></div>`;
  } else if (sourceKind === '300' && Assets.getVStock('bg300')) {
    const b = Assets.getVStock('bg300'), v = Assets.getVStock('v300');
    frontHtml = `<div class="w-full h-full bg-black relative flex items-center justify-center"><img src="${b}" class="absolute inset-0 w-full h-full object-cover">${v ? `<img src="${v}" class="relative z-10 max-h-[60%] object-contain">` : ''}</div>`;
  } else if (/^(15|45)00$/.test(sourceKind) && Assets.getVStock('bg1500')) {
    const b = sourceKind === '4500' ? 'kin_hikari.webp' : Assets.getVStock('bg1500'), v = Assets.getVStock('v1500');
    frontHtml = `<div class="w-full h-full bg-black relative flex items-center justify-center"><img src="${b}" class="absolute inset-0 w-full h-full object-cover">${v ? `<img src="${v}" class="relative z-10 max-h-[60%] object-contain">` : ''}${sourceKind === '4500' ? `<div class="rip-num">${bonusMainTitle.innerHTML}</div>` : ''}</div>`;
  } else {
    firePhysicalSplitSlash();
    return;
  }

  const wrap = document.createElement('div');
  wrap.className = 'pointer-events-none absolute inset-0 z-[90] overflow-hidden';
  wrap.innerHTML = `
    <div class="rip-half-top">${frontHtml}</div>
    <div class="rip-half-bot">${frontHtml}</div>
    <div class="rip-slash-beam"></div>
  `;
  lcdFrame.appendChild(wrap);
  setPageMegaShake(true);
  fireGlobalRainbowFlash();
  FxCanvas.spawnRing('#fef08a', 360, 11);
  FxCanvas.spawnLightning('#fef08a', 6);
  FxCanvas.burstRainbow(72);
  FxCanvas.burstFlames(40);
  setTimeout(() => { wrap.remove(); setPageMegaShake(false); }, 880);
}

// -------------------------------------------------------------------------
// 11. 縁外・LED・プレミア枠・ボタン・ステージ一元制御
// -------------------------------------------------------------------------
function setPremiaFrame(on) {
  if (!premiaFrameOverlay) return;
  premiaFrameOverlay.classList.toggle('premia-on', !!on && !!Assets.getPremiaFrame());
}
function setAmbientBg(mode = '') { ambientBgLayer.className = 'fixed inset-0 pointer-events-none z-0' + (mode ? ` bg-mode-${mode}` : ''); }
function setSunburst(on) { sunburstLayer.classList.toggle('hidden', !on); }
function setGlobalBlackout(on) { globalBlackoutCurtain.classList.toggle('hidden', !on); }
function hideGlobalCutin() {
  globalCutinOverlay.classList.add('hidden'); globalCutinOverlay.innerHTML = '';
  if (lcdOnigakariOverlay) { lcdOnigakariOverlay.classList.add('hidden'); lcdOnigakariOverlay.innerHTML = ''; }
}
function setPageMegaShake(on) { if (on && window.Fx2 && Fx2.on()) return;     /* ★v19 揺らすのは液晶だけ */ pageShakeTargets.forEach(el => el.classList.toggle('page-mega-shake', on)); }

function fireGlobalRainbowFlash() {
  globalRainbowFlash.className = 'fixed inset-0 z-[998] pointer-events-none global-rainbow-burst';
  void globalRainbowFlash.offsetWidth;
  setTimeout(() => { globalRainbowFlash.className = 'hidden fixed inset-0 z-[998] pointer-events-none'; }, 750);
}

function setReachActor(type = null) {
  if (!reachActorBg || !reachActorImg) return;
  let src = null;
  if (type === 'rem') src = Assets.getRemLamp();
  else if (type === 'pete') src = Assets.getPeteFrame(1) || Assets.getPeteFrame(0);
  // ★v18.04 背景の絵を明るく出すので、キャラの絵は重ねない
  // ★v18.10 顔の違うペテルギウスの絵（nf_hold）は使わない。新しい背景の時は、通常時の背景だけにする
  if (src && !(window.NewFx && NewFx.isOn())) { reachActorImg.src = src; reachActorBg.classList.add('actor-show'); }
  else reachActorBg.classList.remove('actor-show');
}

function applyBotanStyle(imgEl, ringEl, glowEl, { vibe = 'idle', color = '', drop = false, redChassis = false } = {}) {
  if (imgEl) {
    imgEl.className = 'botan-img-base' + (redChassis ? ' botan-red-chassis' : '');
    void imgEl.offsetWidth;
    if (drop) imgEl.classList.add('btn-drop-ochi');
    else if (vibe === 'weak') imgEl.classList.add('btn-vibe-weak');
    else if (vibe === 'mid') imgEl.classList.add('btn-vibe-mid');
    else if (vibe === 'max') imgEl.classList.add('btn-vibe-max');
  }
  if (ringEl) {
    ringEl.className = 'absolute w-[118%] h-[118%] rounded-full pointer-events-none opacity-0';
    if (vibe === 'max' || drop || color === 'rainbow') ringEl.classList.add('btn-ring-rainbow');
    else if (vibe === 'weak' || vibe === 'mid' || color || redChassis) ringEl.classList.add('btn-ring-active');
  }
  if (glowEl) {
    glowEl.className = 'botan-crystal-glow';
    if (redChassis) glowEl.classList.add('botan-glow-red');
    else if (color) glowEl.classList.add(`botan-glow-${color}`);
  }
}
function setReachBotanState(opts) { window.__btnC = opts.redChassis ? 'red' : opts.color || '';     /* ★v19 下のPUSHの色 */ applyBotanStyle(reachBotanImg, reachBotanRing, reachBotanGlow, opts); }
function setBrainButtonState(vibe = 'idle', color = '') {
  const autoCol = color || (vibe === 'max' ? 'rainbow' : vibe === 'mid' ? 'red' : vibe === 'weak' ? 'purple' : '');
  applyBotanStyle(brainBotanImg, brainBotanRing, brainBotanGlow, { vibe, color: autoCol });
}

function showUniversalBotan({ label = '一撃解放!!', vibe = 'max', color = 'rainbow', drop = false, redChassis = false, interactive = false } = {}) {
  uniBotanLabel.textContent = label;
  uniBotanLabel.className = redChassis
    ? 'text-sm sm:text-base font-black crimson-grad-text tracking-wider drop-shadow pop-in text-center'
    : 'text-xs sm:text-base font-black rainbow-grad-text tracking-wider drop-shadow text-center';
  universalBotanOverlay.classList.remove('hidden'); if (interactive) window.__btnC = redChassis ? 'red' : '';
  universalBotanOverlay.style.pointerEvents = interactive ? 'auto' : 'none';
  if (uniBotanHint) uniBotanHint.classList.toggle('hidden', !interactive);
  applyBotanStyle(uniBotanImg, uniBotanRing, uniBotanGlow, { vibe, color, drop, redChassis });
}
function hideUniversalBotan() {
  uniBotanTapResolver = null;
  universalBotanOverlay.classList.add('hidden');
  universalBotanOverlay.style.pointerEvents = 'none';
  if (uniBotanHint) uniBotanHint.classList.add('hidden');
  applyBotanStyle(uniBotanImg, uniBotanRing, uniBotanGlow, { vibe: 'idle', color: '', redChassis: false });
}
function waitUniversalBotanTap({ label = '鬼がかりチャレンジ!!', vibe = 'weak', color = 'gold', drop = false, redChassis = false, token = seqToken } = {}) {
  showUniversalBotan({ label, vibe, color, drop, redChassis, interactive: true });
  return new Promise((resolve, reject) => {
    uniBotanTapResolver = () => {
      uniBotanTapResolver = null;
      if (token !== seqToken) reject('CANCELLED');
      else resolve();
    };
    // ★v17.07 自動ボタン：約1秒で押す（虹のボタンは手で押す）
    const me = uniBotanTapResolver;
    if (color !== 'rainbow' && typeof autoBtnOn === 'function' && autoBtnOn()) setTimeout(() => { if (uniBotanTapResolver === me) triggerUniBotanTap(); }, 1000);
  });
}

function setVStockBadge(on, isRed = false) {
  if (!hudVStockBadge) return;
  hudVStockBadge.classList.toggle('hidden', !on);
  if (on) {
    hudVStockBadge.textContent = isRed ? '赤V-STOCK' : '青V-STOCK';
    hudVStockBadge.className = isRed
      ? 'px-2 py-0.5 rounded-full text-[9px] font-black bg-gradient-to-r from-red-600 via-amber-500 to-yellow-300 text-slate-950 border border-white shadow-lg animate-pulse'
      : 'px-2 py-0.5 rounded-full text-[9px] font-black bg-gradient-to-r from-sky-400 via-blue-500 to-indigo-500 text-white border border-sky-200 shadow-lg animate-pulse';
  }
}

function syncRushStages() {
  const isRushIdle = (typeof state !== 'undefined') && state.activeScene === 'rush-idle';
  const inRush = (typeof state !== 'undefined') && (state.phase === 'RUSH' || state.phase === 'ANIMATING');
  const rm = (typeof state !== 'undefined') ? state.rushMode : 'onigakari';

  const showOni = oniTestOverride || (isRushIdle && inRush && rm === 'onigakari');
  const showBrain = brainTestOverride || (isRushIdle && inRush && rm === 'brain');
  const showRem = remTestOverride || (isRushIdle && inRush && rm === 'rem');

  oniRushStage.classList.toggle('hidden', !showOni);
  if (showOni) { const hi = document.getElementById('oniHaikeiImg'), hs = Assets.getVStock('oniHaikei'); if (hi && hs && hi.getAttribute('src') !== hs) hi.src = hs; }
  else oniRushStage.classList.remove('oni-bg-blue', 'oni-bg-dark', 'oni-bg-freeze');
  if (!showOni) oniRemApproachWrap.classList.add('hidden');

  brainRushStage.classList.toggle('hidden', !showBrain);
  if (showBrain) {
    const anyShown = brainPetePositions.some(p => p.classList.contains('pete-shown'));
    if (!anyShown && Assets.hasPete()) setBrainPeteLevel(0, { withFlash: false });
  } else {
    brainTextSwarm.innerHTML = '';
    if (brainFurueruOverlay) brainFurueruOverlay.classList.add('hidden');
    setBrainButtonState('idle');
    brainPetePositions.forEach(p => p.classList.remove('pete-shown'));
  }

  remRushStage.classList.toggle('hidden', !showRem);
  if (!showRem) {
    remHornGlow.classList.remove('horn-on');
    remLampOuter.classList.remove('rem-front-burst');
    if (remDigitsLayer) remDigitsLayer.classList.remove('rem-digits-behind');
  }
}

function clearGlobalChaosEffects() {
  promoInterruptResolver = null;
  uniBotanTapResolver = null;
  SoftSparkle.forceClear();
  setGlobalBlackout(false);
  hideGlobalCutin();
  hideUniversalBotan();
  setPremiaFrame(false);
  setLcdNiziiroBack(false);
  setPageMegaShake(false);
  setSunburst(false);
  resetYakumono('white');
  if (cabinetShell) cabinetShell.classList.remove('cabinet-blackout', 'rail-dim', 'rail-rem-off', 'shake-burst', 'iwakan-rempuru');
  if (weddingCinemaOverlay) { weddingCinemaOverlay.classList.add('hidden'); weddingCinemaOverlay.innerHTML = ''; }
  lcdFrame.classList.remove('fx-rgb-glitch');
  slashHost.innerHTML = '';
}

// ★v19 画面に出す時だけ、ふつうの言葉に直す（記録や称号に使う名前は変えない）
const IWA_SAY = { '役物全消灯': '役物がすべて消えていた', '液晶モノクロ化': '画面が白黒になっていた', '残り回数消失': '残り回数が消えていた', '背景静止(時が止まる)': '時が止まっていた', '背景が青く変色': '背景が青くなっていた', '炎が消えて鬼だけ残る': '炎が消えていた',
  '図柄上下反転': '図柄がさかさまだった', '中図柄巨大化': '真ん中の図柄が大きかった', '保留すべて「鬼」変化': '保留がすべて「鬼」だった', '液晶わずかに傾き': '画面が傾いていた', 'BGM無音停止': '音楽が止まっていた', '残り回数巻き戻り(+1)': '残り回数が1つ戻っていた', '残り回数「202」(レム誕生日)': '残り回数が「202」だった',
  '残り回数「77」変化': '残り回数が「77」だった', '残り回数「6000」変化': '残り回数が「6000」だった', '累計払出「77,777個」変化': '獲得数が「77,777」だった', 'レムぷる': 'レムがふるえていた', '中図柄だけ変動が遅れる': '真ん中の図柄だけ遅れていた', 'ロゴ小揺れ': 'ロゴがゆれていた', 'ロゴ落下フェイント': 'ロゴが落ちかけた', '心音ドクン': '心臓の音がした',
  '画面のひび': '画面にひびが入っていた', '無音＋ロゴ一瞬点灯': '音が消えてロゴが光った', '残り回数が逆に流れる': '残り回数が増えていた', '画面モザイク': '画面が乱れていた', '映像ノイズ停止': '映像が乱れていた', 'ひょっこり隠れレム': 'レムが隠れていた', '極小ポキュン音': 'かすかなポキュン音がした', 'レム＆役物一瞬虹発光': 'レムが一瞬虹色に光った',
  '突発落ちブル警報': '突発の落ちブル', '液晶暗転フリーズ': '暗転フリーズ', '出玉カウントアップ突破': '出玉のカウントアップ', 'レム先バレ点灯（遠い先読み）': 'レムが先に光っていた' };
const iwaSay = (t) => IWA_SAY[t] || String(t || '').replace(/（遠い先読み）/, '');
const iwaHead = (t) => (t in IWA_SAY && !/^(突発落ちブル|液晶暗転|出玉カウント)/.test(t)) || /^(レムが|レムの|鬼の文字)/.test(t) || /遠い先読み/.test(t) ? '違和感の正体' : '出ていた予告';
function showIwakanAnswer(text, isBrainWhisper = false) {
  if (!text) { hideIwakanAnswer(); return; }
  if (window.Fx2 && Fx2.on()) {     // ★v19 当たりの画面が短いので、RUSHに戻っても読み終わるまで残す（6000の画面が来たら、そちらの札に替わる）
    document.querySelectorAll('.f2-ans').forEach(x => x.remove()); const d = document.createElement('div'); d.className = 'f2-ans font-mincho'; d.textContent = iwaSay(text); lcdFrame.appendChild(d);
    d.animate([{ opacity: 0, transform: 'translateY(6px)' }, { opacity: 1, transform: 'none' }], { duration: 300, easing: 'ease-out' }); setTimeout(() => { if (d.isConnected) d.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 250, fill: 'forwards' }).onfinish = () => d.remove(); }, 2700);
    return;
  }
  subtleWhisperText.textContent = text;
  // 違和感解説と「これから脳が震える…」は同じ見た目（小さくても読める濃さ・太さ）に揃える
  subtleWhisperSlot.className = 'absolute top-1 right-1 px-3 py-1 rounded-md bg-black/95 border border-amber-400/85 shadow-lg max-w-[90%] z-20';
  subtleWhisperText.className = 'font-mincho text-[13.5px] sm:text-base font-black text-amber-50 tracking-wider';     // ★v16.02 少し大きく
  subtleWhisperText.style.textShadow = '0 0 6px rgba(0,0,0,.95), 0 1px 2px rgba(0,0,0,.9)';
  void subtleWhisperSlot.offsetWidth;
  subtleWhisperSlot.classList.add('fx-whisper-in');
  subtleWhisperSlot.classList.remove('hidden');
}
// ★v16.02 全画面（6000直撃など）の上に出す違和感の答え合わせ。液晶の中の札は全画面に隠れるため
function showFsIwakanAnswer(text) {
  if (!fullscreenOverlay || !text) return;
  let el = document.getElementById('fsIwakanAns');
  if (!el) { el = document.createElement('div'); el.id = 'fsIwakanAns'; fullscreenOverlay.appendChild(el); }
  el.style.cssText = 'position:absolute;top:' + (window.Fx2 && Fx2.on() ? '71%' : '17%') + ';left:50%;transform:translateX(-50%);text-align:center;white-space:nowrap;z-index:30;max-width:92%;padding:5px 12px;border-radius:8px;background:rgba(0,0,0,.9);border:1px solid rgba(251,191,36,.85);box-shadow:0 4px 14px rgba(0,0,0,.6);';
  el.innerHTML = '<div style="font-size:10px;font-weight:900;color:#fbbf24;letter-spacing:.12em;line-height:1.2">' + iwaHead(text) + '</div><div class="font-mincho" style="font-size:14px;font-weight:900;color:#fef3c7;letter-spacing:.06em;line-height:1.35;text-shadow:0 1px 3px #000"></div>';
  el.lastChild.textContent = iwaSay(text);
  el.animate([{ opacity: 0, marginTop: '-6px' }, { opacity: 1, marginTop: '0px' }], { duration: 320, easing: 'ease-out' });
}
function hideFsIwakanAnswer() { const el = document.getElementById('fsIwakanAns'); if (el) el.remove(); }
function hideIwakanAnswer() { subtleWhisperSlot.classList.add('hidden'); subtleWhisperSlot.classList.remove('fx-whisper-in'); }

function setActiveScene(sceneName) {
  if (typeof state !== 'undefined') state.activeScene = sceneName;
  lcdFrame.classList.toggle('scn-reach', sceneName === 'reach');     // ★v18.04 リーチ中は背景の絵を明るく出す
  if (sceneName !== 'normal') LoadQ.boost();                // 当たり・RUSHが近い：残りの絵を急いで読む
  Object.entries(scenePanes).forEach(([key, el]) => el.classList.toggle('hidden', key !== sceneName));
  if (sceneName !== 'bonus') {
    hideIwakanAnswer(); setBonusLogo(null); setBonusSceneBackdrop(null); bonusCountNum.classList.add('hidden');
    lcdFrame.classList.remove('bonus-theme-brain', 'bonus-theme-rem');
  }
  if (sceneName !== 'reach') { pushButtonArea.classList.add('hidden'); setReachActor(null); }
  if (sceneName !== 'rush-idle') { rushTopBadge.classList.add('hidden'); hiddenRemBadge.classList.add('hidden'); }
  syncRushStages();
}

function ensureFsNiziiroLayer() {
  let layer = document.getElementById('fsNiziiroBgLayer');
  if (!layer && fullscreenOverlay) {
    layer = document.createElement('div');
    layer.id = 'fsNiziiroBgLayer';
    layer.className = 'pointer-events-none absolute inset-0 z-0 overflow-hidden hidden';
    fullscreenOverlay.insertBefore(layer, fullscreenOverlay.firstChild);
  }
  return layer;
}

function showFullscreenOverlay({ mode = 'blackout', sub = '', main = '', extra = '', logoKey = null, scanlines = false, premia = false }) {
  document.querySelectorAll('.f2-ans').forEach(x => x.remove());
  if (mode === 'rainbow' && /6000/.test(logoKey || '') && window.__iwAns) { const t = window.__iwAns; setTimeout(() => { if (!fullscreenOverlay.classList.contains('hidden')) showFsIwakanAnswer(t); }, 0); }     // ★v19 どの道から6000に来ても、答え合わせを出す
  oniRushStage.classList.add('hidden');
  brainRushStage.classList.add('hidden');
  remRushStage.classList.add('hidden');
  fullscreenOverlay.classList.remove('hidden', 'overlay-blackout', 'overlay-6000', 'overlay-wedding', 'overlay-rainbow');
  crtScanLayer.classList.toggle('hidden', !scanlines);
  setPremiaFrame(premia || mode === 'rainbow');

  const niziLayer = ensureFsNiziiroLayer();
  const niziSrc = Assets.getVStock('niziiroFx');
  if (niziLayer) {
    if ((mode === 'rainbow' || mode === '6000') && niziSrc) {
      niziLayer.innerHTML = artFor(logoKey, sub);
      niziLayer.classList.remove('hidden');
    } else {
      niziLayer.classList.add('hidden'); niziLayer.innerHTML = '';
    }
  }

  const logoUrl = logoKey ? Assets.getLogo(logoKey) : null;
  if (logoUrl && fsLogoWrap && fsLogoImg) {
    fsLogoImg.src = logoUrl;
    fsLogoImg.className = 'logo-alive-img fs-logo-img';
    void fsLogoImg.offsetWidth;
    fsLogoWrap.classList.remove('hidden');
  } else if (fsLogoWrap) {
    fsLogoWrap.classList.add('hidden');
  }

  if (mode === 'wedding') {
    fullscreenOverlay.classList.add('overlay-wedding');
    fsSub.className = 'relative z-10 text-xs sm:text-sm font-black tracking-[0.22em] text-rose-600 mb-1';
    fsMain.className = `relative z-10 font-mincho ${logoUrl ? 'text-lg sm:text-2xl' : 'text-2xl sm:text-4xl'} font-black text-rose-700 tracking-wider leading-snug pop-in px-1`;
    fsExtra.className = 'relative z-10 mt-2 text-xs sm:text-sm font-bold text-rose-900/90 max-w-md';
  } else if (mode === 'rainbow') {
    fullscreenOverlay.classList.add('overlay-rainbow');
    fsSub.className = 'relative z-10 text-xs sm:text-sm font-black tracking-[0.20em] text-amber-200 drop-shadow-[0_2px_8px_rgba(0,0,0,0.95)] mb-1';
    fsMain.className = `relative z-10 ${logoUrl ? 'text-lg sm:text-2xl' : 'text-2xl sm:text-4xl'} font-black text-white drop-shadow-[0_4px_18px_rgba(0,0,0,0.98)] tracking-wider leading-tight pop-in px-1`;
    fsExtra.className = 'relative z-10 mt-1.5 text-[11px] sm:text-xs font-black text-amber-100 drop-shadow-[0_2px_8px_rgba(0,0,0,0.95)] bg-black/50 px-3 py-1 rounded-full max-w-xs';
  } else if (mode === '6000' || mode === 'gold') {
    fullscreenOverlay.classList.add('overlay-6000');
    fsSub.className = 'relative z-10 text-xs sm:text-sm font-black tracking-[0.20em] text-amber-300 mb-1';
    fsMain.className = `relative z-10 ${logoUrl ? 'text-lg sm:text-2xl' : 'text-2xl sm:text-4xl'} font-black ${mode === '6000' ? 'rainbow-grad-text' : 'gold-grad-text'} tracking-wider leading-tight pop-in px-1`;
    fsExtra.className = 'relative z-10 mt-1.5 text-[11px] sm:text-xs font-bold text-amber-100/95 max-w-xs';
  } else {
    fullscreenOverlay.classList.add('overlay-blackout');
    fsSub.className = 'relative z-10 text-xs font-black tracking-[0.20em] text-rose-500/80 mb-2';
    fsMain.className = 'relative z-10 font-mincho text-xl sm:text-3xl font-black text-rose-100 tracking-widest';
    fsExtra.className = 'relative z-10 mt-2 text-xs text-slate-400';
  }

  fsSub.textContent = window.Fx2 && Fx2.on() && /6000$/.test(logoKey || '') ? '' : sub;
  fsMain.textContent = logoUrl && (main.includes('BONUS') || main.includes('6,000') || main.includes('12,000') || main.includes('RUSH')) ? '' : main;
  // ★v18.04 6000の画面：背景は入り方で変え、文字は大きく1行に
  const is6 = logoKey === 'oni6000' || logoKey === 'brain6000';
  if (is6 && window.Fx2) Fx2.hit6000();
  fullscreenOverlay.classList.toggle('fs-art', mode === 'rainbow' || mode === '6000');
  fullscreenOverlay.classList.toggle('fs-hero', is6 && artHero(sub));
  lcdFrame.classList.toggle('art-on', mode === 'rainbow' || mode === '6000');
  if (is6) { fsExtra.textContent = '6,000個 獲得'; fsExtra.className = 'relative z-10 art-pay'; }
  else fsExtra.textContent = extra;
  if (is6 && window.Fx2 && Fx2.on() && window.Rem3D) { try { Rem3D.six(logoKey); } catch (e) { console.warn('Rem3D.six', e); } }
}

// 6000の背景：鬼がかり＝炎／脳が震える＝紫の手／レム告知＝紫の結晶／超プレミア＝金のレム。ほか（RUSH突入など）は赤い集中線
const ART_HERO = ['虹色のレム', 'もう引っ込められませんよ？', 'PUSH', '超プレミア', '諦め注意'];
function artHero(sub) { return !(window.Fx2 && Fx2.on()) && ART_HERO.includes(sub) && window.NewFx && NewFx.isOn(); }
function artFor(logoKey, sub) {
  const rm = typeof state !== 'undefined' ? state.rushMode : '';
  if (window.Fx2 && Fx2.on() && /6000$/.test(logoKey || '')) return rainbowBg();     // ★v19 6000は、いつも画面いっぱいの虹とロゴだけ
  if (logoKey === 'oni6000' && artHero(sub)) return artBg('gold_bg.jpg', { rim: true }) + '<img src="nf_goldrem.webp" class="art-hero" alt="">';
  if (logoKey === 'brain6000') return artBg(artHero(sub) ? 'gold_bg.jpg' : 'nf_brain.webp', { rim: true }) + (artHero(sub) ? '<img src="nf_goldrem.webp" class="art-hero" alt="">' : '');
  if (logoKey === 'oni6000') return artBg(rm === 'rem' ? 'nf_rem.webp' : (Assets.getVStock('oniHaikei') || Assets.getVStock('bg1500')), { rim: true });
  return rainbowBg();      // RUSH突入・3000：虹
}

function hideFullscreenOverlay() {
  fullscreenOverlay.classList.add('hidden'); fullscreenOverlay.classList.remove('fs-art', 'fs-hero'); lcdFrame.classList.remove('art-on');
  { const d = document.getElementById('fsDia'); if (d) d.remove(); }
  hideFsIwakanAnswer(); if (window.NewFx) NewFx.clearFsBg();
  crtScanLayer.classList.add('hidden');
  if (fsLogoWrap) fsLogoWrap.classList.add('hidden');
  const niziLayer = document.getElementById('fsNiziiroBgLayer');
  if (niziLayer) { niziLayer.classList.add('hidden'); niziLayer.innerHTML = ''; }
  clearGlobalChaosEffects();
  FxCanvas.clearCracks();
  syncRushStages();
}

function updateReserveSlots(mode = 'NORMAL', special = null, targetSlotIdx = 0) {
  if (mode === 'NORMAL' && special === null && window.__resHold) special = window.__resHold;     // ★v10 違和感「保留すべて鬼」を当たりまで残す
  if (mode === 'BRAIN') {
    reserveLabel.textContent = '文字保留';
    ['脳', 'が', '震', 'え', 'る'].forEach((ch, i) => {
      const el = resSlots[i]; el.classList.remove('hidden');
      if (special === 'HANDS' && i === 0) { el.textContent = '手'; el.className = 'w-6 h-6 sm:w-7 sm:h-7 rounded-full border-2 border-fuchsia-300 bg-gradient-to-br from-purple-700 to-fuchsia-950 flex items-center justify-center text-[10px] font-black text-fuchsia-100 shadow-lg shadow-fuchsia-500/80 animate-pulse'; }
      else if (special === 'HIT' && i >= 2) { el.textContent = ch; el.className = 'w-6 h-6 sm:w-7 sm:h-7 rounded-full border-2 border-yellow-200 bg-gradient-to-br from-amber-400 via-rose-500 to-fuchsia-700 flex items-center justify-center text-[10px] font-black text-white shadow-lg shadow-amber-400/90 res-furu'; }   // ★v9.30「震える」保留（大当り濃厚）
      else if (special === 'HIT') { el.textContent = ch; el.className = 'w-6 h-6 sm:w-7 sm:h-7 rounded-full border-2 border-purple-700/80 bg-purple-950/80 flex items-center justify-center text-[10px] font-black text-purple-300'; }
      else if ((special === 'GAZE' || special === 'NOGA') && i < 2) { el.textContent = ch; el.className = 'w-6 h-6 sm:w-7 sm:h-7 rounded-full border-2 border-rose-400 bg-rose-950 flex items-center justify-center text-[10px] font-black text-rose-200 shadow shadow-rose-500/70 animate-pulse'; }
      else { el.textContent = ch; el.className = 'w-6 h-6 sm:w-7 sm:h-7 rounded-full border-2 border-purple-700/80 bg-purple-950/80 flex items-center justify-center text-[10px] font-black text-purple-300'; }
    });
    resSlots.forEach(el => el.removeAttribute('data-off'));
    return;
  }

  reserveLabel.textContent = '保留';
  resSlots[4].classList.add('hidden');
  const idx = Math.max(0, Math.min(3, targetSlotIdx));
  for (let i = 0; i < 4; i++) {
    const el = resSlots[i];
    if (special === 'ALL_ONI') { el.textContent = '鬼'; el.className = 'w-6 h-6 sm:w-7 sm:h-7 rounded-full border-2 border-amber-200 bg-gradient-to-br from-red-600 to-amber-700 flex items-center justify-center text-[10px] font-black text-white shadow-lg animate-pulse'; }
    else if (i === idx && special === 'RED') { el.textContent = '鬼'; el.className = 'w-6 h-6 sm:w-7 sm:h-7 rounded-full border-2 border-rose-200 bg-gradient-to-br from-red-500 to-rose-900 flex items-center justify-center text-[10px] font-black text-white shadow-lg shadow-red-600/80 animate-pulse'; }
    else if (i === idx && special === 'RAINBOW') { el.textContent = '鬼'; el.className = 'w-6 h-6 sm:w-7 sm:h-7 rounded-full border-2 border-white bg-gradient-to-r from-yellow-300 via-pink-400 to-sky-400 flex items-center justify-center text-[10px] font-black text-slate-950 shadow-lg animate-bounce'; }
    else if (i === idx && special === 'BLINK') { el.textContent = '●'; el.className = 'w-6 h-6 sm:w-7 sm:h-7 rounded-full border-2 border-sky-200 bg-sky-500/80 flex items-center justify-center text-[10px] font-black text-white shadow-lg shadow-sky-400/80 res-blink'; }
    else if (i === idx && special === 'BLINK_SP') { el.textContent = '●'; el.className = 'w-6 h-6 sm:w-7 sm:h-7 rounded-full border-2 flex items-center justify-center text-[10px] font-black res-blink-sp'; }   // ★v9.30 特殊点滅（当たれば6000）
    else if (i === idx && special === 'BLINK_RED') { el.textContent = '鬼'; el.className = 'w-6 h-6 sm:w-7 sm:h-7 rounded-full border-2 border-amber-200 bg-gradient-to-br from-rose-500 to-red-900 flex items-center justify-center text-[10px] font-black text-amber-100 shadow-lg shadow-rose-500/90 res-blink-fast'; }
    else if (i === idx && special === 'REM_CYAN') { el.textContent = '鬼'; el.className = 'w-6 h-6 sm:w-7 sm:h-7 rounded-full border-2 border-sky-200 bg-gradient-to-br from-sky-400 to-blue-800 flex items-center justify-center text-[10px] font-black text-white shadow-lg shadow-sky-400/90 animate-pulse'; }
    else { el.textContent = '○'; el.className = 'w-6 h-6 sm:w-7 sm:h-7 rounded-full border-2 border-amber-900/80 bg-black/75 flex items-center justify-center text-[10px] font-black text-amber-200/60'; }
    el.toggleAttribute('data-off', el.textContent === '○');
  }
  { const b = document.getElementById('reserveBar'); if (b) b.toggleAttribute('data-pos', special === 'REM_CYAN'); }     // レムの先バレは、何回転先かが分かるように場所を詰めない
  // 保留アイコンの発光（CSS側：data-glow。色つきの鬼玉だけが脈打つ）
  for (let i = 0; i < 4; i++) {
    const g = (special === 'ALL_ONI') ? 'GOLD' : (i === idx && special) ? special : '';
    if (g) resSlots[i].dataset.glow = g; else delete resSlots[i].dataset.glow;
  }
}

function updateRes4Dots(activeCount) {
  res4Dots.forEach((dot, i) => {
    dot.className = i < activeCount ? 'res4-dot w-1.5 h-1.5 rounded-full bg-amber-400 border border-yellow-100 shadow' : 'res4-dot w-1.5 h-1.5 rounded-full bg-slate-800 border border-slate-600';
  });
}

function clearIwakanEffects() {
  try { IwakanHold.release(); } catch (e) {}     // ★v10 残していた違和感をここで戻す（当たりの画面に入る時）
  lcdFrame.style.filter = ''; lcdFrame.classList.remove('iwakan-mono', 'iwakan-rempuru', 'shake-weak', 'shake-mid', 'fx-rgb-glitch');
  lcdFrame.style.transform = '';
  if (cabinetShell) cabinetShell.classList.remove('iwakan-rempuru');
  if (hudRushRemain) hudRushRemain.classList.remove('iwakan-fade-remain');
  oniReels.forEach(el => { if (el) el.style.transform = ''; });
  remReels.forEach(el => { if (el) el.style.transform = ''; });
  hiddenRemBadge.classList.add('hidden');
  rushNoiseVeil.classList.add('hidden');
  rushTopBadge.classList.add('hidden');
  try { OniFx.clearAll(); } catch (e) {}      // 文字なしカウントダウン／テンパイの残骸を必ず消す
  try { if (state.phase !== 'NORMAL' && state.phase !== 'REACH') updateReserveSlots(state.rushMode === 'brain' ? 'BRAIN' : 'NORMAL'); } catch (e) {}     // ★v19 点滅などの保留も、当たりの画面に残さない
}

function clearVisualEffects() {
  try { OniCM.clear(); } catch (e) {}
  if (window.Fx2) Fx2.clear();
  clearIwakanEffects();
  clearGlobalChaosEffects();
  setAmbientBg('');
  setCabinetGlow('idle');
  lcdFrame.classList.remove('fx-redbare', 'fx-rainbow', 'fx-gold', 'fx-restart', 'fx-glitch', 'shake-intense', 'shake-burst', 'mode-despair-bg', 'bonus-theme-brain', 'bonus-theme-rem');
  setReachBotanState({ vibe: 'idle', color: '' });
  FxCanvas.clearCracks();
  
  const ph = (typeof state !== 'undefined') ? state.phase : 'NORMAL';
  lampStatusText.textContent = ph === 'RUSH' ? 'RUSH中' : '待機中';
  lampStatusText.className = 'text-[10px] font-black text-amber-200 min-w-[46px] text-right whitespace-nowrap';
  syncRushStages();
}

function triggerLamp(type, label) {
  if (type === 'red') {
    setCabinetGlow('red'); setYakumonoColor('red'); 
  } else if (type === 'rem') {
    setCabinetGlow('rem'); setYakumonoColor('white'); 
  } else if (type === 'rainbow') {
    setCabinetGlow('rainbow'); setYakumonoColor('rainbow'); 
  }

  lampStatusText.textContent = label;
  lampStatusText.className = type === 'red' ? 'text-[10px] font-black text-rose-400 min-w-[46px] text-right whitespace-nowrap'
    : type === 'rem' ? 'text-[10px] font-black text-sky-300 min-w-[46px] text-right whitespace-nowrap'
    : 'text-[10px] font-black text-amber-300 min-w-[46px] text-right whitespace-nowrap';

  const color = type === 'red' ? '#ef4444' : type === 'rem' ? '#38bdf8' : '#fef08a';
  for (let i = 0; i < 2; i++) {
    setTimeout(() => {
      if (lampRippleHost) {
        const r = document.createElement('div'); r.className = 'lamp-ripple'; r.style.borderColor = color;
        lampRippleHost.appendChild(r);
        setTimeout(() => r.remove(), 750);
      }
      FxCanvas.spawnRing(color, 250 + i * 70, 8);
    }, i * 130);
  }
}

function fireRainbowBurst(lampLabel = '大当り!!', { withBackNiziiro = true } = {}) {
  // 着地フレームには「フラッシュ＋虹背景」だけを置き、残りは次フレーム以降に分散（同時処理による引っかかり対策）
  //   ★v10.01：さらに間隔を空けて分散（1フレームに重い切り替えが重ならないように）
  fireGlobalRainbowFlash();
  if (withBackNiziiro) setLcdNiziiroBack(true, { instant: true });
  requestAnimationFrame(() => lcdFrame.classList.add('shake-burst'));
  setTimeout(() => { setAmbientBg('rainbow'); FxCanvas.spawnRing('#fef08a', 320, 9); }, 120);
  setTimeout(() => { setPremiaFrame(true); setSunburst(true); }, 260);
  setTimeout(() => { lcdFrame.classList.add('fx-rainbow'); triggerLamp('rainbow', lampLabel); }, 400);
  setTimeout(() => { FxCanvas.spawnRing('#7dd3fc', 250, 7); FxCanvas.burstRainbow(48); }, 520);
  setTimeout(() => lcdFrame.classList.remove('shake-burst'), 720);
}


// -------------------------------------------------------------------------
// ★v8.3 追加：Excellent予告（コード描画のメタル文字）／短いプレミア予告（コードのみ）
// -------------------------------------------------------------------------
// 「当選確定の先読み」を知らせる。RUSH中に1回だけ。文字は銀メタル＋光の走査、画像は使わない。
// ★v9.19：超プレミア化。暗転 → フリーズ（無音の静止）→ 画像をド派手に叩きつける。
//   excellent.jpg（ラム＆レム）が無い時は金のEXCELLENT文字で代用。演出だけで内部確率には関与しない
async function playExcellentYokoku(token) {
  const host = lcdFrame; if (!host) return;
  const wrap = spLayer(host);
  try {
    // ① 暗転 ② フリーズ（無音・真っ黒。最後に金の線だけ走る）
    await spDarkFreeze(wrap, token, { dark: 380, freeze: 1200 });
    // ③ ドン！金ピカの舞台に画像を叩きつけ（ぼかし背景・縁を溶かす・光の粒・虹枠）
    const sc = spScene(wrap, 'excellent.jpg', 'Excellent', { bg: 'gold', frame: 'rainbow', glow: 'rgba(253,224,71,.95)', pad: '2%' });
    try { StudioAudio.playAtari(true); StudioAudio.playFile('slam'); } catch (e) {}
    sc.main.animate([{ transform: 'scale(1.55)', filter: 'brightness(2.4) saturate(1.6)' }, { transform: 'scale(.97)', filter: 'brightness(1.5) saturate(1.3)', offset: .22 }, { transform: 'scale(1.02)', filter: 'brightness(1.15)', offset: .4 }, { transform: 'scale(1.0)', filter: 'brightness(1)' }], { duration: 2400, easing: 'cubic-bezier(.2,.9,.2,1)', fill: 'forwards' });
    spImpact(host, wrap, '#fde68a', { sound: false, px: 7 });
    setTimeout(() => { try { FxCanvas.burstGold(60); FxCanvas.spawnRing('#ffffff', 300, 8); spSweep(wrap, 0); } catch (e) {} }, 520);
    setTimeout(() => { try { FxCanvas.burstGold(50); spSweep(wrap, 0); } catch (e) {} }, 1500);
    await wait(2600, token);
    // ④ 暗転して戻る
    await spFadeOut(wrap, token, 450);
  } finally { wrap.remove(); }
}

// =========================================================================
// 超プレミア演出（RUSH中の6000獲得時だけ）：虹レム／PUSH／引っ込められません／ボタン長押し／最後のシ者(カヲル)
//   どれも演出専用。内部抽選・出玉には一切関与しない（6000はもう当たっている）
//   「画像の貼り付け感」を消すため、必ず舞台(spScene)に載せる：
//     背景(虹 or 金ピカ) → 同じ画像を大きくぼかして敷く → 回転する光の筋 → 後光 → 縁を溶かした本体 → 光の粒 → 虹枠/光の筋
// =========================================================================
const SpImg = (() => {
  // ★v18.00 開いた直後には読まない。通常時に出る絵は段2、RUSH・プレミアの絵は段3。読む前に出番が来たら、その場ですぐ読む
  ['bt_w.webp', 'bt_r.webp', 'bt_g.webp', 'bt_rb.webp', 'gold_bg.jpg', 'btn.png', 'btn_gold.png', 'akirame.jpg'].forEach(f => LoadQ.add(2, f));
  ['sel_oni.webp', 'sel_brain.webp', 'sel_rem.webp', 'ochiburu.webp', 'mini_rem.webp', 'ice.webp', 'oni_cm_bronze.webp', 'oni_cm_silver.webp', 'oni_cm_gold.webp', 'oni_cm6000.webp',
   'frame_gold.png', 'frame_gold_p.png', 'atk_title.jpg', 'atk_clap.jpg', 'gensitu_bride.jpg', 'gensitu_text.webp',
   'sp_rainrem.jpg', 'kaworu.jpg', 'kaworu_mid.jpg', 'kaworu2.jpg'].forEach(f => LoadQ.add(3, f));
  // ★v19 縦長に作り直した絵：液晶いっぱいに出す
  const TATE = { 'atk_hold.jpg': 'atk_tate.webp', 'sp_push.jpg': 'push_tate.webp', 'sp_hikkome.jpg': 'hikkome_tate.webp', 'sp_tonari.jpg': 'tonari_tate.webp', 'excellent.jpg': 'excellent_tate.webp' };
  Object.values(TATE).concat('oni_tate.webp', 'restart_tate.webp').forEach(f => LoadQ.add(3, f));
  const tall = (f) => { const t = window.Fx2 && Fx2.on() && TATE[f]; return t && LoadQ.now(t).ok ? t : null; };      // まだ届いていなければ、今までの横長の絵で出す
  return { tall, tallName: (f) => (window.Fx2 && Fx2.on() && TATE[f]) || null, get: (f) => { f = tall(f) || f; const o = LoadQ.now(f); return (o.ok && o.el.naturalWidth > 0) ? o.el.src : null; } };
})();
(function injectSpCss() {
  const css = `
  .sp-feather { -webkit-mask-image: linear-gradient(to right,transparent,#000 8%,#000 92%,transparent), linear-gradient(to bottom,transparent,#000 8%,#000 92%,transparent); -webkit-mask-composite: source-in; mask-image: linear-gradient(to right,transparent,#000 8%,#000 92%,transparent), linear-gradient(to bottom,transparent,#000 8%,#000 92%,transparent); mask-composite: intersect; }
  /* 軽量版（既定）：動きは「移動・透明度」だけ。従来版は html.fx-classic で切り替え */
  .sp-sparkle { position:absolute; left:0; right:0; top:0; height:calc(100% + 600px); pointer-events:none; will-change:transform; background-image:
      radial-gradient(2px 2px at 12% 22%, #fff, transparent 60%), radial-gradient(1.5px 1.5px at 38% 68%, #fff, transparent 60%),
      radial-gradient(2.5px 2.5px at 64% 34%, #fff7d1, transparent 60%), radial-gradient(1.5px 1.5px at 82% 80%, #fff, transparent 60%),
      radial-gradient(2px 2px at 90% 14%, #e0f2fe, transparent 60%), radial-gradient(1.5px 1.5px at 26% 92%, #fde68a, transparent 60%);
    background-size: 160px 180px; animation: spSparkleUpT 6s linear infinite, spTwinkle 1.6s ease-in-out infinite alternate; }
  .sp-sparkle.b { background-size: 230px 260px; animation: spSparkleUpB 9s linear infinite, spTwinkle 2.3s ease-in-out infinite alternate; opacity:.8; }
  @keyframes spSparkleUpT { to { transform: translateY(-360px); } }
  @keyframes spSparkleUpB { to { transform: translateY(-520px); } }
  @keyframes spTwinkle { from { opacity:.45; } to { opacity:1; } }
  .sp-rbframe { position:absolute; inset:0; pointer-events:none; padding:6px; border-radius:12px; overflow:hidden;
    -webkit-mask: linear-gradient(#000 0 0) content-box, linear-gradient(#000 0 0); -webkit-mask-composite: xor; mask-composite: exclude; }
  .sp-rbframe::before { content:''; position:absolute; left:-50%; top:-50%; width:200%; height:200%; background: conic-gradient(from 0deg,#f472b6,#fde68a,#4ade80,#38bdf8,#a78bfa,#f472b6); animation: spSpin 2.4s linear infinite; will-change:transform; }
  @keyframes spSpin { to { transform: rotate(360deg); } }
  .sp-rbglow { position:absolute; inset:0; pointer-events:none; border-radius:12px; box-shadow: inset 0 0 26px 6px rgba(255,255,255,.55), inset 0 0 60px 10px rgba(244,114,182,.35); animation: spGlowPulse 1.2s ease-in-out infinite alternate; }
  @keyframes spGlowPulse { from { opacity:.65; } to { opacity:1; } }
  @keyframes spHue { from { filter: hue-rotate(0deg); } to { filter: hue-rotate(360deg); } }
  .sp-goldbg { position:absolute; inset:0; overflow:hidden; }
  .sp-goldbg img { position:absolute; inset:-8%; width:116%; height:116%; max-width:none !important; max-height:none !important; object-fit:cover; animation: spGoldDrift 14s ease-in-out infinite alternate; will-change:transform; }
  .sp-goldbg::before { content:''; position:absolute; inset:0; z-index:1; background: radial-gradient(ellipse at 50% 40%, rgba(255,250,220,.38), transparent 70%); animation: spGoldPulse 2.8s ease-in-out infinite alternate; }
  .sp-goldbg::after { content:''; position:absolute; top:0; bottom:0; left:-100%; width:300%; z-index:2; background: linear-gradient(110deg,transparent 42%,rgba(255,255,255,.45) 50%,transparent 58%); animation: spGoldSweepT 3.6s ease-in-out infinite; will-change:transform; }
  @keyframes spGoldDrift { from { transform: translate(-2%,-1%) scale(1); } to { transform: translate(2%,1%) scale(1.06); } }
  @keyframes spGoldPulse { from { opacity:.15; } to { opacity:1; } }
  @keyframes spGoldSweepT { from { transform: translateX(-34%); } to { transform: translateX(34%); } }
  @keyframes spGoldShine { from { filter: brightness(.85) saturate(1.1); } to { filter: brightness(1.15) saturate(1.3); } }
  @keyframes spGoldSweep { 0% { background-position: 130% 0; } 100% { background-position: -130% 0; } }
  @keyframes spSparkleUp { from { background-position: 0 0; } to { background-position: 0 -360px; } }
  /* 従来版（見比べ用） */
  .fx-classic .sp-sparkle { inset:-20% 0; height:auto; mix-blend-mode:screen; animation: spSparkleUp 6s linear infinite, spTwinkle 1.6s ease-in-out infinite alternate; }
  .fx-classic .sp-sparkle.b { animation-duration: 9s, 2.3s; }
  .fx-classic .sp-rbframe { overflow:visible; background: conic-gradient(from 0deg,#f472b6,#fde68a,#4ade80,#38bdf8,#a78bfa,#f472b6); animation: spHue 2.4s linear infinite; }
  .fx-classic .sp-rbframe::before { display:none; }
  .fx-classic .sp-rbglow { animation: spHue 2.4s linear infinite; }
  .fx-classic .sp-goldbg img { animation: spGoldDrift 14s ease-in-out infinite alternate, spGoldShine 2.8s ease-in-out infinite alternate; }
  .fx-classic .sp-goldbg::before { display:none; }
  .fx-classic .sp-goldbg::after { top:0; bottom:0; left:0; width:auto; right:0; background: linear-gradient(110deg,transparent 30%,rgba(255,255,255,.45) 45%,transparent 60%); background-size: 260% 100%; mix-blend-mode: screen; animation: spGoldSweep 3.6s ease-in-out infinite; }
  @keyframes spHalo { from { transform: scale(.92); opacity:.7; } to { transform: scale(1.08); opacity:1; } }
  /* 称号獲得の帯 */
  .ttl-pop { position:fixed; left:50%; top:10px; transform:translateX(-50%); z-index:1300; min-width:240px; max-width:92vw; padding:10px 16px 11px; border-radius:16px;
    background: linear-gradient(180deg,rgba(40,20,4,.96),rgba(14,6,2,.96)); border:2px solid #fbbf24; box-shadow: 0 10px 30px rgba(0,0,0,.6), 0 0 22px rgba(251,191,36,.55); text-align:center; cursor:pointer; }
  .ttl-pop.secret { border-color: transparent; background-image: linear-gradient(180deg,rgba(30,10,40,.97),rgba(10,4,16,.97)), conic-gradient(from 0deg,#f472b6,#fde68a,#4ade80,#38bdf8,#a78bfa,#f472b6); background-origin: border-box; background-clip: padding-box, border-box; }
  .ttl-pop .h { font-size:11px; font-weight:900; letter-spacing:.2em; color:#fde68a; }
  .ttl-pop .n { margin-top:2px; font-size:20px; font-weight:900; color:#fff; text-shadow:0 0 12px rgba(251,191,36,.9); }
  .ttl-pop .d { margin-top:2px; font-size:10px; color:#fef3c7cc; }
  .ttl-pop .row { display:flex; align-items:center; gap:8px; justify-content:center; font-size:14px; font-weight:900; color:#fff; padding:3px 0; border-top:1px solid rgba(251,191,36,.25); }
  .ttl-pop .row:first-of-type { border-top:none; }
  `;
  const st = document.createElement('style'); st.textContent = css; document.head.appendChild(st);
})();

function spShake(host, px = 7) {
  try { host.animate([{ transform: 'translate(0,0)' }, { transform: `translate(${-px}px,${px - 2}px)` }, { transform: `translate(${px - 1}px,${-px}px)` }, { transform: `translate(${-px + 2}px,${-px + 2}px)` }, { transform: `translate(${px - 3}px,3px)` }, { transform: 'translate(0,0)' }], { duration: 520 }); } catch (e) {}
}
function spLayer(host, z = 58) {
  const wrap = document.createElement('div');
  wrap.style.cssText = `position:absolute;inset:0;z-index:${z};overflow:hidden;background:#000;opacity:0;`;
  wrap.dataset.cover = '1';
  host.appendChild(wrap); return wrap;
}
function spDiv(parent, css, cls = '') { const d = document.createElement('div'); if (cls) d.className = cls; d.style.cssText = css; parent.appendChild(d); return d; }
// 回転する光の筋（背景）
function spSunburst(wrap, { tint = '255,255,255', speed = 14000, alpha = .3, z = 1 } = {}) {
  const d = spDiv(wrap, `position:absolute;left:-50%;top:-50%;width:200%;height:200%;z-index:${z};pointer-events:none;mix-blend-mode:screen;background:repeating-conic-gradient(from 0deg at 50% 50%,rgba(${tint},${alpha}) 0deg 7deg,rgba(${tint},0) 7deg 16deg);`, 'sp-burst');
  const anim = d.animate([{ transform: 'rotate(0deg)' }, { transform: 'rotate(360deg)' }], { duration: speed, iterations: Infinity, easing: 'linear' });
  return { el: d, anim };
}
// 背景：虹（素材 niziiro）／金ピカ（gold_bg.jpg）
function spBackground(parent, kind = 'rainbow', z = 0) {
  if (kind === 'gold') {
    const g = spDiv(parent, `z-index:${z};`, 'sp-goldbg');
    const src = SpImg.get('gold_bg.jpg');
    if (src) g.innerHTML = `<img src="${src}" alt="">`; else g.style.background = 'linear-gradient(160deg,#fde68a,#b45309,#fde68a)';
    return g;
  }
  const nz = Assets.getVStock('niziiro');
  const bg = spDiv(parent, `position:absolute;inset:0;z-index:${z};overflow:hidden;`);
  if (nz) { bg.innerHTML = `<img src="${nz}" alt="" style="position:absolute;inset:-8%;width:116%;height:116%;max-width:none;max-height:none;object-fit:cover;">`; bg.firstChild.animate([{ transform: 'scale(1) rotate(0deg)' }, { transform: 'scale(1.12) rotate(3deg)' }], { duration: 7000, iterations: Infinity, direction: 'alternate', easing: 'ease-in-out' }); }
  else bg.style.background = 'linear-gradient(115deg,#f472b6,#fde68a,#4ade80,#38bdf8,#a78bfa)';
  return bg;
}
function spRainbowFrame(parent, z = 8) {
  const g = spDiv(parent, `z-index:${z};`, 'sp-rbglow');
  const f = spDiv(parent, `z-index:${z + 1};`, 'sp-rbframe');
  const pf = Assets.getPremiaFrame && Assets.getPremiaFrame();
  let img = null;
  if (pf) { img = document.createElement('img'); img.src = pf; img.alt = ''; img.style.cssText = `position:absolute;inset:0;width:100%;height:100%;object-fit:fill;mix-blend-mode:screen;pointer-events:none;z-index:${z + 2};`; img.className = 'sp-pf'; parent.appendChild(img); }
  return [g, f, img].filter(Boolean);
}
function spSweep(wrap, delay = 0, z = 7) {   // 斜めに走る光
  const s = spDiv(wrap, `position:absolute;top:-10%;bottom:-10%;width:28%;left:-40%;z-index:${z};pointer-events:none;background:linear-gradient(100deg,transparent,rgba(255,255,255,.8),transparent);mix-blend-mode:screen;transform:skewX(-18deg);`, 'sp-sweep');
  s.animate([{ left: '-40%' }, { left: '120%' }], { duration: 1000, delay, easing: 'ease-in-out' });
  setTimeout(() => s.remove(), delay + 1100);
}
// ★舞台：画像を背景になじませて置く。戻り値の main を動かすと本体が動く
function spScene(wrap, file, fallbackText, { bg = 'rainbow', frame = 'rainbow', glow = 'rgba(255,240,200,.9)', pad = '4%', burst = true } = {}) {
  const src = SpImg.get(file), full = !!(src && SpImg.tall(file)); if (full) pad = '0';
  const root = spDiv(wrap, 'position:absolute;inset:0;z-index:2;overflow:hidden;', full ? 'sp-full' : '');
  const bgEl = spBackground(root, bg, 0);
  let blur = null;
  if (src && !full) { blur = SpBlur.layer(root, src, 'z-index:1;opacity:.6;'); }
  const sb = burst ? spSunburst(root, { speed: 12000, alpha: .2, z: 2 }) : null;
  const halo = spDiv(root, `position:absolute;left:10%;right:10%;top:15%;bottom:15%;z-index:3;border-radius:50%;background:radial-gradient(ellipse at center,${glow},transparent 70%);filter:blur(10px);animation:spHalo 1.4s ease-in-out infinite alternate;pointer-events:none;`);
  const main = spDiv(root, `position:absolute;inset:0;z-index:4;display:flex;align-items:center;justify-content:center;padding:${pad};`);
  if (src) {
    // ★画像にもエフェクト：画像の上を光の筋が走り、画像のふちで星がきらめく（貼り付け感を消す）
    const cs = getComputedStyle(main), mh = Math.max(80, main.clientHeight - parseFloat(cs.paddingTop || 0) - parseFloat(cs.paddingBottom || 0));
    main.innerHTML = `<div style="display:grid;place-items:center;max-width:100%;">
        <img class="sp-feather" decoding="sync" src="${src}" alt="" style="grid-area:1/1;max-width:100%;max-height:${Math.round(mh)}px;display:block;filter:drop-shadow(0 0 18px rgba(255,255,255,.35));">
        <div class="gfx-sweep sp-feather" style="grid-area:1/1;position:relative;width:100%;height:100%;opacity:.5;"><i></i><i class="b"></i></div>
        <div class="sp-imgstars" style="grid-area:1/1;position:relative;width:100%;height:100%;pointer-events:none;"></div></div>`;
    const sh = main.querySelector('.sp-imgstars');
    if (sh) for (let i = 0; i < 12; i++) {
      const side = i % 4, r = Math.random() * 100, d = Math.random() * 9;
      const x = side === 0 ? r : side === 1 ? r : side === 2 ? d : 100 - d, y = side === 0 ? d : side === 1 ? 100 - d : r;
      spDiv(sh, `left:${x}%;top:${y}%;animation-delay:${(Math.random() * 2.2).toFixed(2)}s;animation-duration:${(1.7 + Math.random() * 1.5).toFixed(2)}s;`, 'gfx-star');
    }
  }
  else main.innerHTML = `<div style="font-weight:900;font-size:9vw;color:#fde68a;text-shadow:0 0 16px #f59e0b;text-align:center;">${fallbackText}</div>`;
  spDiv(root, 'z-index:5;', 'sp-sparkle'); spDiv(root, 'z-index:5;', 'sp-sparkle b');
  if (frame === 'rainbow') spRainbowFrame(root, 8);
  return { root, bgEl, blur, sb, halo, main };
}
// 衝撃：白フラッシュ＋画面揺れ＋リング＋粒＋音
function spImpact(host, wrap, color = '#fde68a', { hue = false, sound = true, px = 7, flash = .9 } = {}) {
  const fl = spDiv(wrap, 'position:absolute;inset:0;background:#fff;opacity:0;z-index:20;pointer-events:none;');
  fl.animate([{ opacity: flash }, { opacity: 0 }], { duration: 560, easing: 'ease-out' }); setTimeout(() => fl.remove(), 620);
  if (sound) { try { StudioAudio.playAtari(true); StudioAudio.playFile('slam'); } catch (e) {} }
  spShake(host, px);
  try { FxCanvas.spawnRing(color, 380, 10); FxCanvas.burstGold(70); FxCanvas.burstRainbow(hue ? 70 : 30); } catch (e) {}
}
async function spDarkFreeze(wrap, token, { dark = 380, freeze = 1000, beam = true, img = '' } = {}) {
  let ready = !img; if (img) { const t = SpImg.tallName(img) || img; LoadQ.now(t); spLoad(t, 2500).then(() => { ready = true; }); }     // ★v19 暗転の間に、絵を読んで広げておく
  try { BgmEngine.cut(); } catch (e) {}
  wrap.animate([{ opacity: 0 }, { opacity: 1 }], { duration: dark, fill: 'forwards', easing: 'ease-in' });
  await wait(dark + 20, token);
  if (beam) {
    const b = spDiv(wrap, 'position:absolute;left:0;right:0;top:50%;height:2px;background:linear-gradient(90deg,transparent,#fde68a,transparent);opacity:0;z-index:30;');
    b.animate([{ opacity: 0, transform: 'scaleX(.05)' }, { opacity: .95, transform: 'scaleX(1)', offset: .7 }, { opacity: 0, transform: 'scaleX(1)' }], { duration: freeze - 50, fill: 'forwards', easing: 'ease-in' });
    setTimeout(() => b.remove(), freeze);
  }
  await wait(freeze, token);
  for (let i = 0; !ready && i < 30; i++) await wait(60, token);
}
async function spFadeOut(wrap, token, ms = 450) { wrap.animate([{ opacity: 1 }, { opacity: 0 }], { duration: ms, fill: 'forwards' }); await wait(ms + 10, token); }
// ★軽量化：ぼかし背景は「小さく縮めた画像を引き伸ばす」方式（毎フレームのぼかし計算をしない）。1枚につき最初の1回だけ作って使い回す
const SpBlur = (() => {
  const cache = {}, pend = {};
  function make(src, w = 28) {
    if (!src) return Promise.resolve(null);
    if (cache[src]) return Promise.resolve(cache[src]);
    if (pend[src]) return pend[src];
    return (pend[src] = new Promise(res => {
      const im = new Image();
      im.onload = () => { try { const h = Math.max(1, Math.round(w * im.naturalHeight / Math.max(1, im.naturalWidth))); const c = document.createElement('canvas'); c.width = w; c.height = h; c.getContext('2d').drawImage(im, 0, 0, w, h); cache[src] = c.toDataURL('image/jpeg', 0.85); res(cache[src]); } catch (e) { res(null); } };
      im.onerror = () => res(null); im.src = src;
    }));
  }
  // 背景要素を作る：作り置きがあればそれを引き伸ばし、無ければ（作れない環境）従来のぼかし
  function layer(parent, src, css = '') {
    const d = document.createElement('div');
    d.style.cssText = 'position:absolute;inset:-6%;background:#000 center/cover no-repeat;' + css;
    const u = cache[src];
    if (u) d.style.backgroundImage = `url(${u})`;
    else if (src) { d.innerHTML = `<img src="${src}" alt="" style="width:100%;height:100%;max-width:none;object-fit:cover;filter:blur(18px);">`; make(src).then(v => { if (v) { d.innerHTML = ''; d.style.backgroundImage = `url(${v})`; } }); }
    parent.appendChild(d); return d;
  }
  return { make, layer, get: (s) => cache[s] || null };
})();
// 画像を確実に読み込んで展開まで済ませる（演出の暗転中に呼ぶ）。失敗時は null
function spLoad(src, ms = 9000) {
  return new Promise(res => {
    const im = new Image(); let done = false;
    const fin = (v) => { if (!done) { done = true; res(v); } };
    im.onload = () => { const d = im.decode ? im.decode().catch(() => {}) : Promise.resolve(); d.then(() => fin(src)); };
    im.onerror = () => fin(null); setTimeout(() => fin(null), ms); im.src = src;
  });
}
async function spType(el, text, token, ms = 220) { let cur = ''; for (const ch of text) { cur += ch; el.textContent = cur; await wait(ms, token); } }

// 6000獲得画面（虹背景＋「鬼がかり6000」ロゴ。既存の素材）
function spShow6000(sub) {
  try { StudioAudio.playFile('niji'); StudioAudio.play6000Fanfare(true); } catch (e) {}
  try {
    showFullscreenOverlay({ mode: 'rainbow', sub, main: '超・鬼がかり 6,000 BONUS!!', extra: '払出 6,000個（実質純増 5,600発）獲得!!', logoKey: get6000LogoKey(state.rushMode), premia: true });
    if (sub === '最後のシ者') {     // ★v11.1 カヲルくんの6000はダイヤの数字で
      const dh = DiaNum.html(6000, 'min(17vw,92px)');
      if (dh && fsMain) { const d = document.createElement('div'); d.id = 'fsDia'; d.className = 'relative z-10 my-1 pop-in'; d.innerHTML = dh; fsMain.insertAdjacentElement('afterend', d); }
    }
    setAmbientBg('rainbow'); setSunburst(true); triggerLamp('rainbow', '6,000!!'); FxCanvas.burstRainbow(90); FxCanvas.burstGold(70);
  } catch (e) {}
}
async function sp6000Finale(token, sub = '超プレミア', shown = false) {
  if (!shown) spShow6000(sub);
  try { await wait(2800, token); } finally { try { hideFullscreenOverlay(); } catch (e) {} }
}

// 虹レム：虹背景が渦を巻いて広がる→レムがせり上がる→呼吸するように寄る＋光が走る→6000
async function playRainbowRemPremium(token) {
  const host = lcdFrame; if (!host) return;
  const wrap = spLayer(host);
  try {
    await spDarkFreeze(wrap, token, { freeze: 900 });
    const sc = spScene(wrap, 'sp_rainrem.jpg', '虹色のレム', { bg: 'rainbow', frame: 'rainbow', glow: 'rgba(255,255,255,.95)' });
    sc.root.animate([{ transform: 'scale(.2) rotate(-140deg)', opacity: 0, filter: 'brightness(2)' }, { transform: 'scale(1.05) rotate(4deg)', opacity: 1, filter: 'brightness(1.3)', offset: .75 }, { transform: 'scale(1) rotate(0)', opacity: 1, filter: 'brightness(1)' }], { duration: 1100, easing: 'cubic-bezier(.2,.9,.2,1)', fill: 'forwards' });
    sc.main.style.opacity = '0';
    try { StudioAudio.playShara(); } catch (e) {}
    await wait(900, token);
    sc.main.animate([{ transform: 'translateY(40%) scale(.5)', opacity: 0, filter: 'brightness(2.6)' }, { transform: 'translateY(-3%) scale(1.06)', opacity: 1, filter: 'brightness(1.4)', offset: .6 }, { transform: 'translateY(0) scale(1)', opacity: 1, filter: 'brightness(1)' }], { duration: 1000, easing: 'cubic-bezier(.2,.9,.2,1)', fill: 'forwards' });
    await wait(450, token);
    spImpact(host, wrap, '#f0abfc', { hue: true });
    await wait(700, token);
    sc.main.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.08)' }], { duration: 3400, easing: 'ease-in-out', fill: 'forwards' });
    if (sc.sb) sc.sb.anim.playbackRate = 2.2;
    for (let i = 0; i < 3; i++) { spSweep(wrap, 0); try { FxCanvas.burstRainbow(36); FxCanvas.spawnRing('#f0abfc', 280, 7); } catch (e) {} await wait(1050, token); }
    spImpact(host, wrap, '#ffffff', { sound: false, px: 3 });
  } finally { wrap.remove(); }
  await sp6000Finale(token, '虹色のレム');
}

// 「もう引っ込められませんよ？」：虹背景→レムが傾いて滑り込む→ゆっくり寄っていく→指さしに合わせて2回ドン→6000
async function playHikkomePremium(token) {
  const host = lcdFrame; if (!host) return;
  const wrap = spLayer(host);
  try {
    await spDarkFreeze(wrap, token, { freeze: 900, img: 'sp_hikkome.jpg' });
    // ★v9.30 本家どおり：まず「これからも、レムを隣においてくれますか？」→ 白く光って「もう引っ込められませんよ？」
    if (SpImg.get('sp_tonari.jpg')) {
      const t1 = await playTonariScene(wrap, token);
      const fl = spDiv(wrap, 'position:absolute;inset:0;background:#fff;z-index:30;opacity:0;pointer-events:none;');
      fl.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 260, fill: 'forwards' });
      await wait(280, token);
      t1.root.remove();
      fl.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 520, fill: 'forwards' });
      setTimeout(() => fl.remove(), 560);
    }
    const sc = spScene(wrap, 'sp_hikkome.jpg', 'もう引っ込められませんよ？', { bg: 'rainbow', frame: 'rainbow', glow: 'rgba(186,230,253,.9)' });
    sc.root.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 500, fill: 'forwards' });
    sc.main.animate([{ transform: 'translateX(45%) rotate(6deg) scale(.7)', opacity: 0 }, { transform: 'translateX(-2%) rotate(-1deg) scale(1.03)', opacity: 1, offset: .75 }, { transform: 'translateX(0) rotate(0) scale(1)', opacity: 1 }], { duration: 950, easing: 'cubic-bezier(.2,.9,.2,1)', fill: 'forwards' });
    try { StudioAudio.playShara(); } catch (e) {}
    await wait(1000, token);
    sc.main.animate([{ transform: 'scale(1)' }, { transform: SpImg.tall('sp_hikkome.jpg') ? 'scale(1.04)' : 'scale(1.16)' }], { duration: 3600, easing: 'ease-in-out', fill: 'forwards' });
    await wait(1200, token);
    spImpact(host, wrap, '#7dd3fc', { px: 6 }); spSweep(wrap, 0);
    if (sc.sb) sc.sb.anim.playbackRate = 2.5;
    await wait(1300, token);
    spImpact(host, wrap, '#bae6fd', { sound: false, px: 4 }); spSweep(wrap, 0);
    await wait(1300, token);
  } finally { wrap.remove(); }
  await sp6000Finale(token, 'もう引っ込められませんよ？');
}

// 共通：画面に出すボタン。押した瞬間に「沈む→少し戻る」の自然な動き＋光（既存のボタンと同じく押した瞬間に作動）
function spMakeButton(wrap, host, { label = 'PUSH', size = 0.46, gold = false } = {}) {
  const src = SpImg.get(gold ? 'btn_gold.png' : 'btn.png') || SpImg.get('btn.png');
  const w = Math.round((host.offsetWidth || 320) * size);
  const box = spDiv(wrap, `position:absolute;left:50%;bottom:7%;width:${w}px;transform:translateX(-50%);z-index:12;touch-action:none;cursor:pointer;user-select:none;-webkit-user-select:none;`, 'sp-btn');
  box.innerHTML = `<div class="sp-btn-glow" style="position:absolute;left:5%;right:5%;top:10%;bottom:0;border-radius:50%;background:radial-gradient(ellipse at center,rgba(186,230,253,.8),transparent 70%);filter:blur(8px);"></div>`
    + (src ? `<img class="sp-btn-img" src="${src}" alt="" draggable="false" style="position:relative;width:100%;display:block;filter:drop-shadow(0 6px 14px rgba(0,0,0,.7));pointer-events:none;transform-origin:50% 80%;">`
      : `<div class="sp-btn-img" style="position:relative;width:100%;aspect-ratio:1.2;border-radius:50%;background:radial-gradient(circle,#fff,#94a3b8);pointer-events:none;"></div>`)
    + (label ? `<div class="sp-btn-lb" style="position:absolute;left:0;right:0;top:46%;transform:translateY(-50%);text-align:center;font-weight:900;font-size:${Math.round(w * 0.2)}px;color:#fff;text-shadow:0 0 10px #38bdf8,0 2px 0 #0c4a6e;pointer-events:none;letter-spacing:.06em;">${label}</div>` : '');
  const img = box.querySelector('.sp-btn-img'), glowEl = box.querySelector('.sp-btn-glow');
  const pulse = img.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.05)' }, { transform: 'scale(1)' }], { duration: 900, iterations: Infinity, easing: 'ease-in-out' });
  const gpulse = glowEl.animate([{ opacity: .5 }, { opacity: 1 }, { opacity: .5 }], { duration: 900, iterations: Infinity });
  const press = () => {      // 押した感：ぐっと沈んで潰れる→少し戻る＋光
    try { pulse.cancel(); gpulse.cancel(); } catch (e) {}
    img.animate([{ transform: 'translateY(0) scale(1,1)', filter: 'brightness(1)' }, { transform: 'translateY(9%) scale(1.05,.86)', filter: 'brightness(1.6)', offset: .35 }, { transform: 'translateY(4%) scale(.99,.95)', filter: 'brightness(1.3)' }], { duration: 220, easing: 'cubic-bezier(.2,.9,.3,1)', fill: 'forwards' });
    glowEl.animate([{ opacity: 1, transform: 'scale(1)' }, { opacity: 0, transform: 'scale(1.8)' }], { duration: 500, fill: 'forwards' });
  };
  const sink = () => { img.style.transform = 'translateY(7%) scale(1.03,.9)'; img.style.filter = 'brightness(1.5) drop-shadow(0 0 22px #bae6fd)'; };
  const release = () => { img.style.transform = ''; img.style.filter = ''; };
  return { box, img, press, sink, release, stopPulse: () => { try { pulse.cancel(); } catch (e) {} } };
}
// 押されるまでずっと待つ（勝手には押されない）。演出が打ち切られたら中断
// ★v11 パソコン：スペースキーで画面のボタンを押す（押し続け＝長押し）。いま押せるボタンを1つ登録しておく
function setSpaceTarget(el, { hold = false } = {}) {
  if (!el) { window.__spaceTarget = null; window.__btnC = ''; return; }
  window.__btnC = 'rainbow';     // 長押し・PUSHは、どれも大当り濃厚
  window.__spaceTarget = { el, down: () => el.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true })),
    up: hold ? () => window.dispatchEvent(new PointerEvent('pointerup')) : null };
}
function spWaitPress(box, token) {
  return new Promise((resolve, reject) => {
    let done = false;
    setSpaceTarget(box);
    const chk = setInterval(() => { if (!done && token !== seqToken) { done = true; clearInterval(chk); setSpaceTarget(null); reject('CANCELLED'); } }, 300);
    box.addEventListener('pointerdown', (ev) => { ev.preventDefault(); if (done) return; done = true; clearInterval(chk); setSpaceTarget(null); resolve(); }, { once: true });
  });
}

// PUSH：レムとエミリア。虹背景で鎖が軋む→ボタンがせり上がる→（押すまで待つ）→押すと衝撃波で弾ける→6000
async function playPushPremium(token) {
  const host = lcdFrame; if (!host) return;
  const wrap = spLayer(host);
  try {
    await spDarkFreeze(wrap, token, { freeze: 900, img: 'sp_push.jpg' });
    const sc = spScene(wrap, 'sp_push.jpg', 'PUSH!!', { bg: 'rainbow', frame: 'rainbow', glow: 'rgba(253,186,116,.9)', pad: '3% 3% 22%' });
    sc.root.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 90, fill: 'forwards' });
    sc.main.animate([{ transform: 'scale(1.35)', opacity: .2 }, { opacity: 1, offset: .12 }, { transform: 'scale(.97)', opacity: 1, offset: .55 }, { transform: 'scale(1)', opacity: 1 }], { duration: 900, easing: 'cubic-bezier(.2,.9,.2,1)', fill: 'forwards' });
    await wait(60, token);                               // 絵が映ってから光らせる（真っ白にしない）
    spImpact(host, wrap, '#fbbf24', { px: 8, flash: .45, sound: false }); try { StudioAudio.playFile('slam'); } catch (e) {}     // 落ちブルの音は、押した瞬間まで取っておく
    await wait(250, token);                              // ボタンは画像とほぼ同時に
    const jit = sc.main.animate([{ transform: 'translate(0,0) scale(1)' }, { transform: 'translate(-2px,1px) scale(1.012)' }, { transform: 'translate(2px,-1px) scale(1)' }, { transform: 'translate(-1px,-2px) scale(1.01)' }, { transform: 'translate(0,0) scale(1)' }], { duration: 260, iterations: Infinity });   // 鎖が軋む
    const b = spMakeButton(wrap, host, { label: 'PUSH', size: 0.42 });
    b.box.animate([{ opacity: 0, transform: 'translateX(-50%) translateY(60%) scale(.4)' }, { opacity: 1, transform: 'translateX(-50%) translateY(0) scale(1)' }], { duration: 520, easing: 'cubic-bezier(.2,1.4,.3,1)', fill: 'forwards' });
    try { StudioAudio.playGashan(); } catch (e) {}
    if (sc.sb) sc.sb.anim.playbackRate = 1.6;
    await spWaitPress(b.box, token);
    b.press(); try { jit.cancel(); } catch (e) {}
    try { StudioAudio.playFile('ban'); StudioAudio.playAtari(true); } catch (e) {}
    await wait(160, token);
    spImpact(host, wrap, '#7dd3fc', { sound: false, px: 10, hue: true });
    for (let i = 1; i <= 3; i++) setTimeout(() => { try { FxCanvas.spawnRing(i % 2 ? '#fde68a' : '#7dd3fc', 420, 11); FxCanvas.burstRainbow(40); } catch (e) {} }, i * 170);
    sc.main.animate([{ transform: 'scale(1)', filter: 'brightness(1) blur(0)', opacity: 1 }, { transform: 'scale(1.5)', filter: 'brightness(2.4) blur(5px)', opacity: 0 }], { duration: 800, easing: 'ease-in', fill: 'forwards' });
    b.box.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 600, delay: 250, fill: 'forwards' });
    await wait(850, token);
    spShow6000('PUSH');                               // そのまま6000画面へ
    await wait(120, token);
  } finally { wrap.remove(); }
  await sp6000Finale(token, 'PUSH', true);
}

// ボタン長押し：普通の1500と同じ入り（1500画面）→ 画面にヒビ → 「長押し」→ 押し続けると光が加速・ボタンが震える
//   → 押し切ると割れて6000（runGoldenPromotionSequence の crashType:'hold' から呼ばれる）。押さなければ進まない
async function spHoldChallenge(token) {
  const host = lcdFrame; if (!host) return;
  const wrap = spDiv(host, 'position:absolute;inset:0;z-index:58;overflow:hidden;pointer-events:auto;');
  let upHandler = null;
  try {
    // ヒビ→暗転気味に
    try { StudioAudio.playCrackNoise(); FxCanvas.spawnRedCracks(); } catch (e) {}
    spShake(host, 6);
    const nfOn = !!(window.NewFx && NewFx.isOn());     // ★プレビュー：絵をしっかり見せる・文字を本家風に・脳が震えるRUSHだけペテルギウス
    const veil = spDiv(wrap, `position:absolute;inset:0;z-index:1;background:${nfOn ? 'radial-gradient(circle at 50% 55%,rgba(0,0,0,.15),rgba(0,0,0,.6) 80%)' : 'radial-gradient(circle at 50% 55%,rgba(60,35,5,.55),rgba(0,0,0,.88) 75%)'};opacity:0;`);
    veil.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 500, fill: 'forwards' });
    await wait(700, token);
    try { FxCanvas.clearCracks(); } catch (e) {}
    const bgG = spDiv(wrap, 'z-index:2;opacity:0;', 'sp-goldbg');
    let holdLite = null;
    const nfH = nfOn && state.rushMode === 'brain' && NewFx.img('hold');
    const gsrc = nfH || SpImg.get('gold_bg.jpg'); if (gsrc) bgG.innerHTML = `<img src="${gsrc}" alt="">`;
    bgG.animate([{ opacity: 0 }, { opacity: nfH ? 1 : nfOn ? .8 : .55 }], { duration: 600, fill: 'forwards' });
    if (nfOn) {
      if (!nfH) bgG.style.filter = 'brightness(.45) saturate(.85)';     // 金の背景は最初に一度だけ暗くする
      holdLite = spDiv(wrap, 'position:absolute;inset:0;z-index:3;pointer-events:none;opacity:0;background:radial-gradient(ellipse at 50% 55%,rgba(255,240,190,.75),rgba(255,200,80,.25) 45%,transparent 75%);mix-blend-mode:screen;');
    }
    const sb = spSunburst(wrap, { tint: '253,224,71', speed: 16000, alpha: nfOn ? .1 : .28, z: 3 });
    spDiv(wrap, 'z-index:4;', 'sp-sparkle');
    // 「長押し」ロゴ風の文字
    const t = spDiv(wrap, `position:absolute;left:0;right:0;top:12%;text-align:center;z-index:10;line-height:1.2;`);
    const fs = Math.round((host.offsetWidth || 320) * 0.15);
    if (nfOn) t.innerHTML = `<div class="nf-hold-band" style="position:relative;top:auto;left:auto;right:auto;margin:0 -4%;"><div class="h1" style="font-size:${Math.round(fs * 1.1)}px">${NewFx.pz('長押し', 'gold')}</div><div class="h2" style="font-size:${Math.round(fs * .3)}px">${NewFx.pz('ボタンを押し続けろ!!', 'red')}</div></div>`;
    else t.innerHTML = `<div style="font-family:'Noto Serif JP','Hiragino Mincho ProN',serif;font-weight:900;font-size:${fs}px;letter-spacing:.08em;background:linear-gradient(180deg,#fff,#fde68a 45%,#d97706 55%,#fff7d1);-webkit-background-clip:text;background-clip:text;color:transparent;filter:drop-shadow(0 3px 0 #78350f) drop-shadow(0 0 14px rgba(251,191,36,.9));">長押し</div><div style="margin-top:4px;font-weight:900;font-size:${Math.round(fs * .3)}px;color:#fff7d1;text-shadow:0 0 8px #000,0 0 14px #f59e0b;">ボタンを押し続けろ!!</div>`;
    t.animate([{ transform: 'scale(2.2)', opacity: 0, filter: 'blur(6px)' }, { transform: 'scale(.95)', opacity: 1, filter: 'blur(0)', offset: .7 }, { transform: 'scale(1)', opacity: 1 }], { duration: 420, easing: 'ease-out', fill: 'forwards' });
    try { StudioAudio.playFile('slam'); } catch (e) {}
    spShake(host, 7);
    const b = spMakeButton(wrap, host, { label: '', size: 0.52 });
    b.box.style.bottom = '13%';
    b.box.animate([{ opacity: 0, transform: 'translateX(-50%) translateY(60%) scale(.5)' }, { opacity: 1, transform: 'translateX(-50%) translateY(0) scale(1)' }], { duration: 520, easing: 'cubic-bezier(.2,1.4,.3,1)', fill: 'forwards' });
    const gw = Math.round((host.offsetWidth || 320) * 0.66);
    const gauge = spDiv(wrap, `position:absolute;left:50%;bottom:6%;width:${gw}px;height:14px;transform:translateX(-50%);border:2px solid #fde68a;border-radius:9px;background:rgba(0,0,0,.65);z-index:12;overflow:hidden;box-shadow:0 0 12px rgba(251,191,36,.6);`);
    const bar = spDiv(gauge, 'height:100%;width:0%;background:linear-gradient(90deg,#38bdf8,#fde68a,#f472b6);');
    const NEED = 1500;
    await new Promise((resolve, reject) => {
      let prog = 0, down = false, last = performance.now(), ended = false, ringT = 0;
      const tick = (now) => {
        if (ended) return;
        const dt = now - last; last = now;
        if (token !== seqToken) { ended = true; reject('CANCELLED'); return; }
        if (down) prog += dt; else prog = Math.max(0, prog - dt * 0.5);
        const r = Math.min(1, prog / NEED);
        bar.style.width = (r * 100) + '%';
        sb.anim.playbackRate = 1 + r * 7; sb.el.style.opacity = String(nfOn ? .35 + r * .3 : .6 + r * .4);
        if (nfOn) { bgG.style.transform = `scale(${1 + r * .1})`; if (holdLite) holdLite.style.opacity = String(r * .55); }     // ★v17 毎フレームのぼかし・明るさ変更をやめた（スマホで背景が消えていた）
        if (down) {
          const amp = 1 + r * 5;
          b.img.style.transform = `translate(${(Math.random() - .5) * amp}px,${8 + (Math.random() - .5) * amp}%) scale(${1.03 + r * .03},${.9 + r * .04})`;
          b.img.style.filter = `brightness(${1.2 + r * .8}) drop-shadow(0 0 ${10 + r * 40}px rgba(253,224,71,.95))`;
          try { host.style.transform = `translate(${(Math.random() - .5) * amp * .8}px,${(Math.random() - .5) * amp * .8}px)`; } catch (e) {}
          ringT += dt; if (ringT > 420 - r * 250) { ringT = 0; try { FxCanvas.spawnRing('#fde68a', 200 + r * 200, 6); } catch (e) {} }
        }
        if (prog >= NEED) { ended = true; try { host.style.transform = ''; } catch (e) {} resolve(); return; }
        requestAnimationFrame(tick);
      };
      const dn = (ev) => { ev.preventDefault(); down = true; b.stopPulse(); try { StudioAudio.playSoftHeartbeat(); } catch (e) {} };
      upHandler = () => { down = false; b.release(); try { host.style.transform = ''; } catch (e) {} };
      b.box.addEventListener('pointerdown', dn); setSpaceTarget(b.box, { hold: true });
      window.addEventListener('pointerup', upHandler); window.addEventListener('pointercancel', upHandler);
      requestAnimationFrame(tick);
    });
    if (window.Fx2) Fx2.drop();
    const fl = spDiv(wrap, 'position:absolute;inset:0;background:#fff;z-index:30;opacity:0;');
    fl.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 160, fill: 'forwards' });
    await wait(170, token);
  } finally {
    if (upHandler) { window.removeEventListener('pointerup', upHandler); window.removeEventListener('pointercancel', upHandler); }
    setSpaceTarget(null);
    try { host.style.transform = ''; FxCanvas.clearCracks(); } catch (e) {}
    wrap.remove();
  }
}

// 最後のシ者（カヲル）：暗転→おめでとう（💍なし・無音）→（無音の間）→カヲル「助けが必要みたいだね」→次のカヲル「復活はいいね」(1文字ずつ)→そのまま6000ボーナス画面
//   額縁型の金縁（画像は縁の内側にぴったり。重ならない）を画面に固定し、画像だけが切り替わる。演出中はずっと無音
// ★金縁のエフェクト（貼り付け感を消す）：縁の金の部分だけを光が走る＋縁の上で星がきらめく＋外側の光の脈動
//   動きはすべて「移動・拡大・透明度」だけ（軽い）。縁の画像そのものを型にして、光が金の部分にだけ乗る
(function injectFrameFxCss() {
  const st = document.createElement('style');
  st.textContent = `
  .gfx { position:absolute; inset:0; pointer-events:none; }
  .gfx-sweep { position:absolute; inset:0; overflow:hidden; -webkit-mask-size:100% 100%; mask-size:100% 100%; -webkit-mask-repeat:no-repeat; mask-repeat:no-repeat; }
  .gfx-sweep i { position:absolute; top:-20%; bottom:-20%; left:-60%; width:45%; background:linear-gradient(100deg,transparent 0%,rgba(255,255,255,0) 20%,rgba(255,252,235,.95) 50%,rgba(255,255,255,0) 80%,transparent 100%); transform:skewX(-18deg); animation:gfxSweep 3.4s cubic-bezier(.4,0,.2,1) infinite; will-change:transform; }
  .gfx-sweep i.b { width:22%; animation-delay:1.7s; opacity:.7; }
  @keyframes gfxSweep { 0% { transform:translateX(0) skewX(-18deg); } 55%,100% { transform:translateX(420%) skewX(-18deg); } }
  .gfx-star { position:absolute; width:22px; height:22px; margin:-11px 0 0 -11px; opacity:0; will-change:transform,opacity;
    background: radial-gradient(circle,#fff 0 10%,rgba(255,244,200,.9) 16%,rgba(253,224,71,.35) 30%,transparent 48%),
      linear-gradient(0deg,transparent 47%,rgba(255,255,255,.95) 50%,transparent 53%), linear-gradient(90deg,transparent 47%,rgba(255,255,255,.95) 50%,transparent 53%);
    animation: gfxTwinkle 2.2s ease-in-out infinite; }
  @keyframes gfxTwinkle { 0%,100% { opacity:0; transform:scale(.2) rotate(0deg); } 45% { opacity:1; transform:scale(1.15) rotate(45deg); } 60% { opacity:.85; transform:scale(.9) rotate(60deg); } }
  .gfx-glow { position:absolute; inset:-3%; border-radius:6px; box-shadow:0 0 26px 6px rgba(253,224,71,.55), 0 0 60px 12px rgba(245,158,11,.35); animation:gfxGlow 2.4s ease-in-out infinite alternate; }
  @keyframes gfxGlow { from { opacity:.45; } to { opacity:1; } }
  /* 金のセリフ（縁と同じ金属っぽい金） */
  .gold-line { font-family:"Shippori Mincho","Noto Serif JP","Hiragino Mincho ProN","Yu Mincho",serif; font-weight:800; letter-spacing:.14em; line-height:1.5; white-space:nowrap;
    background: linear-gradient(180deg,#fffbe6 0%,#ffe9a8 22%,#f6c945 40%,#b07a12 52%,#ffe48a 64%,#e2a93a 82%,#8a5608 100%);
    -webkit-background-clip:text; background-clip:text; color:transparent; -webkit-text-stroke:.6px rgba(70,38,0,.85);
    filter: drop-shadow(0 2px 0 #2a1500) drop-shadow(0 0 6px rgba(255,214,90,.55)) drop-shadow(0 0 16px rgba(245,158,11,.35)); }
  `;
  document.head.appendChild(st);
})();
function spFrameFx(parent, frameSrc, z = 6, stars = 12, holeIns = null) {
  const root = spDiv(parent, `z-index:${z};opacity:0;`, 'gfx');
  const glow = spDiv(root, 'z-index:-1;', 'gfx-glow');
  const sw = spDiv(root, `-webkit-mask-image:url(${frameSrc});mask-image:url(${frameSrc});`, 'gfx-sweep');
  sw.innerHTML = '<i></i><i class="b"></i>';
  const H = holeIns || { l: 9, t: 16, r: 15, b: 16 };
  for (let i = 0; i < stars; i++) {   // 縁の帯の上（穴の外）にランダムに星
    let x, y; const side = i % 4;
    if (side === 0) { x = Math.random() * 100; y = Math.random() * H.t; }
    else if (side === 1) { x = Math.random() * 100; y = 100 - Math.random() * H.b; }
    else if (side === 2) { x = Math.random() * H.l; y = Math.random() * 100; }
    else { x = 100 - Math.random() * H.r; y = Math.random() * 100; }
    const s = spDiv(root, `left:${x}%;top:${y}%;animation-delay:${(Math.random() * 2.2).toFixed(2)}s;animation-duration:${(1.8 + Math.random() * 1.4).toFixed(2)}s;transform:scale(${(0.6 + Math.random() * 0.8).toFixed(2)});`, 'gfx-star');
  }
  return root;
}
// 最後のシ者（カヲル）：暗転→おめでとう（💍なし・無音）→（無音の間）
//   →① プラグスーツのカヲル君（暗闇からとてもゆっくり浮かび上がる）「助けが必要みたいだね」
//   →② 紫のカヲル君「まだラッシュは終わらないよ」 →③ 夕焼けのカヲル君「復活はいいね」 →そのまま6000ボーナス画面
//   金縁は画面に固定し、画像だけが入れ替わる。金縁の外は「今の画像を大きくぼかして暗くした背景」＋金の粒。セリフは金色で1文字ずつ。最後まで無音
async function playKaworuSequence(token, opts = {}) {
  // ★v11.1 槍のあと：長い暗転→カヲル君（ゆっくり）「助けが必要みたいだね」→「最後のシ者」→夕焼け「復活はいいね」→「おめでとう」
  //   →紫「まだラッシュは終わらないよ」→新しいカヲル君「おめでとう」→金の背景にダイヤの「6,000」
  const WCO = (typeof weddingCinemaOverlay !== 'undefined') ? weddingCinemaOverlay : null;
  const FILES = ['kaworu.jpg', 'kaworu2.jpg', 'kaworu_mid.jpg', 'kw_new.webp'];
  const pre = Promise.all(FILES.map(f => spLoad(f)));
  const preCards = Promise.all(['kw_title.webp', 'kw_omedeto.webp', 'gold_bg.jpg', 'kw_suit.webp'].map(f => spLoad(f)));
  // ★セリフは金文字の画像で（読めなかった時だけ文字）
  const LINE_IMG = { '助けが必要みたいだね': 'kwl_1.webp', '復活はいいね': 'kwl_2.webp', 'まだラッシュは終わらせないよ': 'kwl_3.webp', 'おめでとう': 'kwl_4.webp', 'RUSH復活': 'kw_rush.webp' };
  const lineImgs = {};
  const preLines = Promise.all(Object.entries(LINE_IMG).map(([k, f]) => spLoad(f).then(v => { lineImgs[k] = v; })));
  try { DiaNum.preload(); } catch (e) {}
  const fontP = kwFontReady('助けが必要みたいだね復活はいいねまだラッシュは終わらないよおめでとうRUSH復活6000');
  const wrap = document.createElement('div');
  wrap.style.cssText = 'position:fixed;inset:0;z-index:2100;overflow:hidden;background:#000;display:none;flex-direction:column;align-items:center;justify-content:center;';
  document.body.appendChild(wrap);
  try {
    try { BgmEngine.cut(); } catch (e) {}
    if (opts.onDark) {     // 槍から：真っ黒のまま引き継いで、長めの暗転
      wrap.style.display = 'flex'; document.body.dataset.fullcover = '1';
      try { opts.onDark(); } catch (e) {}
      await wait(3500, token);
    } else if (typeof window.playWeddingLeadIn === 'function') { await window.playWeddingLeadIn(token, { kaworu: true }); }
    const srcs = await pre; const cards = await preCards; await fontP; await preLines;
    await Promise.all(srcs.map(s => SpBlur.make(s)));
    wrap.style.display = 'flex'; document.body.dataset.fullcover = '1';
    if (!opts.onDark) await wait(2600, token);
    const bgs = srcs.map(s => SpBlur.layer(wrap, s, 'z-index:0;opacity:0;'));
    const dim = spDiv(wrap, 'position:absolute;inset:0;z-index:1;pointer-events:none;opacity:0;background:radial-gradient(ellipse at 50% 45%,rgba(0,0,0,.45) 0%,rgba(0,0,0,.7) 55%,rgba(0,0,0,.95) 100%);');
    const spk = spDiv(wrap, 'z-index:1;opacity:0;', 'sp-sparkle b');
    const box = spDiv(wrap, 'position:relative;z-index:2;width:min(100vw,calc(58dvh * 1200 / 896));aspect-ratio:1200/896;flex:none;');
    const hole = spDiv(box, 'position:absolute;inset:0;z-index:2;overflow:hidden;background:#000;');
    const mk = (src, pos) => { const d = spDiv(hole, 'position:absolute;inset:0;opacity:0;'); d.innerHTML = src ? `<img src="${src}" alt="" style="width:100%;height:100%;object-fit:cover;object-position:${pos || '50% 50%'};display:block;">` : '<div style="width:100%;height:100%;background:#111"></div>'; return d; };
    const ims = srcs.map((s, i) => mk(s, i === 3 ? '50% 22%' : ''));
    const shade = spDiv(hole, 'position:absolute;inset:0;z-index:3;background:#000;opacity:1;pointer-events:none;');
    spDiv(hole, 'position:absolute;inset:0;z-index:4;pointer-events:none;box-shadow:inset 0 0 30px 8px rgba(0,0,0,.55);');
    const cap = spDiv(wrap, 'position:relative;z-index:2;margin-top:3dvh;min-height:9dvh;padding:0 3vw;text-align:center;font-size:min(6.8vw,30px);');
    const capStars = spDiv(wrap, 'position:relative;z-index:3;height:0;width:100%;pointer-events:none;');
    const fit = () => { cap.style.fontSize = 'min(6.8vw,30px)'; const max = wrap.clientWidth * 0.94; if (cap.scrollWidth > max) cap.style.fontSize = (parseFloat(getComputedStyle(cap).fontSize) * max / cap.scrollWidth) + 'px'; };
    const stars = () => {     // セリフのまわりにキラキラ
      capStars.innerHTML = '';
      const r = (cap.firstChild || cap).getBoundingClientRect(), w0 = wrap.getBoundingClientRect();
      for (let i = 0; i < 7; i++) { const st = document.createElement('i'); st.className = 'kw-star'; st.style.left = (r.left - w0.left + Math.random() * r.width) + 'px'; st.style.top = (r.top - capStars.getBoundingClientRect().top + r.height * (.15 + Math.random() * .6)) + 'px'; st.style.animationDelay = (Math.random() * 1.6).toFixed(2) + 's'; capStars.appendChild(st); }
    };
    const say = async (t, ms) => {
      cap.style.opacity = '1'; capStars.style.opacity = '1';
      const src = lineImgs[t];
      if (src) {     // 画像：左から右へスーッと出る→光の筋
        cap.innerHTML = `<div style="position:relative;display:inline-block;max-width:94vw"><img src="${src}" alt="" style="display:block;height:min(7.8vw,37px);width:auto;max-width:94vw;object-fit:contain;filter:drop-shadow(0 3px 6px rgba(0,0,0,.7))"></div>`;
        const box = cap.firstChild, im = box.firstChild;
        const dur = Math.min(1800, Math.max(700, [...t].length * ms * .75));
        im.animate([{ clipPath: 'inset(0 100% 0 0)', filter: 'brightness(2.2) drop-shadow(0 3px 6px rgba(0,0,0,.7))' }, { clipPath: 'inset(0 0 0 0)', filter: 'brightness(1) drop-shadow(0 3px 6px rgba(0,0,0,.7))' }], { duration: dur, easing: 'linear', fill: 'forwards' });
        await wait(dur, token);
        const sh = document.createElement('div');
        sh.style.cssText = `position:absolute;inset:0;pointer-events:none;mix-blend-mode:screen;background:linear-gradient(105deg,transparent 40%,rgba(255,255,255,.9) 50%,transparent 60%);background-size:250% 100%;background-repeat:no-repeat;animation:kwShine 2.4s linear infinite;-webkit-mask:url(${src}) center/contain no-repeat;mask:url(${src}) center/contain no-repeat;`;
        box.appendChild(sh);
      } else {
        cap.innerHTML = `<span class="kw-line">${kwText(t)}</span>`; fit(); const ln = cap.firstChild; let cur = ''; for (const ch of t) { cur += ch; ln.innerHTML = kwText(cur); await wait(ms, token); }
      }
      stars();
    };
    let cur = -1;
    const showImg = async (i, line, ms, { first = false } = {}) => {
      if (first) {     // 暗闇からとてもゆっくり浮かび上がる
        const SLOW = 7600, ease = 'cubic-bezier(.45,0,.25,1)';
        ims[i].style.opacity = '1';
        ims[i].firstChild && ims[i].firstChild.animate([{ transform: 'scale(1.16)' }, { transform: 'scale(1.03)' }], { duration: SLOW + 8000, easing: 'cubic-bezier(.3,.1,.3,1)', fill: 'forwards' });
        shade.animate([{ opacity: 1 }, { opacity: .82, offset: .45 }, { opacity: 0 }], { duration: SLOW, easing: ease, fill: 'forwards' });
        [bgs[i], dim, spk].forEach((el) => el && el.animate([{ opacity: 0 }, { opacity: 0, offset: .25 }, { opacity: .85, offset: .8 }, { opacity: 1 }], { duration: SLOW, easing: ease, fill: 'forwards' }));   // 背景も一緒になじませる
        await wait(SLOW + 500, token);
      } else {
        cap.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 500, fill: 'forwards' }); capStars.innerHTML = '';
        if (cur >= 0) { ims[cur].animate([{ opacity: 1 }, { opacity: 0 }], { duration: 1600, fill: 'forwards' }); if (bgs[cur]) bgs[cur].animate([{ opacity: 1 }, { opacity: 0 }], { duration: 1800, fill: 'forwards' }); }
        shade.style.opacity = '0';
        ims[i].style.opacity = '0';
        ims[i].animate([{ opacity: 0, transform: 'scale(1.0)' }, { opacity: 1, transform: 'scale(1.04)' }], { duration: 2600, easing: 'ease-out', fill: 'forwards' });
        ims[i].firstChild && ims[i].firstChild.animate([{ transform: 'scale(1) translateY(0)' }, { transform: 'scale(1.09) translateY(-1.5%)' }], { duration: 14000, easing: 'linear', fill: 'forwards' });
        [bgs[i], dim, spk].forEach((el) => el && el.animate([{ opacity: el === bgs[i] ? 0 : 1 }, { opacity: 1 }], { duration: 1800, fill: 'forwards' }));
        await wait(2000, token);
      }
      cur = i;
      cap.getAnimations().forEach(a => a.cancel());
      await say(line, ms);
    };
    // 文字の画像（「最後のシ者」「おめでとう」）：黒い画面に明滅して出る
    const card = async (src, hold) => {
      cap.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 400, fill: 'forwards' });
      const cv = spDiv(wrap, 'position:absolute;inset:0;z-index:20;background:#000;display:flex;align-items:center;justify-content:center;opacity:0;');
      cv.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 700, fill: 'forwards' });
      await wait(900, token);
      if (cur >= 0) {     // 文字の画像のうしろで前の画像を消しておく（次の画像は黒から出る）
        [ims[cur], bgs[cur]].forEach(el => { if (!el) return; el.getAnimations().forEach(a => a.cancel()); el.style.opacity = '0'; });
        cur = -1;
      }
      capStars.innerHTML = ''; cap.innerHTML = '';
      if (src) {
        const im = document.createElement('img'); im.src = src; im.alt = '';
        im.style.cssText = 'max-width:96vw;max-height:78dvh;width:min(96vw,calc(78dvh * 4 / 3));object-fit:contain;display:block;opacity:0;';
        cv.appendChild(im);
        im.animate([{ opacity: 0, offset: 0 }, { opacity: 1, offset: .1 }, { opacity: 0, offset: .18 }, { opacity: 1, offset: .26 }, { opacity: 0, offset: .3 }, { opacity: 1, offset: .36 }, { opacity: 1, offset: 1 }], { duration: 600, fill: 'forwards' });
      }
      await wait(hold, token);
      cv.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 600, fill: 'forwards' });
      setTimeout(() => cv.remove(), 650);
      await wait(300, token);
    };
    await showImg(0, '助けが必要みたいだね', 210, { first: true });
    await wait(2600, token);
    await card(cards[0], 2600);
    await showImg(1, '復活はいいね', 300);
    await wait(2400, token);
    await card(cards[1], 2200);
    await showImg(2, 'まだラッシュは終わらせないよ', 190);
    await wait(2600, token);
    await showImg(3, 'おめでとう', 260);
    await wait(2400, token);
    // 金の背景に、ダイヤの数字で大きく「6,000」
    const fl = spDiv(wrap, 'position:absolute;inset:0;background:#fff;z-index:50;opacity:0;');
    fl.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 160, fill: 'forwards' });
    await wait(180, token);
    // 金の背景 → 星空のカヲル君 → 真ん中にダイヤの「6,000」（3段）
    const g = spDiv(wrap, `position:absolute;inset:0;z-index:40;overflow:hidden;background:${cards[2] ? `#b8860b url(${cards[2]}) center/cover no-repeat` : 'linear-gradient(135deg,#fde68a,#b45309,#fef3c7,#a16207)'};`);
    spDiv(g, 'position:absolute;inset:-20%;background:repeating-conic-gradient(from 0deg at 50% 50%,rgba(255,255,255,.22) 0 6deg,transparent 6deg 18deg);mix-blend-mode:overlay;animation:kwRays 14s linear infinite;pointer-events:none;');
    spDiv(g, 'position:absolute;inset:0;background:radial-gradient(ellipse at 50% 50%,rgba(255,255,255,.35),transparent 60%,rgba(80,40,0,.5));pointer-events:none;');
    const suitSrc = cards[3];
    const suit = spDiv(g, 'position:absolute;left:50%;top:50%;height:min(84dvh,calc(92vw * 1024 / 724));aspect-ratio:724/1024;transform:translate(-50%,-50%);z-index:1;border-radius:14px;overflow:hidden;box-shadow:0 0 0 3px rgba(255,236,170,.95),0 0 0 7px rgba(140,90,10,.9),0 0 40px 10px rgba(255,215,100,.75),0 18px 40px rgba(0,0,0,.6);');
    if (suitSrc) suit.innerHTML = `<img src="${suitSrc}" alt="" style="width:100%;height:100%;object-fit:cover;display:block">`;
    suit.animate([{ opacity: 0, transform: 'translate(-50%,-50%) scale(1.12)' }, { opacity: 1, transform: 'translate(-50%,-50%) scale(1)' }], { duration: 900, easing: 'cubic-bezier(.2,.8,.2,1)', fill: 'forwards' });
    spDiv(g, 'z-index:2;', 'sp-sparkle'); spDiv(g, 'z-index:2;', 'sp-sparkle b');
    { let d = ''; for (let i = 0; i < 22; i++) { const z = 3 + Math.random() * 5; d += `<i class="aya-dust" style="left:${Math.random() * 100}%;width:${z}px;height:${z}px;--dx:${(Math.random() - .5) * 80}px;animation-duration:${5 + Math.random() * 5}s;animation-delay:${-Math.random() * 8}s;background:radial-gradient(circle,#fff,rgba(253,224,71,.9) 45%,transparent 72%)"></i>`; }
      spDiv(g, 'position:absolute;inset:0;z-index:2;pointer-events:none;overflow:hidden;').innerHTML = d; }
    // 「RUSH復活」（手の少し下）と「6000」（その下）
    const rays = spDiv(g, 'position:absolute;left:50%;top:72%;width:150vmax;height:150vmax;margin:-75vmax 0 0 -75vmax;z-index:2;pointer-events:none;opacity:0;background:repeating-conic-gradient(from 0deg,rgba(255,250,210,.55) 0 5deg,transparent 5deg 15deg);-webkit-mask-image:radial-gradient(circle,#000 0,rgba(0,0,0,.6) 18%,transparent 45%);mask-image:radial-gradient(circle,#000 0,rgba(0,0,0,.6) 18%,transparent 45%);animation:kwRays 10s linear infinite;');
    const rush = spDiv(g, 'position:absolute;left:0;right:0;top:57%;z-index:3;text-align:center;opacity:0;');
    rush.innerHTML = lineImgs['RUSH復活'] ? `<img src="${lineImgs['RUSH復活']}" alt="RUSH復活" style="display:inline-block;height:min(19vw,96px);width:auto;max-width:90vw;filter:drop-shadow(0 4px 8px rgba(0,0,0,.7)) drop-shadow(0 0 14px rgba(255,220,120,.7))">` : `<span class="kw-line kw-rush">${kwText('RUSH復活')}</span>`;
    const num = spDiv(g, 'position:absolute;left:0;right:0;top:66%;z-index:3;display:flex;justify-content:center;perspective:600px;filter:drop-shadow(0 0 14px rgba(255,255,255,.8)) drop-shadow(0 0 30px rgba(255,215,90,.75));');
    const dh = DiaNum.html(6000, 'min(26vw,170px)', '', true);
    num.innerHTML = dh || `<span class="kw-line" style="font-size:min(26vw,170px)">${kwText('6000')}</span>`;
    const digs = [...num.querySelectorAll('.dia-num img')];
    const dn = num.querySelector('.dia-num'); if (dn) dn.classList.remove('dia-shine');
    digs.forEach(im => { im.style.opacity = '0'; });
    fl.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 700, fill: 'forwards' });
    delete document.body.dataset.fullcover;
    try { StudioAudio.playFile('ban'); } catch (e) {}
    await wait(700, token);
    // 奥から手前へ：1文字ずつ少しずらして飛び出す
    const FLY = 620, STEP = 140;
    (digs.length ? digs : [num]).forEach((im, i) => {
      im.style.opacity = '';
      im.animate([{ transform: 'translateZ(-1400px) rotateX(35deg)', opacity: 0, filter: 'blur(8px) brightness(3)' }, { transform: 'translateZ(-200px) rotateX(10deg)', opacity: 1, filter: 'blur(2px) brightness(2)', offset: .6 }, { transform: 'translateZ(60px) rotateX(0)', filter: 'blur(0) brightness(1.5)', offset: .85 }, { transform: 'translateZ(0) rotateX(0)', opacity: 1, filter: 'blur(0) brightness(1)' }],
        { duration: FLY, delay: i * STEP, easing: 'cubic-bezier(.2,.8,.25,1)', fill: 'backwards' });
    });
    const land = FLY + STEP * Math.max(0, digs.length - 1);
    await wait(land - 60, token);
    // 着地：白いフラッシュ・揺れ・金の粒・光の輪・放射の光・「RUSH復活」
    { const f2 = spDiv(g, 'position:absolute;inset:0;z-index:5;background:#fff;pointer-events:none;'); f2.animate([{ opacity: .95 }, { opacity: 0 }], { duration: 550, fill: 'forwards' }); setTimeout(() => f2.remove(), 600); }
    g.animate([{ transform: 'translate(0,0)' }, { transform: 'translate(-12px,8px)' }, { transform: 'translate(10px,-8px)' }, { transform: 'translate(-6px,-5px)' }, { transform: 'translate(3px,3px)' }, { transform: 'translate(0,0)' }], { duration: 420 });
    rays.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 500, fill: 'forwards' });
    for (let k = 0; k < 2; k++) { const ring = spDiv(g, 'position:absolute;left:50%;top:72%;width:60px;height:60px;margin:-30px 0 0 -30px;border-radius:50%;z-index:4;pointer-events:none;border:4px solid rgba(255,245,200,.95);box-shadow:0 0 20px rgba(255,220,100,.9),inset 0 0 14px rgba(255,220,100,.8);'); ring.animate([{ transform: 'scale(.3)', opacity: 1 }, { transform: 'scale(14)', opacity: 0 }], { duration: 900 + k * 250, delay: k * 140, easing: 'cubic-bezier(.1,.7,.3,1)', fill: 'forwards' }); }
    rush.animate([{ opacity: 0, transform: 'scale(1.8)', filter: 'brightness(3) blur(4px)' }, { opacity: 1, transform: 'scale(.95)', filter: 'brightness(1.4) blur(0)', offset: .6 }, { opacity: 1, transform: 'scale(1)', filter: 'brightness(1)' }], { duration: 600, easing: 'cubic-bezier(.2,.9,.3,1)', fill: 'forwards' });
    try { StudioAudio.play6000Fanfare(true); setAmbientBg('rainbow'); setSunburst(true); triggerLamp('rainbow', '6,000!!'); FxCanvas.burstRainbow(90); FxCanvas.burstGold(80); FxCanvas.spawnRing('#fde68a', 340, 10); } catch (e) {}
    setTimeout(() => { try { FxCanvas.burstGold(60); } catch (e) {} }, 700);
    // そのあと：数字がゆっくり脈打ち、光の筋が流れる
    if (dn) { dn.classList.add('dia-shine'); dn.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.05)' }, { transform: 'scale(1)' }], { duration: 1200, iterations: Infinity, easing: 'ease-in-out' }); }
    await wait(3800, token);
  } finally {
    delete document.body.dataset.fullcover;
    wrap.remove();
    if (WCO) { WCO.classList.add('hidden'); WCO.innerHTML = ''; }
  }
}

// ★称号獲得の表示（演出が終わってから。2つまでは1つずつ、3つ以上はまとめて1枚）
const TitlePop = (() => {
  let q = [], busy = false;
  const esc = (s) => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  function card(html, secret, ms) {
    return new Promise(res => {
      const el = document.createElement('div'); el.className = 'ttl-pop' + (secret ? ' secret' : ''); el.innerHTML = html; document.body.appendChild(el);
      el.animate([{ transform: 'translate(-50%,-140%)', opacity: 0 }, { transform: 'translate(-50%,8%)', opacity: 1, offset: .7 }, { transform: 'translate(-50%,0)', opacity: 1 }], { duration: 480, easing: 'cubic-bezier(.2,.9,.3,1)', fill: 'forwards' });
      try { StudioAudio.playTitle(secret); FxCanvas.burstGold(30); if (secret) FxCanvas.burstRainbow(40); } catch (e) {}
      let closed = false;
      const close = () => { if (closed) return; closed = true; el.animate([{ opacity: 1, transform: 'translate(-50%,0)' }, { opacity: 0, transform: 'translate(-50%,-60%)' }], { duration: 320, fill: 'forwards' }); setTimeout(() => { el.remove(); res(); }, 330); };
      el.addEventListener('click', close); setTimeout(close, ms);
    });
  }
  async function run() {
    if (busy) return; busy = true;
    try {
      while (q.length) {
        const list = q.splice(0, q.length);
        if (list.length <= 2) {
          for (const t of list) {
            const sec = !!t.secret;
            const bk = t.book === 'tower' ? `<div class="d" style="color:#fde68a;font-weight:900">頂への道 +1${t.left ? `（あと${t.left}個）` : '（頂に到達!!）'}</div>` : t.book === 'yari' ? '<div class="d" style="color:#fca5a5;font-weight:900">やりこみ称号</div>' : '';
            await card(`<div class="h">${sec ? '隠し称号 解放' : '称号獲得'}</div><div class="n ${sec ? 'rainbow-grad-text' : ''}">${esc(t.n)}</div><div class="d">${esc(t.d)}</div>${bk}`, sec, sec ? 4200 : 3000);
          }
        } else {
          const anySec = list.some(t => t.secret);
          const rows = list.slice(0, 8).map(t => `<div class="row"><span class="${t.secret ? 'rainbow-grad-text' : ''}">${esc(t.n)}</span></div>`).join('') + (list.length > 8 ? `<div class="d">ほか ${list.length - 8} 個</div>` : '');
          const nT = list.filter(t => t.book === 'tower').length, lastT = list.filter(t => t.book === 'tower').slice(-1)[0];
          await card(`<div class="h">称号を ${list.length} 個獲得!!</div><div style="margin-top:4px">${rows}</div>${nT ? `<div class="d" style="color:#fde68a;font-weight:900">頂への道 +${nT}${lastT && lastT.left ? `（あと${lastT.left}個）` : ''}</div>` : ''}<div class="d">タップで閉じる／台データの「称号」タブで確認</div>`, anySec, 5200);
        }
      }
    } finally { busy = false; }
  }
  return { push(list) { if (!list || !list.length) return; q.push(...list); run(); } };
})();

// -------------------------------------------------------------------------
// 12. 引き裂き・ガラス割れ・残保留V-STOCK告知
// -------------------------------------------------------------------------
function firePhysicalSplitSlash() {
  const beam = document.createElement('div'); beam.className = 'h-slash-beam';
  const pT = document.createElement('div'); pT.className = 'split-panel-top';
  const pB = document.createElement('div'); pB.className = 'split-panel-bottom';
  slashHost.appendChild(pT); slashHost.appendChild(pB); slashHost.appendChild(beam);
  setPageMegaShake(true); fireGlobalRainbowFlash();
  FxCanvas.spawnRing('#fef08a', 360, 11); FxCanvas.spawnRing('#ef4444', 280, 9);
  FxCanvas.spawnLightning('#fef08a', 5); FxCanvas.burstRainbow(64); FxCanvas.burstFlames(36);
  setTimeout(() => { beam.remove(); pT.remove(); pB.remove(); setPageMegaShake(false); }, 820);
}

async function playGlassShatterFail(token) {
  BgmEngine.cut();
  StudioAudio.playGlassBreak();
  const hb = window.Fx2 && Fx2.hibi(lcdFrame, { hold: 850 });
  if (!hb) FxCanvas.triggerGlassShatter();
  lcdFrame.classList.add('shake-burst');
  if (hb) await wait(560, token);
  await wait(760, token);
  lcdFrame.classList.remove('shake-burst');
}

async function playVStockNotice({ isRed = false, token = seqToken } = {}) {
  const bg = isRed ? Assets.getVStock('bg1500') : Assets.getVStock('bg300');
  const vImg = isRed ? Assets.getVStock('v1500') : Assets.getVStock('v300');
  if (!slashHost) return;
  try {
    StudioAudio.playVImpact(isRed);
    triggerLamp(isRed ? 'red' : 'rem', isRed ? '赤V-STOCK!!' : '青V-STOCK!!');
    slashHost.innerHTML = `
      <div class="absolute inset-0 z-30 flex flex-col items-center justify-center overflow-hidden bg-black/90 pl-5">
        ${bg ? `<img src="${bg}" class="absolute inset-0 w-full h-full object-cover opacity-92" alt="">` : ''}
        <div class="relative z-10 flex flex-col items-center justify-center">
          ${vImg
            ? `<img src="${vImg}" class="bonus-v-big drop-shadow-[0_0_28px_rgba(254,240,138,0.95)]" alt="V-STOCK">`
            : `<div class="text-7xl font-black ${isRed ? 'crimson-grad-text' : 'cyan-grad-text'} bonus-v-slam">V</div>`}
          <div class="mt-1 px-3.5 py-0.5 rounded-full bg-black/85 border-2 ${isRed ? 'border-amber-300 text-amber-200' : 'border-sky-300 text-sky-200'} text-xs font-black tracking-[0.14em] pop-in">
            ${isRed ? '1,500以上' : '300以上'}
          </div>
        </div>
      </div>
    `;
    fireVImpactShake();
    if (isRed) FxCanvas.burstFlames(44); else FxCanvas.spawnRing('#38bdf8', 300, 9);
    await wait(960, token);
    lcdFrame.classList.remove('shake-burst');
  } finally {
    slashHost.innerHTML = '';
  }
}

function fireDropCrash(fakeTitle = '') {
  const panel = document.createElement('div'); panel.className = 'drop-crash-panel';
  panel.innerHTML = `<div class="text-2xl sm:text-3xl font-black text-slate-200">${fakeTitle}</div>`;
  slashHost.appendChild(panel); setPageMegaShake(true); fireGlobalRainbowFlash();
  FxCanvas.spawnRing('#fef08a', 360, 11); FxCanvas.burstRainbow(64);
  setTimeout(() => { panel.remove(); setPageMegaShake(false); }, 860);
}
function fireShatterFly() {
  const configs = [
    { l: '0%', t: '0%', w: '34%', h: '51%', tx: '-140%', ty: '-120%', rot: '-52deg' },
    { l: '33%', t: '0%', w: '34%', h: '51%', tx: '10%', ty: '-150%', rot: '28deg' },
    { l: '66%', t: '0%', w: '35%', h: '51%', tx: '145%', ty: '-115%', rot: '58deg' },
    { l: '0%', t: '50%', w: '34%', h: '51%', tx: '-145%', ty: '125%', rot: '-44deg' },
    { l: '33%', t: '50%', w: '34%', h: '51%', tx: '-12%', ty: '155%', rot: '-26deg' },
    { l: '66%', t: '50%', w: '35%', h: '51%', tx: '140%', ty: '130%', rot: '48deg' }
  ];
  const nodes = configs.map(c => {
    const d = document.createElement('div'); d.className = 'shatter-shard';
    d.style.left = c.l; d.style.top = c.t; d.style.width = c.w; d.style.height = c.h;
    d.style.setProperty('--tx', c.tx); d.style.setProperty('--ty', c.ty); d.style.setProperty('--rot', c.rot);
    slashHost.appendChild(d); return d;
  });
  setPageMegaShake(true); lcdFrame.classList.add('fx-rgb-glitch'); fireGlobalRainbowFlash();
  FxCanvas.spawnLightning('#fef08a', 5); FxCanvas.burstRainbow(68);
  setTimeout(() => { nodes.forEach(n => n.remove()); lcdFrame.classList.remove('fx-rgb-glitch'); setPageMegaShake(false); }, 880);
}
function fireMegaQuakeBrainBreak() {
  setPageMegaShake(true); lcdFrame.classList.add('fx-rgb-glitch'); fireGlobalRainbowFlash();
  FxCanvas.spawnRing('#ef4444', 360, 12); FxCanvas.spawnRing('#fef08a', 290, 9);
  FxCanvas.spawnLightning('#fef08a', 6); FxCanvas.burstRainbow(72); FxCanvas.burstFlames(42);
  setTimeout(() => { lcdFrame.classList.remove('fx-rgb-glitch'); setPageMegaShake(false); }, 1050);
}

// -------------------------------------------------------------------------
// 13. 🧠 脳が震えるRUSH / 💙 レム告知 / 🔥 鬼がかりRUSH 演出群
// -------------------------------------------------------------------------
function fireBrainEvoFlash() { brainEvoFlash.classList.remove('flash-fire'); void brainEvoFlash.offsetWidth; brainEvoFlash.classList.add('flash-fire'); }
const PETE_IDLE = 'cut_pete_idle.webp'; LoadQ.add(3, PETE_IDLE);
function setBrainPeteLevel(lv = 0, { withFlash = false } = {}) {
  const src = Assets.getPeteFrame(lv); if (!src) return;
  const idx = Math.max(0, Math.min(5, lv));
  try { brainRushStage.dataset.lv = idx; } catch (e) {}
  const prevSlot = brainPeteSlot, nextSlot = 1 - brainPeteSlot;
  if (withFlash) fireBrainEvoFlash();
  brainPeteImgs[nextSlot].src = idx === 0 ? PETE_IDLE : src;    // ★v18.00 待機中の絵は、紫の光まで描き込んだもの（光の計算を毎コマしない）
  brainPetePositions[nextSlot].className = 'brain-pete-pos' + (idx >= 4 ? ' pete-cover-pos' : '');
  brainPeteImgs[nextSlot].className = 'brain-pete-img' + (idx >= 4 ? ' pete-cover-img' : '');
  void brainPeteImgs[nextSlot].offsetWidth;
  brainPetePositions[prevSlot].classList.remove('pete-shown'); brainPeteImgs[prevSlot].classList.remove('pete-breath', 'pete-punch');
  brainPetePositions[nextSlot].classList.add('pete-shown'); brainPeteImgs[nextSlot].classList.add(...(idx === 0 ? ['pete-breath', 'pete-baked'] : ['pete-punch']));
  brainPeteSlot = nextSlot;
}
function setBrainTextSwarm(lv = 0, { isGoldButtonGa = false, customWord = null } = {}) {
  brainTextSwarm.innerHTML = '';
  if (lv <= 0 && !customWord) return;
  const word = customWord || (isGoldButtonGa ? 'ボタンが' : '脳が');
  const cls = isGoldButtonGa ? 'noga-word noga-gold' : (lv >= 4 ? 'noga-word noga-hot' : 'noga-word');
  const layouts = {
    1: [{ x: '10%', y: '34%', sz: 26, rot: '-16deg', sc: 1.0 }, { x: '68%', y: '44%', sz: 24, rot: '14deg', sc: 0.95 }],
    2: [{ x: '9%', y: '30%', sz: 32, rot: '-18deg', sc: 1.0 }, { x: '66%', y: '52%', sz: 34, rot: '16deg', sc: 1.05 }, { x: '14%', y: '62%', sz: 22, rot: '-10deg', sc: 0.95 }],
    3: [{ x: '10%', y: '24%', sz: 46, rot: '-14deg', sc: 1.05 }, { x: '64%', y: '28%', sz: 34, rot: '18deg', sc: 1.0 }, { x: '62%', y: '60%', sz: 38, rot: '-12deg', sc: 1.0 }, { x: '10%', y: '64%', sz: 28, rot: '12deg', sc: 0.95 }],
    4: [{ x: '8%', y: '20%', sz: 50, rot: '-18deg', sc: 1.08 }, { x: '60%', y: '22%', sz: 44, rot: '16deg', sc: 1.05 }, { x: '8%', y: '54%', sz: 42, rot: '12deg', sc: 1.05 }, { x: '62%', y: '56%', sz: 48, rot: '-16deg', sc: 1.08 }, { x: '30%', y: '18%', sz: 28, rot: '8deg', sc: 0.95 }],
    5: [{ x: '8%', y: '16%', sz: 54, rot: '-18deg', sc: 1.12 }, { x: '56%', y: '16%', sz: 52, rot: '16deg', sc: 1.12 }, { x: '8%', y: '46%', sz: 50, rot: '14deg', sc: 1.08 }, { x: '60%', y: '48%', sz: 52, rot: '-15deg', sc: 1.10 }, { x: '10%', y: '70%', sz: 38, rot: '-10deg', sc: 1.02 }, { x: '64%', y: '70%', sz: 40, rot: '12deg', sc: 1.04 }]
  };
  const items = layouts[Math.min(5, Math.max(1, lv))] || layouts[3];
  items.forEach((it, idx) => {
    const el = document.createElement('div'); el.className = cls; el.textContent = word;
    el.style.left = it.x; el.style.top = it.y; el.style.fontSize = `${it.sz}px`;
    el.style.setProperty('--rot', it.rot); el.style.setProperty('--sc', it.sc);
    el.style.animationDelay = `${idx * 0.025}s, ${0.18 + idx * 0.025}s`;
    brainTextSwarm.appendChild(el);
  });
}

// 脳が煽るときの音：心音を段階的に速く・強くする（当たり確定の音とは別。控えめ）
function brainThrob(lv) {
  const beats = lv >= 5 ? 3 : lv === 4 ? 2 : 1, gap = lv >= 5 ? 230 : 330;
  for (let i = 0; i < beats; i++) setTimeout(() => { try { if (!brainRushStage.classList.contains('hidden')) StudioAudio.playSoftHeartbeat(); } catch (e) {} }, i * gap);
}

async function playBrainModeSequence({ isHit, is6000, bonusType, isHands = false, custOchiburu = true, forceTargetLv = null, plan = null, ochi = false, token }) {
  brainRushStage.classList.remove('hidden');
  const fFuru = (typeof DevForce !== 'undefined' && TestMode.active && DevForce.furu); if (fFuru) DevForce.furu = false;   // テスト専用
  const isShakeReserve = isHit && (fFuru || Math.random() < 0.18);
  // plan あり：6000でも「そのまま6000」以外は、本物の1500／300と同じ煽り・同じ音にそろえる
  const planDirect = plan && is6000 ? plan.kind === 'direct' : null;
  const lookLike6000 = is6000 && planDirect !== false;
  const winDig = isHit ? ((plan && is6000) ? plan.dig : pickRushRuleDigit(bonusType || (is6000 ? 'BONUS_6000' : 'BONUS_1500'), true)) : null;

  let targetLv;
  if (forceTargetLv !== null) targetLv = forceTargetLv;
  else if (isHit) {
    if (lookLike6000) targetLv = Math.random() < 0.58 ? 5 : Math.random() < 0.90 ? 4 : 3;
    else targetLv = Math.random() < 0.34 ? 5 : Math.random() < 0.72 ? 4 : Math.random() < 0.92 ? 3 : 2;
  } else {
    const r = Math.random();
    targetLv = r < 0.45 ? 1 : r < 0.85 ? 2 : r < 0.97 ? 3 : 4;     // ★v19 長い煽りは当たりに寄せる
  }

  const doJumpFrom1 = (targetLv >= 3) && (Math.random() < 0.42);
  const isButtonGa = (isHit && lookLike6000 && Math.random() < 0.48);

  updateReserveSlots('BRAIN', isHands ? 'HANDS' : isShakeReserve ? 'HIT' : 'NOGA');
  if (isHands) FxCanvas.spawnPurpleHands(30);

  if (doJumpFrom1) {
    setBrainPeteLevel(1, { withFlash: true }); setBrainTextSwarm(1, { isGoldButtonGa: false });
    setBrainButtonState('weak', 'purple'); brainThrob(1);
    await wait(420, token);
  }
  // 小さな図柄：Lv3以上の煽りでは、横が揃いかけの「テンパイ風」になる（ハズレでも出る。0/7はハズレに出ない）
  if (targetLv >= 3 && Math.random() < 0.7) {      // 当たり・ハズレで同じ確率（図柄は「おまけ」。当たりの手がかりはペテルギウスの煽りが主）
    const td = isHit ? winDig : pickMissTenpaiDigit();
    setBrainReels(td, (td % 8) + 1, td, { tenpaiSide: true });
  } else setBrainReels(...randomBrainTriple());

  setBrainPeteLevel(targetLv, { withFlash: true });
  setBrainTextSwarm(targetLv, { isGoldButtonGa: isButtonGa });
  setBrainButtonState(targetLv >= 4 ? 'mid' : 'weak', isButtonGa ? 'gold' : targetLv >= 4 ? 'red' : 'purple');
  FxCanvas.spawnLightning(isButtonGa ? '#fef08a' : '#e879f9', targetLv >= 4 ? 5 : 2);

  if (targetLv >= 2) brainThrob(targetLv);
  if (targetLv >= 3) lcdFrame.classList.add('shake-weak');
  await wait(targetLv >= 4 ? 640 : 500, token);
  lcdFrame.classList.remove('shake-weak');

  if (!isHit) {
    setBrainTextSwarm(0); setBrainButtonState('idle'); setBrainPeteLevel(0, { withFlash: false });
    updateReserveSlots('BRAIN', null); randomBrainMissReels(false);
    return { triggeredOchiburu: false, note: '' };
  }

  updateReserveSlots('BRAIN', 'HIT');
  setBrainReels(winDig, winDig, winDig, { hitLock: true });
  let triggeredOchiburu = false;
  let note = isButtonGa ? '「ボタンが」震える(6000濃厚)' : (targetLv === 5 ? '脳が煽りLv5(濃厚)' : '');
  const hasFurueruLogo = !!Assets.getLogo('furueru');
  if (hasFurueruLogo && brainFurueruOverlay && brainFurueruImg) {
    brainFurueruImg.src = Assets.getLogo('furueru');
    brainFurueruOverlay.classList.remove('hidden');
  }

  if (is6000 && (planDirect !== null ? planDirect : (isButtonGa || Math.random() < (custOchiburu ? 0.62 : 0.32)))) {
    triggeredOchiburu = true; note = note || '脳が震える・強';
    if (ochi) await Fx2.ochi(token, { buru: 200 });     // ★v19.18 ボタンを待つ画面のまま、本当にボタンが落ちる
    BgmEngine.cut(); setPremiaFrame(true);
    setBrainPeteLevel(5, { withFlash: true });
    if (!hasFurueruLogo) setBrainTextSwarm(5, { isGoldButtonGa: true, customWord: '震える!!' });
    setBrainButtonState('max', 'rainbow'); if (!ochi) { if (window.Fx2) Fx2.drop(true); StudioAudio.playOchiburu(true); }
    lcdFrame.classList.add('shake-intense', 'fx-rainbow');
    setAmbientBg('rainbow'); setSunburst(true); triggerLamp('rainbow', '6,000!!');
    FxCanvas.spawnLightning('#fef08a', 6); FxCanvas.burstRainbow(68);
    await wait(1420, token); lcdFrame.classList.remove('shake-intense');
  } else if (bonusType === 'BONUS_1500' || (is6000 && !(planDirect === false && plan.kind === '300'))) {
    note = note || '脳が震える・中';
    if (targetLv < 4) setBrainPeteLevel(4, { withFlash: true });
    if (!hasFurueruLogo) setBrainTextSwarm(4, { isGoldButtonGa: false, customWord: '震える!' });
    setBrainButtonState('mid', 'red'); lcdFrame.classList.add('shake-mid', 'fx-gold');
    vibe([70, 30, 70, 30, 120]);
    if (is6000 && planDirect === false && plan.kind === '300') StudioAudio.play300Sound(); else StudioAudio.playJakin(); FxCanvas.spawnRing('#e879f9', 280, 8);
    await wait(680, token); lcdFrame.classList.remove('shake-mid');
  } else {
    note = note || '脳が震える・弱';
    if (!hasFurueruLogo) setBrainTextSwarm(3, { isGoldButtonGa: false, customWord: '震える…' });
    setBrainButtonState('weak', 'purple'); lcdFrame.classList.add('shake-weak');
    vibe([45, 35, 65]);
    StudioAudio.play300Sound();                 // 300（本物でも、300から昇格する6000でも同じ音）
    await wait(580, token); lcdFrame.classList.remove('shake-weak');
  }

  if (brainFurueruOverlay) brainFurueruOverlay.classList.add('hidden');
  setBrainTextSwarm(0); setBrainButtonState('idle');
  return { triggeredOchiburu, note, winDig };
}

function setRemLampVisual(mode = 'idle', { bringFront = false } = {}) {
  remLampOuter.classList.toggle('rem-front-burst', bringFront);
  if (remDigitsLayer) remDigitsLayer.classList.toggle('rem-digits-behind', bringFront);

  remLampImg.className = ''; void remLampImg.offsetWidth;
  if (mode === 'lit') { remLampImg.className = 'rem-img-lit'; remHornGlow.classList.add('horn-on'); }
  else if (mode === 'slow') { remLampImg.className = 'rem-img-slow'; setTimeout(() => { if (!remRushStage.classList.contains('hidden')) remHornGlow.classList.add('horn-on'); }, 550); }
  else if (mode === 'rainbow') { remLampImg.className = 'rem-img-rainbow'; remHornGlow.classList.add('horn-on'); }
  else if (mode === 'strobe') { remLampImg.className = 'rem-img-strobe'; remHornGlow.classList.add('horn-on'); }
  else {
    remLampImg.className = 'rem-img-idle'; remHornGlow.classList.remove('horn-on');
    remLampOuter.classList.remove('rem-front-burst');
    if (remDigitsLayer) remDigitsLayer.classList.remove('rem-digits-behind');
    [0, 1, 2].forEach(i => { const el = remReels[i]; if (el) el.classList.remove('oni-digit-hit-lock'); });
  }
}

function triggerRemSakibareBack({ is6000 = false, pat = 'NORMAL', countdownSpins = 3 } = {}) {
  if (REM15_PATS.includes(pat)) {      // ★v9.30 特殊点滅（ピピピッ→点灯）／無音点灯：どちらも1500以上濃厚
    if (pat === 'SP_BLINK') {
      let k = 0; const step = () => { if (k >= 6) { setRemLampVisual('lit', { bringFront: false }); return; } setRemLampVisual(k % 2 ? 'idle' : 'lit', { bringFront: false }); k++; setTimeout(step, k % 2 ? 80 : 110); };
      step(); triggerLamp('rem', '特殊点滅!!'); StudioAudio.playPokyun(false); FxCanvas.spawnRing('#a78bfa', 280, 8);
    } else { setRemLampVisual('lit', { bringFront: false }); setCabinetGlow('rem'); lampStatusText.textContent = '……'; }
    updateReserveSlots('NORMAL', 'REM_CYAN', Math.min(3, Math.max(0, countdownSpins)));
    return;
  }
  is6000 = is6000 && REM6_PATS.includes(pat);
  const visual = pat === 'CLASSIC_FLASH' ? 'strobe' : pat === 'SLOW_GLOW' ? 'slow' : is6000 && pat !== 'NORMAL' ? 'rainbow' : 'lit';
  setRemLampVisual(visual, { bringFront: false });
  triggerLamp(is6000 && pat !== 'NORMAL' ? 'rainbow' : 'rem', '先バレ点灯!!');
  StudioAudio.playPokyun(is6000 && pat !== 'NORMAL');
  FxCanvas.spawnRing(is6000 && pat !== 'NORMAL' ? '#fef08a' : '#38bdf8', 280, 8);
  if (is6000 && pat !== 'NORMAL') FxCanvas.burstRainbow(48);
  updateReserveSlots('NORMAL', is6000 && pat !== 'NORMAL' ? 'RAINBOW' : 'REM_CYAN', Math.min(3, Math.max(0, countdownSpins)));
}

async function playRemTougaiBurst({ is6000, bonusType, fromSakibare = false, forcePat = null, plan = null, token }) {
  BgmEngine.cut();
  const winDig = (plan && is6000) ? plan.dig : pickRushRuleDigit(bonusType || (is6000 ? 'BONUS_6000' : 'BONUS_1500'), fromSakibare);
  const rainbowOk = plan && is6000 ? plan.kind === 'direct' : is6000;      // 6000濃厚の虹演出は「そのまま6000」のときだけ

  if (fromSakibare) {
    setRemLampVisual(rainbowOk ? 'rainbow' : 'lit', { bringFront: true });
    setRemReels(winDig, winDig, winDig, { hitLock: true });
    if (winDig === 0 || rainbowOk) { setPremiaFrame(true); setAmbientBg('rainbow');   /* 先バレ音は入賞時に鳴らし済み：当該保留の消化では再度鳴らさない */ setSunburst(true); FxCanvas.burstRainbow(64); }
    else { if (winDig !== 0 && winDig % 2 === 0) StudioAudio.play300Sound(); else StudioAudio.playJakin(); FxCanvas.spawnRing('#38bdf8', 280, 8); FxCanvas.burstGold(44); }
    await wait(780, token);
    setRemLampVisual('idle', { bringFront: false });
    return winDig === 0 ? '0揃い特別違和感' : 'レム先バレ点灯';
  }

  let pat = (forcePat && forcePat !== 'NORMAL') ? forcePat : 'NORMAL';     // 通常の保留は 'NORMAL' が入ってくる＝指定なし扱い
  const forced = pat !== 'NORMAL';
  if (!forced && rainbowOk && Math.random() < 0.72) {
    const p6 = ['SLOW_GLOW', 'DOUBLE_BLINK', 'CLASSIC_FLASH'];
    pat = p6[Math.floor(Math.random() * p6.length)];
  }
  let note = 'レム突点灯';
  if (!forced && pat === 'NORMAL' && bonusType !== 'BONUS_300' && Math.random() < 0.22) pat = Math.random() < 0.5 ? 'SP_BLINK' : 'SILENT';   // ★v9.30 1500以上濃厚の点灯
  if (REM15_PATS.includes(pat)) {
    note = await playRemLampSpecial(pat, token, { front: true });
  } else if (pat === 'SLOW_GLOW') {
    note = 'レム徐々に点灯'; setCabinetGlow('rem-slow'); lampStatusText.textContent = 'じわ〜っ…'; 
    setRemLampVisual('slow', { bringFront: true }); await wait(1120, token);
    setRemLampVisual('rainbow', { bringFront: true }); triggerLamp('rainbow', '6,000!!'); setPremiaFrame(true);
    StudioAudio.playPokyun(true); setAmbientBg('rainbow'); setSunburst(true); FxCanvas.burstRainbow(62);
  } else if (pat === 'DOUBLE_BLINK') {
    note = 'レム再点灯'; setCabinetGlow('rem'); lampStatusText.textContent = 'ピッ…'; setRemLampVisual('lit', { bringFront: true }); await wait(180, token);
    setCabinetGlow('off'); lampStatusText.textContent = '……'; setRemLampVisual('idle', { bringFront: true }); await wait(520, token);
    setRemLampVisual('rainbow', { bringFront: true }); triggerLamp('rainbow', '再点灯!!'); setPremiaFrame(true);
    StudioAudio.playPokyun(true); setAmbientBg('rainbow'); setSunburst(true); FxCanvas.burstRainbow(62);
  } else if (pat === 'CLASSIC_FLASH') {
    note = '旧レム閃光'; setRemLampVisual('strobe', { bringFront: true }); setCabinetGlow('rem-strobe'); lampStatusText.textContent = '閃光!!';
    setPremiaFrame(true); StudioAudio.playPokyun(true); setAmbientBg('rainbow'); setSunburst(true);
    FxCanvas.spawnRing('#4ade80', 320, 9); FxCanvas.spawnLightning('#e0f2fe', 5); await wait(880, token);
    setCabinetGlow('rainbow'); setRemLampVisual('rainbow', { bringFront: true });
  } else {
    setRemLampVisual('lit', { bringFront: true }); triggerLamp('rem', '突点灯!!');
    StudioAudio.playPokyun(false); FxCanvas.spawnRing('#38bdf8', 260, 8);
  }

  setRemReels(winDig, winDig, winDig, { hitLock: true });
  await wait(720, token);
  setRemLampVisual('idle', { bringFront: false });
  return winDig === 0 ? '0揃い特別違和感' : note;
}

// -------------------------------------------------------------------------
// 13b. 鬼がかりRUSH：文字を使わない映像表現（テンパイ煽り／カウントダウン）
//   ・「テンパイ煽り!」「COUNT [3]」のような説明テキストは出さない（見れば分かる演出にする）
//   ・図柄アート・光・リング・ひび割れだけで伝える。位置は図柄の列と同じ高さで、液晶上部のロゴ領域には掛けない
//   ・カウントダウンの約束事（v9.30 本家どおり）：0 まで数えたら大当り濃厚／1 は約60%（ハズレは 3・2・1 のどこかで割れる）／0揃いの 0 は虹（6000濃厚）／3→4→5→6 と増えたり文字が小さいと6000濃厚
// -------------------------------------------------------------------------
const OniFx = (() => {
  const hosts = { back: null, front: null };
  const SHARDS = [
    'polygon(0 0, 55% 0, 30% 45%, 0 38%)',
    'polygon(55% 0, 100% 0, 100% 30%, 62% 42%, 30% 45%)',
    'polygon(0 38%, 30% 45%, 22% 100%, 0 100%)',
    'polygon(30% 45%, 62% 42%, 70% 100%, 22% 100%)',
    'polygon(62% 42%, 100% 30%, 100% 100%, 70% 100%)'
  ];
  const SH_ORIGIN = ['21% 21%', '69% 25%', '13% 70%', '46% 72%', '83% 68%'];
  const SH_VEC = [[-16, -4], [14, -10], [-12, 12], [2, 16], [16, 10]];
  const rand = (a, b) => a + Math.random() * (b - a);

  function host(which) {
    let el = hosts[which];
    if (el && el.isConnected) return el;
    el = document.createElement('div');
    el.className = `oni-fx-host oni-fx-${which}`;
    oniRushStage.appendChild(el);
    hosts[which] = el;
    return el;
  }
  function layer(which, cls = '') {
    const d = document.createElement('div');
    d.className = `oni-fx-layer ${cls}`.trim();
    host(which).appendChild(d);
    return d;
  }
  function clearAll() {
    ['back', 'front'].forEach(k => { const h = hosts[k]; if (h && h.isConnected) h.innerHTML = ''; });
  }

  // 数字アート（0〜8の画像）を並べた大きなカウント表示。画像が無い時は金／水色グラデ文字で代替
  function bigNumber(str, tone) {
    const el = document.createElement('div');
    el.className = `oni-count-digit${tone ? ' tone-' + tone : ''}`;
    el.style.setProperty('--n', String(String(str).length));
    [...String(str)].forEach(ch => {
      const n = parseInt(ch, 10);
      const url = (/^6(000)?$/.test(String(str)) && n === 6 && Gold6.get()) || Assets.getDigit(clampDigit08(n));   // 「6000」の6だけ0と同じ金色
      const cell = document.createElement('div'); cell.className = 'oni-count-cell';
      if (url) { const im = document.createElement('img'); im.src = url; im.alt = ch; im.className = 'oni-count-img'; cell.appendChild(im); }
      else cell.innerHTML = `<span class="oni-count-fallback ${n % 2 === 1 || n === 0 ? 'gold-grad-text' : 'cyan-grad-text'}">${ch}</span>`;
      el.appendChild(cell);
    });
    return el;
  }

  function popIn(el, dur = 170, from = 1.85) {
    return el.animate([
      { opacity: 0, transform: `scale(${from})`, filter: 'blur(8px) brightness(2.4)' },
      { opacity: 1, transform: 'scale(0.95)', filter: 'blur(0px) brightness(1.4)', offset: 0.6 },
      { opacity: 1, transform: 'scale(1)', filter: 'blur(0px) brightness(1)' }
    ], { duration: dur, easing: 'cubic-bezier(.16,1,.3,1)', fill: 'both' });
  }
  function beat(el, dur = 260, amp = 1.07) {
    return el.animate([{ transform: 'scale(1)' }, { transform: `scale(${amp})` }, { transform: 'scale(1)' }], { duration: dur, easing: 'ease-in-out', iterations: 2 });
  }
  // 数字を消す（レイヤーごと除去）。to>1 なら光に溶けるように拡大して消える
  function retire(el, dur = 110, to = 0.66) {
    if (!el) return;
    const lay = el.parentElement;
    const a = el.animate([{ opacity: 1 }, { opacity: 0, transform: `scale(${to})`, filter: 'blur(4px)' }], { duration: dur, easing: 'ease-in', fill: 'forwards' });
    a.onfinish = () => { if (lay && lay.classList.contains('oni-fx-layer')) lay.remove(); };
  }
  function countShow(str, { tone = '', dur = 170, from = 1.85, small = false } = {}) {
    const lay = layer('front', 'oni-count-lay');
    if (small) lay.style.transform = 'scale(.42)';     // ★v9.30 文字が小さいカウント（6000濃厚）
    const el = bigNumber(str, tone);
    lay.appendChild(el);
    popIn(el, dur, from);
    return el;
  }
  // ★v19.23 うしろで弾ける光・炎は、全部絵で出す（動かすのは大きさと透明度だけ）
  const fx2 = () => !!(window.Fx2 && Fx2.on());
  function pic(src, { o = 1, from = 1.5, to = 1, dur = 260, drift = 1.12 } = {}) {
    const d = layer('back', 'ofx'); d.innerHTML = `<img src="${src}" alt="">`;
    d.animate([{ opacity: 0, transform: `scale(${from})` }, { opacity: o, transform: `scale(${to})` }], { duration: dur, easing: 'cubic-bezier(.1,.8,.3,1)', fill: 'both' });
    d.firstChild.animate([{ transform: 'scale(1)' }, { transform: `scale(${drift})` }], { duration: 1600, easing: 'linear', fill: 'both' });
    return d;
  }
  function fire(o = .8, sp = 620) {     // 下から上へ流れ続ける炎
    const d = layer('back', 'ofx ofk'), i = '<img src="ku_hikari.webp" alt="">'; d.innerHTML = `<div>${i}${i.replace('<img', '<img class="fl"')}${i}</div>`;
    d.animate([{ opacity: 0 }, { opacity: o }], { duration: 130, fill: 'both' });
    d.firstChild.animate([{ transform: 'translateY(0)' }, { transform: 'translateY(-66.6667%)' }], { duration: sp, iterations: Infinity });
    return d;
  }
  const fade = (d, ms = 160) => { if (d) d.animate([{ opacity: getComputedStyle(d).opacity }, { opacity: 0 }], { duration: ms, fill: 'forwards' }).onfinish = () => d.remove(); };
  function flash(ms = 260) { const d = layer('front'); d.style.background = '#fff'; d.animate([{ opacity: .95 }, { opacity: 0 }], { duration: ms, fill: 'both' }).onfinish = () => d.remove(); }
  function rays(rgb = '254,240,138', hue = false) {
    if (fx2()) return pic(hue ? 'niziiro.jpg' : 'kin_hikari.webp', { o: hue ? 1 : .9 });
    const d = layer('back', `oni-rays${hue ? ' oni-rays-hue' : ''}`);
    d.style.setProperty('--ray-rgb', rgb);
    d.animate([{ transform: 'rotate(0deg)', opacity: 0 }, { transform: 'rotate(40deg)', opacity: 1, offset: 0.15 }, { transform: 'rotate(360deg)', opacity: 1 }],
      { duration: 2600, easing: 'linear', fill: 'forwards' });
    return d;
  }

  // ハズレ：数字にひびが走って、5枚の破片になって落ちる
  async function crackAway(el, token) {
    if (!el) return;
    const lay = el.parentElement;
    const w = el.offsetWidth, h = el.offsetHeight;
    const wrap = document.createElement('div');
    wrap.className = 'oni-shatter'; wrap.style.width = `${w}px`; wrap.style.height = `${h}px`;
    const shards = SHARDS.map((poly, i) => {
      const c = el.cloneNode(true);
      c.style.clipPath = poly; c.style.webkitClipPath = poly; c.style.transformOrigin = SH_ORIGIN[i];
      wrap.appendChild(c); return c;
    });
    wrap.insertAdjacentHTML('beforeend', '<svg class="oni-crack" viewBox="0 0 100 100" preserveAspectRatio="none"><polyline points="52,-2 43,20 58,38 39,58 57,78 47,102" fill="none" stroke="#fff" stroke-width="2.6" stroke-linejoin="round"/></svg>');
    lay.replaceChild(wrap, el);
    const crack = wrap.querySelector('.oni-crack');
    crack.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 80, fill: 'forwards' });
    StudioAudio.playCrackNoise();
    await wait(95, token);
    shards.forEach((s, i) => {
      const [vx, vy] = SH_VEC[i];
      s.animate([
        { transform: 'translate(0px,0px) rotate(0deg)', opacity: 1 },
        { transform: `translate(${vx * 0.6}px, ${vy * 0.6}px) rotate(${vx * 0.4}deg)`, opacity: 1, offset: 0.25 },
        { transform: `translate(${vx * 1.6 + rand(-6, 6)}px, ${70 + rand(0, 60)}px) rotate(${vx * 2.2 + rand(-20, 20)}deg)`, opacity: 0 }
      ], { duration: 520 + i * 35, easing: 'cubic-bezier(.45,0,.85,.6)', fill: 'forwards' });
    });
    crack.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 260, fill: 'forwards' });
    await wait(430, token);
  }

  let heatEl = null;
  function heat(n) { if (!fx2()) return; if (heatEl && heatEl.isConnected) fade(heatEl, 120); heatEl = n === 3 ? null : n === 2 ? fire(.4, 900) : n === 1 ? fire(.95, 420) : null; }
  const RING = { 3: ['#7dd3fc', 200, 5], 2: ['#fbbf24', 240, 6], 1: ['#fef08a', 300, 9], 0: ['#f9a8d4', 340, 10] };

  // ★v9.30 本家どおり：当たりは必ず 0 まで数える（0＝大当り濃厚）。1 は約60%（ハズレでも1で割れることがある）
  async function countHit(withZero, token, finalDig = null, { small = false } = {}) {
    const seq = [3, 2, 1, 0];
    let prev = null;
    for (const n of seq) {
      if (prev) retire(prev, 100);
      const el = countShow(String(n), { tone: n === 0 ? (withZero ? 'rainbow' : '1') : String(n), from: n === 3 ? 1.9 : 1.7, small });
      heat(n);
      const [col, r, lw] = RING[n];
      FxCanvas.spawnRing(col, r, lw);
      if (n === 3) StudioAudio.playSoftHeartbeat();
      if (n === 1) { FxCanvas.burstGold(24); beat(el, 200, 1.07); }
      if (n === 0 && withZero) { FxCanvas.burstRainbow(56); FxCanvas.spawnLightning('#fef08a', 4); rays('255,255,255', true); beat(el, 220, 1.08); }
      else if (n === 0) { FxCanvas.burstGold(40); rays('254,240,138'); beat(el, 220, 1.09); StudioAudio.playDon(); }
      prev = el;
      await wait(n === 1 || n === 0 ? 430 : 290, token);
    }
    // 0 まで数えたら、数字は「揃う図柄」そのものに変わってから光に溶ける（カウントの最後＝テンパイ図柄になる）
    if (!withZero && finalDig && finalDig >= 1 && finalDig <= 8) {
      retire(prev, 90);
      prev = countShow(String(finalDig), { tone: '1', from: 1.6 });
      FxCanvas.spawnRing('#fef08a', 300, 9); FxCanvas.burstGold(26);
      await wait(300, token);
    }
    retire(prev, 160, 1.55);               // 最後の数字は、図柄が揃う瞬間に光へ溶ける
  }

  // ハズレ：3・2・1 のどこかで止まって割れる（0 には届かない）
  async function countMiss(stopAt, token) {
    const seq = stopAt === 3 ? [3] : stopAt === 2 ? [3, 2] : [3, 2, 1];
    let prev = null;
    for (const n of seq) {
      if (prev) retire(prev, 100);
      const el = countShow(String(n), { tone: String(n), from: n === 3 ? 1.9 : 1.7 });
      heat(n);
      const [col, r, lw] = RING[n];
      FxCanvas.spawnRing(col, r, lw);
      if (n === 3) StudioAudio.playSoftHeartbeat();
      if (n === 1) { FxCanvas.burstGold(24); beat(el, 200, 1.07); }
      prev = el;
      await wait(n === stopAt ? (n === 1 ? 470 : 360) : (n === 1 ? 430 : 290), token);
    }
    await crackAway(prev, token);
  }

  // 6000濃厚のプレミアカウント（本家）：ふつうに 3 から始まって…逆に 4→5→6 と増えていき、最後は「6000」の数字アートが虹の光とともに現れる
  // ★v19.18 落ちブル入り：3で止まった所でボタンが落ち、消灯のまま4、虹に光って5 → 6000
  async function ochiCount(token) {
    const show = (n, rb) => countShow(String(n), { tone: rb ? '1' : '3', dur: 170, from: 1.9 });
    let p = show(3); StudioAudio.playSoftHeartbeat(); const o = Fx2.ochi(token, { dark: 1030, buru: 0 }); o.catch(() => {}); await wait(900, token);
    retire(p, 70); p = show(4); StudioAudio.playSoftHeartbeat(); await o;
    retire(p, 70); p = show(5, true); pic('kin_hikari.webp'); await wait(560, token); setPremiaFrame(true); retire(p, 70);
    p = show(6, true); pic('niziiro.jpg', { from: 1.9 }); StudioAudio.playFile('niji'); beat(p, 200, 1.08); await wait(480, token); retire(p, 150, 2.6); await wait(110, token);
  }

  async function premiumCount(token) {
    if (fx2()) {     // ★v19.23 3 → 4 → 5 → 6 と、数字とうしろの光が1つずつ大きくなる。6がそのまま飛び出して、6000の画面へつながる
      const B = { 4: ['kin_hikari.webp', .55], 5: ['kin_hikari.webp', 1], 6: ['niziiro.jpg', 1] }; let p = null, bg = null;
      for (let n = 3; n <= 6; n++) {
        if (p) retire(p, 70);
        p = countShow(String(n), { tone: n >= 4 ? '1' : '3', dur: n === 3 ? 170 : 130, from: 1.5 + (n - 3) * .25 }); p.parentElement.style.scale = .8 + (n - 3) * .1;
        if (n === 3) StudioAudio.playSoftHeartbeat(); else { const old = bg; bg = pic(B[n][0], { o: B[n][1], from: 1.3 + (n - 3) * .2 }); if (old) setTimeout(() => old.remove(), 260); StudioAudio.playFile(n === 6 ? 'niji' : n === 5 ? 'ban' : 'slam'); spShake(lcdFrame, (n - 3) * 4); }
        if (n === 6) setPremiaFrame(true);
        await wait([420, 360, 380, 620][n - 3], token);
      }
      retire(p, 170, 2.8); await wait(120, token); return;
    }
    let prev = null;
    for (let n = 3; n <= 6; n++) {
      if (prev) retire(prev, 70);
      const el = countShow(String(n), { tone: n >= 4 ? '1' : '3', dur: n === 3 ? 170 : 120, from: n === 3 ? 1.9 : 1.5 });
      FxCanvas.spawnRing(n >= 4 ? '#fef08a' : '#7dd3fc', 180 + n * 26, n >= 4 ? 7 : 5);
      if (n === 3) StudioAudio.playSoftHeartbeat();
      if (n === 4) { StudioAudio.playDon(); FxCanvas.spawnLightning('#fef08a', 3); }
      if (n >= 4) setPremiaFrame(true);
      prev = el;
      await wait(n === 3 ? 330 : 210, token);
    }
    retire(prev, 90);
    const big = countShow('6000', { tone: 'rainbow', dur: 200, from: 2.1 });
    rays('255,255,255', true);
    FxCanvas.burstRainbow(60); FxCanvas.spawnLightning('#fef08a', 5); FxCanvas.spawnRing('#fef08a', 340, 11);
    beat(big, 220, 1.08);
    await wait(520, token);
    retire(big, 160, 1.5);
  }

  // テンパイ煽り：図柄の列を上下から挟む光のビーム＋中央リールの脈動（プレミア図柄は放射光つき）。文字は出さない
  function tenpai({ premium = false, dig = 0 } = {}) {
    if (fx2()) {     // ★v19.23 赤い線と丸い光をやめて、左右の図柄がドンと止まり、うしろを炎が駆け上がる。7・0は金の光が弾ける
      const f = premium && (dig === 7 || dig === 0) ? [pic(dig === 0 ? 'niziiro.jpg' : 'kin_hikari.webp')] : [fire(.9, 460)];
      [0, 2].forEach(i => { const e = oniReels[i]; if (e) e.animate([{ scale: 1.45 }, { scale: .94, offset: .6 }, { scale: 1 }], { duration: 240, easing: 'ease-out' }); });
      StudioAudio.playFile('slam'); spShake(lcdFrame, 4);
      return { stop: () => f.forEach(d => fade(d, 130)) };
    }
    const nodes = [];
    const rowR = oniReels[1] ? oniReels[1].getBoundingClientRect() : null;
    const stR = oniRushStage.getBoundingClientRect();
    const col = premium ? '254,240,138' : '248,113,113';
    if (rowR && stR.height > 0) {
      const ys = [rowR.top - stR.top - 4, rowR.bottom - stR.top + 2];
      ys.forEach((y, i) => {
        const b = document.createElement('div'); b.className = 'oni-beam'; b.style.top = `${y}px`; b.style.setProperty('--c', col);
        host('front').appendChild(b); nodes.push(b);
        b.animate([{ transform: 'scaleX(0)', opacity: 0 }, { transform: 'scaleX(1)', opacity: 1 }], { duration: 170 + i * 50, easing: 'cubic-bezier(.16,1,.3,1)', fill: 'forwards' });
      });
    }
    const pulse = layer('back', 'oni-pulse'); pulse.style.setProperty('--c', col);
    pulse.animate([{ opacity: 0, transform: 'scale(.72)' }, { opacity: 0.9, transform: 'scale(1.06)' }, { opacity: 0, transform: 'scale(.72)' }],
      { duration: premium ? 460 : 560, iterations: Infinity, easing: 'ease-in-out' });
    nodes.push(pulse);
    if (premium && (dig === 7 || dig === 0)) nodes.push(rays(dig === 0 ? '255,255,255' : '254,240,138', dig === 0));
    return {
      stop() {
        nodes.forEach(n => { const a = n.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 140, fill: 'forwards' }); a.onfinish = () => n.remove(); });
      }
    };
  }

  // 7/0/3揃いの放射光（背面で回る光条。一定時間で自動消去）
  function radiate(rgb = '254,240,138', hue = false) {
    const d = rays(rgb, hue);
    setTimeout(() => { try { d.remove(); } catch (e) {} }, 2300);
    return d;
  }
  // 中の図柄が止まって揃った瞬間：白い爆発が、図柄のうしろで弾ける
  function align() { if (!fx2()) return; const d = layer('back', 'ofx ofb'); d.innerHTML = '<img src="kiri_baku.webp" alt="">'; d.animate([{ opacity: 1, transform: 'scale(.3)' }, { opacity: 1, transform: 'scale(1.5)', offset: .5 }, { opacity: 0, transform: 'scale(1.9)' }], { duration: 420, easing: 'ease-out', fill: 'both' }).onfinish = () => d.remove(); const m = oniReels[1]; if (m) m.animate([{ scale: 1.6 }, { scale: .95, offset: .6 }, { scale: 1 }], { duration: 220, easing: 'ease-out' }); }
  return { align, clearAll, countHit, countMiss, premiumCount, ochiCount, tenpai, radiate };
})();

// ハズレのテンパイ図柄：1-6,8 のみ。0 / 7 のテンパイは必ず当たり（ガセ無し）
function pickMissTenpaiDigit() {
  return [1, 2, 3, 4, 5, 6, 8][Math.floor(Math.random() * 7)];
}

async function playOniTenpaiAori({ isHit, is6000, bonusType, fixedDig = null, token }) {
  const dig = fixedDig !== null ? fixedDig
    : isHit ? pickRushRuleDigit(bonusType || (is6000 ? 'BONUS_6000' : 'BONUS_1500'), true)
    : pickMissTenpaiDigit();

  const isPremDig = (dig === 7 || dig === 3 || dig === 0);
  setOniReels(dig, (dig % 8) + 1, dig, { tenpaiSide: true, midSpin: true });
  if (dig === 7 || dig === 0) setPremiaFrame(true);

  // 説明テキストは出さず、光のビーム・脈動・リング・鼓動だけで「テンパイ」を見せる
  const fx = OniFx.tenpai({ premium: isPremDig, dig });
  FxCanvas.spawnRing(isPremDig ? '#fef08a' : '#ef4444', 250, 7);
  StudioAudio.playSoftHeartbeat();
  try { await wait(isPremDig ? 720 : 540, token); }
  finally { fx.stop(); }

  if (!isHit) {
    const missMid = (dig % 8) + 1;
    setOniReels(dig, missMid, dig, { tenpaiSide: false, midSpin: false });
    await wait(240, token);
    return { note: '', winDig: dig };
  }

  await playOniTotsuAtariPause({ is6000, bonusType, fixedDig: dig, hadNotice: true, token });
  const note = dig === 7 ? '7テンパイ(プレミア)' : dig === 0 ? '0揃い特別違和感' : (dig === 3 ? '3テンパイ揃い' : '');
  return { note, winDig: dig };
}

async function playOniTotsuAtariPause({ is6000, bonusType = null, fixedDig = null, hadNotice = false, quick = false, token }) {
  BgmEngine.cut();
  const bType = bonusType || (state.pendingRushHit && state.pendingRushHit.type) || (is6000 ? 'BONUS_6000' : 'BONUS_1500');
  const winDig = fixedDig !== null ? fixedDig : pickRushRuleDigit(bType, hadNotice);
  setOniReels(winDig, winDig, winDig, { spinning: false, hitLock: true }); if (!quick) OniFx.align();

  if (winDig === 0 || winDig === 7) setPremiaFrame(true);
  if (!quick) StudioAudio.playSoftHeartbeat();     // quick：予告の中でもう揃っている時は、止まる間を置かない
  const ringCol = (winDig === 7 || winDig === 3 || winDig === 0) ? '#fef08a' : (winDig % 2 === 1 ? '#fb7185' : '#38bdf8');
  FxCanvas.spawnRing(ringCol, 260, 8);
  await wait(quick ? 120 : 550, token);

  if (winDig === 7 || winDig === 3 || winDig === 0) {
    try { OniFx.radiate(winDig === 7 ? '254,240,138' : winDig === 3 ? '253,164,175' : '255,255,255', winDig === 0); } catch (e) {}
    StudioAudio.playFile('niji'); setLcdNiziiroBack(true); FxCanvas.burstRainbow(64);
  } else if (winDig % 2 === 0) {
    StudioAudio.play300Sound();                 // 偶数揃い＝300の音（本物の300でも、300から昇格する6000でも同じ。ここで6000の音は鳴らさない）
  } else {
    StudioAudio.playJakin(); FxCanvas.burstGold(52);
  }
  await wait(340, token);
  return winDig;
}

async function playOnigakariCountdown({ isHit, is6000, bonusType = null, fixedDig = null, ochi = false, token }) {
  const bType = bonusType || (is6000 ? 'BONUS_6000' : 'BONUS_1500');
  // 当選時は揃う図柄を先に決める。6000のプレミアカウント(55%)は 0揃い、通常は図柄ルール通り（0 のときだけ最後に 0 まで数える）
  const cdF = (typeof DevForce !== 'undefined' && TestMode.active) ? DevForce.cdMode : null; if (cdF) DevForce.cdMode = null;   // テスト専用
  const premium = isHit && is6000 && (cdF === 'prem' || (!cdF && (fixedDig !== null ? fixedDig === 0 : Math.random() < 0.55)));
  let winDig = null, note = '';
  if (premium) { note = ochi ? '' : 'プレミアカウント(3→4→5→6)'; winDig = Assets.getDigit(0) ? 0 : null; }
  else if (isHit) winDig = fixedDig !== null ? fixedDig : pickRushRuleDigit(bType, true);
  if (isHit && winDig === null) winDig = pickRushRuleDigit(bType, true);

  // 先に「横が揃ったテンパイ」を見せる（テンパイしていないのにカウントが始まると、ハズレが透けて見えるため）
  const tpDig = isHit ? winDig : pickMissTenpaiDigit();
  const tpMid = (tpDig % 8) + 1;
  setOniReels(tpDig, tpMid, tpDig, { tenpaiSide: true, midSpin: true });
  if (tpDig === 0 || tpDig === 7) setPremiaFrame(true);
  try { StudioAudio.playSoftHeartbeat(); FxCanvas.spawnRing(tpDig === 0 || tpDig === 7 ? '#fef08a' : '#ef4444', 250, 7); } catch (e) {}
  await wait(430, token);

  // 暗い背景に数字だけを浮かべる（既に暗転中ならそのまま。横のテンパイ図柄は薄く残す）
  const hadDark = oniRushStage.classList.contains('oni-bg-dark');
  oniRushStage.classList.add('oni-bg-dark');
  oniRushStage.classList.add('oni-counting');      // カウント中は横の図柄を隠す（カウント数字がテンパイ図柄と同じになって「揃って見える→割れる」のを防ぐ）
  try {
    const small = isHit && is6000 && !premium && (cdF === 'small' || (!cdF && (fixedDig === null || [0, 3, 7].includes(fixedDig)) && Math.random() < 0.3));   // ★v9.30 文字が小さい＝6000濃厚
    if (small) note = 'カウントダウン(文字が小さい)';
    if (ochi) await OniFx.ochiCount(token);
    else if (premium) await OniFx.premiumCount(token);
    else if (isHit) await OniFx.countHit(winDig === 0, token, winDig, { small });
    else { const r = cdF === 'stop1' ? 0 : Math.random(); await OniFx.countMiss(r < 0.15 ? 1 : 2, token); }   // ★v19 ハズレの段数を減らす：3だけで終わるのは無し。1まで進んだら、ほぼ当たり
  } finally {
    OniFx.clearAll();
    oniRushStage.classList.remove('oni-counting');
    if (!hadDark) oniRushStage.classList.remove('oni-bg-dark');
  }

  if (!isHit) { setOniReels(tpDig, tpMid, tpDig, { tenpaiSide: false, midSpin: false }); }
  if (isHit) {
    if (premium && window.Fx2 && Fx2.on()) { setOniReels(0, 0, 0, { spinning: false, hitLock: true }); return { note, winDig: 0, straight: true }; }     // 6まで数えたら、間を置かずに6000の画面へ
    const wd = await playOniTotsuAtariPause({ is6000, bonusType, fixedDig: winDig, hadNotice: true, token });
    return { note, winDig: wd, big: premium || /小さい/.test(note) };
  }
  return { note: '', winDig: null };
}

async function playOniRemApproach6000(token) {
  BgmEngine.cut();
  oniRushStage.classList.remove('hidden');
  setOniReels(7, 7, 7, { hitLock: true });
  setPremiaFrame(true);
  if (Assets.getRemLamp()) {
    oniRemApproachWrap.classList.remove('hidden');
    oniRemApproachImg.className = 'max-h-[92%] max-w-[92%] object-contain oni-rem-approach';
  }
  StudioAudio.playAtari(true);
  setAmbientBg('rainbow'); setSunburst(true); 
  triggerLamp('rainbow', '鬼レム接近!!');
  FxCanvas.spawnLightning('#fef08a', 6); FxCanvas.burstRainbow(72);
  await wait(1250, token);
  oniRemApproachWrap.classList.add('hidden');
  await runSuddenOchiburu6000({ sub: '鬼レム覚醒', skipAlarm: true, token });
}

// -------------------------------------------------------------------------
// 14. 本家違和感18種（筐体レムぷる・ロゴ一瞬虹・画像版隠れレム・巻き戻り等）
// -------------------------------------------------------------------------
// 液晶がモザイク状になる（点滅5回・最後は長めに残す。約2.3秒）。SVGフィルタ非対応のSafariは、ブロックのノイズで代替
async function playMosaicGlitch(token) {
  const safari = /^((?!chrome|android|crios|fxios).)*safari/i.test(navigator.userAgent);
  let veil = null;
  try {
    for (let i = 0; i < 5; i++) {
      if (!safari) lcdFrame.style.filter = 'url(#fxMosaic)';
      else {
        veil = document.createElement('div');
        veil.style.cssText = 'position:absolute;inset:0;z-index:58;pointer-events:none;display:grid;grid-template-columns:repeat(10,1fr);grid-template-rows:repeat(16,1fr);opacity:.9';
        for (let c = 0; c < 160; c++) { const d = document.createElement('div'); d.style.background = `hsl(${Math.random() * 40},55%,${6 + Math.random() * 26}%)`; veil.appendChild(d); }
        lcdFrame.appendChild(veil);
      }
      await wait(i === 4 ? 800 : 250, token);
      lcdFrame.style.filter = ''; if (veil) { veil.remove(); veil = null; }
      await wait(i === 4 ? 200 : 160, token);
    }
  } finally { lcdFrame.style.filter = ''; if (veil) veil.remove(); }
}

// 心音ドクン：暗くなり、縁が赤く2回脈打つ
async function playHeartbeatPulse(token) {
  const v = document.createElement('div');
  v.style.cssText = 'position:absolute;inset:0;z-index:57;pointer-events:none;background:rgba(0,0,0,.55);box-shadow:inset 0 0 46px 10px rgba(220,20,40,.85);opacity:0';
  lcdFrame.appendChild(v);
  try {
    try { StudioAudio.playSoftHeartbeat(); } catch (e) {}
    v.animate([{ opacity: 0 }, { opacity: 1, offset: .12 }, { opacity: .25, offset: .3 }, { opacity: .9, offset: .5 }, { opacity: 0 }],
      { duration: 1000, easing: 'ease-out', fill: 'forwards' });
    await wait(1050, token);
  } finally { v.remove(); }
}

// 画面のひび：液晶にヒビが走って消える
async function playCrackOverlay(token) {
  const NS = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', '0 0 100 160'); svg.setAttribute('preserveAspectRatio', 'none');
  svg.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;z-index:57;pointer-events:none';
  const r = (a, b) => a + Math.random() * (b - a);
  const branch = (x, y, ang, len, depth) => {
    let d = `M${x} ${y}`; const n = 5;
    for (let i = 0; i < n; i++) {
      ang += r(-.5, .5); x += Math.cos(ang) * len / n; y += Math.sin(ang) * len / n; d += ` L${x.toFixed(1)} ${y.toFixed(1)}`;
      if (depth > 0 && Math.random() < .35) paths.push(branch(x, y, ang + r(-1, 1), len * .5, depth - 1));
    }
    return d;
  };
  const paths = [], cx = r(30, 70), cy = r(40, 110);
  for (let k = 0; k < 4; k++) paths.push(branch(cx, cy, r(0, 6.28), r(40, 70), 1));
  paths.forEach(d => {
    const p = document.createElementNS(NS, 'path');
    p.setAttribute('d', d); p.setAttribute('fill', 'none'); p.setAttribute('stroke', 'rgba(255,255,255,.9)');
    p.setAttribute('stroke-width', '.7'); p.setAttribute('vector-effect', 'non-scaling-stroke');
    p.style.filter = 'drop-shadow(0 0 2px rgba(180,220,255,.9))';
    svg.appendChild(p);
  });
  lcdFrame.appendChild(svg);
  try {
    try { StudioAudio.playCrackNoise(); } catch (e) {}
    svg.animate([{ opacity: 0 }, { opacity: 1, offset: .1 }, { opacity: 1, offset: .75 }, { opacity: 0 }], { duration: 1100, fill: 'forwards' });
    await wait(1150, token);
  } finally { svg.remove(); }
}

// 抽選の重み：通常=1 / モザイク=少なめ / プレミア=低頻度
const IWAKAN_WEIGHTS = { MOSAIC: 0.5, LOGO_BLINK: 0.25, SCREEN_CRACK: 0.25, COUNT_6000: 0.25, REMAIN_77: 0.25, PT_77777: 0.25, RAINBOW_GLINT: 0.25 };
function pickWeighted(pool) {
  const w = pool.map(k => (k in IWAKAN_WEIGHTS ? IWAKAN_WEIGHTS[k] : 1));
  let r = Math.random() * w.reduce((a, b) => a + b, 0);
  for (let i = 0; i < pool.length; i++) { r -= w[i]; if (r <= 0) return pool[i]; }
  return pool[pool.length - 1];
}

// ★v10 違和感の「残す」版：見た目が変わる違和感は、当たりの画面が出るまで（clearIwakanEffects まで）そのまま残す
const IwakanHold = (() => {
  let list = [];
  return { add(fn) { list.push(fn); }, release() { const l = list; list = []; l.forEach(f => { try { f(); } catch (e) {} }); }, get active() { return list.length > 0; } };
})();
const IWAKAN_HOLD = {
  LED_ONE_OFF: 'レムの影が浮かんだ', LED_ALL_OFF: '役物全消灯', MONO_SCREEN: '液晶モノクロ化', FADE_REMAIN: '残り回数消失', ONI_BG_FREEZE: '背景静止(時が止まる)', ONI_BG_BLUE: '背景が青く変色',
  ONI_BG_DARK: '炎が消えて鬼だけ残る', REEL_FLIP: '図柄上下反転', REEL_BIG_MID: '中図柄巨大化', ALL_ONI_RES: '保留すべて「鬼」変化', SCREEN_TILT: '液晶わずかに傾き', BGM_SILENT: 'BGM無音停止',
  REMAIN_REWIND: '残り回数巻き戻り(+1)', REMAIN_202: '残り回数「202」(レム誕生日)', REMAIN_77: '残り回数「77」変化', COUNT_6000: '残り回数「6000」変化', PT_77777: '累計払出「77,777個」変化'
};
function uiHold(id, text, cls) {
  const el = document.getElementById(id); if (!el) return;
  window.__uiHold = window.__uiHold || {}; window.__uiHold[id] = text; el._v = text; el.textContent = text;
  const oc = el.className; if (cls) el.className = cls;
  IwakanHold.add(() => { if (window.__uiHold) delete window.__uiHold[id]; el._v = null; if (cls) el.className = oc; try { updateStatsUI(); } catch (e) {} });
}
async function playIwakanHold(pick, { rushMode, token }) {
  const label = IWAKAN_HOLD[pick] || '';
  const cls = (c) => { if (cabinetShell) { cabinetShell.classList.add(c); IwakanHold.add(() => cabinetShell.classList.remove(c)); } };
  const stg = (c) => { oniRushStage.classList.add(c); IwakanHold.add(() => oniRushStage.classList.remove(c)); };
  const remTxt = (t, grad) => uiHold('hudRushRemain', t, `text-lg sm:text-xl font-black ${grad} leading-none num-fixed`);
  switch (pick) {
    case 'LED_ONE_OFF': cls('rail-rem-off'); break;
    case 'LED_ALL_OFF': cls('rail-dim'); break;
    case 'MONO_SCREEN': lcdFrame.classList.add('iwakan-mono'); break;
    case 'FADE_REMAIN': if (hudRushRemain) hudRushRemain.classList.add('iwakan-fade-remain'); break;
    case 'ONI_BG_FREEZE': stg('oni-bg-freeze'); break;
    case 'ONI_BG_BLUE': stg('oni-bg-blue'); break;
    case 'ONI_BG_DARK': stg('oni-bg-dark'); break;
    case 'REEL_FLIP': (rushMode === 'rem' ? remReels : oniReels).forEach(el => { if (el) el.style.transform = 'rotate(180deg)'; }); break;
    case 'REEL_BIG_MID': { const mid = rushMode === 'rem' ? remReels[1] : oniReels[1]; if (mid) mid.style.transform = rushMode === 'onigakari' ? 'scale(1.2)' : 'scale(1.48)'; break; }
    case 'ALL_ONI_RES': if (rushMode !== 'brain') { window.__resHold = 'ALL_ONI'; updateReserveSlots('NORMAL', 'ALL_ONI'); IwakanHold.add(() => { window.__resHold = null; try { updateReserveSlots(rushMode === 'brain' ? 'BRAIN' : 'NORMAL'); } catch (e) {} }); } break;
    case 'SCREEN_TILT': Yakumono.shake(); lcdFrame.style.transform = 'rotate(-2.4deg)'; break;
    case 'BGM_SILENT': BgmEngine.cut(); break;
    case 'REMAIN_REWIND': if (hudRushRemain) remTxt(String((parseInt(hudRushRemain.textContent, 10) || 100) + 1), 'gold-grad-text'); break;
    case 'REMAIN_202': remTxt('202', 'cyan-grad-text'); break;
    case 'REMAIN_77': remTxt('77', 'rainbow-grad-text'); break;
    case 'COUNT_6000': remTxt('6000', 'rainbow-grad-text'); break;
    case 'PT_77777': uiHold('rushDispDisplay', '77,777個'); break;
  }
  await wait(820, token);
  return label;
}
const IWAKAN_NOT_BRAIN = ['ALL_ONI_RES', 'REEL_FLIP', 'REEL_BIG_MID'];     // ★v19 脳が震えるRUSHでは画面に何も起きないので選ばない
async function playIwakanEffect({ is6000, rushMode, token, force = null }) {
  const commonPool = [
    'LED_ONE_OFF', 'LED_ALL_OFF', 'MONO_SCREEN', 'FADE_REMAIN', 'REM_PURU',
    'GLITCH_BLINK', 'HIDDEN_REM', 'BGM_SILENT', 'REMAIN_REWIND', 'REMAIN_202',
    'REEL_FLIP', 'REEL_BIG_MID', 'ALL_ONI_RES', 'MINI_POKYUN', 'SCREEN_TILT', 'MOSAIC',
    'LOGO_SHAKE', 'HEARTBEAT', 'REMAIN_FLOW', 'LOGO_BLINK', 'SCREEN_CRACK'
  ];
  if (typeof Yakumono !== 'undefined' && Yakumono.canFeint()) commonPool.push('LOGO_FEINT');   // 落下フェイントは間隔を空けて
  if (rushMode === 'onigakari') commonPool.push('ONI_BG_FREEZE', 'ONI_BG_BLUE', 'ONI_BG_DARK', 'ONI_MID_LATE');   // 鬼ラッシュ専用
  const pool = (is6000 ? [...commonPool, 'COUNT_6000', 'REMAIN_77', 'PT_77777', 'RAINBOW_GLINT'] : commonPool).filter(k => rushMode !== 'brain' || !IWAKAN_NOT_BRAIN.includes(k)).filter(k => k !== 'ALL_ONI_RES' || !(window.Fx2 && Fx2.on()));     // 保留の丸は出さないので選ばない
  const pick = force || pickWeighted(pool);
  if (IWAKAN_HOLD[pick]) return playIwakanHold(pick, { rushMode, token });     // ★v10 見た目が変わる違和感は当たりまで残す
  const baseLed = rushMode === 'brain' ? 'brain' : rushMode === 'rem' ? 'rem' : 'red';
  let label = '';

  switch (pick) {
    case 'LED_ONE_OFF': label = 'レムの影が浮かんだ'; if (cabinetShell) cabinetShell.classList.add('rail-rem-off'); await wait(880, token); if (cabinetShell) cabinetShell.classList.remove('rail-rem-off'); break;
    case 'LED_ALL_OFF': label = '役物全消灯'; if (cabinetShell) cabinetShell.classList.add('rail-dim'); await wait(880, token); if (cabinetShell) cabinetShell.classList.remove('rail-dim'); break;
    case 'MONO_SCREEN': label = '液晶モノクロ化'; lcdFrame.classList.add('iwakan-mono'); await wait(860, token); lcdFrame.classList.remove('iwakan-mono'); break;
    case 'FADE_REMAIN': label = '残り回数消失'; if (hudRushRemain) hudRushRemain.classList.add('iwakan-fade-remain'); await wait(900, token); if (hudRushRemain) hudRushRemain.classList.remove('iwakan-fade-remain'); break;
    case 'REM_PURU': label = 'レムぷる'; if (cabinetShell) cabinetShell.classList.add('iwakan-rempuru'); Yakumono.shake(); try { await showMiniRemPuru(token); } finally { if (cabinetShell) cabinetShell.classList.remove('iwakan-rempuru'); } break;
    case 'ONI_BG_FREEZE': {
      label = '背景静止(時が止まる)';
      oniRushStage.classList.add('oni-bg-freeze'); window.__timeStopUntil = performance.now() + 1000;
      try { await wait(1000, token); } finally { oniRushStage.classList.remove('oni-bg-freeze'); }
      break;
    }
    case 'ONI_BG_BLUE': {
      label = '背景が青く変色';
      oniRushStage.classList.add('oni-bg-blue');
      try { await wait(900, token); } finally { oniRushStage.classList.remove('oni-bg-blue'); }
      break;
    }
    case 'ONI_BG_DARK': {
      label = '炎が消えて鬼だけ残る';
      oniRushStage.classList.add('oni-bg-dark');
      try { await wait(1000, token); } finally { oniRushStage.classList.remove('oni-bg-dark'); }
      break;
    }
    case 'ONI_MID_LATE': {
      label = '中図柄だけ変動が遅れる';
      const v = (typeof lastOniVals !== 'undefined' && lastOniVals) ? lastOniVals.slice() : [7, 1, 7];
      setOniReels(v[0], v[1], v[2], { midSpin: true });
      try { await wait(1000, token); } finally { setOniReels(v[0], v[1], v[2]); }
      break;
    }
    case 'LOGO_SHAKE': label = 'ロゴ小揺れ'; await Yakumono.shake(); await wait(420, token); break;
    case 'LOGO_FEINT': label = 'ロゴ落下フェイント'; await Yakumono.feint(); await wait(200, token); break;
    case 'HEARTBEAT': label = '心音ドクン'; await playHeartbeatPulse(token); break;
    case 'SCREEN_CRACK': label = '画面のひび'; await playCrackOverlay(token); break;
    case 'LOGO_BLINK': {
      label = '無音＋ロゴ一瞬点灯';
      BgmEngine.cut(); Yakumono.setColor('off'); await wait(620, token);
      Yakumono.setColor('chance'); await wait(240, token);
      Yakumono.setColor('white'); await wait(300, token); break;
    }
    case 'REMAIN_FLOW': {
      label = '残り回数が逆に流れる';
      if (hudRushRemain) {
        const orig = hudRushRemain.textContent, n = parseInt(orig, 10);
        try {
          if (Number.isFinite(n)) for (let i = 1; i <= 4; i++) { hudRushRemain.textContent = String(n + i); await wait(110, token); }
          await wait(380, token);
        } finally { hudRushRemain.textContent = orig; }
      } else await wait(900, token);
      break;
    }
    case 'MOSAIC': label = '画面モザイク'; await playMosaicGlitch(token); break;
    case 'GLITCH_BLINK': label = '映像ノイズ停止'; rushNoiseVeil.classList.remove('hidden'); lcdFrame.classList.add('fx-glitch'); await wait(260, token); lcdFrame.classList.remove('fx-glitch'); rushNoiseVeil.classList.add('hidden'); await wait(620, token); break;
    case 'HIDDEN_REM': {
      label = 'ひょっこり隠れレム';
      const rUrl = Assets.getRemLamp();
      hiddenRemBadge.className = 'pointer-events-none absolute bottom-2 right-3 z-[27] opacity-90 transition-opacity';
      hiddenRemBadge.innerHTML = rUrl
        ? `<img src="${rUrl}" class="w-16 h-16 object-contain drop-shadow-[0_0_12px_rgba(56,189,248,0.85)]" alt="隠れレム">`
        : `<span class="px-2 py-0.5 rounded bg-sky-900/90 text-sky-200 text-xs font-black">レム</span>`;
      hiddenRemBadge.classList.remove('hidden'); await wait(960, token); hiddenRemBadge.classList.add('hidden'); break;
    }
    case 'BGM_SILENT': label = 'BGM無音停止'; BgmEngine.cut(); await wait(940, token); break;
    case 'REMAIN_REWIND': {
      label = '残り回数巻き戻り(+1)';
      if (hudRushRemain) { const orig = hudRushRemain.textContent; hudRushRemain.textContent = String((parseInt(orig, 10) || 100) + 1); await wait(960, token); hudRushRemain.textContent = orig; }
      break;
    }
    case 'REMAIN_202': {
      label = '残り回数「202」(レム誕生日)';
      if (hudRushRemain) { const orig = hudRushRemain.textContent; hudRushRemain.textContent = '202'; hudRushRemain.className = 'text-lg sm:text-xl font-black cyan-grad-text leading-none num-fixed'; await wait(960, token); hudRushRemain.textContent = orig; hudRushRemain.className = 'text-lg sm:text-xl font-black gold-grad-text leading-none num-fixed'; }
      break;
    }
    case 'REMAIN_77': {
      label = '残り回数「77」変化';
      if (hudRushRemain) { const orig = hudRushRemain.textContent; hudRushRemain.textContent = '77'; hudRushRemain.className = 'text-lg sm:text-xl font-black rainbow-grad-text leading-none num-fixed'; await wait(960, token); hudRushRemain.textContent = orig; hudRushRemain.className = 'text-lg sm:text-xl font-black gold-grad-text leading-none num-fixed'; }
      break;
    }
    case 'PT_77777': {
      label = '累計払出「77,777個」変化';
      const dispEl = document.getElementById('rushDispDisplay');
      if (dispEl) { const orig = dispEl.textContent; dispEl.textContent = '77,777個'; await wait(960, token); dispEl.textContent = orig; }
      else await wait(600, token);
      break;
    }
    case 'REEL_FLIP': {
      label = '図柄上下反転';
      const arr = rushMode === 'rem' ? remReels : oniReels;
      arr.forEach(el => { if (el) el.style.transform = 'rotate(180deg)'; }); await wait(900, token); arr.forEach(el => { if (el) el.style.transform = ''; }); break;
    }
    case 'REEL_BIG_MID': {
      label = '中図柄巨大化';
      const mid = rushMode === 'rem' ? remReels[1] : oniReels[1];
      if (mid) mid.style.transform = rushMode === 'onigakari' ? 'scale(1.2)' : 'scale(1.48)'; await wait(900, token); if (mid) mid.style.transform = ''; break;
    }
    case 'ALL_ONI_RES': {
      label = '保留すべて「鬼」変化';
      if (rushMode !== 'brain') updateReserveSlots('NORMAL', 'ALL_ONI'); await wait(920, token); if (rushMode !== 'brain') updateReserveSlots('NORMAL', null); break;
    }
    case 'MINI_POKYUN': label = '極小ポキュン音'; StudioAudio.playMiniPokyun(); await wait(840, token); break;
    case 'SCREEN_TILT': label = '液晶わずかに傾き'; Yakumono.shake(); lcdFrame.style.transform = 'rotate(-2.4deg)'; await wait(900, token); lcdFrame.style.transform = ''; break;
    case 'COUNT_6000': {
      label = '残り回数「6000」変化';
      if (hudRushRemain) { const orig = hudRushRemain.textContent; hudRushRemain.textContent = '6000'; hudRushRemain.className = 'text-lg sm:text-xl font-black rainbow-grad-text leading-none num-fixed'; await wait(960, token); hudRushRemain.textContent = orig; hudRushRemain.className = 'text-lg sm:text-xl font-black gold-grad-text leading-none num-fixed'; }
      break;
    }
    case 'RAINBOW_GLINT': label = 'レム＆役物一瞬虹発光'; setCabinetGlow('rainbow'); setYakumonoColor('rainbow'); await wait(220, token); setCabinetGlow('idle'); setYakumonoColor('white'); await wait(680, token); break;
  }
  return label;
}

// -------------------------------------------------------------------------
// 15. ★液晶内ブラックアウト「鬼がかってますね」・カウントアップ・死に戻り・昇格★
// -------------------------------------------------------------------------
// 「鬼がかってますね」カットインのテンポ係数（1.0=旧テンポ約9秒）。高速周回で間延びしないよう約5秒に
const ONI_CUTIN_TEMPO = 0.55;
const oniK = (ms) => Math.round(ms * ONI_CUTIN_TEMPO);
async function playOnigakariImageCutin({
  caption = '鬼がかってますね', dur = 3600, withPokyun = true, fromBlackout = false, token
}) {
  BgmEngine.cut();
  const tate = !!(window.Fx2 && Fx2.on()), imgSrc = tate ? 'oni_tate.webp' : Assets.getOnigakari();     // 縦長の絵は液晶いっぱいに出す（文字は絵の中にある）
  if (tate) { const im = new Image(); im.src = imgSrc; }
  const host = lcdOnigakariOverlay;
  if (!host) return;
  const rnd = (a, b) => a + Math.random() * (b - a);
  let sparkTimer = null;

  try {
    // ① 暗転（液晶内のみ・背景は黒のまま）。役物・レム・背景の光も落とす
    setCabinetGlow('off'); setAmbientBg(''); setSunburst(false);
    host.innerHTML = ''; host.classList.remove('hidden');
    if (!fromBlackout) host.animate([{ opacity: 0 }, { opacity: 1 }], { duration: oniK(420), easing: 'ease-out' });
    await waitFreeze(oniK(fromBlackout ? 700 : 560), token);

    // ② キラキラ（暗闇に星が瞬く。長めに続く）
    const sp = document.createElement('div');
    sp.style.cssText = 'position:absolute;inset:0;pointer-events:none;z-index:20';
    host.appendChild(sp);
    const spawnStar = () => {
      if (!sp.isConnected) return;
      const sz = rnd(3, 9), st = document.createElement('div');
      st.style.cssText = `position:absolute;left:${rnd(4, 96)}%;top:${rnd(6, 94)}%;width:${sz}px;height:${sz}px;border-radius:50%;background:#fff;box-shadow:0 0 ${sz * 2}px ${sz / 2}px rgba(254,240,138,.85);opacity:0`;
      sp.appendChild(st);
      const an = st.animate([{ opacity: 0, transform: 'scale(0)' }, { opacity: 1, transform: 'scale(1.4)' }, { opacity: 0, transform: 'scale(.3)' }],
        { duration: rnd(800, 1500), easing: 'ease-in-out' });
      an.onfinish = () => st.remove();
    };
    for (let i = 0; i < 14; i++) setTimeout(spawnStar, rnd(0, oniK(700)));   // 立ち上がり
    sparkTimer = setInterval(spawnStar, window.Fx2 && Fx2.on() ? 190 : 75);                           // 以降は最後まで継続
    await waitFreeze(oniK(1000), token);                   // キラキラが始まってから

    // ③ キラキラの途中で、画像をとても緩やかにフェードイン
    host.insertAdjacentHTML('afterbegin', `
      <div class="relative z-10 w-full flex flex-col items-center gap-2 px-1">
        <div id="cutinFrameBox" class="relative w-full aspect-video rounded-xl overflow-hidden border-2 border-white/20 bg-black" style="opacity:0">
          ${imgSrc ? `<img src="${imgSrc}" alt="鬼がかってますね" class="w-full h-full object-cover">`
            : `<div class="w-full h-full flex items-center justify-center"><span class="font-mincho text-2xl font-black text-white">${caption}</span></div>`}
          <div id="cutinShimmerBar" class="hidden prism-shimmer-bar"></div>
        </div>
        <div id="cutinCapText" class="font-mincho text-xl sm:text-3xl font-black tracking-widest whitespace-nowrap" style="min-height:1.4em"></div>
      </div>`);
    const box = document.getElementById('cutinFrameBox'), shimmer = document.getElementById('cutinShimmerBar'), cap = document.getElementById('cutinCapText');
    if (box) box.animate([{ opacity: 0 }, { opacity: 1 }], { duration: oniK(3000), easing: 'cubic-bezier(.45,0,.25,1)', fill: 'forwards' });
    await waitFreeze(oniK(3000), token);

    // ④ 画面表示（枠が脈打つ。背景は黒のまま、縁だけ虹）
    if (box) box.classList.add('mystic-halo-frame');
    if (shimmer) shimmer.classList.remove('hidden');
    setCabinetGlow('rainbow'); setYakumonoColor('rainbow');
    await waitFreeze(oniK(600), token);

    // ⑤ 「鬼がかってますね」を左から1文字ずつ、虹色でゆっくり
    if (tate) { await waitFreeze(oniK(2200), token); return; }
    const chars = Array.from(caption);
    if (cap) {
      chars.forEach((ch, i) => {
        const hue = (i * 47) % 360, sp2 = document.createElement('span'); sp2.textContent = ch;
        sp2.style.cssText = `display:inline-block;opacity:0;color:hsl(${hue},96%,72%);text-shadow:0 0 14px hsl(${hue},96%,62%),0 2px 10px rgba(0,0,0,.9)`;
        cap.appendChild(sp2);
        sp2.animate([{ opacity: 0, transform: 'translateX(-14px)' }, { opacity: 1, transform: 'translateX(0)' }],
          { duration: oniK(560), delay: i * oniK(320), easing: 'ease-out', fill: 'forwards' });
      });
    }
    await waitFreeze(chars.length * oniK(320) + oniK(560) + oniK(900), token);
  } finally {
    if (sparkTimer) clearInterval(sparkTimer);
    host.classList.add('hidden'); host.innerHTML = '';
  }
}

function get6000LogoKey(rushMode) {
  const rm = rushMode || (typeof state !== 'undefined' ? state.rushMode : 'onigakari');
  if (rm === 'brain' && Assets.getLogo('brain6000')) return 'brain6000';
  return Assets.getLogo('oni6000') ? 'oni6000' : (Assets.getLogo('brain6000') ? 'brain6000' : null);
}

function applyBonusModeTheme(rushMode, { isDespair = false, is6000 = false } = {}) {
  lcdFrame.classList.remove('mode-despair-bg', 'fx-gold', 'fx-rainbow', 'bonus-theme-brain', 'bonus-theme-rem', 'aya-bonus');
  if (typeof state !== 'undefined' && state.rushAya) lcdFrame.classList.add('aya-bonus');     // ★綾波の余韻：ボーナス画面の縁を淡い青に
  if (isDespair) { lcdFrame.classList.add('mode-despair-bg'); return { titleCls: 'text-lg sm:text-2xl font-black text-slate-100 drop-shadow pop-in', subCls: 'text-[10px] sm:text-xs font-black tracking-[0.16em] text-sky-200 leading-none' }; }
  if (is6000) { lcdFrame.classList.add('fx-rainbow'); return { titleCls: 'text-xl sm:text-3xl font-black rainbow-grad-text pop-in', subCls: 'text-[10px] sm:text-xs font-black tracking-[0.16em] text-amber-300 leading-none' }; }
  if (rushMode === 'brain') { lcdFrame.classList.add('bonus-theme-brain'); return { titleCls: 'text-lg sm:text-2xl font-black purple-grad-text pop-in', subCls: 'text-[10px] sm:text-xs font-black tracking-[0.16em] text-fuchsia-300 leading-none' }; }
  if (rushMode === 'rem') { lcdFrame.classList.add('bonus-theme-rem'); return { titleCls: 'text-lg sm:text-2xl font-black cyan-grad-text pop-in', subCls: 'text-[10px] sm:text-xs font-black tracking-[0.16em] text-sky-300 leading-none' }; }
  lcdFrame.classList.add('fx-gold');
  return { titleCls: 'text-lg sm:text-2xl font-black gold-grad-text pop-in', subCls: 'text-[10px] sm:text-xs font-black tracking-[0.16em] text-amber-300 leading-none' };
}

async function runCountUpBreak6000({ rushMode = 'onigakari', iwakanAnswer = '', token }) {
  try {
    BgmEngine.cut();
    setActiveScene('bonus'); hideIwakanAnswer();
    showRushFace('BONUS_1500', rushMode);
    if (iwakanAnswer) showIwakanAnswer(iwakanAnswer, false);

    const waitRes = await waitInterruptible(1280, token);
    if (waitRes === 'OK_INTERRUPT') { await runSuddenOchiburu6000({ sub: '限界突破!!', rushMode, token }); return; }

    StudioAudio.playSoftHeartbeat(); lcdFrame.classList.add('shake-mid');
    bonusDesc.textContent = '止まらない…!!'; await wait(520, token);

    for (const st of [
      { val: '3,000', snd: () => { StudioAudio.playDon(); StudioAudio.playJakin(); }, desc: '限界突破 3,000!!', color: '#fef08a' },
      { val: '4,500', snd: () => StudioAudio.playFile('slam'), desc: 'さらに上乗せ 4,500!!', color: '#7dd3fc' }
    ]) {
      st.snd();
      bonusMainTitle.className = 'text-3xl sm:text-4xl font-black rainbow-grad-text count-break-pop num-fixed';
      scenePanes.bonus.dataset.pay = `${st.val}個 獲得`; bonusMainTitle.textContent = `${st.val} BONUS!!`; bonusDesc.textContent = st.desc;
      FxCanvas.spawnRing(st.color, 300, 9); FxCanvas.burstRainbow(52);
      if (window.Fx2 && Fx2.on()) Fx2.upStep(st.val === '3,000' ? 1 : 2);
      await wait(680, token);
    }

    bonusMainTitle.getAnimations().filter(x => x.id === 'upstep').forEach(x => x.cancel());
    lcdFrame.classList.remove('shake-mid');
    StudioAudio.playAtari(true); StudioAudio.playSlash(); fireImageRipSlash(window.Fx2 && Fx2.on() ? '4500' : '1500');
    setAmbientBg('rainbow'); setSunburst(true); triggerLamp('rainbow', '6,000!!');
    showFullscreenOverlay({
      mode: 'rainbow', sub: '限界突破', main: '超・鬼がかり 6,000 BONUS!!',
      logoKey: get6000LogoKey(rushMode), premia: true,
      extra: '1,500 → 3,000 → 4,500 → 6,000個（実質純増 5,600発）!!'
    });
    await wait(1100, token); StudioAudio.play6000Fanfare(false); FxCanvas.burstRainbow(68);
    await wait(2150, token);
  } finally { bonusCountNum.classList.add('hidden'); setBonusSceneBackdrop(null); clearGlobalChaosEffects(); hideFullscreenOverlay(); }
}

async function runResultRevivalSequence(token, bonusType = 'BONUS_6000') {
  try {
    BgmEngine.cut(); StudioAudio.playPuchun(); FxCanvas.setAmbient('none'); FxCanvas.clearAll();
    setCabinetGlow('off'); setAmbientBg(''); setSunburst(false);

    lcdFrame.classList.add('fx-rgb-glitch');
    showFullscreenOverlay({ mode: 'blackout', sub: '', main: '', extra: '', scanlines: true });
    await waitFreeze(900, token);
    lcdFrame.classList.remove('fx-rgb-glitch');

    StudioAudio.playSoftHeartbeat();
    FxCanvas.spawnPurpleHands(34);
    if (!(window.Fx2 && Fx2.on())) showFullscreenOverlay({ mode: 'blackout', sub: 'RETURN BY DEATH', main: '……まだ、終わっていない', extra: '', scanlines: true });     // ★v19 大幅アップデート：鼓動と紫の手だけ（文字なし）
    await waitFreeze(1150, token);
    hideFullscreenOverlay();

    setActiveScene('bonus'); setBonusLogo(null); setBonusSceneBackdrop('restart');
    bonusSubLabel.textContent = ''; bonusMainTitle.textContent = ''; bonusDesc.textContent = '';
    StudioAudio.playReStart(); FxCanvas.burstFlames(40);
    await waitFreeze(980, token);

    const nfRv = (bonusType === 'BONUS_1500' || bonusType === 'BONUS_300') && window.NewFx && NewFx.img(bonusType === 'BONUS_1500' ? 'last1500' : 's300');
    if (nfRv) {     // ★プレビュー：全画面で絵をじっくり見せてから、復活の文字
      await NewFx.revival(bonusType === 'BONUS_1500' ? '1500' : '300', token);
    } else if (bonusType === 'BONUS_1500') {            // 1500：金色（虹は使わない）
      StudioAudio.playFile('slam'); StudioAudio.playSlash(); fireImageRipSlash('restart');
      setAmbientBg('rush'); setSunburst(true); setCabinetGlow('gold');
      showFullscreenOverlay({ mode: 'gold', sub: '死に戻り復活', main: '鬼がかり 1,500 BONUS!!', logoKey: 'rezeroChain', premia: false,
        extra: '絶望からの逆転!! 払出 1,500個（純増 1,400発）＋ ST144回復活!!' });
      await wait(950, token); StudioAudio.play1500Jackpot(true); FxCanvas.burstGold(60);
      await wait(2100, token);
    } else if (bonusType === 'BONUS_300') {      // 300：青白（控えめに、でも復活の喜び）
      StudioAudio.playFile('slam'); StudioAudio.playSlash(); fireImageRipSlash('restart');
      setSunburst(false); setCabinetGlow('gold');
      showFullscreenOverlay({ mode: 'blackout', sub: '死に戻り復活', main: '鬼がかり 300 BONUS', logoKey: 'rezeroPurple', premia: false,
        extra: '首の皮一枚でつながった!! 払出 300個（純増 280発）＋ ST144回復活!!' });
      await wait(950, token); StudioAudio.play300Sound(); FxCanvas.spawnRing('#38bdf8', 320, 9); FxCanvas.burstGold(32);
      await wait(2000, token);
    } else {
      StudioAudio.playFile('niji'); StudioAudio.playAtari(true); StudioAudio.playSlash();
      fireImageRipSlash('restart');
      setAmbientBg('rainbow'); setSunburst(true); triggerLamp('rainbow', '死に戻り復活!!');
      showFullscreenOverlay({
        mode: 'rainbow', sub: '死に戻り復活', main: '超・鬼がかり 6,000 BONUS!!',
        logoKey: get6000LogoKey(), premia: true,
        extra: '絶望からの奇跡の逆転!! 払出 6,000個（純増 5,600発）＋ ST144回復活!!'
      });
      await wait(950, token); StudioAudio.play6000Fanfare(false); FxCanvas.burstRainbow(72);
      await wait(2200, token);
    }
  } finally { setBonusSceneBackdrop(null); clearGlobalChaosEffects(); hideFullscreenOverlay(); }
}

// ★v16 「Re:」：ST最終回転（144回転目）のRe:Start。巻き戻しでSTが 1→144 まで数え上がって完全復活
async function runReRewind(token) {
  const host = lcdFrame; if (!host) return;
  const ov = document.createElement('div');
  ov.style.cssText = 'position:absolute;inset:0;z-index:95;pointer-events:none;display:flex;flex-direction:column;align-items:center;justify-content:center;overflow:hidden;background:radial-gradient(circle at 50% 45%,rgba(28,10,40,.95),rgba(0,0,0,.98));border-radius:inherit';
  ov.innerHTML = `<svg viewBox="0 0 200 200" style="position:absolute;width:min(78%,300px);opacity:.5">
      <circle cx="100" cy="100" r="88" fill="none" stroke="#e9d5ff" stroke-width="3"/>
      ${Array.from({ length: 12 }, (_, i) => { const a = i * Math.PI / 6; return `<line x1="${100 + 76 * Math.sin(a)}" y1="${100 - 76 * Math.cos(a)}" x2="${100 + 86 * Math.sin(a)}" y2="${100 - 86 * Math.cos(a)}" stroke="#e9d5ff" stroke-width="${i % 3 ? 2 : 4}"/>`; }).join('')}
      <line class="rw-m" x1="100" y1="100" x2="100" y2="26" stroke="#fff" stroke-width="4" stroke-linecap="round" style="transform-origin:100px 100px"/>
      <line class="rw-h" x1="100" y1="100" x2="100" y2="50" stroke="#c4b5fd" stroke-width="6" stroke-linecap="round" style="transform-origin:100px 100px"/>
      <circle cx="100" cy="100" r="5" fill="#fff"/></svg>
    <div class="rw-sub" style="position:relative;font-weight:900;font-size:clamp(11px,2.6vw,14px);letter-spacing:.35em;color:#e9d5ff;opacity:.9">REWIND</div>
    <div class="rw-num" style="position:relative;font-weight:900;font-size:clamp(46px,15vw,96px);line-height:1;color:#fff;font-variant-numeric:tabular-nums;text-shadow:0 0 18px rgba(196,181,253,.9),0 2px 0 #000">0</div>
    <div class="rw-lab" style="position:relative;font-weight:900;font-size:clamp(11px,2.8vw,15px);color:#fde68a;margin-top:4px">ST 回転数</div>`;
  const nfRe = window.NewFx && NewFx.img('re');     // ★プレビュー：暗転の全画面（上のロゴまで覆う）。白黒のエミリアと時計 → 「Re:」でカラーに
  const f2Re = !!(window.Fx2 && Fx2.on());     // ★v19 白黒は、その場で変換せず作り済みの絵を使う
  let rwBg = null, fullHost = null;
  let rwFx = null;
  if (nfRe) {
    try { await NewFx.ready(f2Re ? [nfRe, 'nf_re_g.webp'] : [nfRe], f2Re ? 6000 : 2500); } catch (e) {}
    const sv = ov.querySelector('svg'); if (sv) sv.style.display = 'none';
    fullHost = NewFx.fullOpen();
    ov.style.background = '#000'; ov.style.zIndex = '1';
    rwBg = document.createElement('div');
    rwBg.style.cssText = `position:absolute;inset:0;background:url(${nfRe}) center/cover;${f2Re ? '' : 'filter:grayscale(1) brightness(.55) contrast(1.1);transition:filter .5s ease'}`;
    if (f2Re) rwBg.innerHTML = '<div style="position:absolute;inset:0;background:url(nf_re_g.webp) center/cover;transition:opacity .5s ease"></div>';
    const rwShade = document.createElement('div'); rwShade.style.cssText = 'position:absolute;inset:0;background:radial-gradient(ellipse at 50% 42%,rgba(0,0,0,.55),rgba(0,0,0,.15) 60%,rgba(0,0,0,.5))';
    ov.insertBefore(rwShade, ov.firstChild); ov.insertBefore(rwBg, ov.firstChild);
    rwBg.animate([{ opacity: 0, transform: 'scale(1.15)' }, { opacity: 1, transform: 'scale(1)' }], { duration: 4200, easing: 'ease-out', fill: 'forwards' });
  }
  const keepPos = getComputedStyle(host).position === 'static'; if (keepPos) host.style.position = 'relative';
  (fullHost || host).appendChild(ov);
  if (fullHost) { try { rwFx = NewFx.makeFx(ov, { sparks: 'white', rate: .5 }); } catch (e) {} }
  const scene = host.querySelector('#lcdScenes') || null;
  const oldF = host.style.filter;
  try {
    BgmEngine.cut(); StudioAudio.playPuchun(); FxCanvas.setAmbient('none');
    if (!f2Re) { host.style.transition = 'filter .25s'; host.style.filter = 'grayscale(1) contrast(1.15)'; }
    const m = ov.querySelector('.rw-m'), hh = ov.querySelector('.rw-h'), num = ov.querySelector('.rw-num'), lab = ov.querySelector('.rw-lab');
    m.animate([{ transform: 'rotate(0deg)' }, { transform: 'rotate(-2160deg)' }], { duration: 3600, easing: 'cubic-bezier(.5,0,.2,1)', fill: 'forwards' });
    hh.animate([{ transform: 'rotate(0deg)' }, { transform: 'rotate(-180deg)' }], { duration: 3600, easing: 'cubic-bezier(.5,0,.2,1)', fill: 'forwards' });
    let stTag = null;
    if (rwBg && !(window.Fx2 && Fx2.on())) {     // （★v19 は先に LAST を出しているので省く）
      // ★プレビュー：まず「ST最終回転」を大きく（オート中は回転数を見ていないため）
      num.style.opacity = '0'; lab.style.opacity = '0'; ov.querySelector('.rw-sub').style.opacity = '0';
      stTag = document.createElement('div');
      stTag.style.cssText = 'position:absolute;left:0;right:0;top:44%;text-align:center;font-size:clamp(44px,14vw,84px);z-index:8';
      stTag.innerHTML = NewFx.pz('ST最終回転', 'red'); ov.appendChild(stTag);
      stTag.animate([{ transform: 'scale(2.2)', opacity: 0 }, { transform: 'scale(1)', opacity: 1 }], { duration: 360, easing: 'cubic-bezier(.2,.9,.3,1.2)', fill: 'forwards' });
      try { StudioAudio.playDon(); vibe([60]); } catch (e) {}
      await wait(1300, token);
      // 巻き戻し中は上に小さく残す
      await stTag.animate([{ top: '44%', fontSize: getComputedStyle(stTag).fontSize }, { top: '16%', fontSize: 'clamp(22px,7vw,40px)' }], { duration: 380, easing: 'ease-in-out', fill: 'forwards' }).finished;
      num.style.opacity = ''; lab.style.opacity = ''; ov.querySelector('.rw-sub').style.opacity = '';
    }
    await wait(500, token);
    // 1→144：はじめはゆっくり、だんだん速く（約3秒）
    const T = 3000, t0 = performance.now();
    let shown = 0;
    while (shown < 144) {
      await wait(16, token);
      const k = Math.min(1, (performance.now() - t0) / T), v = Math.max(1, Math.min(144, Math.round(144 * k * k)));
      if (v !== shown) {
        if (Math.floor(v / 6) !== Math.floor(shown / 6) || shown === 0) { try { StudioAudio.playCursor(); } catch (e) {} }
        shown = v; num.textContent = String(v);
      }
    }
    host.style.filter = oldF || '';
    try { StudioAudio.playDon(); StudioAudio.playReStart(); vibe([90, 40, 160]); } catch (e) {}
    try { FxCanvas.burstRainbow(70); FxCanvas.spawnRing('#c4b5fd', 320, 9); } catch (e) {}
    if (rwBg && f2Re) rwBg.firstChild.style.opacity = '0'; else if (rwBg) rwBg.style.filter = 'none'; else ov.style.background = 'radial-gradient(circle at 50% 45%,rgba(91,33,182,.96),rgba(8,0,20,.98))';
    if (rwBg) {     // ★「ST最終回転 Re:Start!!」を大きく。閃光・衝撃波・揺れ・光の粒
      if (stTag) stTag.remove();
      try { NewFx.flash(ov, '#fff', 520, 9); NewFx.shake(fullHost, 16, 520); rwFx.set({ sparks: 'rainbow', rate: 1.6 }); rwFx.burst(110, 'rainbow'); rwFx.shock('#e9d5ff'); setTimeout(() => { try { rwFx.shock('#ffffff'); NewFx.shake(fullHost, 8, 300); } catch (e) {} }, 400); const rr = NewFx.rays(ov, 'rgba(230,210,255,.45)', 1, 12); rr.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 500, fill: 'forwards' }); } catch (e) {}
      ov.querySelector('.rw-sub').className = 'rw-sub'; ov.querySelector('.rw-sub').style.cssText = 'position:relative;font-size:clamp(28px,9vw,48px)';
      ov.querySelector('.rw-sub').innerHTML = NewFx.pz('ST最終回転', 'red');
      num.className = 'rw-num'; num.style.cssText = 'position:relative;font-size:clamp(56px,18vw,116px);margin:8px 0';
      num.innerHTML = f2Re ? '<img src="re_ao.webp" alt="Re:Start" style="width:min(88vw,430px)">' : NewFx.pz('Re:Start!!', 'rb');
      num.animate([{ transform: 'scale(2.2)', opacity: 0 }, { transform: 'scale(.95)', opacity: 1, offset: .7 }, { transform: 'scale(1)' }], { duration: 480, easing: 'ease-out' });
      lab.style.cssText = 'position:relative;font-weight:900;font-size:clamp(16px,5vw,24px);color:#fff7ed;background:rgba(0,0,0,.78);border:1px solid rgba(216,180,254,.7);padding:6px 16px;border-radius:12px;margin-top:6px';
      lab.textContent = 'ST144回 完全復活!!';
      await wait(2600, token);
    } else {
    ov.querySelector('.rw-sub').textContent = 'Re:';
    ov.querySelector('.rw-sub').style.cssText += ';font-size:clamp(28px,8vw,52px);letter-spacing:.05em;color:#fff;text-shadow:0 0 16px #a78bfa';
    num.animate([{ transform: 'scale(1.6)' }, { transform: 'scale(1)' }], { duration: 380, easing: 'cubic-bezier(.2,.9,.3,1)' });
    lab.textContent = 'ST144回 完全復活!!'; lab.style.fontSize = 'clamp(15px,4vw,22px)';
    await wait(1700, token);
    }
  } finally {
    host.style.filter = oldF || ''; if (rwFx) rwFx.stop(); ov.remove(); if (fullHost) NewFx.fullClose(fullHost); if (keepPos) host.style.position = '';
  }
}

async function runWhale3000Direct(token) {
  try {
    BgmEngine.cut();
    await triggerYakumonoDrop({ color: 'rainbow', holdMs: 920, withNiziiroBack: true, token });
    setAmbientBg('rainbow'); setSunburst(true); fireGlobalRainbowFlash();
    StudioAudio.playSlash(); firePhysicalSplitSlash();
    showFullscreenOverlay({
      mode: 'rainbow', sub: '白鯨討伐・3,000 BONUS', main: '鬼がかり 3,000 BONUS!!',
      logoKey: 'rezeroChain', premia: true,
      extra: '払出 3,000個（純増 2,800発）＋ 鬼がかりRUSH直行!!'
    });
    StudioAudio.play3000Jackpot(); triggerLamp('rainbow', '3,000!!');
    lcdFrame.classList.add('fx-rainbow', 'shake-burst'); 
    await wait(2200, token); lcdFrame.classList.remove('shake-burst');
  } finally { clearGlobalChaosEffects(); hideFullscreenOverlay(); }
}

async function runSuddenOchiburu6000({ sub = '鬼がかりRUSH', extra = '払出 6,000個（実質純増 5,600発）獲得!!', rushMode = null, skipAlarm = false, scroll = false, iwakanAnswer = '', token }) {
  try {
    BgmEngine.cut();
    if (scroll) { await playOchiburuScroll(token, { alarm: !skipAlarm }); skipAlarm = true; }   // ★v9.30「落ちブル」の縦文字が流れてから6000
    if (!skipAlarm) StudioAudio.playAtari(true);
    setAmbientBg('rainbow'); setSunburst(true); setPageMegaShake(true); fireGlobalRainbowFlash();
    triggerLamp('rainbow', '6,000!!'); lcdFrame.classList.add('fx-rainbow', 'shake-intense'); 
    FxCanvas.spawnLightning('#fef08a', 6); FxCanvas.burstRainbow(72);
    showFullscreenOverlay({ mode: 'rainbow', sub, main: '超・鬼がかり 6,000 BONUS!!', logoKey: get6000LogoKey(rushMode), premia: true, extra });
    if (iwakanAnswer) showFsIwakanAnswer(iwakanAnswer);
    await wait(scroll ? 150 : skipAlarm ? 300 : 1250, token);
    setPageMegaShake(false); lcdFrame.classList.remove('shake-intense');
    StudioAudio.play6000Fanfare(false); FxCanvas.burstRainbow(64);
    await wait(2150, token);
  } finally { clearGlobalChaosEffects(); hideFullscreenOverlay(); }
}

async function runSudden3sFreeze6000(token) {
  try {
    BgmEngine.cut(); StudioAudio.playPuchun(); FxCanvas.setAmbient('none'); FxCanvas.clearAll();
    setCabinetGlow('off'); setAmbientBg(''); setSunburst(false);
    if (lcdOnigakariOverlay) { lcdOnigakariOverlay.innerHTML = ''; lcdOnigakariOverlay.classList.remove('hidden'); }
    await waitFreeze(oniK(1800), token);

    await playOnigakariImageCutin({ caption: '鬼がかってますね', dur: 3500, withPokyun: true, fromBlackout: true, token });

    StudioAudio.playSlash(); StudioAudio.playAtari(true); firePhysicalSplitSlash();
    setAmbientBg('rainbow'); setSunburst(true);
    showFullscreenOverlay({ mode: 'rainbow', sub: '鬼がかってますね', main: '超・鬼がかり 6,000 BONUS!!', logoKey: get6000LogoKey(), premia: true, extra: '払出 6,000個（実質純増 5,600発）獲得!!' });
    StudioAudio.play6000Fanfare(false); triggerLamp('rainbow', '6,000!!');
    lcdFrame.classList.add('fx-rainbow'); 
    await wait(2300, token);
  } finally { clearGlobalChaosEffects(); hideFullscreenOverlay(); }
}

async function runGoldenPromotionSequence({
  fakeSub, fakeTitle, fakeDesc, fakeStyle = 'despair', fakeRestart = false,
  fakeSound = '300', fakeIsRush = false, fakeBurstGold = false, rushMode = 'onigakari',
  iwakanAnswer = '', finalSub, finalTitle, finalExtra, finalSound = '6000',
  crashType = 'auto', normalEndHook = null, remainRoll = false, token
}) {
  let mode = crashType, useRareWhisper = false;
  if (mode === 'auto') {
    if (finalSound === '6000') {
      const r = Math.random();
      if (fakeRestart || fakeSound === 'restart') mode = r < 0.45 ? 'pokyun' : 'slash';
      else if (r < 0.46) mode = 'freeze3s';     // ★v19.17 切り裂きは呼ぶ側で決める（crash:'slash'）。ここは、それ以外の昇格だけ
      else {
        const pool = ['drop', 'shatter', 'quake'];
        mode = pool[Math.floor(Math.random() * pool.length)];
        if (Math.random() < 0.22) useRareWhisper = true;
      }
    } else {
      const pool = ['freeze3s', 'slash', 'botan', 'shatter'];
      mode = pool[Math.floor(Math.random() * pool.length)];
    }
  }

  const finalLogoKey = finalSound === '6000' ? get6000LogoKey(rushMode) : 'oniRush';
  const ripSource = (fakeRestart || fakeSound === 'restart') ? 'restart' : (fakeSound === '300' ? '300' : (fakeSound === '1500' ? '1500' : null));
  // ★v19.08 切り裂き：斬る → 止まって裂け目から光がもれる（溜め）→ 一気に開く。音は開く瞬間に合わせる
  // ★v19.11 昇格のタイミングを散らす。どれも、引き裂かれる瞬間までは本物の当たりと同じ流れ
  // ★v19.15 全部『その場で』上がる（RUSHに戻ったあと・回り始めてからは、潜伏に見えるので無し）
  //   Re:Start … rew 35% 巻き戻して色が戻った所／go 65% 『Re:ady → GO!』の途中
  //   300・1500 … 当たりの画面のまま。fast 30% 出た直後／mid 40% 見ている途中／late 30% 終わる寸前（本物は1.28秒で終わる）
  const fromRe = ripSource === 'restart', r01 = Math.random(), devAt = TestMode.active ? DevForce.promoAt : null; DevForce.promoAt = null;
  const at = !(ripSource && fakeIsRush && !remainRoll && (mode === 'slash' || mode === 'pokyun') && window.Fx2 && Fx2.on()) ? '' : devAt || (fromRe ? (r01 < .35 ? 'rew' : 'go') : r01 < .3 ? 'fast' : r01 < .7 ? 'mid' : 'late');
  let ripNow = false;
  const tear = async (snds) => {
    if (ripSource && window.Fx2 && Fx2.on()) {
      const open = await Fx2.rip(ripNow ? 'now' : ripSource, token);
      if (ripNow) { state.phase = 'ANIMATING'; setControlMode('BUSY'); setActiveScene('bonus'); lcdFrame.querySelectorAll(':scope > .f2-rg, :scope > .f2-re').forEach(e => e.remove()); }
      snds(); open(); return;
    }
    snds(); if (ripSource) fireImageRipSlash(ripSource); else firePhysicalSplitSlash();
  };

  try {
    BgmEngine.cut();
    setActiveScene('bonus'); hideIwakanAnswer();

    if (fakeRestart || fakeSound === 'restart') {
      showRushFace('RESTART', rushMode);
    } else if ((fakeSound === '300' || fakeSound === '1500') && fakeIsRush) {
      showRushFace(fakeSound === '300' ? 'BONUS_300' : 'BONUS_1500', rushMode);
    } else {
      if (fakeSound === 'fail') StudioAudio.playFail();
      else StudioAudio.play1500Jackpot(fakeIsRush);
      const th = applyBonusModeTheme(rushMode, { isDespair: fakeStyle === 'despair' });
      setBonusSceneBackdrop(null);
      setBonusLogo(fakeStyle === 'despair' || rushMode === 'brain' ? 'rezeroPurple' : 'rezeroChain');
      bonusSubLabel.className = th.subCls; bonusMainTitle.className = th.titleCls;
      bonusSubLabel.textContent = fakeSub; bonusMainTitle.textContent = fakeTitle; bonusDesc.textContent = fakeDesc;
    }

    if (iwakanAnswer && !useRareWhisper) showIwakanAnswer(iwakanAnswer, false);

    // ★v9.30 本家の法則：Re:Startなのに残り回数が止まらず回り続ける → 6000へ昇格濃厚
    let rollT = null, rollOrig = null;
    if (remainRoll && (fakeRestart || fakeSound === 'restart') && typeof hudRushRemain !== 'undefined' && hudRushRemain) {
      rollOrig = hudRushRemain.textContent;
      rollT = setInterval(() => { hudRushRemain.textContent = String(Math.floor(Math.random() * 144) + 1); }, 60);
    }
    let waitRes;
    try { waitRes = mode === 'hold' ? (await wait(1700, token), null) : await waitInterruptible(rollT ? 1900 : at === 'fast' ? 300 + Math.random() * 250 : at === 'mid' ? 600 + Math.random() * 350 : at === 'late' ? 960 + Math.random() * 200 : (fakeRestart || fakeSound === 'restart') && window.Fx2 && Fx2.on() ? 900 : 1280, token)     /* ★v19 本物のRe:Startと、止まっている長さをそろえる */; }
    finally { if (rollT) { clearInterval(rollT); hudRushRemain.textContent = rollOrig; } }

    if (mode === 'hold') {      // ★ボタン長押し（超プレミア）：1500画面のまま→ヒビ→長押し→押し切ると割れて6000
      await spHoldChallenge(token);
      StudioAudio.playFile('niji'); StudioAudio.playSlash(); if (!(window.Fx2 && Fx2.on())) StudioAudio.playOchiburu(true);     // 音は、ボタンが落ちた瞬間に鳴っている
      fireShatterFly();
      setAmbientBg('rainbow'); setSunburst(true); triggerLamp('rainbow', '6,000!!');
      showFullscreenOverlay({ mode: 'rainbow', sub: finalSub, main: finalTitle, logoKey: finalLogoKey, premia: true, extra: finalExtra });
      lcdFrame.classList.add('fx-rainbow', 'shake-burst'); 
      await wait(650, token); StudioAudio.play6000Fanfare(false); FxCanvas.burstRainbow(80); FxCanvas.burstGold(60);
      await wait(2500, token); lcdFrame.classList.remove('shake-burst'); return;
    }

    if (waitRes === 'OK_INTERRUPT') {
      await tear(() => { StudioAudio.playSlash(); StudioAudio.playAtari(true); });
      setAmbientBg('rainbow'); setSunburst(true);
      showFullscreenOverlay({ mode: 'rainbow', sub: finalSub, main: finalTitle, logoKey: finalLogoKey, premia: true, extra: finalExtra });
      triggerLamp('rainbow', '6,000!!'); lcdFrame.classList.add('fx-rainbow', 'shake-burst'); 
      await wait(1100, token); StudioAudio.play6000Fanfare(false); await wait(2000, token);
      lcdFrame.classList.remove('shake-burst'); return;
    }

    if (at === 'rew') { await Fx2.restartGo(token, { stop: true }); await wait(120 + Math.random() * 300, token); ripNow = true; }
    if (at === 'go') { await Fx2.restartGo(token); await promoReadyGo(token); ripNow = true; }

    if (mode === 'pokyun') {
      await tear(() => { StudioAudio.playFile('niji'); StudioAudio.playAtari(true); StudioAudio.playSlash(); });
      setAmbientBg('rainbow'); setSunburst(true); triggerLamp('rainbow', '6,000!!');
      showFullscreenOverlay({ mode: 'rainbow', sub: finalSub, main: finalTitle, logoKey: finalLogoKey, premia: true, extra: finalExtra });
      lcdFrame.classList.add('fx-rainbow', 'shake-burst'); 
      await wait(950, token); StudioAudio.play6000Fanfare(false); FxCanvas.burstRainbow(72);
      await wait(2200, token); lcdFrame.classList.remove('shake-burst'); return;
    }

    if (mode === 'slash' && ripSource) {
      await tear(() => { StudioAudio.playFile('niji'); StudioAudio.playSlash(); StudioAudio.playAtari(true); });
      setAmbientBg('rainbow'); setSunburst(true);
      showFullscreenOverlay({ mode: 'rainbow', sub: finalSub, main: finalTitle, logoKey: finalLogoKey, premia: true, extra: finalExtra });
      triggerLamp('rainbow', finalSound === '3000' ? 'RUSH!!' : '6,000!!');
      lcdFrame.classList.add('fx-rainbow', 'shake-burst'); 
      await wait(950, token);
      if (finalSound === '3000') StudioAudio.play3000Jackpot(); else StudioAudio.play6000Fanfare(false);
      await wait(2150, token); lcdFrame.classList.remove('shake-burst'); return;
    }

    if (mode === 'botan') {
      showUniversalBotan({ label: '一撃昇格!!', vibe: 'max', color: 'rainbow', drop: true });
      if (window.Fx2) Fx2.drop(true); StudioAudio.playOchiburu(true); setPageMegaShake(true); await wait(1050, token);
      setPageMegaShake(false); hideUniversalBotan();
      await tear(() => StudioAudio.playSlash());
      setAmbientBg('rainbow'); setSunburst(true);
      showFullscreenOverlay({ mode: 'rainbow', sub: finalSub, main: finalTitle, logoKey: finalLogoKey, premia: true, extra: finalExtra });
      triggerLamp('rainbow', finalSound === '3000' ? 'RUSH!!' : '6,000!!');
      lcdFrame.classList.add('fx-rainbow', 'shake-burst'); 
      await wait(260, token);
      if (finalSound === '3000') StudioAudio.play3000Jackpot(); else StudioAudio.play6000Fanfare(false);
      await wait(2150, token); lcdFrame.classList.remove('shake-burst'); return;
    }

    if (useRareWhisper) {
      StudioAudio.playSoftHeartbeat(); showIwakanAnswer('これから脳が震える…', true);
      await wait(1500, token);
    }

    if (normalEndHook && mode === 'freeze3s') await normalEndHook();   // 通常終了画面まで進んでから暗転

    StudioAudio.playPuchun(); FxCanvas.setAmbient('none'); FxCanvas.clearAll();
    setCabinetGlow('off'); setAmbientBg(''); setSunburst(false);
    lcdFrame.classList.remove('fx-gold', 'fx-rainbow', 'mode-despair-bg', 'bonus-theme-brain', 'bonus-theme-rem');

    if (mode === 'freeze3s') {
      if (lcdOnigakariOverlay) { lcdOnigakariOverlay.innerHTML = ''; lcdOnigakariOverlay.classList.remove('hidden'); }
      await waitFreeze(oniK(1600), token);
      await playOnigakariImageCutin({ caption: '鬼がかってますね', dur: 3400, withPokyun: true, fromBlackout: true, token });
    } else {
      showFullscreenOverlay({ mode: 'blackout', sub: '', main: '', extra: '', scanlines: false });
      await wait(650, token);
      StudioAudio.playCrackNoise(); crtScanLayer.classList.remove('hidden');
      lcdFrame.classList.add('fx-glitch'); FxCanvas.spawnRedCracks();
      await wait(450, token); lcdFrame.classList.remove('fx-glitch');
    }

    FxCanvas.clearCracks();
    if (mode !== 'freeze3s') StudioAudio.playFile('niji');
    StudioAudio.playSlash(); StudioAudio.playAtari(true);
    if (mode === 'drop') fireDropCrash(fakeTitle);
    else if (mode === 'shatter') fireShatterFly();
    else if (mode === 'quake') fireMegaQuakeBrainBreak();
    else if (ripSource) fireImageRipSlash(ripSource);
    else firePhysicalSplitSlash();

    setAmbientBg('rainbow'); setSunburst(true);
    showFullscreenOverlay({ mode: 'rainbow', sub: finalSub, main: finalTitle, logoKey: finalLogoKey, premia: true, extra: finalExtra });
    triggerLamp('rainbow', finalSound === '3000' ? 'RUSH!!' : '6,000!!');
    lcdFrame.classList.add('fx-rainbow', 'shake-burst'); 
    await wait(mode === 'freeze3s' ? 150 : 950, token);
    if (finalSound === '3000') StudioAudio.play3000Jackpot(); else StudioAudio.play6000Fanfare(false);
    await wait(2150, token); lcdFrame.classList.remove('shake-burst');
  } finally { setBonusSceneBackdrop(null); clearGlobalChaosEffects(); hideFullscreenOverlay(); }
}

// =========================================================================
// ★v10.00 本家RUSH演出（Geminiで作った素材＋コードの動き）
//   落ちブル（縦文字）／落ちブルATTACK／アルヒューマ（氷）／鬼チャンス目（銅・銀・金・6000）／言質とりました／6000群
//   諦め注意（ラスト3回転の6000）／RUSHセレクト画面／レムぷる／隠し先バイブ／レム告知の特殊点滅・無音点灯
//   どれも見せ方だけ。当たり／ハズレと当たりの種類は先に決まっていて、演出はそれに合わせて選ぶだけ（内部確率は不変）
// =========================================================================
const REM6_PATS = ['SLOW_GLOW', 'CLASSIC_FLASH', 'RAINBOW', 'DOUBLE_BLINK'];   // レム告知：6000濃厚の点灯パターン
const REM15_PATS = ['SP_BLINK', 'SILENT'];                                      // レム告知：1500以上濃厚（特殊点滅・無音点灯）
(function injectV10Css() {
  const st = document.createElement('style');
  st.textContent = `
  .v9-layer { position:absolute; inset:0; overflow:hidden; pointer-events:none; }
  .v9-abs { position:absolute; max-width:none !important; max-height:none !important; }
  .res-blink-sp { animation: v9ResSp .42s steps(1, end) infinite; }
  @keyframes v9ResSp { 0% { background: linear-gradient(135deg,#fde68a,#f472b6,#38bdf8); box-shadow: 0 0 14px 3px rgba(253,224,71,.95); color:#111; border-color:#fff; }
    50% { background:#050505; box-shadow:none; color:#fde68a; border-color:#fde68a; } }
  .res-furu { animation: v9Furu .08s linear infinite; }
  @keyframes v9Furu { 0% { transform: translate(0,0) rotate(0); } 25% { transform: translate(1.5px,-1px) rotate(5deg); } 50% { transform: translate(-1.5px,1px) rotate(-5deg); } 75% { transform: translate(1px,1px) rotate(3deg); } }
  .v9-minirem { position:absolute; right:1%; bottom:0; height:46%; width:auto; z-index:30; pointer-events:none; transform-origin: 50% 92%;
    filter: drop-shadow(0 0 10px rgba(125,211,252,.85)) drop-shadow(0 4px 6px rgba(0,0,0,.6)); }
  .v9-title { font-weight:900; font-style:italic; letter-spacing:.04em; white-space:nowrap;
    background: linear-gradient(180deg,#fff 0%,#fde68a 38%,#f97316 58%,#fff7d1 100%); -webkit-background-clip:text; background-clip:text; color:transparent; }
  @keyframes recRbOk { 0% { background-position: 0% 50%; } 100% { background-position: 220% 50%; } }
  .rsel-card { position:absolute; left:50%; top:58%; height:auto; max-width:none !important; transition: transform .34s cubic-bezier(.2,.9,.3,1), opacity .34s, filter .34s; will-change: transform; -webkit-user-drag:none; }
  `;
  document.head.appendChild(st);
})();

// ★液晶全体を覆う演出が出ている間は、左下のレム（役物）を隠す（演出に被らないように）
(function railRemAutoHide() {
  const lf = document.getElementById('lcdFrame'); if (!lf || typeof MutationObserver === 'undefined') return;
  const st = document.createElement('style'); st.textContent = 'body.lcd-cover #railRem { opacity: 0 !important; }'; document.head.appendChild(st);
  const upd = () => document.body.classList.toggle('lcd-cover', !!lf.querySelector(':scope > [data-cover="1"]'));
  new MutationObserver(upd).observe(lf, { childList: true });
})();
// LCDの上に1枚かぶせる（data-cover：背景キャンバスはその間お休み）
function v9Layer(z = 49, bg = '#000') {
  const w = spDiv(lcdFrame, `z-index:${z};background:${bg};`, 'v9-layer');
  w.dataset.cover = '1';
  return w;
}
function v9Flash(wrap, ms = 420, color = '#fff', z = 20, peak = .95) {
  const f = spDiv(wrap, `position:absolute;inset:0;background:${color};z-index:${z};pointer-events:none;opacity:0;`);
  f.animate([{ opacity: peak }, { opacity: 0 }], { duration: ms, easing: 'ease-out', fill: 'forwards' });
  setTimeout(() => f.remove(), ms + 40);
}
function v9Img(parent, src, cls, css = '') {
  const im = document.createElement('img'); im.src = src; im.alt = ''; im.draggable = false;
  if (cls) im.className = cls; if (css) im.style.cssText += css;
  parent.appendChild(im); return im;
}
// 縦横比 ar（幅÷高さ）の箱を液晶に収まる最大の大きさで真ん中に置く
function v10Box(parent, ar, z = 3, scale = 1) {
  const W = (lcdFrame && lcdFrame.clientWidth) || 360, H = (lcdFrame && lcdFrame.clientHeight) || 300;
  let w = W * scale, h = w / ar; if (h > H * scale) { h = H * scale; w = h * ar; }
  w = Math.round(w); h = Math.round(h);
  return spDiv(parent, `position:absolute;left:50%;top:50%;width:${w}px;height:${h}px;margin-left:${-w / 2}px;margin-top:${-h / 2}px;z-index:${z};`);
}

// ---------------------------------------------------------------- 落ちブル（落ちブル音と同時に、画面いっぱいの「落」→縦に流れる）
//   素材：ochiburu.webp（虹文字＋黒フチ＋炎の光。背景は透明）。背景は虹（niziiro）＋回る光の筋
async function playOchiburuScroll(token, { alarm = true } = {}) {
  if (!lcdFrame) return;
  try { if (typeof pmNote === 'function') pmNote('ochiscroll'); } catch (e) {}     // 称号「落ちブルの洗礼」（縦文字はRUSH中だけ）
  const src = SpImg.get('ochiburu.webp');
  const wrap = v9Layer(49);
  try {
    try { BgmEngine.cut(); } catch (e) {}
    if (window.Fx2) Fx2.drop(true); if (alarm) { try { StudioAudio.playOchiburu(true); } catch (e) {} }
    spBackground(wrap, 'rainbow', 0);
    spSunburst(wrap, { speed: 4200, alpha: .3, z: 1 });
    spDiv(wrap, 'z-index:2;', 'sp-sparkle');
    v9Flash(wrap, 380);
    spShake(lcdFrame, 10);
    try { FxCanvas.spawnLightning('#fef08a', 6); FxCanvas.spawnRing('#fde68a', 380, 11); FxCanvas.burstRainbow(60); } catch (e) {}
    const H = lcdFrame.clientHeight || 300, W = lcdFrame.clientWidth || 360;
    const th = Math.round(Math.min(H * 3.6, W * 0.98 / 0.51));        // 4文字の縦長。1文字がほぼ画面いっぱい
    const cFirst = th * 3 / 8, cLast = -th * 3 / 8, cOut = -(H / 2 + th / 2 + 10);
    const T = (c, s = 1) => `translate(-50%,calc(-50% + ${Math.round(c)}px)) scale(${s})`;
    const D = 2300;
    const kf = [{ transform: T(cFirst, 1.35), offset: 0 }, { transform: T(cFirst, 1), offset: .07 }, { transform: T(cFirst, 1), offset: .2 },
      { transform: T(cLast, 1), offset: .82 }, { transform: T(cOut, 1), offset: 1 }];
    const mk = (op, z, d) => {
      let el;
      if (src) el = v9Img(wrap, src, 'v9-abs', `left:50%;top:50%;height:${th}px;width:auto;opacity:${op};z-index:${z};`);
      else {
        el = spDiv(wrap, `position:absolute;left:50%;top:50%;z-index:${z};opacity:${op};writing-mode:vertical-rl;font-weight:900;font-size:${Math.round(th / 4.2)}px;line-height:1.02;color:#fff;-webkit-text-stroke:5px #111;paint-order:stroke fill;text-shadow:0 0 18px #f59e0b;`);
        el.textContent = '落ちブル';
      }
      el.animate(kf, { duration: D, delay: d, easing: 'linear', fill: 'both' });
      return el;
    };
    mk(.15, 4, 80); mk(.3, 5, 40); mk(1, 6, 0);         // 後ろの2枚は残像（動きの速さを見せる）
    setTimeout(() => { try { spShake(lcdFrame, 6); FxCanvas.spawnLightning('#ffffff', 4); spSweep(wrap, 0, 8); } catch (e) {} }, Math.round(D * 0.4));
    setTimeout(() => { try { FxCanvas.burstGold(50); spSweep(wrap, 0, 8); } catch (e) {} }, Math.round(D * 0.66));
    await wait(D + 80, token);
    v9Flash(wrap, 360);
    await wait(180, token);
  } finally { wrap.remove(); }
}

// ---------------------------------------------------------------- レムぷる（盤面右下のミニレムが震える）
async function showMiniRemPuru(token, { strong = true, buzz = false } = {}) {   // buzz：先バレ（確定）の時だけ振動
  if (!lcdFrame) return;
  if (window.Fx2 && Fx2.on()) { Fx2.puru(1300); if (buzz) try { vibe([30, 30, 30, 30, 30, 30, 60]); } catch (e) {} await wait(1350, token); return; }     // ★v19.06 筐体の右下のレムを揺らす
  const src = SpImg.get('mini_rem.webp');
  if (!src) return;
  const im = v9Img(lcdFrame, src, 'v9-minirem v9-abs');
  const glow = spDiv(lcdFrame, 'position:absolute;right:0;bottom:0;width:38%;height:56%;z-index:29;pointer-events:none;opacity:0;background:radial-gradient(ellipse at 62% 72%,rgba(125,211,252,.8),transparent 70%);filter:blur(6px);');
  try {
    im.animate([{ transform: 'translateY(108%) rotate(8deg)', opacity: 0 }, { transform: 'translateY(-7%) rotate(-3deg)', opacity: 1, offset: .7 }, { transform: 'translateY(0) rotate(0)', opacity: 1 }],
      { duration: 380, easing: 'cubic-bezier(.2,1.3,.3,1)', fill: 'forwards' });
    await wait(400, token);
    const a = strong ? 1 : .6;
    im.animate([{ translate: '0 0', rotate: '0deg' }, { translate: `${-2.2 * a}px ${1 * a}px`, rotate: `${-3 * a}deg` }, { translate: `${2.2 * a}px ${-1 * a}px`, rotate: `${3 * a}deg` },
      { translate: `${-1 * a}px ${-1 * a}px`, rotate: `${-2 * a}deg` }, { translate: '0 0', rotate: '0deg' }], { duration: 90, iterations: 11 });
    glow.animate([{ opacity: .25 }, { opacity: 1 }, { opacity: .25 }], { duration: 330, iterations: 3 });
    try { FxCanvas.spawnRing('#7dd3fc', 170, 5); if (buzz) vibe([30, 30, 30, 30, 30, 30, 60]); } catch (e) {}
    await wait(1000, token);
    im.animate([{ transform: 'translateY(0)', opacity: 1 }, { transform: 'translateY(108%)', opacity: 0 }], { duration: 260, easing: 'ease-in', fill: 'forwards' });
    await wait(270, token);
  } finally { im.remove(); glow.remove(); }
}

// ---------------------------------------------------------------- アルヒューマ予告（鬼がかりRUSH）
//   冷気 → 氷が飛んできて刺さる（ここで終わればハズレ）→ 大きくなる → ひび → 一瞬止まって砕ける＝当たり／ハズレは曇って溶ける
//   氷は ice.webp（背景透明）。氷の形で後ろの画面をぼかして青くし、表面に光を走らせて透明感を出す
//   reflect：氷にレムの顔がうっすら映る（当たりの時だけ・大当り濃厚）
async function playAruhyuma({ isHit, phase2 = true, reflect = false, onBreak = null, token }) {
  const src = SpImg.get('ice.webp');
  if (!lcdFrame || !src) return '';
  const wrap = v9Layer(49, 'transparent');
  const W = lcdFrame.clientWidth || 360, H = lcdFrame.clientHeight || 300;
  try {
    try { BgmEngine.cut(); } catch (e) {}
    const chill = spDiv(wrap, 'position:absolute;inset:0;z-index:1;opacity:0;background:radial-gradient(ellipse at 50% 50%,rgba(186,230,253,0) 38%,rgba(56,189,248,.55) 92%);');
    chill.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 320, fill: 'forwards' });
    const dim = spDiv(wrap, 'position:absolute;inset:0;z-index:2;opacity:0;background:rgba(2,6,23,.45);');
    try { StudioAudio.playSoftHeartbeat(); } catch (e) {}
    await wait(380, token);

    const iw = Math.round(Math.min(W * 0.88, H * 0.92 * 720 / 511)), ih = Math.round(iw * 511 / 720);
    const box = spDiv(wrap, `position:absolute;left:50%;top:50%;width:${iw}px;height:${ih}px;margin-left:${-iw / 2}px;margin-top:${-ih / 2}px;z-index:5;`);
    const M = `-webkit-mask-image:url("${src}");mask-image:url("${src}");-webkit-mask-size:100% 100%;mask-size:100% 100%;-webkit-mask-repeat:no-repeat;mask-repeat:no-repeat;`;
    const glass = spDiv(box, `position:absolute;inset:0;${M}background:rgba(186,230,253,.22);-webkit-backdrop-filter:blur(5px) saturate(1.5) brightness(1.15);backdrop-filter:blur(5px) saturate(1.5) brightness(1.15);`);
    const ice = v9Img(box, src, 'v9-abs', 'left:0;top:0;width:100%;height:100%;opacity:.86;filter:drop-shadow(0 0 14px rgba(125,211,252,.9));');
    const shine = spDiv(box, `position:absolute;inset:0;${M}background:linear-gradient(110deg,transparent 38%,rgba(255,255,255,.9) 50%,transparent 62%);background-size:260% 100%;mix-blend-mode:screen;opacity:.85;`);
    shine.animate([{ backgroundPosition: '130% 0' }, { backgroundPosition: '-30% 0' }], { duration: 1400, iterations: Infinity, easing: 'ease-in-out' });

    // 刺さる
    box.animate([{ transform: 'translate(-110%,-130%) rotate(-32deg) scale(.28)', opacity: 0 }, { transform: 'translate(0,0) rotate(-6deg) scale(.52)', opacity: 1, offset: .8 }, { transform: 'translate(0,0) rotate(-4deg) scale(.5)', opacity: 1 }],
      { duration: 320, easing: 'cubic-bezier(.5,0,.75,0)', fill: 'forwards' });
    await wait(260, token);
    try { StudioAudio.playCrackNoise(); StudioAudio.playSlash(); FxCanvas.spawnRing('#bae6fd', 240, 7); } catch (e) {}
    v9Flash(wrap, 240, '#e0f2fe', 20, .7); spShake(lcdFrame, 8);
    await wait(720, token);

    const melt = async () => {      // ハズレ：曇って溶ける
      try { StudioAudio.playCrackNoise(); } catch (e) {}
      ice.style.transition = 'filter .6s'; ice.style.filter = 'brightness(.6) saturate(.3) blur(3px)';
      glass.style.transition = 'opacity .6s'; glass.style.opacity = '.3';
      shine.style.opacity = '0';
      const cur = getComputedStyle(box).transform;
      box.animate([{ transform: cur, opacity: 1 }, { transform: `${cur} translateY(14%) scaleY(.86)`, opacity: 0 }], { duration: 900, delay: 350, easing: 'ease-in', fill: 'forwards' });
      chill.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 700, delay: 500, fill: 'forwards' });
      dim.animate([{ opacity: getComputedStyle(dim).opacity }, { opacity: 0 }], { duration: 700, delay: 500, fill: 'forwards' });
      await wait(1300, token);
    };
    if (!phase2) { await melt(); return ''; }

    // 大きくなる
    try { StudioAudio.playDon(); } catch (e) {}
    dim.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 300, fill: 'forwards' });
    box.animate([{ transform: 'rotate(-4deg) scale(.5)' }, { transform: 'rotate(2deg) scale(1.06)', offset: .7 }, { transform: 'rotate(0) scale(1)' }], { duration: 520, easing: 'cubic-bezier(.2,.9,.2,1)', fill: 'forwards' });
    v9Flash(wrap, 320, '#ffffff', 20, .8); spShake(lcdFrame, 10);
    try { FxCanvas.spawnRing('#e0f2fe', 340, 10); FxCanvas.burstGold(24); } catch (e) {}
    await wait(600, token);

    let note = isHit ? 'アルヒューマ予告' : '', refl = null, refl2 = null;
    if (reflect && isHit) {         // 氷にレムの顔が映り込む
      const rl = Assets.getRemLamp && Assets.getRemLamp();
      if (rl) {
        refl = spDiv(box, `position:absolute;inset:0;${M}overflow:hidden;opacity:0;mix-blend-mode:multiply;z-index:3;`);
        v9Img(refl, rl, 'v9-abs', 'left:58%;top:62%;height:190%;width:auto;transform:translate(-50%,-50%) scaleX(-1);filter:grayscale(1) contrast(1.9) sepia(1) hue-rotate(165deg) saturate(3.6) brightness(.92);');
        refl.animate([{ opacity: 0 }, { opacity: 1, offset: .6 }, { opacity: .95 }], { duration: 1500, fill: 'forwards' });
        refl2 = spDiv(box, `position:absolute;inset:0;${M}overflow:hidden;opacity:0;z-index:3;`);     // 色も少し乗せて、はっきり映す
        v9Img(refl2, rl, 'v9-abs', 'left:58%;top:62%;height:190%;width:auto;transform:translate(-50%,-50%) scaleX(-1);filter:saturate(.7) brightness(1.1) hue-rotate(-10deg);');
        refl2.animate([{ opacity: 0 }, { opacity: .42, offset: .6 }, { opacity: .36 }], { duration: 1500, fill: 'forwards' });
        try { StudioAudio.playShara(); } catch (e) {}
        note = 'アルヒューマ（氷にレムの顔）';
        await wait(1600, token);
      }
    }
    await wait(isHit ? 380 : 700, token);
    if (!isHit) { await melt(); return ''; }

    // ひび（中心から走る）→ 一瞬止まる
    const NS = 'http://www.w3.org/2000/svg';
    const crk = document.createElementNS(NS, 'svg'); crk.setAttribute('viewBox', '0 0 100 100'); crk.setAttribute('preserveAspectRatio', 'none');
    crk.style.cssText = `position:absolute;inset:0;width:100%;height:100%;z-index:4;${M}filter:drop-shadow(0 0 2px #fff) drop-shadow(0 0 5px #7dd3fc);`;
    const cx = 50 + (Math.random() - .5) * 10, cy = 48 + (Math.random() - .5) * 10;
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * Math.PI * 2 + Math.random() * .5, L = 42 + Math.random() * 24;
      let d = `M${cx.toFixed(1)} ${cy.toFixed(1)}`;
      for (let k = 1; k <= 4; k++) { const rr = L * k / 4, aa = a + (Math.random() - .5) * .4; d += ` L${(cx + Math.cos(aa) * rr).toFixed(1)} ${(cy + Math.sin(aa) * rr * 1.3).toFixed(1)}`; }
      const p = document.createElementNS(NS, 'path');
      p.setAttribute('d', d); p.setAttribute('fill', 'none'); p.setAttribute('stroke', '#ffffff'); p.setAttribute('stroke-width', '1.1');
      p.setAttribute('vector-effect', 'non-scaling-stroke'); p.setAttribute('pathLength', '100'); p.style.strokeDasharray = '100'; p.style.strokeDashoffset = '100';
      crk.appendChild(p);
      p.animate([{ strokeDashoffset: 100 }, { strokeDashoffset: 0 }], { duration: 260 + i * 25, delay: i * 18, easing: 'ease-out', fill: 'forwards' });
    }
    box.appendChild(crk);
    try { StudioAudio.playCrackNoise(); } catch (e) {}
    spShake(lcdFrame, 6); v9Flash(wrap, 200, '#e0f2fe', 20, .5);
    await wait(560, token);

    // 砕ける：氷を14個のとがった破片に割って、回りながら外へ飛ばし、落ちながら消す
    try { StudioAudio.playCrackNoise(); StudioAudio.playFile('glass'); } catch (e) {}
    [ice, glass, shine, crk, refl, refl2].forEach(el => { if (el) el.style.visibility = 'hidden'; });
    if (onBreak) { try { onBreak(); } catch (e) {} }     // ★v12 割れた瞬間、うしろの図柄はもう揃っている
    const N = 14;
    const angs = Array.from({ length: N }, (_, i) => (i + Math.random() * .6) / N * Math.PI * 2).sort((x, y) => x - y);
    const edge = (a) => {
      const dx = Math.cos(a), dy = Math.sin(a);
      const tx = dx > 0 ? (100 - cx) / dx : dx < 0 ? -cx / dx : 1e9, ty = dy > 0 ? (100 - cy) / dy : dy < 0 ? -cy / dy : 1e9;
      const t = Math.min(tx, ty); return [cx + dx * t, cy + dy * t];
    };
    const corners = [[0, 0], [100, 0], [100, 100], [0, 100]].map(([x, y]) => ({ x, y, a: (Math.atan2(y - cy, x - cx) + Math.PI * 2) % (Math.PI * 2) }));
    for (let i = 0; i < N; i++) {
      const a0 = angs[i], a1 = i === N - 1 ? angs[0] + Math.PI * 2 : angs[i + 1];
      const pts = [[cx, cy], edge(a0)];
      corners.forEach(c => { const ca = c.a < a0 ? c.a + Math.PI * 2 : c.a; if (ca > a0 && ca < a1) pts.push([c.x, c.y]); });
      pts.sort((p, q) => {      // 中心のまわりの角度順に並べる（中心は先頭のまま）
        if (p[0] === cx && p[1] === cy) return -1; if (q[0] === cx && q[1] === cy) return 1;
        const ang = (pt) => { let v = (Math.atan2(pt[1] - cy, pt[0] - cx) + Math.PI * 2) % (Math.PI * 2); if (v < a0 - 1e-6) v += Math.PI * 2; return v; };
        return ang(p) - ang(q);
      });
      pts.push(edge(a1));
      const poly = `polygon(${pts.map(([x, y]) => `${x.toFixed(1)}% ${y.toFixed(1)}%`).join(',')})`;
      const sh = v9Img(box, src, 'v9-abs', `left:0;top:0;width:100%;height:100%;z-index:6;clip-path:${poly};-webkit-clip-path:${poly};filter:brightness(1.4) drop-shadow(0 0 6px rgba(186,230,253,.9));`);
      const m = (a0 + a1) / 2, dist = 55 + Math.random() * 55, rot = (Math.random() - .5) * 220;
      const dx = Math.cos(m) * dist, dy = Math.sin(m) * dist;
      sh.animate([{ transform: 'translate(0,0) rotate(0)', opacity: 1 },
        { transform: `translate(${(dx * .5).toFixed(1)}%,${(dy * .5 - 8).toFixed(1)}%) rotate(${(rot * .5).toFixed(0)}deg) scale(1.02)`, opacity: 1, offset: .35 },
        { transform: `translate(${dx.toFixed(1)}%,${(dy + 45).toFixed(1)}%) rotate(${rot.toFixed(0)}deg) scale(.85)`, opacity: 0 }],
        { duration: 950 + Math.random() * 300, easing: 'cubic-bezier(.2,.6,.4,1)', fill: 'forwards' });
    }
    v9Flash(wrap, 460, '#ffffff', 20, 1);
    spShake(lcdFrame, 12);
    spDiv(wrap, 'z-index:7;', 'sp-sparkle');
    try { FxCanvas.spawnLightning('#e0f2fe', 5); FxCanvas.burstRainbow(46); FxCanvas.spawnRing('#ffffff', 380, 10); } catch (e) {}
    dim.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 380, delay: 300, fill: 'forwards' });
    chill.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 480, delay: 300, fill: 'forwards' });
    await wait(1000, token);
    return note;
  } finally { wrap.remove(); }
}

// ---------------------------------------------------------------- 鬼チャンス目（鬼がかりRUSH）
//   図柄の上に鬼の図柄を1回転に1個ずつ止める（左→中→右）。銅・銀は1回きり（中）／金は3回続けば大当り濃厚（途中で途切れるガセあり）／6000鬼は6000濃厚
//   鬼は図柄とは別の層に置く（図柄は回転ごとに描き直されるため）。止まっている間は、下の数字を消しておく
const ONI_CM_FILE = { bronze: 'oni_cm_bronze.webp', silver: 'oni_cm_silver.webp', gold: 'oni_cm_gold.webp', '6000': 'oni_cm6000.webp' };
const ONI_CM_NOTE = { bronze: '銅鬼図柄揃い', silver: '銀鬼図柄揃い', gold: '金鬼図柄揃い', '6000': '鬼がかり6000図柄揃い' };
const OniCM = (() => {
  let layer = null; const shown = [null, null, null];
  const stage = () => document.getElementById('oniRushStage');
  function ensure() {
    const st = stage(); if (!st) return null;
    if (!layer || !layer.isConnected) { layer = document.createElement('div'); layer.style.cssText = 'position:absolute;inset:0;z-index:8;pointer-events:none;'; st.appendChild(layer); }
    return layer;
  }
  function clear(fade = false) {
    shown.forEach((e, i) => {
      if (e) {
        if (fade) { e.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 220, fill: 'forwards' }); setTimeout(() => e.remove(), 240); } else e.remove();
        shown[i] = null;
      }
      const r = (typeof oniReels !== 'undefined' && oniReels) ? oniReels[i] : null; if (r) r.style.opacity = '';
    });
  }
  async function drop(i, kind, token, tenpai = false, sb = false, quick = false) {
    const L = ensure(); const src = SpImg.get(ONI_CM_FILE[kind] || ONI_CM_FILE.silver);
    const reel = (typeof oniReels !== 'undefined' && oniReels) ? oniReels[i] : null;
    if (!L || !src || !reel) return;
    if (shown[i]) { shown[i].remove(); shown[i] = null; }
    const sr = stage().getBoundingClientRect(), rr = reel.getBoundingClientRect();
    const sz = Math.max(rr.width, rr.height) * (kind === '6000' ? 1.28 : 1.3);     // ★v11 大きめ（隣と少し重なる）
    const cx = rr.left - sr.left + rr.width / 2, cy = rr.top - sr.top + rr.height / 2;
    const glowRgb = { bronze: '251,146,60', silver: '226,232,240', gold: '253,224,71', '6000': '253,224,71' }[kind] || '226,232,240';
    const wrapEl = document.createElement('div');
    wrapEl.style.cssText = `position:absolute;left:${(cx - sz / 2).toFixed(0)}px;top:${(cy - sz / 2).toFixed(0)}px;width:${sz.toFixed(0)}px;height:${sz.toFixed(0)}px;display:flex;align-items:center;justify-content:center;`;
    const im = v9Img(wrapEl, src, '', `width:100%;height:auto;max-width:none;filter:drop-shadow(0 0 10px rgba(${glowRgb},.95)) drop-shadow(0 6px 8px rgba(0,0,0,.7));`);
    L.appendChild(wrapEl); shown[i] = wrapEl; reel.style.opacity = '0';
    wrapEl.animate([{ transform: 'translateY(-70%) scale(1.5)', opacity: 0 }, { transform: 'translateY(6%) scale(.95)', opacity: 1, offset: .6 }, { transform: 'translateY(0) scale(1)', opacity: 1 }],
      { duration: 300, easing: 'cubic-bezier(.3,1.3,.4,1)' });
    im.animate([{ filter: `brightness(2.6) drop-shadow(0 0 16px rgba(${glowRgb},1))` }, { filter: `brightness(1) drop-shadow(0 0 10px rgba(${glowRgb},.95)) drop-shadow(0 6px 8px rgba(0,0,0,.7))` }], { duration: 420 });
    try {
      // 先バレ音（ポキュン）は大当り濃厚の時だけ：当たりの鬼図柄の一部（sb）で最初の1個だけ鳴る（あとは別の音）。ガセがある時は別の音
      if (sb && i === 0) StudioAudio.playPokyun(true); else if (sb) StudioAudio.playFile('slam'); else if (kind === '6000' || kind === 'gold') StudioAudio.playJakin(); else StudioAudio.play300Sound();
      StudioAudio.playSlash();
    } catch (e) {}
    spShake(lcdFrame, kind === '6000' || kind === 'gold' ? 8 : 4);
    try {
      FxCanvas.spawnRing(`rgb(${glowRgb})`, 210, 6);
      if (kind === 'gold') FxCanvas.burstGold(30);
      if (kind === '6000') { FxCanvas.burstRainbow(70); FxCanvas.spawnLightning('#fef08a', 4); }
      if (tenpai) { StudioAudio.playSoftHeartbeat(); }      // 2つ目＝テンパイ
    } catch (e) {}
    await wait(quick ? 240 : kind === '6000' ? 1000 : tenpai ? 900 : 640, token);
  }
  // 3つ揃った：鬼図柄そのものが当たりの図柄。3つが一緒に光って跳ねる
  async function align(kind, token) {
    const glowRgb = { bronze: '251,146,60', silver: '226,232,240', gold: '253,224,71', '6000': '253,224,71' }[kind] || '253,224,71';
    shown.forEach(e => { if (e) e.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.16)', filter: `brightness(1.8) drop-shadow(0 0 22px rgba(${glowRgb},1))` }, { transform: 'scale(1)' }], { duration: 460, iterations: 2, easing: 'ease-out' }); });
    try {
      StudioAudio.playFile('niji'); spShake(lcdFrame, 9);
      OniFx.radiate(kind === '6000' ? '255,255,255' : glowRgb, kind === '6000');
      FxCanvas.spawnRing(`rgb(${glowRgb})`, 300, 10);
      if (kind === '6000') { FxCanvas.burstRainbow(80); setLcdNiziiroBack(true); } else FxCanvas.burstGold(60);
      if (kind === 'gold' || kind === '6000') setPremiaFrame(true);
    } catch (e) {}
    await wait(1100, token);
  }
  return { clear, drop, align };
})();

// ---------------------------------------------------------------- 落ちブルATTACK（超プレミア・6000濃厚）
//   「落ちブルATTACK」→「落ちブルが発生!?」（レム・エミリアとボタン）でボタンを長押し → 落ちブルの縦文字 → レム・エミリアの拍手
//   ボタンは画像のボタンの位置に重ねた判定。押し切るまで先に進まない（勝手には押さない）
async function playOchiburuAttack(token) {
  const host = lcdFrame; if (!host) return '';
  // プレミア仕様の場面：虹の背景＋回る光＋虹の枠。画像のふちはぼかして溶け込ませ、光の筋と星を重ねる（貼り付け感を消す）
  const scene = (file, glow) => {
    const w = spLayer(host, 58); w.style.opacity = '1';
    const sc = spScene(w, file, '落ちブルATTACK!!', { bg: 'rainbow', frame: 'rainbow', glow, pad: '3%' });
    const grid = sc.main.firstElementChild, img = sc.main.querySelector('img');
    return { w, sc, grid, img };
  };
  // 1) タイトル
  let S = scene('atk_title.jpg', 'rgba(244,114,182,.9)');
  try {
    try { BgmEngine.cut(); StudioAudio.playFile('cutin'); StudioAudio.playSlash(); } catch (e) {}
    S.sc.main.animate([{ transform: 'scale(1.8)', opacity: 0, filter: 'brightness(3) blur(6px)' }, { transform: 'scale(.96)', opacity: 1, filter: 'brightness(1.2) blur(0)', offset: .55 }, { transform: 'scale(1)', opacity: 1, filter: 'brightness(1)' }], { duration: 560, easing: 'cubic-bezier(.2,.9,.2,1)', fill: 'forwards' });
    spImpact(host, S.w, '#f9a8d4', { px: 10, hue: true, sound: false });
    try { FxCanvas.spawnLightning('#f9a8d4', 5); } catch (e) {}
    await wait(1750, token);
  } finally { S.w.remove(); }

  // 2) 長押し：ボタンの所をウェディングのPUSHと同じように光らせて誘う。押し切るまで先に進まない
  S = scene('atk_hold.jpg', 'rgba(253,224,71,.85)');
  let ok = false;
  try {
    S.sc.main.animate([{ opacity: 0, transform: 'scale(1.08)' }, { opacity: 1, transform: 'scale(1)' }], { duration: 420, fill: 'forwards' });
    const tgt = S.grid || S.sc.main;
    const ov = document.createElement('div'); ov.style.cssText = 'grid-area:1/1;position:relative;width:100%;height:100%;z-index:6;'; tgt.appendChild(ov);
    const full = !!SpImg.tall('atk_hold.jpg'), BTN = full ? 'left:29%;top:73%;width:47%;height:19%;' : 'left:31%;top:62%;width:38%;height:34%;';
    const glow = spDiv(ov, `position:absolute;${BTN}border-radius:50%;pointer-events:none;background:radial-gradient(ellipse at center,rgba(255,255,255,1),rgba(255,255,255,.9) 22%,rgba(186,230,253,.8) 42%,rgba(244,114,182,.45) 60%,transparent 74%);filter:blur(4px);mix-blend-mode:screen;`);
    let gAnim = glow.animate([{ opacity: .6, transform: 'scale(.92)' }, { opacity: 1, transform: 'scale(1.18)' }, { opacity: .6, transform: 'scale(.92)' }], { duration: 800, iterations: Infinity, easing: 'ease-in-out' });
    const rings = setInterval(() => {     // 外へ広がる光の輪（ウェディングのボタンと同じ誘い方）
      const r = spDiv(ov, `position:absolute;${BTN}border-radius:50%;border:4px solid rgba(255,255,255,1);box-shadow:0 0 18px rgba(125,211,252,1),inset 0 0 12px rgba(244,114,182,.9);pointer-events:none;`);
      r.animate([{ opacity: .95, transform: 'scale(.75)' }, { opacity: 0, transform: 'scale(1.5)' }], { duration: 1000, easing: 'ease-out', fill: 'forwards' });
      setTimeout(() => r.remove(), 1020);
    }, 450);
    const sensor = spDiv(ov, `position:absolute;${full ? 'left:12%;top:58%;width:80%;height:42%' : 'left:24%;top:48%;width:52%;height:52%'};z-index:8;border-radius:45%;pointer-events:auto;touch-action:none;cursor:pointer;`);
    sensor.dataset.sensor = 'atk';
    const gauge = spDiv(ov, 'position:absolute;left:25%;right:25%;bottom:2%;height:10px;border:2px solid #fbcfe8;border-radius:8px;background:rgba(0,0,0,.6);z-index:7;overflow:hidden;box-shadow:0 0 10px rgba(244,114,182,.7);');
    const bar = spDiv(gauge, 'height:100%;width:0%;background:linear-gradient(90deg,#f472b6,#fde68a,#a78bfa);');
    try { StudioAudio.playGashan(); } catch (e) {}
    try {
      await new Promise((resolve, reject) => {
        let prog = 0, down = false, last = performance.now(), ringT = 0, done = false;
        const need = 1200;
        const dn = (ev) => { ev.preventDefault(); down = true; if (gAnim) { gAnim.cancel(); gAnim = null; } glow.style.opacity = '1'; try { StudioAudio.playSoftHeartbeat(); } catch (e) {} };
        const up = () => { if (!down) return; down = false; gAnim = glow.animate([{ opacity: .6, transform: 'scale(.92)' }, { opacity: 1, transform: 'scale(1.18)' }, { opacity: .6, transform: 'scale(.92)' }], { duration: 800, iterations: Infinity }); };
        sensor.addEventListener('pointerdown', dn); window.addEventListener('pointerup', up); window.addEventListener('pointercancel', up); setSpaceTarget(sensor, { hold: true });
        const fin = (good) => {
          done = true; setSpaceTarget(null); sensor.removeEventListener('pointerdown', dn); window.removeEventListener('pointerup', up); window.removeEventListener('pointercancel', up);
          if (good) resolve(); else reject('CANCELLED');
        };
        const tick = (now) => {
          if (done) return;
          const dt = Math.min(60, now - last); last = now;
          if (token !== seqToken) { fin(false); return; }
          prog = down ? prog + dt : Math.max(0, prog - dt * 0.6);
          const r = Math.min(1, prog / need);
          bar.style.width = (r * 100) + '%';
          if (down) {
            const a = 1 + r * 5;
            tgt.style.transform = `translate(${((Math.random() - .5) * a).toFixed(1)}px,${((Math.random() - .5) * a).toFixed(1)}px)`;
            if (S.img) S.img.style.filter = `brightness(${(1 + r * .55).toFixed(2)})`;
            glow.style.transform = `scale(${(1 + r * .5).toFixed(2)})`;
            ringT += dt; if (ringT > 380 - r * 220) { ringT = 0; try { FxCanvas.spawnRing('#f9a8d4', 180 + r * 200, 6); } catch (e) {} }
          } else { tgt.style.transform = ''; if (S.img) S.img.style.filter = ''; }
          if (prog >= need) { fin(true); return; }
          requestAnimationFrame(tick);
        };
        requestAnimationFrame(tick);
      });
      ok = true;
    } finally { clearInterval(rings); }
  } finally { if (!ok) S.w.remove(); }

  // 3) 押し切った瞬間に、いきなり落ちブル（間を置かない）
  const holdLayer = S.w;
  setTimeout(() => holdLayer.remove(), 60);       // 落ちブルの画面が出てから消す（一瞬の黒を挟まない）
  await playOchiburuScroll(token, { alarm: true });

  // 4) 拍手
  S = scene('atk_clap.jpg', 'rgba(253,224,71,.9)');
  try {
    S.sc.main.animate([{ transform: 'scale(1.15)', opacity: 0 }, { transform: 'scale(1)', opacity: 1 }], { duration: 480, easing: 'cubic-bezier(.2,.9,.2,1)', fill: 'forwards' });
    if (S.grid) S.grid.animate([{ translate: '0 0' }, { translate: '0 -1.2%' }, { translate: '0 0' }], { duration: 240, iterations: 6, delay: 520 });   // 拍手に合わせて小さく弾む
    spImpact(host, S.w, '#fde68a', { px: 6, sound: false });
    try { StudioAudio.playShara(); StudioAudio.play1500Jackpot(true); FxCanvas.burstGold(60); FxCanvas.burstRainbow(40); } catch (e) {}
    await wait(2000, token);
  } finally { S.w.remove(); }
  return '落ちブルATTACK';
}

// ---------------------------------------------------------------- 言質とりました予告（プレミア・大当り濃厚）：花嫁レム→「言質、取りました／もう引っ込められませんよ？」
async function playGensituYokoku(token) {
  if (!lcdFrame) return '';
  const bride = SpImg.get('gensitu_bride.jpg'), txt = SpImg.get('gensitu_text.webp');
  const wrap = v9Layer(49), f2 = window.Fx2 && Fx2.on(); wrap.classList.add('f2-gen');
  const W = lcdFrame.clientWidth || 360;
  try {
    try { BgmEngine.cut(); } catch (e) {}
    spBackground(wrap, 'gold', 0);
    spSunburst(wrap, { tint: '253,224,71', speed: 9000, alpha: .25, z: 1 });
    spDiv(wrap, 'z-index:2;', 'sp-sparkle');
    const box = v10Box(wrap, 576 / 1024, 4, f2 ? 1.27 : .98);
    if (f2) box.style.marginTop = ((lcdFrame.clientHeight || 300) / 2 - box.offsetHeight) + 'px';     // ★v19 絵の中のロゴは盤面のロゴと重なるので、上を切って大きく
    if (bride) v9Img(box, bride, 'v9-abs', 'left:0;top:0;width:100%;height:100%;border-radius:6px;box-shadow:0 0 26px rgba(253,224,71,.85);');
    box.animate([{ transform: 'scale(1.25)', opacity: 0, filter: 'brightness(2.2)' }, { transform: 'scale(1)', opacity: 1, filter: 'brightness(1)' }], { duration: 700, easing: 'cubic-bezier(.2,.9,.2,1)', fill: 'forwards' });
    try { StudioAudio.playShara(); FxCanvas.burstGold(50); } catch (e) {}
    v9Flash(wrap, 380);
    await wait(950, token);
    const tw = Math.round(Math.min(W * (f2 ? .84 : .96), 560));
    const tb = spDiv(wrap, `position:absolute;left:50%;top:66%;width:${tw}px;margin-left:${-tw / 2}px;z-index:6;`);
    if (txt) v9Img(tb, txt, '', 'width:100%;height:auto;display:block;max-width:none;filter:drop-shadow(0 2px 0 #000) drop-shadow(0 0 12px rgba(0,0,0,.85));');
    else tb.innerHTML = `<div class="gold-line" style="font-size:${Math.round(W * 0.06)}px;text-align:center;">言質、取りました<br>もう引っ込められませんよ？</div>`;
    tb.animate([{ transform: 'translateY(-30%) scale(1.5)', opacity: 0 }, { transform: 'translateY(0) scale(1)', opacity: 1 }], { duration: 480, easing: 'cubic-bezier(.2,.9,.2,1)', fill: 'forwards' });
    try { StudioAudio.playFile('slam'); StudioAudio.playSlash(); FxCanvas.spawnRing('#fde68a', 340, 10); } catch (e) {}
    spShake(lcdFrame, 7); v9Flash(wrap, 380, '#fde68a', 20, .6);
    setTimeout(() => { try { spSweep(wrap, 0, 7); } catch (e) {} }, 520);
    await wait(2200, token);
    wrap.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 280, fill: 'forwards' });
    await wait(290, token);
    return '言質とりました予告';
  } finally { wrap.remove(); }
}

// ---------------------------------------------------------------- 諦め注意（ラスト3回転の6000）：リザルト画面のあと、下から勢いよく「諦め注意!!」
async function playAkirameOnResult(token) {
  const src = SpImg.get('akirame.jpg');
  const ov = document.createElement('div');
  ov.style.cssText = 'position:fixed;inset:0;z-index:9990;pointer-events:none;overflow:hidden;';
  document.body.appendChild(ov);
  const fl = document.createElement('div'); fl.style.cssText = 'position:absolute;inset:0;background:#fff;opacity:0;'; ov.appendChild(fl);
  const w = Math.round(Math.min(window.innerWidth * 0.96, 640));
  const box = document.createElement('div');
  box.style.cssText = `position:absolute;left:50%;top:50%;width:${w}px;margin-left:${-w / 2}px;transform:translateY(120vh);`;
  if (src) box.innerHTML = `<img src="${src}" alt="" style="width:100%;height:auto;display:block;max-width:none;border-radius:10px;box-shadow:0 0 40px rgba(244,114,182,.9),0 0 90px rgba(56,189,248,.6);">`;
  else box.innerHTML = '<div class="v9-title" style="font-size:56px;text-align:center;">諦め注意!!</div>';
  ov.appendChild(box);
  try { StudioAudio.playFile('slam'); StudioAudio.playSlash(); } catch (e) {}
  box.animate([{ transform: 'translateY(120vh) scale(.9)' }, { transform: 'translateY(-57%) scale(1.04)', offset: .7 }, { transform: 'translateY(-50%) scale(1)' }],
    { duration: 430, easing: 'cubic-bezier(.2,.9,.3,1)', fill: 'forwards' });
  fl.animate([{ opacity: 0 }, { opacity: .9, offset: .5 }, { opacity: 0 }], { duration: 620, delay: 260, fill: 'forwards' });
  setTimeout(() => { try { ov.animate([{ transform: 'translate(0,0)' }, { transform: 'translate(-8px,5px)' }, { transform: 'translate(7px,-6px)' }, { transform: 'translate(-4px,3px)' }, { transform: 'translate(0,0)' }], { duration: 260 }); StudioAudio.playCrackNoise(); } catch (e) {} }, 330);
  await wait(2300, token);
  return ov;
}

// ---------------------------------------------------------------- 「6000」の数字アートの6を、0と同じ金色にする（図柄の6は青のまま）
const Gold6 = (() => {     // ★v18.00 作り済みの絵を読むだけ
  let url = null;
  LoadQ.add(3, new URL('cut_gold6.webp', document.baseURI).href, (ok, src) => { if (ok) url = src; });
  return { get() { return url; } };
})();

// ---------------------------------------------------------------- RUSHセレクト画面（3枚のカードを横に並べる。真ん中が選択中・スワイプ／タップで切り替え・真ん中をタップで決定）
const RushSelect = (() => {
  const CARDS = [{ m: 'onigakari', f: 'sel_oni.webp', n: '鬼がかりRUSH' }, { m: 'brain', f: 'sel_brain.webp', n: '脳が震えるRUSH' }, { m: 'rem', f: 'sel_rem.webp', n: '鬼がかりRUSH レム告知' }];
  let busy = null, confirmFn = null, openAt = 0;
  const selBtn = () => document.getElementById('btnRushSelect');
  function setBtn(on) {     // ★v17.03 開いている間は下の赤いボタンが「決定」になる
    const b = selBtn(); if (!b) return;
    if (on) { if (b.dataset.lbl == null) b.dataset.lbl = b.innerHTML; b.innerHTML = 'このRUSHに決定'; b.classList.add('rsel-decide'); }
    else if (b.dataset.lbl != null) { b.innerHTML = b.dataset.lbl; delete b.dataset.lbl; b.classList.remove('rsel-decide'); }
  }
  function open(initial = 'onigakari', { autoMs = 0 } = {}) {
    if (busy) return busy;
    busy = new Promise(resolve => {
      setBtn(true);
      const host = lcdFrame;
      const wrap = spDiv(host, 'position:absolute;inset:0;z-index:58;overflow:hidden;pointer-events:auto;touch-action:pan-y;background:radial-gradient(ellipse at 50% 42%,rgba(76,29,149,.93),rgba(5,2,12,.97) 75%);');
      wrap.dataset.cover = '1';
      const W = host.clientWidth || 360, H = host.clientHeight || 300;
      const cw = Math.round(Math.min(W * 0.64, H * 0.6 * 1.25));
      const head = spDiv(wrap, 'position:absolute;left:0;right:0;top:19%;text-align:center;z-index:9;pointer-events:none;');
      head.innerHTML = `<div class="v9-title" style="font-size:${Math.round(Math.min(W * 0.075, 30))}px;filter:drop-shadow(0 2px 0 #3b0764) drop-shadow(0 0 10px rgba(253,224,71,.7));">RUSH SELECT</div>`;
      if (window.Fx2 && Fx2.on()) { head.style.top = '9%'; head.innerHTML = `<img src="lg_rsel.webp" alt="RUSH SELECT" style="display:inline-block;height:${Math.round(H * .25)}px;max-width:90%;">`; }
      const hint = spDiv(wrap, 'position:absolute;left:0;right:0;bottom:3%;text-align:center;z-index:9;pointer-events:none;font-size:11px;font-weight:900;color:#fde68a;text-shadow:0 0 6px #000;');
      hint.textContent = '◀ スワイプで選んで、ボタンで決定 ▶';
      let idx = Math.max(0, CARDS.findIndex(c => c.m === initial)), done = false, moved = false, x0 = null;
      const els = CARDS.map((c, i) => {
        const el = v9Img(wrap, SpImg.get(c.f) || c.f, 'rsel-card', `width:${cw}px;`);
        el.alt = c.n;
        return el;
      });
      function tick() { try { StudioAudio.playCursor(); } catch (e) {} }
      function layout() {
        els.forEach((el, i) => {
          let d = i - idx; if (d > 1) d -= 3; if (d < -1) d += 3;
          const x = d * W * 0.44, s = d === 0 ? 1 : 0.58;     // 両どなりのカードは画面の端から少しのぞく
          el.style.transform = `translate(calc(-50% + ${Math.round(x)}px),-50%) scale(${s})`;
          el.style.opacity = d === 0 ? '1' : '.8';
          el.style.zIndex = d === 0 ? '5' : '3';
          el.style.filter = d === 0 ? 'drop-shadow(0 0 16px rgba(253,224,71,.85)) drop-shadow(0 8px 16px rgba(0,0,0,.7))' : 'brightness(.72) drop-shadow(0 8px 16px rgba(0,0,0,.7))';
        });
      }
      // 横スワイプで選ぶ／タップ：まん中の帯（カードの幅・上下いっぱい）なら決定、左右ならとなりへ。縦のスワイプは画面のスクロールに任せる
      let y0 = null;
      wrap.addEventListener('pointerdown', (ev) => { x0 = ev.clientX; y0 = ev.clientY; moved = false; });
      wrap.addEventListener('pointermove', (ev) => { if (x0 !== null && (Math.abs(ev.clientX - x0) > 12 || Math.abs(ev.clientY - y0) > 12)) moved = true; });
      wrap.addEventListener('pointercancel', () => { x0 = null; });
      wrap.addEventListener('pointerup', (ev) => {
        if (x0 === null || done) return; const dx = ev.clientX - x0, dy = ev.clientY - y0; x0 = null;
        if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy)) { idx = (idx + (dx < 0 ? 1 : 2)) % 3; layout(); tick(); return; }
        if (moved) return;
        const r = wrap.getBoundingClientRect(), rx = ev.clientX - r.left - r.width / 2;
        if (Math.abs(rx) <= cw * 0.55) confirm();
        else { idx = (idx + (rx > 0 ? 1 : 2)) % 3; layout(); tick(); }
      });
      let timer = null;
      const onKey = (ev) => {     // ★v11 パソコン：← → で選んで、スペース／Enterで決定
        if (done) return;
        if (ev.key === 'ArrowLeft' || ev.key === 'ArrowRight') { ev.preventDefault(); ev.stopImmediatePropagation(); idx = (idx + (ev.key === 'ArrowRight' ? 1 : 2)) % 3; layout(); tick(); }
        else if (ev.code === 'Space' || ev.key === 'Enter') { ev.preventDefault(); ev.stopImmediatePropagation(); if (!ev.repeat) confirm(); }
      };
      window.addEventListener('keydown', onKey, true);
      function confirm() {
        if (done) return; done = true; confirmFn = null; setBtn(false); if (timer) clearTimeout(timer); window.removeEventListener('keydown', onKey, true);
        try { StudioAudio.playKyuin(); FxCanvas.spawnRing('#fde68a', 300, 9); } catch (e) {}
        els[idx].animate([{ filter: 'brightness(2) drop-shadow(0 0 30px rgba(253,224,71,1))' }, { filter: 'brightness(1) drop-shadow(0 0 16px rgba(253,224,71,.85))' }], { duration: 420 });
        v9Flash(wrap, 360, '#ffffff', 20, .7);
        setTimeout(() => {
          wrap.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 260, fill: 'forwards' });
          setTimeout(() => { wrap.remove(); busy = null; resolve(CARDS[idx].m); }, 270);
        }, 420);
      }
      confirmFn = confirm; openAt = performance.now();
      layout();
      els.forEach(el => el.animate([{ opacity: 0, translate: '0 30px' }, { opacity: el.style.opacity, translate: '0 0' }], { duration: 380, easing: 'cubic-bezier(.2,.9,.3,1)' }));
      if (autoMs > 0) timer = setTimeout(confirm, autoMs);
    });
    return busy;
  }
  return { open, isOpen: () => !!busy, canConfirm: () => !!confirmFn && performance.now() - openAt > 700, confirmNow: () => { if (confirmFn) confirmFn(); } };
})();

// ---------------------------------------------------------------- 6000群予告（「6000」の群れが画面を横切る：6000濃厚）
// ★v18.03 背景は変えず、暗くもしない。いまの画面のまま、前触れなしに群れが突っ込んでくる
//   onCover：群れがいちばん濃い時に1回呼ぶ（後ろの図柄を揃える。背景が見えているので、先に揃えるとばれる）
//   ★v18.04 光は先に絵へ描き込んでおく（26個それぞれに光の計算をさせると、スマホで動きが落ちる）
const SwarmLogo = {};
async function swarmLogo(src) {
  if (!src || SwarmLogo[src]) return SwarmLogo[src] || src;
  try {
    const im = new Image(); im.src = src; await im.decode();
    const w = 360, h = Math.round(w * im.naturalHeight / im.naturalWidth), p = 14;
    const c = document.createElement('canvas'); c.width = w + p * 2; c.height = h + p * 2;
    const g = c.getContext('2d'); g.shadowColor = 'rgba(253,224,71,.9)'; g.shadowBlur = 12; g.drawImage(im, p, p, w, h);
    const b = await new Promise(r => c.toBlob(r, 'image/png'));
    const u = URL.createObjectURL(b), t = new Image(); t.src = u; await t.decode();
    SwarmLogo[src] = u; return u;
  } catch (e) { return src; }
}
async function play6000Swarm(token, onCover = null) {
  if (!lcdFrame) return '';
  const logo = await Promise.race([swarmLogo(Assets.getLogo('oni6000') || Assets.getLogo('brain6000')), new Promise(r => setTimeout(() => r(Assets.getLogo('oni6000') || Assets.getLogo('brain6000')), 400))]);
  if (token !== seqToken) return '';
  const wrap = v9Layer(49, 'transparent');
  try {
    const W = lcdFrame.clientWidth || 360, H = lcdFrame.clientHeight || 300;
    const n = 26;
    for (let i = 0; i < n; i++) {
      const lead = i < 3;                                             // 先頭の3つは大きく速く
      const sz = Math.round(W * (lead ? 0.52 + i * 0.05 : 0.2 + Math.random() * 0.32));
      const y = Math.round(H * (lead ? [0.5, 0.24, 0.78][i] : 0.06 + Math.random() * 0.86));
      const rot = -10 + Math.random() * 20, z = 2 + Math.round(sz / W * 20);
      let el;
      if (logo) el = v9Img(wrap, logo, 'v9-abs', `left:0;top:${y}px;width:${sz}px;height:auto;z-index:${z};will-change:transform;`);
      else { el = spDiv(wrap, `position:absolute;left:0;top:${y}px;z-index:${z};will-change:transform;font-weight:900;font-size:${Math.round(sz * 0.3)}px;color:#fde68a;-webkit-text-stroke:2px #7c2d12;`); el.textContent = '6000'; }
      const dur = lead ? 620 + i * 60 : 720 + Math.random() * 480, delay = lead ? i * 50 : 120 + (i - 3) * 48;
      el.animate([{ transform: `translate(${W + 20}px,-50%) rotate(${rot}deg)` }, { transform: `translate(${-sz - 30}px,-50%) rotate(${-rot}deg)` }], { duration: dur, delay, easing: 'linear', fill: 'both' });
    }
    try { StudioAudio.playFile('cutin'); } catch (e) {}
    await wait(760, token);
    if (onCover) onCover();
    await wait(1480, token);
    try { FxCanvas.burstRainbow(60); setPremiaFrame(true); } catch (e) {}
    v9Flash(wrap, 320, '#fde68a', 40, .7);
    await wait(320, token);
    return '6000群予告';
  } finally { wrap.remove(); }
}

// ---------------------------------------------------------------- 隠し先バイブ（脳が震えるRUSH：ハンドル長押し中、震える告知の前にボタンが震える＝大当り濃厚）
//   Androidは本体も振動。iPhoneのブラウザは振動できないので、画面のボタンの揺れと鼓動の音で伝える
async function playHiddenPreVibe(token) {
  vibe([90, 40, 90, 40, 160]);
  try { StudioAudio.playSoftHeartbeat(); } catch (e) {}
  ['btnRushTouchHandle', 'brainBotanWrap'].forEach(id => {
    const el = document.getElementById(id); if (!el) return;
    try { el.animate([{ translate: '0 0' }, { translate: '-3px 1px' }, { translate: '3px -1px' }, { translate: '-2px -1px' }, { translate: '0 0' }], { duration: 80, iterations: 8 }); } catch (e) {}
  });
  await wait(700, token);
  return '隠し先バイブ';
}

// ---------------------------------------------------------------- レム告知：特殊点滅（ピピピッ→点灯）／無音点灯。どちらも1500以上濃厚
async function playRemLampSpecial(pat, token, { front = true } = {}) {
  if (pat === 'SP_BLINK') {
    for (let i = 0; i < 3; i++) {
      setRemLampVisual('lit', { bringFront: front }); setCabinetGlow('rem'); await wait(80, token);
      setRemLampVisual('idle', { bringFront: front }); setCabinetGlow('off'); await wait(110, token);
    }
    setRemLampVisual('lit', { bringFront: front }); setCabinetGlow('rem'); triggerLamp('rem', '特殊点滅!!');
    try { StudioAudio.playPokyun(false); FxCanvas.spawnRing('#a78bfa', 280, 8); } catch (e) {}
    return 'レム特殊点滅';
  }
  if (pat === 'SILENT') {
    setRemLampVisual('lit', { bringFront: front }); setCabinetGlow('rem'); lampStatusText.textContent = '……';
    return 'レム無音点灯';
  }
  return '';
}

// ---------------------------------------------------------------- 「これからも、レムを隣においてくれますか？」（もう引っ込められませんよの1枚目）
async function playTonariScene(wrap, token) {
  const sc = spScene(wrap, 'sp_tonari.jpg', 'これからも、レムを隣においてくれますか？', { bg: 'rainbow', frame: 'rainbow', glow: 'rgba(255,240,250,.95)', pad: '2%' });
  sc.root.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 600, fill: 'forwards' });
  sc.main.animate([{ transform: 'scale(1.08)', filter: 'brightness(1.6)' }, { transform: 'scale(1)', filter: 'brightness(1)' }], { duration: 1400, easing: 'cubic-bezier(.2,.9,.2,1)', fill: 'forwards' });
  try { StudioAudio.playShara(); } catch (e) {}
  setTimeout(() => { try { spSweep(wrap, 0); FxCanvas.burstGold(30); } catch (e) {} }, 1200);
  await wait(1500, token);
  sc.main.animate([{ transform: 'scale(1)' }, { transform: SpImg.tall('sp_tonari.jpg') ? 'scale(1.03)' : 'scale(1.07)' }], { duration: 2400, easing: 'ease-in-out', fill: 'forwards' });
  await wait(2300, token);
  return sc;
}

// =========================================================================
// ★v11.1 ダイヤ数字・ロンギヌスの槍・綾波の余韻
// =========================================================================
(function () {
  const st = document.createElement('style');
  st.textContent = `
  .dia-num { display:inline-flex; align-items:flex-end; justify-content:center; filter:drop-shadow(0 4px 10px rgba(0,0,0,.75)); line-height:0; }
  .dia-num img { height:var(--dh); width:auto; margin:0 calc(var(--dh) * -.035); display:block; }
  .dia-num .dia-comma { display:block; width:calc(var(--dh) * .17); height:calc(var(--dh) * .17); margin:0 calc(var(--dh) * .03) calc(var(--dh) * .07); border-radius:50%; background:radial-gradient(circle at 35% 35%,#fff,#e9d5a1 45%,#a16207 80%); box-shadow:0 0 6px rgba(253,230,138,.9); }
  .dia-num .dia-unit { font-size:calc(var(--dh) * .36); line-height:1; margin:0 0 calc(var(--dh) * .08) calc(var(--dh) * .12); font-weight:900; color:#fde68a; text-shadow:0 2px 6px #000; }
  .dia-shine { animation: diaShine 2.4s ease-in-out infinite; }
  @keyframes diaShine { 0%,100% { filter:drop-shadow(0 4px 10px rgba(0,0,0,.75)) brightness(1); } 50% { filter:drop-shadow(0 0 16px rgba(255,255,255,.75)) brightness(1.18); } }
  #lcdFrame.aya-bonus { box-shadow: 0 0 0 2px rgba(186,230,253,.95), 0 0 28px 8px rgba(125,211,252,.55), inset 0 0 34px rgba(186,230,253,.45) !important; border-color: rgba(186,230,253,.95) !important; }
  #ayaAfterLayer { position:absolute; inset:0; z-index:8; pointer-events:none; opacity:0; transition:opacity 1.2s; mix-blend-mode:screen; background-position:center; background-size:cover; border-radius:inherit; }
  #ayaAfterLayer.on { opacity:.55; }
  #lcdFrame.aya-dim #oniHaikeiLayer, #lcdFrame.aya-dim #stageBgCanvas { filter:brightness(.38) saturate(.6); transition:filter 1.2s; }
  .aya-result { background: linear-gradient(180deg, rgba(2,6,23,.80), rgba(2,6,23,.70) 40%, rgba(2,6,23,.92)), var(--aya-bg) center/cover no-repeat !important; border-color: rgba(186,230,253,.9) !important; box-shadow: 0 0 30px rgba(125,211,252,.35) !important; }
  .aya-dust { position:absolute; bottom:-10px; border-radius:50%; background:radial-gradient(circle,#fff,rgba(186,230,253,.85) 45%,transparent 72%); animation: ayaRise linear infinite; pointer-events:none; }
  @keyframes ayaRise { 0% { transform:translate(0,0); opacity:0; } 12% { opacity:.95; } 85% { opacity:.8; } 100% { transform:translate(var(--dx), -110dvh); opacity:0; } }
  .kw-line { position:relative; display:inline-block; font-family:"Noto Sans JP","Hiragino Kaku Gothic StdN","Hiragino Sans",sans-serif; font-weight:900; letter-spacing:.06em; line-height:1.3; white-space:nowrap;
    filter: drop-shadow(0 2px 3px rgba(0,0,0,.85)) drop-shadow(0 0 8px rgba(255,215,90,.4)); }
  .kw-line .kw-b { position:absolute; left:0; top:0; z-index:0; color:#4a2a00; -webkit-text-stroke:.16em #4a2a00; pointer-events:none; }
  .kw-line .kw-f { position:relative; z-index:1;
    background-image: linear-gradient(105deg, transparent 38%, rgba(255,255,255,.95) 48%, rgba(255,255,240,.6) 52%, transparent 62%), linear-gradient(180deg,#ffffff 0%,#fffbe6 28%,#fff0a8 50%,#ffdd55 72%,#f2b81a 100%);
    background-size: 260% 100%, 100% 100%; background-repeat:no-repeat; -webkit-background-clip:text; background-clip:text; color:transparent; animation: kwShine 2.8s linear infinite; }
  .kw-rush { font-size:min(13vw,64px); letter-spacing:.08em; filter: drop-shadow(0 4px 6px rgba(0,0,0,.85)) drop-shadow(0 0 16px rgba(255,225,120,.85)); }
  @keyframes kwRays { to { transform: rotate(360deg); } }
  @keyframes kwShine { 0% { background-position: 130% 0, 0 0; } 100% { background-position: -130% 0, 0 0; } }
  .kw-star { position:absolute; width:14px; height:14px; margin:-7px 0 0 -7px; pointer-events:none; background:radial-gradient(circle,#fff 0,#fff6c8 25%,transparent 60%); clip-path:polygon(50% 0,60% 40%,100% 50%,60% 60%,50% 100%,40% 60%,0 50%,40% 40%); animation:kwTw 1.6s ease-in-out infinite; }
  @keyframes kwTw { 0%,100% { opacity:0; transform:scale(.3) rotate(0deg); } 50% { opacity:1; transform:scale(1.2) rotate(45deg); } }
  .lance-shard { position:absolute; left:0; top:0; background:linear-gradient(135deg,rgba(255,255,255,.95),rgba(186,230,253,.55) 40%,rgba(255,255,255,.15)); box-shadow:0 0 8px rgba(255,255,255,.8); }
  `;
  document.head.appendChild(st);
})();

// 金の縁取り文字：うしろに濃い茶の縁、手前に白寄りの金（線を文字の上に重ねないので中がつぶれない）
function kwText(t) { const e = String(t).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])); return `<span class="kw-b" aria-hidden="true">${e}</span><span class="kw-f">${e}</span>`; }
function kwFontReady(text) { try { if (!document.fonts || !document.fonts.load) return Promise.resolve(); return Promise.race([document.fonts.load('900 30px "Noto Sans JP"', text), new Promise(r => setTimeout(r, 2500))]).catch(() => {}); } catch (e) { return Promise.resolve(); } }
// 虹の数字（0〜9の画像。★v19 銀のダイヤをやめて虹に）。読み込めていなければ null を返し、普通の文字のままにする
const DiaNum = (() => {
  let ready = false, p = null;
  function preload() {
    if (p) return p;
    p = Promise.all([...Array(10)].map((_, i) => new Promise(r => { const im = new Image(); im.onload = () => (im.decode ? im.decode().catch(() => {}) : Promise.resolve()).then(() => r(true)); im.onerror = () => r(false); im.src = `rd_${i}.webp`; })))
      .then(a => { ready = a.every(Boolean); return ready; });
    return p;
  }
  function html(n, h = 'min(14vw,72px)', unit = '', plain = false) {
    if (!ready) return null;
    const s = plain ? String(n) : Number(n).toLocaleString();
    return `<span class="dia-num dia-shine" style="--dh:${h}">` + [...s.replace(/,/g, '')].map(c => `<img src="rd_${c}.webp" alt="${c}" draggable="false">`)   /* ★v17.09 画像の数字にコンマは入れない（リコリコと同じ） */.join('') + (unit ? `<span class="dia-unit">${unit}</span>` : '') + '</span>';
  }
  return { preload, html, get ready() { return ready; } };
})();
setTimeout(() => { try { DiaNum.preload(); } catch (e) {} }, 4000);

// 綾波ウェディングのあと：そのRUSHの残りは液晶にうっすら月・当たりの瞬間だけ赤く光る
const AyaAfter = (() => {
  let layer = null;
  function set(on) {
    if (!lcdFrame) return;
    if (!layer) {
      layer = document.createElement('div'); layer.id = 'ayaAfterLayer';
      if (getComputedStyle(lcdFrame).position === 'static') lcdFrame.style.position = 'relative';
      lcdFrame.appendChild(layer);
    }
    if (on && !layer.style.backgroundImage) layer.style.backgroundImage = 'url(aya_ep4.webp)';
    layer.classList.toggle('on', !!on); lcdFrame.classList.toggle('aya-dim', !!on);
  }
  function hitFlash() {
    const f = document.createElement('div');
    f.style.cssText = 'position:fixed;inset:0;z-index:1200;pointer-events:none;background:radial-gradient(ellipse at 50% 40%,rgba(255,40,60,.55),rgba(160,0,20,.35) 55%,transparent 80%);mix-blend-mode:screen;';
    document.body.appendChild(f);
    f.animate([{ opacity: 0 }, { opacity: 1, offset: .2 }, { opacity: 0 }], { duration: 520, easing: 'ease-out', fill: 'forwards' });
    setTimeout(() => f.remove(), 560);
  }
  return { set, hitFlash };
})();

// ★ロンギヌスの槍：通常画面に戻ったように見せた約2秒後、槍が液晶に突き刺さる（その後カヲルくんへ）
//   終わったら画面は真っ黒のまま。返り値の release() で黒幕を外す
async function playLonginusIntro(token) {
  const lance = await new Promise(r => { const im = new Image(); let d = false; const fin = v => { if (!d) { d = true; r(v); } }; setTimeout(() => fin(null), 4000); im.onload = () => (im.decode ? im.decode().catch(() => {}) : Promise.resolve()).then(() => fin('kw_lance.webp')); im.onerror = () => fin(null); im.src = 'kw_lance.webp'; });
  await wait(2000, token);                                     // 通常画面（BGMもふつう）
  const wrap = document.createElement('div');
  wrap.style.cssText = 'position:fixed;inset:0;z-index:2050;pointer-events:auto;overflow:hidden;';
  document.body.appendChild(wrap);
  const release = () => { try { wrap.remove(); } catch (e) {} };
  try {
    const W = window.innerWidth, H = window.innerHeight;
    const r = (lcdFrame && lcdFrame.getBoundingClientRect()) || { left: 0, top: 0, width: W, height: H * .5 };
    const ix = r.left + r.width / 2, iy = r.top + r.height * .52;      // 刺さる場所：液晶の真ん中
    const cab = document.getElementById('cabinetShell') || lcdFrame;

    // ── 予兆：止まる・BGMが切れる・赤いノイズ・地鳴り
    try { BgmEngine.cut(); StudioAudio.playPuchun(); } catch (e) {}
    const f2n = !!(window.Fx2 && Fx2.on()), bl = (n) => f2n ? {} : { filter: `blur(${n}px)` };
    const noise = spDiv(wrap, (f2n ? 'display:none;' : '') + 'position:absolute;inset:0;opacity:0;background:repeating-linear-gradient(0deg,rgba(255,0,30,.22) 0 2px,transparent 2px 5px);mix-blend-mode:screen;');
    // まず画面全体をじわっと暗く（槍だけがはっきり見えるように）
    const dark = spDiv(wrap, 'position:absolute;inset:0;background:radial-gradient(ellipse at 50% 50%,rgba(20,0,0,.78),rgba(0,0,0,.94));opacity:0;');
    dark.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 1300, easing: 'ease-in', fill: 'forwards' });
    await wait(900, token);
    noise.animate([{ opacity: 0 }, { opacity: .9 }, { opacity: .1 }, { opacity: .7 }, { opacity: 0 }, { opacity: .8 }, { opacity: .35 }], { duration: 1300, fill: 'forwards' });
    noise.animate([{ transform: 'translateY(0)' }, { transform: 'translateY(10px)' }], { duration: 120, iterations: 12 });
    try { StudioAudio.playWhaleSiren(); } catch (e) {}
    if (cab) cab.animate([{ transform: 'translate(0,0)' }, { transform: 'translate(-1px,1px)' }, { transform: 'translate(1px,-1px)' }, { transform: 'translate(0,0)' }], { duration: 90, iterations: 14 });
    await wait(1400, token);

    // ── 飛来：画面の奥（右上）から槍の先を下に向けてゆっくり迫り、最後だけ一気に
    const LW = Math.min(W * .16, 90), LH = LW * 764 / 84;
    const ang = 205;                                           // 先が左下を向く
    const lp = spDiv(wrap, `position:absolute;left:${ix}px;top:${iy}px;width:${LW}px;height:${LH}px;transform-origin:50% 0;z-index:5;`);
    lp.innerHTML = lance ? `<img src="${lance}" alt="" style="width:100%;height:100%;display:block;filter:drop-shadow(0 0 10px rgba(255,30,30,.85));">` : `<div style="width:30%;height:100%;margin:0 auto;background:linear-gradient(#ff3344,#7f0010)"></div>`;
    // 先端(画像の上端)が刺さる点に来るように：原点を先端にして回転
    const far = `translate(-50%,0) translate(${W * .55}px,${-H * .55}px) rotate(${ang}deg) scale(.18)`;
    const mid = `translate(-50%,0) translate(${W * .22}px,${-H * .22}px) rotate(${ang}deg) scale(.55)`;
    const hit = `translate(-50%,0) translate(0px,0px) rotate(${ang}deg) scale(1)`;
    lp.style.transform = far; lp.style.opacity = '0';
    try { StudioAudio.playWhoosh(1.47); } catch (e) {}     // ★v15 風切りが強くなって、刺さる瞬間で切れる
    lp.animate([{ transform: far, opacity: 0, ...bl(3) }, { transform: mid, opacity: 1, ...bl(1) }], { duration: 1300, easing: 'cubic-bezier(.3,0,.6,1)', fill: 'forwards' });
    await wait(1300, token);
    lp.animate([{ transform: mid, opacity: 1, ...bl(1) }, { transform: hit, opacity: 1, ...bl(0) }], { duration: 170, easing: 'cubic-bezier(.7,0,1,.6)', fill: 'forwards' });
    await wait(170, token);

    // ── 刺さる瞬間
    try { StudioAudio.playSlash(); StudioAudio.playCrackNoise(); StudioAudio.playAtari(false); } catch (e) {}
    vibe([80, 40, 260, 60, 120]);
    const flash = spDiv(wrap, 'position:absolute;inset:0;background:#fff;z-index:20;');
    flash.animate([{ opacity: 1, background: '#fff' }, { opacity: 1, background: '#e0f2fe', offset: .12 }, { opacity: .85, background: '#ff1030', offset: .3 }, { opacity: 0, background: '#600010' }], { duration: 900, easing: 'ease-out', fill: 'forwards' });
    const f2L = window.Fx2 ? Fx2.hibi(wrap, { x: ix, y: iy, z: 2, hold: 0 }) : null;     // ★v19 ひびは絵を1枚貼る（線・輪・破片・稲妻は描かない）
    // 赤い光の柱
    const pillar = spDiv(wrap, `position:absolute;left:${ix}px;top:0;bottom:0;width:${Math.min(W * .34, 220)}px;transform:translateX(-50%) scaleX(.1);z-index:3;${f2L ? '' : 'mix-blend-mode:screen;'}background:linear-gradient(90deg,transparent,rgba(255,20,40,.55) 30%,rgba(255,235,235,.95) 50%,rgba(255,20,40,.55) 70%,transparent);filter:blur(4px);`);
    pillar.animate([{ transform: 'translateX(-50%) scaleX(.05)', opacity: 0 }, { transform: 'translateX(-50%) scaleX(1.2)', opacity: 1, offset: .12 }, { transform: 'translateX(-50%) scaleX(.8)', opacity: .85, offset: .5 }, { transform: 'translateX(-50%) scaleX(.15)', opacity: 0 }], { duration: 2300, easing: 'ease-out', fill: 'forwards' });
    // 衝撃波の輪（3重）
    for (let i = 0; i < (f2L ? 0 : 3); i++) {
      const ring = spDiv(wrap, `position:absolute;left:${ix}px;top:${iy}px;width:40px;height:40px;margin:-20px 0 0 -20px;border-radius:50%;border:${6 - i}px solid rgba(255,${40 + i * 60},${50 + i * 40},.95);box-shadow:0 0 18px rgba(255,30,40,.9),inset 0 0 12px rgba(255,80,80,.8);z-index:4;`);
      ring.animate([{ transform: 'scale(.2)', opacity: 1 }, { transform: `scale(${(Math.max(W, H) / 20) * (1 - i * .12)})`, opacity: 0 }], { duration: 1000 + i * 220, delay: i * 140, easing: 'cubic-bezier(.1,.7,.3,1)', fill: 'forwards' });
    }
    // ガラスのひび
    const svgNS = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(svgNS, 'svg'); svg.setAttribute('width', W); svg.setAttribute('height', H);
    svg.style.cssText = 'position:absolute;inset:0;z-index:2;filter:drop-shadow(0 0 3px rgba(255,255,255,.9));';
    const R = Math.max(W, H);
    for (let i = 0; i < (f2L ? 0 : 16); i++) {
      const a0 = (i / 16) * Math.PI * 2 + Math.random() * .3; let x = ix, y = iy, d = 'M' + x + ' ' + y;
      const len = R * (.35 + Math.random() * .5); let a = a0;
      for (let s = 0; s < 7; s++) { a += (Math.random() - .5) * .5; x += Math.cos(a) * len / 7; y += Math.sin(a) * len / 7; d += ` L${x.toFixed(1)} ${y.toFixed(1)}`; }
      const pth = document.createElementNS(svgNS, 'path'); pth.setAttribute('d', d); pth.setAttribute('fill', 'none'); pth.setAttribute('stroke', 'rgba(255,255,255,.9)'); pth.setAttribute('stroke-width', (2.4 - Math.random()).toFixed(1));
      pth.setAttribute('stroke-dasharray', '4000'); pth.setAttribute('stroke-dashoffset', '4000');
      svg.appendChild(pth);
      pth.animate([{ strokeDashoffset: 4000 }, { strokeDashoffset: 0 }], { duration: 380, delay: Math.random() * 120, easing: 'ease-out', fill: 'forwards' });
    }
    for (let k = 1; k <= (f2L ? 0 : 3); k++) {     // 同心円状のひび
      const c = document.createElementNS(svgNS, 'circle'); c.setAttribute('cx', ix); c.setAttribute('cy', iy); c.setAttribute('r', 28 * k * k); c.setAttribute('fill', 'none'); c.setAttribute('stroke', 'rgba(255,255,255,.55)'); c.setAttribute('stroke-width', '1.4'); c.setAttribute('stroke-dasharray', '18 10 6 14');
      svg.appendChild(c);
    }
    if (!f2L) wrap.appendChild(svg);
    // 破片
    for (let i = 0; i < (f2L ? 0 : 22); i++) {
      const sz = 10 + Math.random() * 34, a = Math.random() * Math.PI * 2, dist = R * (.3 + Math.random() * .6);
      const sh = spDiv(wrap, `width:${sz}px;height:${sz * (.6 + Math.random())}px;z-index:6;clip-path:polygon(${Math.random() * 40}% 0,100% ${Math.random() * 50}%,${50 + Math.random() * 50}% 100%,0 ${50 + Math.random() * 50}%);`, 'lance-shard');
      sh.animate([{ transform: `translate(${ix}px,${iy}px) rotate(0deg)`, opacity: 1 }, { transform: `translate(${ix + Math.cos(a) * dist}px,${iy + Math.sin(a) * dist + 120}px) rotate(${(Math.random() - .5) * 900}deg)`, opacity: 0 }], { duration: 900 + Math.random() * 700, easing: 'cubic-bezier(.1,.6,.4,1)', fill: 'forwards' });
    }
    // 槍がめり込む反動＋画面の大きな揺れ
    lp.animate([{ transform: hit }, { transform: `translate(-50%,0) rotate(${ang}deg) translateY(-14px) scale(1)` }, { transform: hit }], { duration: 220, easing: 'ease-out', fill: 'forwards' });
    const shk = [[0, 0], [-16, 10], [14, -12], [-12, -8], [10, 12], [-7, 5], [6, -4], [-3, 2], [0, 0]].map(([x, y]) => ({ transform: `translate(${x}px,${y}px)` }));
    if (cab) cab.animate(shk, { duration: 650, easing: 'linear' });
    wrap.animate(shk, { duration: 650, easing: 'linear' });
    // 青白い稲妻：刺さった所から画面中に枝分かれして走る（3回明滅）
    const bolt = (x0, y0, ang, len, w, depth, out) => {
      let x = x0, y = y0, a = ang, d = `M${x.toFixed(1)} ${y.toFixed(1)}`; const n = 9;
      for (let k = 0; k < n; k++) {
        a += (Math.random() - .5) * .9; const L = len / n * (0.6 + Math.random() * .8);
        x += Math.cos(a) * L; y += Math.sin(a) * L; d += ` L${x.toFixed(1)} ${y.toFixed(1)}`;
        if (depth > 0 && Math.random() < .28) bolt(x, y, a + (Math.random() < .5 ? -1 : 1) * (.5 + Math.random() * .6), len * .45, w * .6, depth - 1, out);
      }
      out.push([d, w]);
    };
    const thunder = (count) => {
      if (f2L) { if (count < 9) f2L.pulse(); return; }     // ひびの絵が、もう一度走るように光る
      const sv = document.createElementNS(svgNS, 'svg'); sv.setAttribute('width', W); sv.setAttribute('height', H);
      sv.style.cssText = 'position:absolute;inset:0;z-index:7;pointer-events:none;mix-blend-mode:screen;filter:drop-shadow(0 0 6px #7dd3fc) drop-shadow(0 0 18px #38bdf8);';
      const segs = [];
      for (let i = 0; i < count; i++) bolt(ix, iy, Math.random() * Math.PI * 2, R * (.55 + Math.random() * .5), 3.4, 2, segs);
      for (const [d, w] of segs) {
        const glow = document.createElementNS(svgNS, 'path'); glow.setAttribute('d', d); glow.setAttribute('fill', 'none'); glow.setAttribute('stroke', 'rgba(125,211,252,.55)'); glow.setAttribute('stroke-width', (w * 3).toFixed(1)); glow.setAttribute('stroke-linejoin', 'round'); sv.appendChild(glow);
        const core = document.createElementNS(svgNS, 'path'); core.setAttribute('d', d); core.setAttribute('fill', 'none'); core.setAttribute('stroke', '#f0f9ff'); core.setAttribute('stroke-width', w.toFixed(1)); core.setAttribute('stroke-linejoin', 'round'); sv.appendChild(core);
      }
      wrap.appendChild(sv);
      sv.animate([{ opacity: 1 }, { opacity: .2, offset: .15 }, { opacity: 1, offset: .3 }, { opacity: .5, offset: .55 }, { opacity: 0 }], { duration: 520, easing: 'linear', fill: 'forwards' });
      const bf = spDiv(wrap, 'position:absolute;inset:0;z-index:6;pointer-events:none;background:radial-gradient(ellipse at 50% 50%,rgba(224,242,254,.75),rgba(56,189,248,.25) 50%,transparent 80%);mix-blend-mode:screen;');
      bf.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 380, fill: 'forwards' });
      setTimeout(() => { sv.remove(); bf.remove(); }, 600);
    };
    thunder(9);
    setTimeout(() => { if (token === seqToken) { thunder(7); try { StudioAudio.playCrackNoise(); } catch (e) {} } }, 380);
    setTimeout(() => { if (token === seqToken) thunder(6); }, 820);
    noise.getAnimations().forEach(a => a.cancel()); noise.style.opacity = '0';
    await wait(1000, token);

    // ── 余韻：無音で約2秒。槍がゆっくり赤く脈打つ
    const img = lp.firstChild;
    if (!f2L && img && img.animate) img.animate([{ filter: 'drop-shadow(0 0 6px rgba(255,30,30,.6)) brightness(1)' }, { filter: 'drop-shadow(0 0 26px rgba(255,20,20,1)) brightness(1.35)' }, { filter: 'drop-shadow(0 0 6px rgba(255,30,30,.6)) brightness(1)' }], { duration: 1000, iterations: Infinity, easing: 'ease-in-out' });
    const glow = spDiv(wrap, `position:absolute;left:${ix}px;top:${iy}px;width:${Math.min(W, 420)}px;height:${Math.min(W, 420)}px;transform:translate(-50%,-50%);border-radius:50%;z-index:1;background:radial-gradient(circle,rgba(255,30,40,.45),transparent 65%);`);
    glow.animate([{ opacity: .4 }, { opacity: 1 }, { opacity: .4 }], { duration: 1000, iterations: Infinity, easing: 'ease-in-out' });
    await wait(2100, token);

    if (f2L) { try { StudioAudio.playGlassBreak(); } catch (e) {} f2L.shatter(); }     // 最後に、画面ごと割れ落ちて黒へ
    // ── 暗転（黒のまま返す）
    const blk = spDiv(wrap, 'position:absolute;inset:0;background:#000;z-index:30;opacity:0;');
    blk.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 900, easing: 'ease-in', fill: 'forwards' });
    await wait(950, token);
    [...wrap.children].forEach(c => { if (c !== blk) c.remove(); });
    return release;
  } catch (e) { release(); throw e; }
}

// -------------------------------------------------------------------------
// ★v17.08 軽量化：画面の外（液晶の枠の外に待機している演出など）にある、ずっと動く飾りのアニメを止めておく
//   画面に入ったら自動で動き出す（見た目は変わらない）
// -------------------------------------------------------------------------
(() => {
  if (!('IntersectionObserver' in window)) return;
  const io = new IntersectionObserver((es) => es.forEach(e => { e.target.style.animationPlayState = e.isIntersecting ? '' : 'paused'; }), { rootMargin: '40px' });
  const scan = () => {
    document.querySelectorAll('body *').forEach(el => {
      if (el.dataset.ioAnim) return;
      const s = getComputedStyle(el);
      if (s.animationName !== 'none' && s.animationIterationCount.split(',').some(x => x.trim() === 'infinite')) { el.dataset.ioAnim = '1'; io.observe(el); }
    });
  };
  if (document.readyState === 'complete') setTimeout(scan, 500); else window.addEventListener('load', () => setTimeout(scan, 500));
})();
