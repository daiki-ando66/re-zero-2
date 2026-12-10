// ★v16.02 新演出プレビュー（テストモード専用）
//   テストモード中に「新演出プレビュー」をONにした時だけ動く。本番の抽選・確率・記録には一切かかわらない。
//   A：既存演出の新しい絵（Re:／6000%・77%／土壇場1500／長押し／六千の群れ／300だけどね）
//   B：背景（通常時4種・鬼がかり・脳が震える・レム告知）
//   C：新演出（鬼文字虹の先バレ／レムが消える／レムが迫る／レム通過予告）
const NewFx = (() => {
  const IMG = { re: 'nf_re.webp', ci6000: 'nf_ci6000.webp', ci77: 'nf_ci77.webp', last1500: 'nf_last1500.webp', hold: 'nf_hold.webp', swarm: 'nf_swarm.webp', s300: 'nf_300.webp' };
  const BGN = ['nf_bgn1.webp', 'nf_bgn2.webp', 'nf_bgn3.webp', 'nf_bgn4.webp'];
  const MISC = ['nf_fire.webp', 'nf_kanji.webp', 'nf_kanji_mask.webp', 'nf_walk1.webp', 'nf_walk2.webp', 'nf_brain.webp', 'nf_rem.webp'];
  let on = false, loop = 0, walkT = 0, walkF = 0, queued = null;
  let normIdx = Math.floor(Math.random() * 4), normFront = 0, lastScene = '', lastBlock = -1;
  const $ = (id) => document.getElementById(id);
  const isOn = () => on && typeof TestMode !== 'undefined' && TestMode.active;
  const wt = (ms, tok) => (typeof wait === 'function' ? wait(ms, tok) : new Promise(r => setTimeout(r, ms)));

  // ---------------- CSS
  const css = `
  #nfNorm { position:absolute; inset:0; z-index:2; pointer-events:none; opacity:0; transition:opacity .9s ease; background:#07030a; }
  #nfNorm.nf-show { opacity:1; }
  #nfNorm img { position:absolute; inset:0; width:100%; height:100%; object-fit:cover; opacity:0; transition:opacity 1.6s ease; filter:brightness(.5) saturate(.85); }
  #nfNorm img.nf-cur { opacity:1; }
  #nfNorm::after { content:''; position:absolute; inset:0; background:radial-gradient(ellipse at 50% 46%, rgba(0,0,0,.15) 30%, rgba(0,0,0,.55) 100%), linear-gradient(180deg, rgba(0,0,0,.35), transparent 22%, transparent 70%, rgba(0,0,0,.55)); }
  #cabinetShell.nf-norail #railRem { opacity:0 !important; }

  #nfOni { position:absolute; inset:0; z-index:1; overflow:hidden; display:none; background:#0d0200; }
  #oniRushStage.nf-on #nfOni { display:block; }
  #oniRushStage.nf-on #oniHaikeiImg { opacity:0; }
  .nf-fire { position:absolute; top:0; bottom:0; left:0; width:300%; display:flex; will-change:transform; }
  .nf-fire > div { flex:1 1 0; background:url(nf_fire.webp) center/cover no-repeat; }
  .nf-fire > div:nth-child(2) { transform:scaleX(-1); }
  .nf-fire.f1 { animation:nfScroll 38s linear infinite; opacity:.8; filter:sepia(.35) saturate(1.2) brightness(.58); }
  .nf-fire.f2 { animation:nfScroll 23s linear infinite; opacity:.28; mix-blend-mode:screen; filter:hue-rotate(-12deg) brightness(.9); top:18%; }
  @keyframes nfScroll { from { transform:translateX(0); } to { transform:translateX(-66.6667%); } }
  .nf-vig { position:absolute; inset:0; background:radial-gradient(ellipse at 50% 50%, rgba(80,30,0,.0) 25%, rgba(20,4,0,.55) 70%, rgba(0,0,0,.88) 100%), linear-gradient(180deg, rgba(255,190,60,.10), transparent 40%, rgba(120,20,0,.18)); }
  .nf-kanji { position:absolute; left:50%; top:47%; width:min(74cqw, 92cqh); aspect-ratio:1/1; transform:translate(-50%,-50%); background:url(nf_kanji.webp) center/contain no-repeat; opacity:.85; filter:drop-shadow(0 0 3px rgba(0,0,0,.9)) drop-shadow(0 0 16px rgba(255,170,40,.5)); animation:nfKanjiBreath 6s ease-in-out infinite; }
  @keyframes nfKanjiBreath { 0%,100% { opacity:.78; } 50% { opacity:.95; } }
  .nf-kanji-rb { position:absolute; left:50%; top:47%; width:min(74cqw, 92cqh); aspect-ratio:1/1; transform:translate(-50%,-50%); opacity:0; pointer-events:none;
    -webkit-mask:url(nf_kanji_mask.webp) center/contain no-repeat; mask:url(nf_kanji_mask.webp) center/contain no-repeat;
    background:linear-gradient(135deg,#ff1744,#ff9100,#ffea00,#00e676,#00b0ff,#d500f9,#ff1744,#ff9100,#ffea00,#00e676); background-size:200% 200%; transition:opacity .35s; }
  .nf-kanji-rb.nf-rbw { opacity:1; animation:nfRbMove 1.1s linear infinite; filter:saturate(1.6) drop-shadow(0 0 6px rgba(255,255,255,.85)) drop-shadow(0 0 22px rgba(255,80,200,.75)); }
  .nf-kanji-rb::after { content:''; position:absolute; inset:0; background:url(nf_kanji.webp) center/contain no-repeat; mix-blend-mode:screen; opacity:.85; }
  #nfOni.nf-rbw-on .nf-kanji { opacity:0 !important; }
  @keyframes nfRbMove { from { background-position:0% 50%; } to { background-position:150% 50%; } }
  .nf-walk { position:absolute; bottom:4%; left:50%; height:64%; aspect-ratio:3/4; opacity:.66; transform:translateX(-50%); transform-origin:50% 85%; }
  .nf-shade { position:absolute; left:0; right:0; top:28%; height:46%; background:radial-gradient(ellipse 62% 50% at 50% 50%, rgba(0,0,0,.42), transparent 72%); }
  .nf-walk img { position:absolute; inset:0; width:100%; height:100%; object-fit:contain; animation:nfLurch 2.6s ease-in-out infinite; transform-origin:50% 90%; }
  .nf-walk img + img { opacity:0; }
  .nf-walk.f2 img:first-child { opacity:0; } .nf-walk.f2 img + img { opacity:1; }
  @keyframes nfLurch { 0%,100% { transform:rotate(-2deg) translateY(0); } 50% { transform:rotate(2.5deg) translateY(1.5%); } }
  #oniRushStage.oni-bg-freeze #nfOni *, #oniRushStage.oni-bg-freeze #nfOni { animation-play-state:paused !important; }
  #oniRushStage.oni-bg-dark #nfOni { filter:brightness(.25); }

  #nfBrain, #nfRem { position:absolute; inset:0; z-index:0; pointer-events:none; display:none; overflow:hidden; }
  #brainRushStage.nf-on #nfBrain, #remRushStage.nf-on #nfRem { display:block; }
  #nfBrain img, #nfRem img { position:absolute; inset:0; width:100%; height:100%; object-fit:cover; }
  #nfBrain img { filter:brightness(calc(.45 + var(--lv,0) * .09)) saturate(calc(.9 + var(--lv,0) * .12)); transition:filter .6s; animation:nfBrainBreath 7s ease-in-out infinite; }
  @keyframes nfBrainBreath { 0%,100% { transform:scale(1.02); } 50% { transform:scale(1.07) rotate(.6deg); } }
  #nfBrain .nf-aura { position:absolute; inset:0; background:radial-gradient(ellipse at 50% 40%, rgba(192,38,211,calc(var(--lv,0) * .07)), transparent 70%); mix-blend-mode:screen; animation:nfPulse 2.4s ease-in-out infinite; }
  @keyframes nfPulse { 0%,100% { opacity:.6; } 50% { opacity:1; } }
  #nfRem img { filter:brightness(.38) saturate(.8); transition:filter .35s; }
  #nfRem.nf-lit img { filter:brightness(.95) saturate(1.3); }
  #nfRem .nf-rk { position:absolute; width:22%; aspect-ratio:1/1; background:url(nf_kanji.webp) center/contain no-repeat; opacity:.22; filter:hue-rotate(250deg) saturate(1.4) brightness(1.1); animation:nfFloat 9s ease-in-out infinite; }
  #nfRem.nf-lit .nf-rk { opacity:.5; filter:hue-rotate(250deg) saturate(2) brightness(1.5) drop-shadow(0 0 10px #f0abfc); }
  @keyframes nfFloat { 0%,100% { transform:translateY(0) rotate(-6deg); } 50% { transform:translateY(-9%) rotate(5deg); } }

  .nf-pass { position:absolute; inset:0; z-index:44; pointer-events:none; overflow:hidden; background:#0a0012; }
  .nf-pass .nf-pbg { position:absolute; inset:0; background:url(nf_rem.webp) center/cover; filter:brightness(.55) saturate(1.1); animation:nfBrainBreath 9s ease-in-out infinite; }
  .nf-pass .nf-glow { position:absolute; inset:0; background:radial-gradient(ellipse at 50% 62%, rgba(236,72,153,.0) 20%, rgba(126,34,206,.5) 70%, rgba(20,0,30,.9) 100%); animation:nfPulse 1.6s ease-in-out infinite; }
  .nf-pass .nf-walk { left:0; transform:none; height:66%; bottom:5%; opacity:0; }
  .nf-pass .nf-reach { position:absolute; inset:0; display:flex; flex-direction:column; align-items:center; justify-content:center; gap:4px; opacity:0; }
  .nf-reach .t1 { font-size:clamp(30px,11cqw,64px); line-height:1.1; text-align:center; padding:10px 0 12px; width:108%; background:linear-gradient(180deg,rgba(0,0,0,0),rgba(0,0,0,.8) 16%,rgba(0,0,0,.8) 84%,rgba(0,0,0,0)); border-top:2px solid rgba(232,121,249,.8); border-bottom:2px solid rgba(232,121,249,.8); }
  .nf-reach .t2 { font-weight:900; font-size:12px; letter-spacing:.3em; color:#f5d0fe; background:rgba(0,0,0,.7); padding:2px 12px; border-radius:999px; }
  #lcdFrame.nf-passing #scene-normal, #lcdFrame.nf-passing #scene-reach { opacity:0; transition:opacity .4s; }
  .nf-lcd { container-type:size; }

  /* 全画面（上のロゴ・残り回数まで覆う） */
  .nf-full { position:fixed; inset:0; z-index:1002; pointer-events:none; overflow:hidden; background:#000; }
  .nf-full .nf-fimg { position:absolute; inset:0; background-position:center; background-size:cover; }
  .nf-full .nf-ftxt { position:absolute; left:0; right:0; bottom:calc(7% + env(safe-area-inset-bottom,0px)); display:flex; flex-direction:column; align-items:center; gap:8px; padding:0 16px; text-align:center; }
  .nf-full .nf-fst { font-size:clamp(22px,7.5vw,40px); letter-spacing:.06em; }
  .nf-full .nf-fbig { font-size:clamp(60px,21vw,128px); }
  .nf-full .nf-fsub { font-weight:900; font-size:13px; letter-spacing:.35em; color:#fde68a; text-shadow:0 0 6px #000, 0 2px 3px #000; }
  .nf-full .nf-flogo { width:min(34%,170px); opacity:.95; filter:drop-shadow(0 0 3px #000) drop-shadow(0 6px 14px rgba(0,0,0,.9)); }
  .nf-full .nf-fmain { font-weight:900; font-size:clamp(22px,7vw,34px); line-height:1.1; color:#fff; text-shadow:0 0 3px #000, 0 3px 6px #000, 0 0 18px rgba(255,255,255,.35); }
  .nf-full .nf-fext { font-weight:900; font-size:13px; line-height:1.45; color:#fff7ed; background:rgba(0,0,0,.78); border:1px solid rgba(253,230,138,.6); padding:6px 12px; border-radius:10px; max-width:92%; }
  body[data-nffs="1"] #yakumonoLogoWrap, body[data-nffs="1"] #logoPocketShadow, body[data-nffs="1"] #railHud { visibility:hidden !important; }

  /* 長押し（プレビュー） */
  .nf-hold-band { position:absolute; left:-4%; right:-4%; top:11%; padding:8px 0 10px; text-align:center; background:linear-gradient(180deg, rgba(0,0,0,.0), rgba(0,0,0,.82) 18%, rgba(0,0,0,.82) 82%, rgba(0,0,0,0)); border-top:2px solid rgba(250,204,21,.75); border-bottom:2px solid rgba(250,204,21,.75); transform:skewY(-3deg); z-index:10; }
  .nf-hold-band .h1 { font-family:'Noto Serif JP','Hiragino Mincho ProN',serif; font-weight:900; font-size:clamp(42px,15cqw,84px); line-height:1; letter-spacing:.06em; font-style:italic;
    background:linear-gradient(180deg,#fffbeb 0%,#fde047 40%,#b45309 62%,#fde68a 100%); -webkit-background-clip:text; background-clip:text; color:transparent; -webkit-text-stroke:2px #1c0a00;
    filter:drop-shadow(0 3px 0 #000) drop-shadow(0 0 12px rgba(250,204,21,.7)); }
  .nf-hold-band .h2 { margin-top:4px; font-weight:900; font-size:clamp(13px,4cqw,18px); color:#fff; letter-spacing:.12em; text-shadow:0 0 4px #000, 0 2px 3px #000; }
  /* パチンコらしい太文字：単色の文字に黒の縁＋色の外縁（グラデーション文字は使わない） */
  .nf-big { font-family:'Noto Sans JP',sans-serif; font-weight:900; line-height:1; letter-spacing:.01em; color:#fff8dc; text-shadow:-2px -2px 0 #000,0px -2px 0 #000,2px -2px 0 #000,-2px 0px 0 #000,2px 0px 0 #000,-2px 2px 0 #000,0px 2px 0 #000,2px 2px 0 #000,0px 3px 0 #000,-4px -4px 0 #b91c1c,0px -5px 0 #b91c1c,4px -4px 0 #b91c1c,-5px 0px 0 #b91c1c,5px 0px 0 #b91c1c,-4px 4px 0 #b91c1c,0px 5px 0 #b91c1c,4px 4px 0 #b91c1c,0px 7px 0 #b91c1c,0 0 22px rgba(255,80,80,.65); }
  .nf-big.gold { color:#ffe680; text-shadow:-2px -2px 0 #000,0px -2px 0 #000,2px -2px 0 #000,-2px 0px 0 #000,2px 0px 0 #000,-2px 2px 0 #000,0px 2px 0 #000,2px 2px 0 #000,0px 3px 0 #000,-4px -4px 0 #7c2d12,0px -5px 0 #7c2d12,4px -4px 0 #7c2d12,-5px 0px 0 #7c2d12,5px 0px 0 #7c2d12,-4px 4px 0 #7c2d12,0px 5px 0 #7c2d12,4px 4px 0 #7c2d12,0px 7px 0 #7c2d12,0 0 24px rgba(253,224,71,.7); }
  .nf-big.purple { color:#f5e9ff; text-shadow:-2px -2px 0 #000,0px -2px 0 #000,2px -2px 0 #000,-2px 0px 0 #000,2px 0px 0 #000,-2px 2px 0 #000,0px 2px 0 #000,2px 2px 0 #000,0px 3px 0 #000,-4px -4px 0 #6b21a8,0px -5px 0 #6b21a8,4px -4px 0 #6b21a8,-5px 0px 0 #6b21a8,5px 0px 0 #6b21a8,-4px 4px 0 #6b21a8,0px 5px 0 #6b21a8,4px 4px 0 #6b21a8,0px 7px 0 #6b21a8,0 0 24px rgba(216,180,254,.75); }
  .nf-big.blue { color:#eefaff; text-shadow:-2px -2px 0 #000,0px -2px 0 #000,2px -2px 0 #000,-2px 0px 0 #000,2px 0px 0 #000,-2px 2px 0 #000,0px 2px 0 #000,2px 2px 0 #000,0px 3px 0 #000,-4px -4px 0 #1e40af,0px -5px 0 #1e40af,4px -4px 0 #1e40af,-5px 0px 0 #1e40af,5px 0px 0 #1e40af,-4px 4px 0 #1e40af,0px 5px 0 #1e40af,4px 4px 0 #1e40af,0px 7px 0 #1e40af,0 0 24px rgba(125,211,252,.75); }
  .nf-mid { font-family:'Noto Sans JP',sans-serif; font-weight:900; color:#fff; text-shadow:-2px -2px 0 #000,0px -2px 0 #000,2px -2px 0 #000,-2px 0px 0 #000,2px 0px 0 #000,-2px 2px 0 #000,0px 2px 0 #000,2px 2px 0 #000,0px 3px 0 #000,0 0 12px rgba(0,0,0,.8); }
  /* カットイン：液晶の真ん中に横長の帯で差し込む */
  .nf-cut { position:absolute; inset:0; z-index:60; pointer-events:none; overflow:hidden; }
  .nf-cut .nf-cdim { position:absolute; inset:0; background:rgba(0,0,0,.72); }
  .nf-cut .nf-band { position:absolute; left:-8%; right:-8%; top:50%; height:46%; transform:translateY(-50%) rotate(-7deg); overflow:hidden; border-top:4px solid #fde047; border-bottom:4px solid #fde047; box-shadow:0 0 0 2px #000, 0 0 30px rgba(0,0,0,.9); background:#000; }
  .nf-cut .nf-band img { position:absolute; inset:-6% 0; width:100%; height:112%; object-fit:cover; object-position:72% 40%; transform:rotate(7deg) scale(1.12); filter:saturate(.82) contrast(1.08) brightness(.92); }
  .nf-cut .nf-lines { position:absolute; inset:0; background:repeating-linear-gradient(97deg, rgba(255,255,255,0) 0 16px, rgba(255,255,255,.16) 16px 18px, rgba(255,255,255,0) 18px 44px); mix-blend-mode:screen; animation:nfLines .35s linear infinite; }
  @keyframes nfLines { from { background-position:0 0; } to { background-position:-88px 0; } }
  .nf-cut .nf-bshade { position:absolute; inset:0; background:linear-gradient(90deg, rgba(0,0,0,.82) 0%, rgba(0,0,0,.45) 42%, transparent 62%); }
  .nf-cut .nf-ccap { position:absolute; left:6%; top:50%; transform:translateY(-50%) rotate(-7deg); text-align:left; }
  .nf-cut .nf-ccap .s { font-size:clamp(13px,4vw,18px); letter-spacing:.2em; margin-bottom:4px; }
  .nf-cut .nf-ccap .b { font-size:clamp(44px,15vw,86px); }
  body.nf-cutting #railRem { opacity:0 !important; transition:opacity .2s; }
  #fsNfBg { position:absolute; inset:0; z-index:0; pointer-events:none; }
  #fsNfBg img { width:100%; height:100%; object-fit:cover; filter:brightness(.7); }
  #fsNfBg::after { content:''; position:absolute; inset:0; background:radial-gradient(ellipse at 50% 50%, rgba(0,0,0,.1), rgba(0,0,0,.6)); }
  `;
  function injectCss() { if ($('nfCss')) return; const s = document.createElement('style'); s.id = 'nfCss'; s.textContent = css; document.head.appendChild(s); }

  // ---------------- レイヤーの組み立て
  function build() {
    injectCss();
    const lcd = $('lcdFrame'); if (!lcd) return;
    if (!$('nfNorm')) {
      const d = document.createElement('div'); d.id = 'nfNorm';
      d.innerHTML = '<img alt=""><img alt="">';
      const nz = $('lcdNiziiroBackLayer'); lcd.insertBefore(d, nz || lcd.firstChild);
      d.children[normFront].src = BGN[normIdx]; d.children[normFront].classList.add('nf-cur');
    }
    const hl = $('oniHaikeiLayer');
    if (hl && !$('nfOni')) {
      const d = document.createElement('div'); d.id = 'nfOni';
      d.innerHTML = '<div class="nf-fire f1"><div></div><div></div><div></div></div><div class="nf-fire f2"><div></div><div></div><div></div></div><div class="nf-vig"></div><div class="nf-kanji"></div><div class="nf-kanji-rb"></div><div class="nf-shade"></div><div class="nf-walk" id="nfWalk"><img src="nf_walk1.webp" alt=""><img src="nf_walk2.webp" alt=""></div>';
      const img = $('oniHaikeiImg'); hl.insertBefore(d, img ? img.nextSibling : null);
    }
    const br = $('brainRushStage');
    if (br && !$('nfBrain')) { const d = document.createElement('div'); d.id = 'nfBrain'; d.innerHTML = '<img src="nf_brain.webp" alt=""><div class="nf-aura"></div>'; br.insertBefore(d, br.firstChild); }
    const rm = $('remRushStage');
    if (rm && !$('nfRem')) {
      const d = document.createElement('div'); d.id = 'nfRem';
      d.innerHTML = '<img src="nf_rem.webp" alt="">' + [[6, 8, 0], [74, 14, 2.5], [12, 62, 5], [78, 66, 1.2], [44, 4, 6.5]].map(([x, y, dl]) => `<div class="nf-rk" style="left:${x}%;top:${y}%;animation-delay:-${dl}s"></div>`).join('');
      rm.insertBefore(d, rm.firstChild);
    }
  }
  function preload() { Object.values(IMG).concat(BGN, MISC).forEach(f => { const i = new Image(); i.src = f; }); }

  // ---------------- 状態に合わせて表示（0.4秒ごと。プレビュー中だけ）
  function nextNorm() {
    const n = $('nfNorm'); if (!n) return;
    normIdx = (normIdx + 1 + Math.floor(Math.random() * 3)) % 4;
    const back = 1 - normFront, im = n.children[back];
    im.src = BGN[normIdx];
    const go = () => { n.children[normFront].classList.remove('nf-cur'); im.classList.add('nf-cur'); normFront = back; };
    if (im.decode) im.decode().then(go, go); else go();
  }
  function sync() {
    const act = isOn();
    const S = (typeof state !== 'undefined') ? state : {};
    const scene = S.activeScene || 'normal';
    const showNorm = act && (scene === 'normal' || scene === 'reach') && S.phase !== 'RUSH';
    const n = $('nfNorm'); if (n) n.classList.toggle('nf-show', showNorm);
    const cab = $('cabinetShell'); if (cab) cab.classList.toggle('nf-norail', showNorm);
    if (showNorm) {
      // 背景が変わる時：初当たり・RUSHのあとに通常時へ戻った時／300回転ごと（回している途中には変えない）
      if (lastScene && lastScene !== 'normal' && lastScene !== 'reach' && scene === 'normal') nextNorm();
      const blk = Math.floor((S.currentSpin || 0) / 300);
      if (lastBlock >= 0 && blk !== lastBlock && blk > 0) nextNorm();
      lastBlock = blk;
    }
    lastScene = scene;
    ['oniRushStage', 'brainRushStage', 'remRushStage'].forEach(id => { const el = $(id); if (el) el.classList.toggle('nf-on', act); });
    const br = $('brainRushStage'); const nb = $('nfBrain'); if (br && nb) nb.style.setProperty('--lv', br.dataset.lv || 0);
    const li = $('remLampImg'), nr = $('nfRem'); if (li && nr) nr.classList.toggle('nf-lit', act && !li.classList.contains('rem-img-idle') && !!li.className);
    // 歩くレムのコマ送り（見えている時だけ。約0.75秒で足を入れ替え）
    const oni = $('oniRushStage'), w = $('nfWalk');
    if (act && oni && w && !oni.classList.contains('hidden') && !oni.classList.contains('oni-bg-freeze')) {
      const t = performance.now(); if (t - walkT > 760) { walkT = t; walkF = 1 - walkF; w.classList.toggle('f2', !!walkF); }
    }
  }
  function setOn(v) {
    on = !!v;
    if (on) { build(); preload(); if (!loop) loop = setInterval(sync, 380); }
    else { if (loop) { clearInterval(loop); loop = 0; } }
    sync();
    const b = $('btnNfToggle'); if (b) b.textContent = on ? '🆕 新演出プレビュー：ON' : '🆕 新演出プレビュー：OFF';
  }

  // ---------------- A：既存演出の絵
  function img(k) { return isOn() ? (IMG[k] || null) : null; }
  function fsBg(k) {      // 全画面演出の背景に絵を敷く（hideFullscreenOverlay で消える）
    const src = img(k), fo = $('fullscreenOverlay'); if (!src || !fo) return;
    let el = $('fsNfBg'); if (!el) { el = document.createElement('div'); el.id = 'fsNfBg'; fo.insertBefore(el, fo.firstChild); }
    el.innerHTML = `<img src="${src}" alt="">`;
    el.animate([{ opacity: 0, transform: 'scale(1.08)' }, { opacity: 1, transform: 'scale(1)' }], { duration: 700, easing: 'ease-out', fill: 'forwards' });
  }
  function clearFsBg() { const el = $('fsNfBg'); if (el) el.remove(); }
  async function cutin(k, ms, tok, cap = '') {      // 6000%・77%：液晶の真ん中に横長の帯で差し込む（キャラの顔まで入る）
    const src = img(k), lcd = $('lcdFrame'); if (!src || !lcd) return;
    const is6000 = /^6000/.test(cap), col = is6000 ? 'gold' : 'blue';
    const d = document.createElement('div'); d.className = 'nf-cut';
    d.innerHTML = `<div class="nf-cdim"></div><div class="nf-band"><img src="${src}" alt=""><div class="nf-lines"></div><div class="nf-bshade"></div></div><div class="nf-ccap"><div class="s nf-mid">信頼度</div><div class="b nf-big ${col}"></div></div>`;
    d.querySelector('.b').textContent = cap.replace(/!!$/, '') + '!!';
    lcd.appendChild(d); document.body.classList.add('nf-cutting');
    const band = d.querySelector('.nf-band'), capEl = d.querySelector('.nf-ccap');
    try {
      d.querySelector('.nf-cdim').animate([{ opacity: 0 }, { opacity: 1 }], { duration: 180, fill: 'forwards' });
      band.animate([{ transform: 'translateY(-50%) rotate(-7deg) translateX(110%)' }, { transform: 'translateY(-50%) rotate(-7deg) translateX(-3%)', offset: .8 }, { transform: 'translateY(-50%) rotate(-7deg) translateX(0)' }], { duration: 300, easing: 'cubic-bezier(.2,.9,.2,1)', fill: 'forwards' });
      band.querySelector('img').animate([{ transform: 'rotate(7deg) scale(1.22)' }, { transform: 'rotate(7deg) scale(1.1)' }], { duration: ms, easing: 'ease-out', fill: 'forwards' });
      capEl.animate([{ opacity: 0, transform: 'translateY(-50%) rotate(-7deg) scale(2.2)' }, { opacity: 1, transform: 'translateY(-50%) rotate(-7deg) scale(1)' }], { duration: 360, delay: 220, easing: 'cubic-bezier(.2,.9,.3,1.25)', fill: 'backwards' });
      await wt(ms, tok);
      await d.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 220, fill: 'forwards' }).finished;
    } finally { d.remove(); document.body.classList.remove('nf-cutting'); }
  }

  // ---------------- C：新演出
  function queue(k) { queued = k; }
  function pending() { return isOn() && !!queued; }
  async function onHit(tok) {      // RUSHの当たりの入り口（テストで予約した時だけ）。戻り値の note は違和感の答え合わせ
    const k = queued; queued = null;
    if (!isOn() || !k) return null;
    if (k === 'kanji') { await kanjiRainbow(tok); return { note: '鬼の文字が虹色に' }; }
    if (k === 'vanish') { await remVanish(tok); return { note: 'レムが消えた' }; }
    if (k === 'approach') { await remApproach(tok); return { note: 'レムが迫る', done6000: true }; }
    return null;
  }
  async function kanjiRainbow(tok) {      // 先バレ：鬼の文字が虹色に輝く（音なし）
    const kj = document.querySelector('#nfOni .nf-kanji-rb'); if (!kj) return;
    kj.classList.add('nf-rbw'); const no = $('nfOni'); if (no) no.classList.add('nf-rbw-on');
    try { if (typeof FxCanvas !== 'undefined') FxCanvas.burstRainbow(30); } catch (e) {}
    await wt(1800, tok);
    kj.classList.remove('nf-rbw'); if (no) no.classList.remove('nf-rbw-on');
  }
  async function remVanish(tok) {      // 違和感：真ん中で歩いていたレムがふっと消える（当たりの時だけ）
    const w = $('nfWalk'); if (!w) return;
    const a = w.animate([{ opacity: .66, filter: 'none' }, { opacity: .9, filter: 'brightness(2) blur(1px)', offset: .25 }, { opacity: 0, filter: 'blur(6px)' }], { duration: 900, easing: 'ease-in', fill: 'forwards' });
    await wt(1500, tok);
    a.cancel(); w.animate([{ opacity: 0 }, { opacity: .66 }], { duration: 600 });
  }
  async function remApproach(tok) {      // レムが迫る：真ん中のレムがこちらへ迫ってくる → 7・7・7が一発で揃う → 6000
    const w = $('nfWalk'); if (!w) return;
    try { if (typeof BgmEngine !== 'undefined') BgmEngine.cut(); StudioAudio.playSoftHeartbeat(); } catch (e) {}
    const a = w.animate([
      { transform: 'translateX(-50%) scale(1)', opacity: .66, filter: 'none' },
      { transform: 'translateX(-50%) scale(1.15)', opacity: .85, filter: 'brightness(1.3)', offset: .45 },
      { transform: 'translateX(-50%) translateY(8%) scale(1.85)', opacity: 1, filter: 'brightness(1.8) drop-shadow(0 0 30px #f0f)' }
    ], { duration: 2000, easing: 'cubic-bezier(.7,0,.5,1)', fill: 'forwards' });
    await wt(1900, tok);
    // 迫り切った瞬間：画面が白く飛んで、図柄が7・7・7で一発で揃う
    try {
      setOniReels(7, 7, 7, { hitLock: true }); setPremiaFrame(true);
      StudioAudio.playOchiburu(true); triggerLamp('rainbow', '6,000!!');
      FxCanvas.spawnLightning('#f0abfc', 6); FxCanvas.burstRainbow(60);
    } catch (e) {}
    a.cancel(); w.style.opacity = '0';
    const fl = document.createElement('div'); fl.style.cssText = 'position:absolute;inset:0;z-index:60;background:#fff;pointer-events:none';
    const lcd = $('lcdFrame'); lcd.appendChild(fl);
    fl.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 500, fill: 'forwards' }).finished.then(() => fl.remove());
    await wt(1300, tok);
    try { await runSuddenOchiburu6000({ sub: 'レムが迫る', rushMode: 'onigakari', skipAlarm: true, token: tok }); } catch (e) { w.style.opacity = ''; throw e; }
    w.style.opacity = '';
    w.animate([{ opacity: 0 }, { opacity: 0, offset: .6 }, { opacity: .66 }], { duration: 2400 });
  }
  async function playPass() {      // 通常時：レム通過予告（RUSH確定）。紫の背景が前に出て、図柄は消える。レムがゆっくり左から右へ → 鬼がかりリーチ
    if (!isOn()) return;
    const lcd = $('lcdFrame'); if (!lcd) return;
    const d = document.createElement('div'); d.className = 'nf-pass nf-lcd';
    d.innerHTML = '<div class="nf-pbg"></div><div class="nf-glow"></div><div class="nf-walk"><img src="nf_walk1.webp" alt=""><img src="nf_walk2.webp" alt=""></div><div class="nf-reach"><div class="t2">RUSH</div><div class="t1"><span class="nf-big purple">鬼がかりリーチ</span></div></div>';
    lcd.appendChild(d); lcd.classList.add('nf-passing');
    const w = d.querySelector('.nf-walk'), rc = d.querySelector('.nf-reach');
    let f = 0; const iv = setInterval(() => { f = 1 - f; w.classList.toggle('f2', !!f); }, 760);     // RUSH中と同じ足の速さ
    try {
      try { BgmEngine.cut(); StudioAudio.playSoftHeartbeat(); } catch (e) {}
      await d.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 700, fill: 'forwards' }).finished;
      const W = lcd.clientWidth, T = 8500;
      const hb = setInterval(() => { try { StudioAudio.playSoftHeartbeat(); } catch (e) {} }, 2200);
      try {
        await w.animate([{ transform: `translateX(${-W * .55}px)`, opacity: 0 }, { opacity: .85, offset: .12 }, { opacity: .85, offset: .88 }, { transform: `translateX(${W * 1.02}px)`, opacity: 0 }], { duration: T, easing: 'linear', fill: 'forwards' }).finished;
      } finally { clearInterval(hb); }
      // 仮の「鬼がかりリーチ」（絵ができたら差し替え）
      try { StudioAudio.playDon(); FxCanvas.spawnLightning('#e879f9', 5); } catch (e) {}
      rc.animate([{ opacity: 0, transform: 'scale(1.8)' }, { opacity: 1, transform: 'scale(1)' }], { duration: 420, easing: 'cubic-bezier(.2,.9,.3,1.2)', fill: 'forwards' });
      await new Promise(r => setTimeout(r, 2200));
      await d.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 500, fill: 'forwards' }).finished;
    } finally { clearInterval(iv); d.remove(); lcd.classList.remove('nf-passing'); }
  }

  // ---------------- 全画面（上のロゴ・残り回数まで覆う）
  function fullOpen() {
    const d = document.createElement('div'); d.className = 'nf-full'; document.body.appendChild(d);     // ウェディングと同じ、画面全体の全画面
    document.body.dataset.nffs = '1';
    return d;
  }
  function fullClose(d) { if (d) d.remove(); if (!document.querySelector('.nf-full')) delete document.body.dataset.nffs; }

  // 土壇場1500（金）／300だけどね（暗転）：絵だけを全画面でじっくり → 死に戻り復活・ロゴ・説明
  async function revival(type, tok) {
    const is300 = type === '300', src = img(is300 ? 's300' : 'last1500');
    const d = fullOpen(); if (!d || !src) { fullClose(d); return false; }
    const logoK = is300 ? 'rezeroPurple' : 'rezeroChain';
    let logo = null; try { logo = Assets.getLogo(logoK); } catch (e) {}
    d.innerHTML = `<div class="nf-fimg" style="background-image:url(${src})"></div><div class="nf-fveil" style="position:absolute;inset:0"></div><div class="nf-ftxt" style="opacity:0">${logo ? `<img class="nf-flogo" src="${logo}" alt="">` : ''}<div class="nf-fst nf-mid">ST最終回転で</div><div class="nf-fbig nf-big ${is300 ? 'blue' : 'gold'}">${is300 ? '300!!' : '1,500!!'}</div><div class="nf-fext"></div></div>`;
    d.querySelector('.nf-fext').textContent = is300 ? '首の皮一枚でつながった!!　ST144回 復活!!' : '絶望からの逆転!!　ST144回 復活!!';
    const im = d.querySelector('.nf-fimg'), veil = d.querySelector('.nf-fveil'), tx = d.querySelector('.nf-ftxt');
    try {
      if (is300) {     // 暗転：黒の中から双子が浮かび上がる
        try { StudioAudio.playSoftHeartbeat(); } catch (e) {}
        im.animate([{ opacity: 0, transform: 'scale(1.18)', filter: 'brightness(.2)' }, { opacity: 1, transform: 'scale(1.05)', filter: 'brightness(.95)' }], { duration: 2600, easing: 'ease-out', fill: 'forwards' });
        await wt(2700, tok);
        try { StudioAudio.playPokyun(false); StudioAudio.play300Sound(); FxCanvas.spawnRing('#38bdf8', 320, 9); } catch (e) {}
        im.animate([{ transform: 'scale(1.05)' }, { transform: 'scale(1)' }], { duration: 3000, fill: 'forwards' });
        veil.style.background = 'linear-gradient(180deg, transparent 35%, rgba(0,0,0,.85) 100%)';
        veil.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 500, fill: 'forwards' });
      } else {         // 金：光が弾けてエミリアが全面に
        try { StudioAudio.playPokyun(false); StudioAudio.playSlash(); } catch (e) {}
        const fl = document.createElement('div'); fl.style.cssText = 'position:absolute;inset:0;background:radial-gradient(circle,#fff,#fde68a 40%,#b45309);z-index:3'; d.appendChild(fl);
        fl.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 900, fill: 'forwards' }).finished.then(() => fl.remove());
        im.animate([{ transform: 'scale(1.2)', filter: 'brightness(1.5)' }, { transform: 'scale(1.04)', filter: 'brightness(1)' }], { duration: 2600, easing: 'ease-out', fill: 'forwards' });
        try { FxCanvas.burstGold(50); } catch (e) {}
        await wt(2600, tok);
        try { StudioAudio.play1500Jackpot(true); FxCanvas.burstGold(60); } catch (e) {}
        im.animate([{ transform: 'scale(1.04)' }, { transform: 'scale(1)' }], { duration: 3000, fill: 'forwards' });
        veil.style.background = 'linear-gradient(180deg, transparent 35%, rgba(40,20,0,.85) 100%)';
        veil.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 500, fill: 'forwards' });
      }
      tx.animate([{ opacity: 0, transform: 'translateY(16px)' }, { opacity: 1, transform: 'translateY(0)' }], { duration: 500, easing: 'ease-out', fill: 'forwards' });
      const big = d.querySelector('.nf-fbig'); big.animate([{ transform: 'scale(2.4)', opacity: 0 }, { transform: 'scale(.94)', opacity: 1, offset: .7 }, { transform: 'scale(1)' }], { duration: 520, delay: 160, easing: 'ease-out', fill: 'backwards' });
      await wt(3200, tok);
      await d.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 400, fill: 'forwards' }).finished;
    } finally { fullClose(d); }
    return true;
  }

  return { setOn, isOn, img, fsBg, clearFsBg, cutin, queue, pending, onHit, playPass, sync, revival, fullOpen, fullClose };
})();
window.NewFx = NewFx;
