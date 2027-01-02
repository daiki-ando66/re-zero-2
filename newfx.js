// ★v17 新演出（v16のプレビューを本番へ）
//   A：既存演出の新しい絵（Re:／6000%・77%／土壇場1500／長押し／六千の群れ／300だけどね）＋全画面・パチ文字・光のエフェクト
//   B：背景（通常時4種・鬼がかり＝金の炎・脳が震える・レム告知）
//   C：新演出（鬼文字虹の先バレ／レムが消える／レムが迫る／レム通過予告→鬼がかりリーチ）
//   抽選の確率は game.js 側。ここは見せ方だけ。テストモードのボタンでOFFにして見比べられる
const NewFx = (() => {
  const IMG = { re: 'nf_re.webp', ci6000: 'nf_ci6000.webp', ci77: 'nf_ci77.webp', last1500: 'nf_last1500.webp', hold: 'nf_brain.webp', s300: 'nf_300.webp' };
  const BGN = ['nf_bgn1.webp', 'nf_bgn2.webp', 'nf_bgn3.webp', 'nf_bgn4.webp'];
  const MISC = ['nf_gflame1.webp', 'nf_gflame2.webp', 'nf_kanji.webp', 'nf_kanji_mask.webp', 'nf_walk1.webp', 'nf_walk2.webp', 'nf_brain.webp', 'nf_rem.webp'];
  const ORF = ['nf_emblem.webp', 'nf_mstar.webp', 'nf_onirem.webp', 'nf_goldrem.webp', 'nf_kline.webp'];     // 鬼がかりリーチ
  let off = false, loop = 0, walkT = 0, walkF = 0, queued = null;
  let normIdx = Math.floor(Math.random() * 4), normFront = 0, lastScene = '', lastBlock = -1;
  const $ = (id) => document.getElementById(id);
  const isOn = () => !off;
  const wt = (ms, tok) => (typeof wait === 'function' ? wait(ms, tok) : new Promise(r => setTimeout(r, ms)));

  // ---------------- CSS
  const css = `
  #nfNorm { position:absolute; inset:0; z-index:2; pointer-events:none; opacity:0; transition:opacity .9s ease; background:#07030a; }
  #nfNorm.nf-show { opacity:1; }
  #nfNorm img { position:absolute; inset:0; width:100%; height:100%; object-fit:cover; opacity:0; transition:opacity 1.6s ease; filter:brightness(.5) saturate(.85); }
  #nfNorm img.nf-cur { opacity:1; }
  #nfNorm::after { content:''; position:absolute; inset:0; background:radial-gradient(ellipse at 50% 46%, rgba(0,0,0,.15) 30%, rgba(0,0,0,.55) 100%), linear-gradient(180deg, rgba(0,0,0,.35), transparent 22%, transparent 70%, rgba(0,0,0,.55)); }
  #cabinetShell.nf-norail #railRem { opacity:0 !important; }

  #nfOni { position:absolute; inset:0; z-index:1; overflow:hidden; display:none; background:radial-gradient(ellipse at 50% 72%, #4a2c00 0%, #1a0e00 50%, #050200 100%); }
  #oniRushStage.nf-on #nfOni { display:block; }
  #oniRushStage.nf-on #oniHaikeiImg { display:none; }     /* ★v18.00 隠れているのに動き続けていたので消す */
  /* ★v17.01 金の炎：左右がつながる画像を2枚並べて流すだけ（軽く。大きな層＋重ね方の効果でスマホが一部を描けなかった） */
  .nf-fire { position:absolute; top:-3%; bottom:-3%; left:0; width:200%; display:flex; will-change:transform; }
  .nf-fire > div { flex:1 1 0; background-position:center; background-size:cover; background-repeat:no-repeat; }
  .nf-fire.f1 > div { background-image:url(nf_gflame1.webp); }
  .nf-fire.f2 > div { background-image:url(nf_gflame2.webp); }
  .nf-fire.f1 { animation:nfScroll 44s linear infinite; opacity:.6; }
  .nf-fire.f2 { animation:nfScroll 26s linear infinite reverse, nfFlick 2.2s ease-in-out infinite alternate; opacity:.95; }
  @keyframes nfFlick { from { opacity:.8; } to { opacity:1; } }
  @keyframes nfScroll { from { transform:translateX(0); } to { transform:translateX(-50%); } }
  .nf-vig { position:absolute; inset:0; background:radial-gradient(ellipse at 50% 55%, rgba(255,200,80,.10) 0%, rgba(40,20,0,.0) 35%, rgba(12,6,0,.55) 75%, rgba(0,0,0,.85) 100%); }
  .nf-kanji { position:absolute; left:50%; top:40%; width:min(104cqw, 112cqh); aspect-ratio:1/1; transform:translate(-50%,-50%); background:url(nf_kanji.webp) center/contain no-repeat; opacity:.85; filter:drop-shadow(0 0 3px rgba(0,0,0,.9)) drop-shadow(0 0 16px rgba(255,170,40,.5)); animation:nfKanjiBreath 6s ease-in-out infinite; }
  @keyframes nfKanjiBreath { 0%,100% { opacity:.78; } 50% { opacity:.95; } }
  .nf-kanji-rb { position:absolute; left:50%; top:40%; width:min(104cqw, 112cqh); aspect-ratio:1/1; transform:translate(-50%,-50%); opacity:0; pointer-events:none;
    -webkit-mask:url(nf_kanji_mask.webp) center/contain no-repeat; mask:url(nf_kanji_mask.webp) center/contain no-repeat;
    background:linear-gradient(135deg,#ff1744,#ff9100,#ffea00,#00e676,#00b0ff,#d500f9,#ff1744,#ff9100,#ffea00,#00e676); background-size:200% 200%; transition:opacity .35s; }
  .nf-kanji-rb.nf-rbw { opacity:1; animation:nfRbMove 1.1s linear infinite; filter:saturate(1.6) drop-shadow(0 0 6px rgba(255,255,255,.85)) drop-shadow(0 0 22px rgba(255,80,200,.75)); }
  .nf-kanji-rb::after { content:''; position:absolute; inset:0; background:url(nf_kanji.webp) center/contain no-repeat; mix-blend-mode:screen; opacity:.85; }
  #nfOni.nf-rbw-on .nf-kanji { opacity:0 !important; }
  @keyframes nfRbMove { from { background-position:0% 50%; } to { background-position:150% 50%; } }
  .nf-walk { position:absolute; bottom:-20%; left:50%; height:96%; aspect-ratio:3/4; opacity:.66; transform:translateX(-50%); transform-origin:50% 85%; }
  .nf-shade { position:absolute; left:0; right:0; top:52%; height:48%; background:radial-gradient(ellipse 70% 55% at 50% 60%, rgba(0,0,0,.45), transparent 72%); }
  .nf-walk img { position:absolute; inset:0; width:100%; height:100%; object-fit:contain; animation:nfLurch 2.6s ease-in-out infinite; transform-origin:50% 90%; will-change:transform; }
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
  #nfRem img { filter:brightness(.26) saturate(.75); opacity:.8; transition:filter .35s; }
  #nfRem.nf-lit img { filter:brightness(.7) saturate(1.2); }
  #nfRem .nf-rk { position:absolute; width:22%; aspect-ratio:1/1; background:url(nf_kanji.webp) center/contain no-repeat; opacity:.22; filter:hue-rotate(250deg) saturate(1.4) brightness(1.1); animation:nfFloat 9s ease-in-out infinite; }
  #nfRem.nf-lit .nf-rk { opacity:.5; filter:hue-rotate(250deg) saturate(2) brightness(1.5) drop-shadow(0 0 10px #f0abfc); }
  @keyframes nfFloat { 0%,100% { transform:translateY(0) rotate(-6deg); } 50% { transform:translateY(-9%) rotate(5deg); } }

  .nf-pass { position:absolute; inset:0; z-index:44; pointer-events:none; overflow:hidden; background:#0a0012; }
  .nf-pass .nf-pbg { position:absolute; inset:0; background:url(nf_rem.webp) center/cover; filter:brightness(.55) saturate(1.1); animation:nfBrainBreath 9s ease-in-out infinite; }
  .nf-pass .nf-glow { position:absolute; inset:0; background:radial-gradient(ellipse at 50% 62%, rgba(236,72,153,.0) 20%, rgba(126,34,206,.5) 70%, rgba(20,0,30,.9) 100%); animation:nfPulse 1.6s ease-in-out infinite; }
  .nf-pass .nf-walk { left:0; transform:none; height:66%; bottom:5%; opacity:0; }
  .nf-pass.f2p { background:none; } .f2p .bg { position:absolute; inset:-1%; background:50% 42%/cover no-repeat; filter:brightness(1.08); } .f2p .dk { position:absolute; inset:0; background:#06000f; }
  .nf-pass.f2p .nf-walk { height:88%; bottom:-3%; opacity:1; transform:translateX(-120%); transform-origin:50% 40%; } .f2p .w2 { position:absolute; inset:0; } .f2p .w2.au { transform:scale(1.07); transform-origin:50% 55%; animation:f2pAu .9s ease-in-out infinite alternate; will-change:opacity; } .f2p .nf-walk img { animation-duration:1.12s; }
  .nf-pass.f2p .nf-walk img + img { opacity:0; } .nf-pass.f2p .nf-walk.f2 img:first-child { opacity:0; } .nf-pass.f2p .nf-walk.f2 img + img { opacity:1; }
  .f2p .nf-walk > i { position:absolute; inset:-6% -22%; background:radial-gradient(closest-side, rgba(226,70,255,.62), rgba(150,30,230,.30) 55%, transparent); animation:f2pAu .9s ease-in-out infinite alternate; will-change:opacity; } @keyframes f2pAu { from { opacity:.45; } to { opacity:1; } }
  .nf-or .nf-or3k.f2-3k { position:absolute; left:0; right:0; bottom:9%; display:flex; justify-content:center; z-index:8; } .nf-or .f2-ok { width:108%; max-width:none; margin-top:-22%; } .nf-or .f2-rd { position:absolute; inset:0; width:100%; height:100%; object-fit:cover; z-index:1; }
  .nf-pass .nf-reach { position:absolute; inset:0; display:flex; flex-direction:column; align-items:center; justify-content:center; gap:4px; opacity:0; }
  .nf-reach .t1 { font-size:clamp(30px,11cqw,64px); line-height:1.1; text-align:center; padding:10px 0 12px; width:108%; background:linear-gradient(180deg,rgba(0,0,0,0),rgba(0,0,0,.8) 16%,rgba(0,0,0,.8) 84%,rgba(0,0,0,0)); border-top:2px solid rgba(232,121,249,.8); border-bottom:2px solid rgba(232,121,249,.8); }
  .nf-reach .t2 { font-weight:900; font-size:12px; letter-spacing:.3em; color:#f5d0fe; background:rgba(0,0,0,.7); padding:2px 12px; border-radius:999px; }
  #lcdFrame.nf-passing #scene-normal, #lcdFrame.nf-passing #scene-reach { opacity:0; transition:opacity .4s; }
  @keyframes nfSweep { from { background-position:130% 0; } to { background-position:-130% 0; } }
  /* 鬼がかりリーチ */
  .nf-or { position:absolute; inset:0; z-index:46; overflow:hidden; pointer-events:none; background:#000; perspective:900px; container-type:size; }
  .nf-or .nf-orbg { position:absolute; inset:0; z-index:0; transition:background .35s; }
  .nf-or .nf-orst { position:absolute; inset:0; z-index:4; display:flex; align-items:center; justify-content:center; transform-style:preserve-3d; }
  .nf-or .nf-orimg { position:relative; max-width:none; filter:drop-shadow(0 0 18px rgba(255,120,40,.55)); }
  .nf-or .nf-oreye { position:absolute; left:50%; top:47%; width:14%; aspect-ratio:2/1; transform:translate(-50%,-50%); background:radial-gradient(ellipse, rgba(255,240,120,.95), rgba(255,180,40,.4) 40%, transparent 70%); mix-blend-mode:screen; animation:nfPulse .5s ease-in-out infinite; }
  .nf-or .nf-or3d { position:absolute; inset:-4% -6%; transform-style:preserve-3d; }
  .nf-or .nf-gr { position:absolute; inset:0; width:100%; height:100%; object-fit:cover; object-position:50% 30%; }
  .nf-or .nf-grsh { position:absolute; inset:0; -webkit-mask:url(nf_goldrem.webp) center 30%/cover no-repeat; mask:url(nf_goldrem.webp) center 30%/cover no-repeat; background:linear-gradient(110deg,transparent 38%,rgba(255,255,255,.85) 48%,rgba(255,250,220,.4) 52%,transparent 62%); background-size:260% 100%; animation:nfSweep .9s linear infinite; mix-blend-mode:screen; }
  .nf-or .nf-kl { position:absolute; left:50%; top:46%; width:118%; max-width:none; transform:translate(-50%,-50%); mix-blend-mode:screen; filter:blur(.6px) brightness(1.3); opacity:0; }
  .nf-or .nf-orfls { position:absolute; inset:0; z-index:1; transition:filter .3s, opacity .3s; }
  .nf-or .nf-orfl { position:absolute; inset:-10% -5%; background-size:cover; background-position:center; }
  .nf-or .nf-or3k { position:absolute; left:50%; bottom:9%; font-size:clamp(54px,18cqw,100px); z-index:8; }
  .nf-or .nf-orfl.f1 { background-image:url(nf_gflame1.webp); opacity:.8; animation:nfFlUp 2.4s linear infinite; }
  .nf-or .nf-orfl.f2 { background-image:url(nf_gflame2.webp); opacity:1; animation:nfFlUp 1.6s linear infinite; }
  @keyframes nfFlUp { from { transform:translateY(4%) scale(1.06); } to { transform:translateY(-4%) scale(1.1); } }
  .nf-or .nf-gold { filter:sepia(1) saturate(3.2) hue-rotate(-10deg) brightness(1.25) drop-shadow(0 0 22px rgba(255,220,90,.9)); }
  .nf-mstar { position:absolute; left:0; top:0; width:100%; max-width:none; z-index:60; pointer-events:none; filter:drop-shadow(0 6px 10px rgba(0,0,0,.6)); }
  .nf-mstar.nf-brr { animation:nfBrr .07s linear infinite; }
  @keyframes nfBrr { 0% { translate:0 0; } 25% { translate:2px -1px; } 50% { translate:-2px 1px; } 75% { translate:1px 2px; } 100% { translate:0 0; } }
  .nf-lcd { container-type:size; }

  /* 全画面（上のロゴ・残り回数まで覆う） */
  .nf-full { position:fixed; inset:0; z-index:1002; pointer-events:none; overflow:hidden; background:#000; }
  .nf-full .nf-fimg { position:absolute; inset:0; background-position:center; background-size:cover; }
  .nf-full .nf-ftxt { position:absolute; left:0; right:0; bottom:calc(7% + env(safe-area-inset-bottom,0px)); display:flex; flex-direction:column; align-items:center; gap:8px; padding:0 16px; text-align:center; }
  .nf-full .nf-fst { font-size:clamp(26px,8.5vw,46px); }
  .nf-full .nf-row { display:flex; align-items:flex-end; justify-content:center; gap:.08em; }
  .nf-full .nf-dake { font-size:.3em; padding-bottom:.12em; }
  .nf-full .nf-fbig { font-size:clamp(60px,21vw,128px); }
  .nf-full .nf-fsub { font-weight:900; font-size:13px; letter-spacing:.35em; color:#fde68a; text-shadow:0 0 6px #000, 0 2px 3px #000; }
  .nf-full .nf-flogo { width:min(34%,170px); opacity:.95; filter:drop-shadow(0 0 3px #000) drop-shadow(0 6px 14px rgba(0,0,0,.9)); }
  .nf-full .nf-fmain { font-weight:900; font-size:clamp(22px,7vw,34px); line-height:1.1; color:#fff; text-shadow:0 0 3px #000, 0 3px 6px #000, 0 0 18px rgba(255,255,255,.35); }
  .nf-full .nf-fext { font-weight:900; font-size:13px; line-height:1.45; color:#fff7ed; background:rgba(0,0,0,.78); border:1px solid rgba(253,230,138,.6); padding:6px 12px; border-radius:10px; max-width:92%; }
  body[data-nffs="1"] #yakumonoLogoWrap, body[data-nffs="1"] #logoPocketShadow, body[data-nffs="1"] #railHud { visibility:hidden !important; }

  /* 長押し（プレビュー） */
  .nf-hold-band { position:absolute; left:-4%; right:-4%; top:11%; padding:8px 0 10px; text-align:center; background:linear-gradient(180deg, rgba(0,0,0,.0), rgba(0,0,0,.82) 18%, rgba(0,0,0,.82) 82%, rgba(0,0,0,0)); border-top:2px solid rgba(250,204,21,.75); border-bottom:2px solid rgba(250,204,21,.75); transform:skewY(-3deg); z-index:10; }
  .nf-hold-band .h1 { line-height:1; }
  .nf-hold-band .h2 { margin-top:8px; }
  /* ★パチ文字：4枚重ね（外の暗い縁＋光／色の縁／白い細縁／金属や虹の中身）＋光の筋。グラデーション文字に縁や影を直接付けない */
  .pz{display:inline-grid;font-family:'Noto Sans JP','Noto Sans CJK JP','Hiragino Sans',sans-serif;font-weight:900;line-height:1;letter-spacing:-.02em;transform:skewX(-7deg);position:relative}
  .pz>span{grid-area:1/1;white-space:nowrap;position:relative}
  .pz .o3{color:var(--o3);text-shadow:var(--ring);filter:drop-shadow(0 .07em 0 rgba(0,0,0,.55)) drop-shadow(0 0 .22em var(--glow))}
  .pz .o2{color:var(--o2);-webkit-text-stroke:.1em var(--o2)}
  .pz .o1{color:var(--o1);-webkit-text-stroke:.045em var(--o1)}
  .pz .f{background:var(--fill);background-size:var(--fsz,100% 100%);-webkit-background-clip:text;background-clip:text;color:transparent;animation:var(--fanim,none)}
  .pz .sh{background:linear-gradient(110deg,transparent 42%,rgba(255,255,255,.95) 50%,transparent 58%);background-size:260% 100%;-webkit-background-clip:text;background-clip:text;color:transparent;animation:pzShine 1.8s linear infinite}
  @keyframes pzShine{from{background-position:130% 0}to{background-position:-130% 0}}
  @keyframes pzRb{from{background-position:0 0,0 0}to{background-position:0 0,200% 0}}
  .pz.gold{--o1:#fffbe0;--o2:#7a2e00;--o3:#140400;--glow:rgba(255,170,0,.85);--fill:linear-gradient(180deg,#fffef2 0%,#fff3a0 20%,#ffd23a 40%,#e08600 52%,#ffe27a 64%,#fff6c8 80%,#c27200 100%)}
  .pz.rb{--o1:#ffffff;--o2:#5b21b6;--o3:#0a0018;--glow:rgba(255,80,220,.9);--fill:linear-gradient(180deg,rgba(255,255,255,.9) 0%,rgba(255,255,255,0) 48%),linear-gradient(90deg,#ff3b3b,#ffb000,#fff200,#2ee66b,#19c3ff,#7a5cff,#ff3bd4,#ff3b3b);--fsz:100% 100%,200% 100%;--fanim:pzRb 2.2s linear infinite}
  .pz.red{--o1:#ffe066;--o2:#3a0000;--o3:#000;--glow:rgba(255,40,40,.9);--fill:linear-gradient(180deg,#ffffff 0%,#ffe0e0 22%,#ff4040 55%,#b00000 82%,#ff7070 100%)}
  .pz.pur{--o1:#fff;--o2:#3b0764;--o3:#05000c;--glow:rgba(217,70,239,.95);--fill:linear-gradient(180deg,#ffffff 0%,#f5d0fe 25%,#c026d3 58%,#5b0a8a 85%,#e879f9 100%)}
  .pz.wht{--o1:#fff;--o2:#1e293b;--o3:#000;--glow:rgba(0,0,0,.6);--fill:linear-gradient(180deg,#fff,#e2e8f0)}
  
  .pz { --ring:0.130em 0.000em 0 var(--o3),0.120em 0.050em 0 var(--o3),0.092em 0.092em 0 var(--o3),0.050em 0.120em 0 var(--o3),0.000em 0.130em 0 var(--o3),-0.050em 0.120em 0 var(--o3),-0.092em 0.092em 0 var(--o3),-0.120em 0.050em 0 var(--o3),-0.130em 0.000em 0 var(--o3),-0.120em -0.050em 0 var(--o3),-0.092em -0.092em 0 var(--o3),-0.050em -0.120em 0 var(--o3),-0.000em -0.130em 0 var(--o3),0.050em -0.120em 0 var(--o3),0.092em -0.092em 0 var(--o3),0.120em -0.050em 0 var(--o3),0.085em 0.000em 0 var(--o3),0.079em 0.033em 0 var(--o3),0.060em 0.060em 0 var(--o3),0.033em 0.079em 0 var(--o3),0.000em 0.085em 0 var(--o3),-0.033em 0.079em 0 var(--o3),-0.060em 0.060em 0 var(--o3),-0.079em 0.033em 0 var(--o3),-0.085em 0.000em 0 var(--o3),-0.079em -0.033em 0 var(--o3),-0.060em -0.060em 0 var(--o3),-0.033em -0.079em 0 var(--o3),-0.000em -0.085em 0 var(--o3),0.033em -0.079em 0 var(--o3),0.060em -0.060em 0 var(--o3),0.079em -0.033em 0 var(--o3); }
  /* パチンコらしい太文字：単色の文字に黒の縁＋色の外縁（グラデーション文字は使わない） */
  .nf-big { font-family:'Noto Sans JP',sans-serif; font-weight:900; line-height:1; letter-spacing:.01em; color:#fff8dc; text-shadow:-2px -2px 0 #000,0px -2px 0 #000,2px -2px 0 #000,-2px 0px 0 #000,2px 0px 0 #000,-2px 2px 0 #000,0px 2px 0 #000,2px 2px 0 #000,0px 3px 0 #000,-4px -4px 0 #b91c1c,0px -5px 0 #b91c1c,4px -4px 0 #b91c1c,-5px 0px 0 #b91c1c,5px 0px 0 #b91c1c,-4px 4px 0 #b91c1c,0px 5px 0 #b91c1c,4px 4px 0 #b91c1c,0px 7px 0 #b91c1c,0 0 22px rgba(255,80,80,.65); }
  .nf-big.gold { color:#ffe680; text-shadow:-2px -2px 0 #000,0px -2px 0 #000,2px -2px 0 #000,-2px 0px 0 #000,2px 0px 0 #000,-2px 2px 0 #000,0px 2px 0 #000,2px 2px 0 #000,0px 3px 0 #000,-4px -4px 0 #7c2d12,0px -5px 0 #7c2d12,4px -4px 0 #7c2d12,-5px 0px 0 #7c2d12,5px 0px 0 #7c2d12,-4px 4px 0 #7c2d12,0px 5px 0 #7c2d12,4px 4px 0 #7c2d12,0px 7px 0 #7c2d12,0 0 24px rgba(253,224,71,.7); }
  .nf-big.purple { color:#f5e9ff; text-shadow:-2px -2px 0 #000,0px -2px 0 #000,2px -2px 0 #000,-2px 0px 0 #000,2px 0px 0 #000,-2px 2px 0 #000,0px 2px 0 #000,2px 2px 0 #000,0px 3px 0 #000,-4px -4px 0 #6b21a8,0px -5px 0 #6b21a8,4px -4px 0 #6b21a8,-5px 0px 0 #6b21a8,5px 0px 0 #6b21a8,-4px 4px 0 #6b21a8,0px 5px 0 #6b21a8,4px 4px 0 #6b21a8,0px 7px 0 #6b21a8,0 0 24px rgba(216,180,254,.75); }
  .nf-big.blue { color:#eefaff; text-shadow:-2px -2px 0 #000,0px -2px 0 #000,2px -2px 0 #000,-2px 0px 0 #000,2px 0px 0 #000,-2px 2px 0 #000,0px 2px 0 #000,2px 2px 0 #000,0px 3px 0 #000,-4px -4px 0 #1e40af,0px -5px 0 #1e40af,4px -4px 0 #1e40af,-5px 0px 0 #1e40af,5px 0px 0 #1e40af,-4px 4px 0 #1e40af,0px 5px 0 #1e40af,4px 4px 0 #1e40af,0px 7px 0 #1e40af,0 0 24px rgba(125,211,252,.75); }
  .nf-mid { font-family:'Noto Sans JP',sans-serif; font-weight:900; color:#fff; text-shadow:-2px -2px 0 #000,0px -2px 0 #000,2px -2px 0 #000,-2px 0px 0 #000,2px 0px 0 #000,-2px 2px 0 #000,0px 2px 0 #000,2px 2px 0 #000,0px 3px 0 #000,0 0 12px rgba(0,0,0,.8); }
  /* カットイン：液晶の真ん中に横長の帯で差し込む */
  .nf-rcut { position:absolute; inset:0; z-index:44; pointer-events:none; overflow:hidden; }
  .nf-rcut .dim { position:absolute; inset:0; background:rgba(0,0,0,.6); }
  .nf-rcut .band { position:absolute; left:-12%; right:-12%; top:27%; height:47%; overflow:hidden; border-top:5px solid var(--c); border-bottom:5px solid var(--c); background:var(--g); box-shadow:0 0 30px var(--g); will-change:transform; }
  .nf-rcut img { position:absolute; inset:-12% 0; width:100%; height:124%; max-width:none; object-fit:cover; }
  .nf-rcut .ln { position:absolute; inset:0 -90px 0 0; opacity:.24; background:repeating-linear-gradient(90deg,transparent 0 46px,var(--c) 46px 49px,transparent 49px 83px); will-change:transform; }
  .nf-rcut .ed { position:absolute; inset:0; box-shadow:inset 0 0 50px var(--g); }
  .nf-cut { position:absolute; inset:0; z-index:60; pointer-events:none; overflow:hidden; }
  .nf-cut .nf-cdim { position:absolute; inset:0; overflow:hidden; }
  .nf-cut .nf-cdim.rb { background:linear-gradient(120deg,#ff3b3b,#ffb000,#fff200,#2ee66b,#19c3ff,#7a5cff,#ff3bd4,#ff3b3b); background-size:300% 300%; animation:nfRbBg 2.4s linear infinite; }
  .nf-cut .nf-cdim.gd { background:radial-gradient(ellipse at 50% 50%,#fff7cc 0%,#ffd84a 30%,#d88a00 65%,#6b3a00 100%); }
  @keyframes nfRbBg { from { background-position:0% 50%; } to { background-position:300% 50%; } }
  .nf-cut .nf-cdim .ry { position:absolute; left:50%; top:50%; width:260%; aspect-ratio:1/1; transform:translate(-50%,-50%); border-radius:50%; background:repeating-conic-gradient(from 0deg, rgba(255,255,255,.55) 0 6deg, transparent 6deg 16deg); -webkit-mask:radial-gradient(circle,#000 0%,rgba(0,0,0,.6) 30%,transparent 60%); mask:radial-gradient(circle,#000 0%,rgba(0,0,0,.6) 30%,transparent 60%); animation:nfRot 8s linear infinite; }
  @keyframes nfRot { to { transform:translate(-50%,-50%) rotate(360deg); } }
  .nf-cut.rb .nf-band { border-top:6px solid transparent; border-bottom:6px solid transparent; border-image:linear-gradient(90deg,#ff3b3b,#ffb000,#fff200,#2ee66b,#19c3ff,#7a5cff,#ff3bd4) 1; box-shadow:0 0 0 2px #000, 0 0 34px 8px rgba(255,255,255,.7); }
  .nf-cut.gd .nf-band { border-top:6px solid #ffe066; border-bottom:6px solid #ffe066; box-shadow:0 0 0 2px #6b2e00, 0 0 34px 8px rgba(255,230,140,.75); }
  .nf-cut .nf-band { position:absolute; left:-8%; right:-8%; top:50%; height:46%; transform:translateY(-50%) rotate(-7deg); overflow:hidden; border-top:4px solid #fde047; border-bottom:4px solid #fde047; box-shadow:0 0 0 2px #000, 0 0 30px rgba(0,0,0,.9); background:#000; }
  .nf-cut .nf-band img { position:absolute; inset:-6% 0; width:100%; height:112%; object-fit:cover; object-position:72% 40%; transform:rotate(7deg) scale(1.12); filter:saturate(.82) contrast(1.08) brightness(.92); }
  .nf-cut .nf-lines { position:absolute; inset:0; background:repeating-linear-gradient(97deg, rgba(255,255,255,0) 0 16px, rgba(255,255,255,.16) 16px 18px, rgba(255,255,255,0) 18px 44px); mix-blend-mode:screen; animation:nfLines .35s linear infinite; }
  @keyframes nfLines { from { background-position:0 0; } to { background-position:-88px 0; } }
  .nf-cut .nf-bshade { position:absolute; inset:0; background:linear-gradient(90deg, rgba(0,0,0,.82) 0%, rgba(0,0,0,.45) 42%, transparent 62%); }
  .nf-cut .nf-ccap { position:absolute; left:6%; top:50%; transform:translateY(-50%) rotate(-7deg); text-align:left; }
  .nf-cut .nf-ccap { z-index:8; }
  .nf-cut .nf-ccap .s { font-size:clamp(15px,4.6vw,22px); margin-bottom:4px; }
  .nf-cut .nf-ccap .b { font-size:clamp(44px,15vw,86px); }
  body.nf-cutting #railRem { opacity:0 !important; transition:opacity .2s; }
  #fsNfBg { position:absolute; inset:0; z-index:0; pointer-events:none; }
  #fsNfBg img { width:100%; height:100%; object-fit:cover; filter:brightness(.7); }
  #fsNfBg::after { content:''; position:absolute; inset:0; background:radial-gradient(ellipse at 50% 50%, rgba(0,0,0,.1), rgba(0,0,0,.6)); }
  /* ★v18.01 飾りだけの動きを省く（従来版の表示 fx-classic では残す）
     鬼がかりの炎（手前の1枚）と歩くレムは残す：「背景静止」の違和感が分からなくなるため */
  html:not(.fx-classic) .nf-fire.f1 { display:none; }
  html:not(.fx-classic) .nf-fire.f2 { animation:nfScroll 26s linear infinite reverse; }
  html:not(.fx-classic) .nf-kanji { animation:none; opacity:.87; }
  /* ★v18.03 歩くレムの体の揺れは戻した（止まって見えるため） */
  html:not(.fx-classic) #nfBrain img { animation:none; transform:scale(1.03); }
  html:not(.fx-classic) #nfBrain .nf-aura { animation:none; opacity:.8; }
  html:not(.fx-classic) #nfRem .nf-rk { animation:none; }
  html:not(.fx-classic) .sunburst-rays { animation:none; }
  html:not(.fx-classic) #yakumonoRail::before { animation:none; opacity:.7; }
  html:not(.fx-classic) #lcdFrame.fx-gold::before { animation:none; opacity:.75; will-change:auto; }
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
      d.innerHTML = '<div class="nf-fire f1"><div></div><div></div></div><div class="nf-fire f2"><div></div><div></div></div><div class="nf-vig"></div><div class="nf-kanji"></div><div class="nf-kanji-rb"></div><div class="nf-shade"></div><div class="nf-walk" id="nfWalk"><img src="nf_walk1.webp" alt=""><img src="nf_walk2.webp" alt=""></div>';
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
  // 画像は前もって読み込み、演出の前には読み込み終わるのを待つ（画像が出ないことがあったため）
  const cache = {};
  function load(src) {
    if (!cache[src]) { const i = new Image(); i.decoding = 'async'; cache[src] = { img: i, p: new Promise(r => { i.onload = () => { (i.decode ? i.decode() : Promise.resolve()).then(r, r); }; i.onerror = r; }) }; i.src = src; }
    return cache[src].p;
  }
  function ready(list, ms = 2500) { return Promise.race([Promise.all(list.filter(Boolean).map(load)), new Promise(r => setTimeout(r, ms))]); }
  function preload() { const all = MISC.concat(ORF, Object.values(IMG), window.Fx2 && Fx2.on() ? [] : BGN); let i = 0; const next = () => { if (i < all.length) { load(all[i++]).then(() => setTimeout(next, 40)); } }; next(); }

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
      // 背景が変わる時：初当たり・RUSHのあとに通常時へ戻った時／1000回転ごと（v17.02：300→1000）（回している途中には変えない）
      if (lastScene && lastScene !== 'normal' && lastScene !== 'reach' && scene === 'normal') nextNorm();
      const blk = Math.floor((S.currentSpin || 0) / 1000);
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
    off = !v;
    if (!off) { build(); if (!loop) loop = setInterval(sync, 380); }
    sync();
    const b = $('btnNfToggle'); if (b) b.textContent = !off ? '🆕 新演出：ON（押すと旧演出と見比べ）' : '🆕 新演出：OFF（旧演出）';
  }

  // ---------------- パチ文字（4枚重ね）
  const esc = (t) => String(t).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  function pz(text, cls) { const t = esc(text); return `<span class="pz ${cls}"><span class="o3">${t}</span><span class="o2">${t}</span><span class="o1">${t}</span><span class="f">${t}</span><span class="sh">${t}</span></span>`; }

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
    const is6000 = /^6000/.test(cap), col = is6000 ? 'rb' : 'gd';     // 6000%は虹の背景、77%は金の背景
    const d = document.createElement('div'); d.className = 'nf-cut ' + col;
    // 背景はゲームの虹背景（niziiro.jpg）と金背景（gold_bg.jpg）。読めない時はグラデーションのまま
    let bgSrc = '';
    try { bgSrc = is6000 ? ((typeof Assets !== 'undefined' && Assets.getVStock && Assets.getVStock('niziiro')) || 'niziiro.jpg') : ((typeof SpImg !== 'undefined' && SpImg.get('gold_bg.jpg')) || 'gold_bg.jpg'); } catch (e) {}
    const bgStyle = bgSrc ? ` style="background-image:url('${bgSrc}');background-size:cover;background-position:center;animation:none"` : '';
    d.innerHTML = `<div class="nf-cdim ${col}"${bgStyle}><div class="ry"></div></div><div class="nf-band"><img src="${src}" alt=""><div class="nf-lines"></div><div class="nf-bshade"></div></div><div class="nf-ccap"><div class="s">${pz('信頼度', 'wht')}</div><div class="b">${pz(cap.replace(/!!$/, '') + '!!', is6000 ? 'rb' : 'gold')}</div></div>`;
    await ready([src, bgSrc]);
    lcd.appendChild(d); document.body.classList.add('nf-cutting');
    const band = d.querySelector('.nf-band'), capEl = d.querySelector('.nf-ccap');
    const fx = makeFx(d, { sparks: is6000 ? 'rainbow' : 'gold', rate: 1.4 });
    sweep(band, 3);
    try {
      flash(d, '#fff', 380, 20); shake(lcd, 12, 420); fx.burst(70); fx.shock(is6000 ? '#ffffff' : '#ffe066');
      setTimeout(() => { try { fx.shock('#ffffff'); fx.burst(50); shake(lcd, 8, 300); } catch (e) {} }, 420);
      d.querySelector('.nf-cdim').animate([{ opacity: 0 }, { opacity: 1 }], { duration: 180, fill: 'forwards' });
      band.animate([{ transform: 'translateY(-50%) rotate(-7deg) translateX(110%)' }, { transform: 'translateY(-50%) rotate(-7deg) translateX(-3%)', offset: .8 }, { transform: 'translateY(-50%) rotate(-7deg) translateX(0)' }], { duration: 300, easing: 'cubic-bezier(.2,.9,.2,1)', fill: 'forwards' });
      band.querySelector('img').animate([{ transform: 'rotate(7deg) scale(1.22)' }, { transform: 'rotate(7deg) scale(1.1)' }], { duration: ms, easing: 'ease-out', fill: 'forwards' });
      capEl.animate([{ opacity: 0, transform: 'translateY(-50%) rotate(-7deg) scale(2.2)' }, { opacity: 1, transform: 'translateY(-50%) rotate(-7deg) scale(1)' }], { duration: 360, delay: 220, easing: 'cubic-bezier(.2,.9,.3,1.25)', fill: 'backwards' });
      await wt(ms, tok);
      await d.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 220, fill: 'forwards' }).finished;
    } finally { fx.stop(); d.remove(); document.body.classList.remove('nf-cutting'); }
  }

  // ★v18.04 通常時リーチのカットイン：色ごとに絵・速さ・光・音を変える
  const RCUT = {
    green: { src: 'nf_ci77.webp', pos: '65% 30%', c: '#6ee7a0', g: '#0c7a3c', ms: 330, inn: 210, sh: 4 },
    red: { src: 'nf_ci6000.webp', pos: '65% 30%', c: '#ff8a7a', g: '#c01010', ms: 470, inn: 180, sh: 9 },
    gold: { src: 'nf_goldrem.webp', pos: '50% 47%', c: '#fff2a8', g: '#c58a00', ms: 680, inn: 150, sh: 14 }
  };
  async function reachCut(color, tok) {
    const k = RCUT[color] ? color : 'green', o = Object.assign({}, RCUT[k], window.Fx2 && Fx2.on() ? { inn: 260, ms: k === 'gold' ? 1100 : 900 } : null), lcd = $('lcdFrame'); if (!lcd) return;     // 顔が見える長さ
    const src = (window.Fx2 && Fx2.cutin(k)) || o.src, pos = src === o.src ? o.pos : '58% 50%';
    await ready([src], 700);
    if (typeof seqToken !== 'undefined' && tok !== seqToken) throw 'CANCELLED';
    const d = document.createElement('div'); d.className = 'nf-rcut'; d.style.setProperty('--c', o.c); d.style.setProperty('--g', o.g);
    d.innerHTML = `<div class="dim"></div><div class="band"><img src="${src}" alt="" style="object-position:${pos}"><div class="ln"></div><div class="ed"></div></div>`;
    lcd.appendChild(d); let r3 = null;
    if (window.Fx2 && Fx2.on() && window.Rem3D) { try { r3 = Rem3D.cut(d.querySelector('img'), o.ms); } catch (e) { console.warn('Rem3D.cut', e); } }
    try {
      try { if (k === 'gold') { StudioAudio.playDon(); StudioAudio.playShara(); } else if (k === 'red') StudioAudio.playDon(); else StudioAudio.playWhoosh(.5); } catch (e) {}
      if (k !== 'green') { flash(d, k === 'gold' ? '#fff6cf' : '#ffd0c8', k === 'gold' ? 420 : 260, 20); }
      shake(lcd, o.sh, 320);
      d.querySelector('.dim').animate([{ opacity: 0 }, { opacity: 1 }], { duration: 140, fill: 'both' });
      const R = 'rotate(-7deg) ';
      d.querySelector('.band').animate([{ transform: R + 'translateX(112%)' }, { transform: R + 'translateX(-2%)', offset: .82 }, { transform: R + 'translateX(0)' }], { duration: o.inn, easing: 'cubic-bezier(.2,.9,.2,1)', fill: 'both' });
      d.querySelector('img').animate([{ transform: 'rotate(7deg) scale(1.28)' }, { transform: 'rotate(7deg) scale(1.14)' }], { duration: o.ms + 200, easing: 'ease-out', fill: 'both' });
      d.querySelector('.ln').animate([{ transform: 'translateX(0)' }, { transform: 'translateX(-83px)' }], { duration: k === 'gold' ? 130 : 220, iterations: Infinity });
      await wt(o.ms, tok);
      d.querySelector('.band').animate([{ transform: R + 'translateX(0)' }, { transform: R + 'translateX(-115%)' }], { duration: 170, easing: 'ease-in', fill: 'forwards' });
      d.querySelector('.dim').animate([{ opacity: 1 }, { opacity: 0 }], { duration: 170, fill: 'forwards' });
      await wt(170, tok);
    } finally { if (r3) r3.hide(); d.remove(); }
  }

  // ---------------- 光のエフェクト（キャンバス）：稲妻・光の粒・桜・衝撃波
  //   全画面やカットインの中に置く（ゲーム本体のキラキラより上に出るように）
  const dots = {};
  function sparkDot(color) {     // ★v18.00 光の粒は、色ごとに1回だけ作った絵を貼る
    if (dots[color]) return dots[color];
    const c = document.createElement('canvas'); c.width = c.height = 64;
    const x = c.getContext('2d'), g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, color); g.addColorStop(.25, color); g.addColorStop(1, 'rgba(0,0,0,0)');
    x.fillStyle = g; x.beginPath(); x.arc(32, 32, 32, 0, Math.PI * 2); x.fill();
    return (dots[color] = c);
  }
  const light = () => !!(window.Fx2 && Fx2.on());
  function makeFx(host, { bolts = 0, sparks = null, rate = 1 } = {}) {
    if (light()) { const no = () => {}; return { burst: no, shock: no, bolt: no, set: no, stop: no }; }     // ★v19 大幅アップデートでは、粒・稲妻・輪を描かない（重さの原因）
    const cv = document.createElement('canvas');
    cv.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;pointer-events:none;z-index:6';
    host.appendChild(cv);
    const ctx = cv.getContext('2d');
    const dpr = Math.min(1.5, window.devicePixelRatio || 1);
    let W = 0, H = 0, alive = true, raf = 0, last = performance.now(), boltT = 0;
    const ps = [], rings = [], bl = [];
    const fit = () => { W = host.clientWidth || 300; H = host.clientHeight || 400; cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); ctx.setTransform(dpr, 0, 0, dpr, 0, 0); };
    fit();
    const COL = { gold: ['#fff7cc', '#ffe066', '#ffc94a'], white: ['#ffffff', '#e9d5ff', '#fff7cc'], rainbow: ['#ff6b6b', '#ffd93d', '#6bff95', '#6bd5ff', '#c77dff', '#ff7de9'], sakura: ['#ffd1e8', '#ffb3d6', '#fff0f7'], red: ['#ffd0a0', '#ff8a3d', '#ffe066'] };
    function spawn(n = 1, kind = sparks, burst = false) {
      if (!kind) return;
      const cs = COL[kind] || COL.gold;
      for (let i = 0; i < n; i++) {
        const c = cs[(Math.random() * cs.length) | 0];
        if (burst) { const a = Math.random() * Math.PI * 2, v = 120 + Math.random() * 420; ps.push({ x: W / 2, y: H / 2, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 0, max: .7 + Math.random() * .7, r: 1.5 + Math.random() * 3, c, k: kind }); }
        else if (kind === 'sakura') ps.push({ x: Math.random() * W, y: -10, vx: -20 + Math.random() * 40, vy: 40 + Math.random() * 60, life: 0, max: 4 + Math.random() * 2, r: 4 + Math.random() * 4, c, k: kind, rot: Math.random() * 6, vr: -2 + Math.random() * 4 });
        else ps.push({ x: Math.random() * W, y: H + 6, vx: -15 + Math.random() * 30, vy: -(60 + Math.random() * 160), life: 0, max: 1.4 + Math.random() * 1.6, r: .8 + Math.random() * 2.4, c, k: kind });
      }
    }
    function bolt() {     // 端から中央へ向かう稲妻（中点をずらして作る）
      const side = Math.random() * 4 | 0;
      const sx = side === 0 ? 0 : side === 1 ? W : Math.random() * W, sy = side === 2 ? 0 : side === 3 ? H : Math.random() * H;
      const ex = W * (.3 + Math.random() * .4), ey = H * (.3 + Math.random() * .4);
      let pts = [[sx, sy], [ex, ey]];
      for (let k = 0; k < 6; k++) {
        const np = [pts[0]];
        for (let i = 1; i < pts.length; i++) {
          const [x1, y1] = pts[i - 1], [x2, y2] = pts[i], d = Math.hypot(x2 - x1, y2 - y1);
          np.push([(x1 + x2) / 2 + (Math.random() - .5) * d * .35, (y1 + y2) / 2 + (Math.random() - .5) * d * .35], pts[i]);
        }
        pts = np;
      }
      bl.push({ pts, life: 0, max: .14 + Math.random() * .1 });
    }
    function tick(now) {
      if (!alive) return;
      const dt = Math.min(.05, (now - last) / 1000); last = now;
      if (cv.width !== Math.round((host.clientWidth || 300) * dpr)) fit();
      ctx.clearRect(0, 0, W, H);
      if (sparks) spawn(Math.random() < (sparks === 'sakura' ? .25 : .9) * rate ? (sparks === 'sakura' ? 1 : 2) : 0);
      if (bolts) { boltT -= dt; if (boltT <= 0) { bolt(); if (Math.random() < .4) bolt(); boltT = (.9 + Math.random() * .8) / bolts; } }
      ctx.globalCompositeOperation = 'lighter';
      for (let i = ps.length - 1; i >= 0; i--) {
        const p = ps[i]; p.life += dt; if (p.life > p.max) { ps.splice(i, 1); continue; }
        p.x += p.vx * dt; p.y += p.vy * dt; if (p.k !== 'sakura') { p.vx *= .985; p.vy *= .985; }
        const a = 1 - p.life / p.max;
        if (p.k === 'sakura') {
          p.rot += p.vr * dt; ctx.save(); ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = Math.min(1, a * 1.5) * .9; ctx.translate(p.x, p.y); ctx.rotate(p.rot); ctx.fillStyle = p.c;
          ctx.beginPath(); ctx.ellipse(0, 0, p.r, p.r * .55, 0, 0, Math.PI * 2); ctx.fill(); ctx.restore();
        } else {
          ctx.globalAlpha = a; ctx.drawImage(sparkDot(p.c), p.x - p.r * 4, p.y - p.r * 4, p.r * 8, p.r * 8);
        }
      }
      for (let i = bl.length - 1; i >= 0; i--) {
        const b = bl[i]; b.life += dt; if (b.life > b.max) { bl.splice(i, 1); continue; }
        const a = 1 - b.life / b.max;
        ctx.globalAlpha = a; ctx.lineJoin = 'round';
        [[9, 'rgba(192,80,255,.35)'], [4, 'rgba(232,140,255,.8)'], [1.6, '#ffffff']].forEach(([w, c]) => {
          ctx.strokeStyle = c; ctx.lineWidth = w; ctx.beginPath(); b.pts.forEach(([x, y], j) => j ? ctx.lineTo(x, y) : ctx.moveTo(x, y)); ctx.stroke();
        });
      }
      for (let i = rings.length - 1; i >= 0; i--) {
        const r = rings[i]; r.life += dt; if (r.life > r.max) { rings.splice(i, 1); continue; }
        const k = r.life / r.max; ctx.globalAlpha = (1 - k) * .9; ctx.strokeStyle = r.c; ctx.lineWidth = 10 * (1 - k) + 1;
        ctx.beginPath(); ctx.arc(r.x, r.y, 20 + k * Math.max(W, H) * .75, 0, Math.PI * 2); ctx.stroke();
      }
      ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
      raf = requestAnimationFrame(tick);
    }
    raf = requestAnimationFrame(tick);
    return {
      burst(n = 60, kind = sparks || 'gold') { spawn(n, kind, true); },
      shock(c = '#fff7cc', x, y) { rings.push({ x: x == null ? W / 2 : x, y: y == null ? H / 2 : y, life: 0, max: .55, c }); },
      bolt() { bolt(); },
      set(o) { if ('bolts' in o) bolts = o.bolts; if ('sparks' in o) sparks = o.sparks; if ('rate' in o) rate = o.rate; },
      stop() { alive = false; cancelAnimationFrame(raf); cv.remove(); }
    };
  }
  function flash(host, color = '#fff', ms = 420, z = 40) {
    const f = document.createElement('div'); f.style.cssText = `position:absolute;inset:0;background:${color};z-index:${z};pointer-events:none`;
    host.appendChild(f); f.animate([{ opacity: 1 }, { opacity: 0 }], { duration: ms, easing: 'ease-out', fill: 'forwards' }).finished.then(() => f.remove(), () => f.remove());
  }
  function shake(el, amp = 10, ms = 420) {
    if (!el) return;
    const k = []; for (let i = 0; i <= 8; i++) { const a = amp * (1 - i / 8); k.push({ transform: `translate(${(Math.random() - .5) * 2 * a}px,${(Math.random() - .5) * 2 * a}px)` }); }
    el.animate(k, { duration: ms, easing: 'linear' });
  }
  function rays(host, color = 'rgba(255,230,150,.5)', z = 1, sec = 10) {      // 画面いっぱいの回る光の筋
    const r = document.createElement('div'); if (light()) return r;
    r.style.cssText = `position:absolute;left:50%;top:50%;width:260%;aspect-ratio:1/1;transform:translate(-50%,-50%);border-radius:50%;z-index:${z};pointer-events:none;background:repeating-conic-gradient(from 0deg, ${color} 0 5deg, transparent 5deg 15deg);-webkit-mask:radial-gradient(circle,#000 0%,rgba(0,0,0,.55) 28%,transparent 58%);mask:radial-gradient(circle,#000 0%,rgba(0,0,0,.55) 28%,transparent 58%);mix-blend-mode:screen;animation:nfRot ${sec}s linear infinite`;
    host.appendChild(r); return r;
  }
  function sweep(host, z = 7) {     // 絵の上を斜めに走る光
    const s = document.createElement('div'); if (light()) return s;
    s.style.cssText = `position:absolute;inset:0;z-index:${z};pointer-events:none;mix-blend-mode:screen;background:linear-gradient(110deg,transparent 35%,rgba(255,255,255,.55) 48%,rgba(255,240,200,.25) 52%,transparent 64%);background-size:260% 100%;animation:nfSweep 1.6s ease-in-out infinite`;
    host.appendChild(s); return s;
  }

  // ---------------- C：新演出
  function queue(k) { queued = k; }
  function takeQueued(list) { if (queued && list.includes(queued)) { const k = queued; queued = null; return k; } return null; }
  async function play(k, tok) {      // RUSHの当たりの入り口。戻り値の note は違和感の答え合わせ
    if (!isOn()) return null;
    if (k === 'kanji') { await kanjiRainbow(tok); return { note: '鬼の文字が虹色に' }; }
    if (k === 'vanish') { await remVanish(tok); return { note: 'レムが消えた' }; }
    if (k === 'approach') { await remApproach(tok); return { note: 'レムが迫る' }; }
    if (k === 'walkR') { await remWalk(tok, false, true); return { note: 'レムが歩き去った' }; }
    if (k === 'rev') { await remWalk(tok, true, false); return { note: 'レムが逆向きに歩いた' }; }
    if (k === 'revL') { await remWalk(tok, true, true); return { note: 'レムが来た道へ消えた' }; }
    return null;
  }
  async function kanjiRainbow(tok) {      // 先バレ：鬼の文字が虹色に輝く（音なし）
    const kj = document.querySelector('#nfOni .nf-kanji-rb'); if (!kj) return;
    kj.classList.add('nf-rbw'); const no = $('nfOni'); if (no) no.classList.add('nf-rbw-on');
    try { if (typeof FxCanvas !== 'undefined') FxCanvas.burstRainbow(30); } catch (e) {}
    await wt(2000, tok);
    kj.classList.remove('nf-rbw'); if (no) no.classList.remove('nf-rbw-on');
  }
  async function remVanish(tok) {      // 違和感：真ん中で歩いていたレムがふっと消える（当たりの時だけ）
    const w = $('nfWalk'); if (!w) return;
    const a = w.animate([{ opacity: .66, filter: 'none' }, { opacity: .9, filter: 'brightness(2) blur(1px)', offset: .25 }, { opacity: 0, filter: 'blur(6px)' }], { duration: 900, easing: 'ease-in', fill: 'forwards' });
    await wt(1500, tok);
    a.cancel(); w.animate([{ opacity: 0 }, { opacity: .66 }], { duration: 600 });
  }
  // ★v17.02 違和感（当たりの時だけ）：レムがそのまま右へ歩き去る／反対向きに歩く／反対向きのまま左へ歩き去る
  async function remWalk(tok, rev, out) {
    const w = $('nfWalk'); if (!w) return;
    const flip = rev ? ' scaleX(-1)' : '';
    const anims = [];
    try {
      if (rev) {     // くるっと向きを変える
        anims.push(w.animate([{ transform: 'translateX(-50%)' }, { transform: 'translateX(-50%) scaleX(0.05)', offset: .5 }, { transform: 'translateX(-50%) scaleX(-1)' }], { duration: 420, easing: 'ease-in-out', fill: 'forwards' }));
        await wt(420, tok);
      }
      if (out) {     // 前を向いたまま画面の外へ（右向き＝右へ、逆向き＝左へ）
        const to = rev ? '-60%' : '160%';
        anims.push(w.animate([{ left: '50%', transform: 'translateX(-50%)' + flip }, { left: to, transform: 'translateX(-50%)' + flip }], { duration: 2600, easing: 'cubic-bezier(.45,0,.75,.9)', fill: 'forwards' }));
        await wt(2800, tok);
      } else {      // その場で逆向きに歩き続ける
        await wt(2600, tok);
      }
    } finally {
      anims.forEach(a => { try { a.cancel(); } catch (e) {} });
      if (out) w.animate([{ opacity: 0 }, { opacity: 0, offset: .4 }, { opacity: .66 }], { duration: 1400 });
      else if (rev) w.animate([{ transform: 'translateX(-50%) scaleX(-1)' }, { transform: 'translateX(-50%) scaleX(0.05)', offset: .5 }, { transform: 'translateX(-50%)' }], { duration: 420, easing: 'ease-in-out' });
    }
  }
  async function remApproach(tok) {      // レムが迫る：真ん中のレムがこちらへ迫ってくる → 7・7・7が一発で揃う（このあと game.js が6000へ）
    const w = $('nfWalk'); if (!w) return;
    try { BgmEngine.cut(); StudioAudio.playSoftHeartbeat(); } catch (e) {}
    const a = w.animate([
      { transform: 'translateX(-50%) scale(1)', opacity: .66, filter: 'none' },
      { transform: 'translateX(-50%) scale(1.08)', opacity: .85, filter: 'brightness(1.3)', offset: .45 },
      { transform: 'translateX(-50%) translateY(6%) scale(1.38)', opacity: 1, filter: 'brightness(1.8) drop-shadow(0 0 30px #f0f)' }
    ], { duration: 2000, easing: 'cubic-bezier(.7,0,.5,1)', fill: 'forwards' });
    await wt(1900, tok);
    try {
      setOniReels(7, 7, 7, { hitLock: true }); setPremiaFrame(true);
      StudioAudio.playOchiburu(true); triggerLamp('rainbow', '6,000!!');
      FxCanvas.spawnLightning('#f0abfc', 6); FxCanvas.burstRainbow(60);
    } catch (e) {}
    a.cancel(); w.style.opacity = '0';
    const lcd = $('lcdFrame'); flash(lcd, '#fff', 500, 60); shake(lcd, 12, 500);
    await wt(1300, tok);
    try { await runSuddenOchiburu6000({ sub: 'レムが迫る', rushMode: 'onigakari', skipAlarm: true, token: tok }); } finally { w.style.opacity = ''; }
    w.animate([{ opacity: 0 }, { opacity: 0, offset: .6 }, { opacity: .66 }], { duration: 2400 });
  }
  async function playPass(tok) {      // 通常時：レム通過予告（3000確定）。紫の背景が前に出て図柄は消え、レムがゆっくり真ん中まで歩いて止まる → 発展
    if (!isOn()) return;
    const lcd = $('lcdFrame'); if (!lcd) return;
    const f2 = !!(window.Fx2 && Fx2.on());
    await ready(f2 ? ['nf_walk1.webp', 'nf_walk2.webp'] : ['nf_rem.webp', 'nf_walk1.webp', 'nf_walk2.webp']);
    const d = document.createElement('div'); d.className = 'nf-pass nf-lcd'; d.dataset.cover = '1';
    d.innerHTML = '<div class="nf-pbg"></div><div class="nf-glow"></div><div class="nf-walk"><img src="nf_walk1.webp" alt=""><img src="nf_walk2.webp" alt=""></div>';
    if (f2) {     // ★v19 いつもの街の景色のまま少し暗くなり、オーラをまとったレムが歩いてくる（同じ景色を上に重ねて、図柄だけを消す）
      const b = [...document.querySelectorAll('#nfNorm .f2-bgl')].pop(), two = (c) => `<div class="w2 ${c}"><img src="nf_walk1.webp" alt=""><img src="nf_walk2.webp" alt=""></div>`; d.classList.add('f2p');
      d.innerHTML = `<div class="bg"${b ? ` style="background-image:${b.style.backgroundImage.replace(/"/g, "'")}"` : ''}></div><div class="dk"></div><div class="nf-walk"><i></i>${two('au')}${two('')}</div>`;
    }
    lcd.appendChild(d); lcd.classList.add('nf-passing');
    const w = d.querySelector('.nf-walk'), dk = d.querySelector('.dk');
    let f = 0; let iv = setInterval(() => { f = 1 - f; w.classList.toggle('f2', !!f); }, f2 ? 560 : 760);     // RUSH中と同じ足の速さ
    const hb = setInterval(() => { try { StudioAudio.playSoftHeartbeat(); } catch (e) {} }, 2200);
    try {
      try { BgmEngine.cut(); StudioAudio.playSoftHeartbeat(); } catch (e) {}
      if (dk) dk.animate([{ opacity: 0 }, { opacity: .52 }], { duration: 1100, fill: 'both' });
      await d.animate([{ opacity: 0 }, { opacity: 1 }], { duration: f2 ? 450 : 700, fill: 'forwards' }).finished;
      const W = lcd.clientWidth, ww = w.offsetWidth || W * .5, T = f2 ? 3600 : 4600;
      const cx = W / 2 - ww / 2;
      w.animate(f2 ? [{ transform: `translateX(${-ww}px)`, opacity: 1 }, { transform: `translateX(${cx}px)`, opacity: 1 }] : [{ transform: `translateX(${-W * .55}px)`, opacity: 0 }, { opacity: .85, offset: .2 }, { transform: `translateX(${cx}px)`, opacity: .9 }], { duration: T, easing: 'cubic-bezier(.3,0,.6,1)', fill: 'forwards' });
      await wt(T, tok);
      clearInterval(iv); iv = 0; clearInterval(hb);     // 真ん中で止まる
      await wt(f2 ? 600 : 900, tok);
      // 止まった瞬間に発展：派手な音と閃光
      try { StudioAudio.playDon(); StudioAudio.playGashan(); StudioAudio.playJakin(); vibe([90, 40, 160]); } catch (e) {}
      flash(d, '#fff', 520, 20); shake(lcd, 16, 520);
      w.animate(f2 ? [{ scale: 1 }, { scale: 1.5 }] : [{ filter: 'brightness(1)' }, { filter: 'brightness(3) drop-shadow(0 0 30px #f0f)' }], { duration: 260, fill: 'forwards' });
      await wt(320, tok);
    } finally { if (iv) clearInterval(iv); clearInterval(hb); d.remove(); }     // nf-passing は鬼がかりリーチがそのまま引き継ぐ
  }

  // ---------------- 鬼がかりリーチ（通過予告のあと）：紋章 → モーニングスターが役物を叩き落とす → 鬼とレム → 金レム → 金の炎で「鬼がかり 3,000」 → RUSH直行
  async function oniReach(tok) {
    const lcd = $('lcdFrame'), cab = $('cabinetShell'); if (!lcd) return;
    await ready(ORF.concat(['nf_gflame1.webp', 'nf_gflame2.webp']), 3500);
    const d = document.createElement('div'); d.className = 'nf-or'; d.dataset.cover = '1';
    d.innerHTML = '<div class="nf-orbg"></div><div class="nf-orfls"><div class="nf-orfl f1"></div><div class="nf-orfl f2"></div></div><div class="nf-orst"></div>';
    lcd.appendChild(d); lcd.classList.add('nf-passing');
    const bg = d.querySelector('.nf-orbg'), st = d.querySelector('.nf-orst'), fls = d.querySelector('.nf-orfls');
    const fx = makeFx(d, { bolts: 1.6, sparks: 'red', rate: .8 });
    let star = null, follow = 0, r3 = null;
    const put = (html) => { st.innerHTML = html; return st.firstElementChild; };
    const flame = (tint, op = 1) => { fls.style.filter = tint || 'none'; fls.style.opacity = String(op); };
    try {
      try { BgmEngine.cut(); } catch (e) {}
      // 1 紋章（ここから背景は炎）
      bg.style.background = 'radial-gradient(ellipse at 50% 50%, #ff7a1a 0%, #9a1a06 38%, #2a0203 75%, #070001 100%)';
      flame('hue-rotate(-18deg) saturate(1.5)', 1);
      const em = put('<img class="nf-orimg" src="nf_emblem.webp" alt="" style="width:96%">');
      const eye = document.createElement('div'); eye.className = 'nf-oreye'; st.appendChild(eye);
      flash(d, '#fff', 560); shake(lcd, 18, 600); fx.burst(90, 'red'); fx.shock('#ffd27a'); setTimeout(() => { try { fx.shock('#ffffff'); shake(lcd, 10, 300); } catch (e) {} }, 300);
      try { StudioAudio.playDon(); StudioAudio.playJakin(); StudioAudio.playSlash(); setTimeout(() => { try { StudioAudio.playGashan(); } catch (e) {} }, 120); vibe([100, 40, 160]); triggerLamp('red', '鬼がかり!!'); } catch (e) {}
      em.animate([{ transform: 'scale(2.6)', opacity: 0, filter: 'brightness(3)' }, { transform: 'scale(.94)', opacity: 1, filter: 'brightness(1.4)', offset: .65 }, { transform: 'scale(1)', opacity: 1, filter: 'brightness(1)' }], { duration: 520, easing: 'cubic-bezier(.2,.9,.3,1.1)', fill: 'forwards' });
      em.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.035)' }], { duration: 700, delay: 600, iterations: 3, direction: 'alternate', easing: 'ease-in-out', composite: 'add' });
      await wt(2300, tok);

      // 2 画面いっぱいのモーニングスターが上から落ちてきて、役物の上の部分に刺さり、役物ごと一番下まで落ちる。星はブルブル震え、画面も揺れる
      em.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 220, fill: 'forwards' }); eye.remove();
      bg.style.background = 'radial-gradient(ellipse at 50% 40%, #ff9a3d 0%, #a3260a 35%, #2a0303 75%, #070001 100%)';
      if (window.Fx2 && Fx2.on()) { bg.style.background = '#1a0800'; flame('none', 0); Fx2.kusari(bg, { delay: 320 }); }     // ★v19 金の光と鎖
      fx.set({ bolts: .5, sparks: 'red', rate: .7 });
      const logo = $('yakumonoLogoWrap'), lbox = $('lcdBox'), limg = $('yakumonoLogoImg');
      if (cab && logo && lbox) {
        star = document.createElement('img'); star.src = 'nf_mstar.webp'; star.className = 'nf-mstar'; cab.appendChild(star);
        const cr = cab.getBoundingClientRect(), lr0 = lbox.getBoundingClientRect();
        star.style.width = Math.round(lr0.width * 1.02) + 'px';
        const sw = lr0.width * 1.02, sh = sw * 4 / 3;
        // 鉄球の下の先が役物の上の部分（上から2割あたり）に刺さる位置
        const place = (yTop, rot = 0) => {
          const lr = logo.getBoundingClientRect();
          const x = lr.left - cr.left + lr.width / 2 - sw * .56;
          const y = yTop == null ? (lr.top - cr.top + lr.height * .2 - sh * .78) : yTop;
          star.style.transform = `translate(${x}px,${y}px) rotate(${rot}deg)`;
        };
        try { StudioAudio.playWhoosh(); } catch (e) {}
        const t0 = performance.now(), DUR1 = 320;
        await new Promise(res => { const f = (now) => { const k = Math.min(1, (now - t0) / DUR1); const lr = logo.getBoundingClientRect(); const target = lr.top - cr.top + lr.height * .2 - sh * .78; place(-sh + (target + sh) * (k * k), -25 + 25 * k); if (k < 1) requestAnimationFrame(f); else res(); }; requestAnimationFrame(f); });
        let following = true;
        const fol = () => { if (!following) return; place(null, 0); follow = requestAnimationFrame(fol); }; fol();
        // 役物は液晶の一番下まで落とす
        const lh = (limg && limg.offsetHeight) || 60, iw = (limg && limg.offsetWidth) || 108;
        const sc = Math.max(1, Math.min(3.2, (lbox.offsetWidth * 0.68) / iw)) * .8;
        const landOffset = Math.max(0, lbox.offsetHeight / 2 - (lh * sc) / 2 - 6);
        try { StudioAudio.playSlash(); } catch (e) {}
        flash(d, '#ffd9a0', 260); shake(cab, 12, 260);
        await Yakumono.drop({ color: 'red', holdMs: 2400, withSound: true, landOffset, scaleMul: .8, token: tok, onImpact: () => {
          flash(d, '#ff9a3d', 520); fx.burst(110, 'red'); fx.shock('#ffb35a', null, (d.clientHeight || 400) * .94);
          try { StudioAudio.playGashan(); StudioAudio.playDon(); vibe([90, 30, 140]); } catch (e) {}
          star.classList.add('nf-brr');
          [0, 240, 520, 860, 1240].forEach((t, i) => setTimeout(() => { try { shake(cab, 18 - i * 3, 280); } catch (e) {} }, t));
        } }).catch(e => { if (e === 'CANCELLED') throw e; console.error(e); });
        following = false; cancelAnimationFrame(follow);
        star.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 220, fill: 'forwards' });
      } else await wt(2000, tok);

      // 3 紫の稲妻の中、光る鬼の字の前に赤い目の鬼レム（背景は炎のまま、紫寄りに）
      if (star) { star.remove(); star = null; } bg.innerHTML = '';
      bg.style.background = 'radial-gradient(ellipse at 50% 40%, #f59e0b 0%, #7c2d12 30%, #3b0764 62%, #0d0016 100%)';
      flame('hue-rotate(-40deg) saturate(1.3)', .85);
      fx.set({ bolts: 3.2, sparks: 'gold', rate: 1 });
      const or = put('<img class="nf-orimg" src="nf_onirem.webp" alt="" style="width:100%;height:100%;object-fit:contain;object-position:50% 100%">');
      flash(d, '#e9d5ff', 400); shake(lcd, 10, 380);
      try { StudioAudio.playKyuin(); } catch (e) {}
      or.animate([{ transform: 'scale(1.12)', opacity: 0 }, { transform: 'scale(1)', opacity: 1, offset: .25 }, { transform: 'scale(1.06)' }], { duration: 2400, easing: 'ease-out', fill: 'forwards' });
      or.animate([{ filter: 'brightness(1)' }, { filter: 'brightness(1.35) saturate(1.2)' }], { duration: 420, iterations: 6, direction: 'alternate', composite: 'add' });
      for (let i = 0; i < 4; i++) setTimeout(() => { try { fx.bolt(); fx.bolt(); } catch (e) {} }, 300 + i * 450);
      await wt(2400, tok);

      // 4 金レム：3Dで飛び出してくる。ピカピカ光り、輪郭だけの鬼の字がぼんやり浮かぶ
      bg.style.background = 'radial-gradient(ellipse at 50% 45%, #fffbe6 0%, #ffd84a 30%, #b26a00 62%, #2a1600 100%)';
      flame('none', .9);
      fx.set({ bolts: .8, sparks: 'gold', rate: 1.6 });
      st.innerHTML = '<div class="nf-or3d"><img class="nf-gr" src="nf_goldrem.webp" alt=""><div class="nf-grsh"></div></div><img class="nf-kl" src="nf_kline.webp" alt="">';
      if (window.Fx2 && Fx2.on() && window.Rem3D) { r3 = Rem3D.show(2700); if (r3) st.querySelector('.nf-or3d').style.visibility = 'hidden'; }     // 立体のレム（枠より手前）
      const g3 = st.querySelector('.nf-or3d'), gr = st.querySelector('.nf-gr'), kl = st.querySelector('.nf-kl');
      flash(d, '#fff', 600, 40); shake(lcd, 18, 620); fx.burst(90, 'gold'); fx.shock('#fff7cc');
      try { StudioAudio.playDon(); StudioAudio.playOchiburu(true); vibe([90, 40, 140]); } catch (e) {}
      g3.animate([
        { transform: 'translateZ(-1400px) rotateY(32deg) rotateX(14deg) scale(.4)', opacity: 0 },
        { transform: 'translateZ(160px) rotateY(-6deg) rotateX(-3deg) scale(1.16)', opacity: 1, offset: .62 },
        { transform: 'translateZ(0) rotateY(0) rotateX(0) scale(1.04)', opacity: 1 }
      ], { duration: 720, easing: 'cubic-bezier(.2,.9,.25,1)', fill: 'forwards' });
      g3.animate([{ transform: 'translateZ(0) scale(1.04)' }, { transform: 'translateZ(0) scale(1.09) rotateZ(.6deg)' }], { duration: 1900, delay: 720, easing: 'ease-in-out', fill: 'forwards' });
      gr.animate([{ filter: 'brightness(1)' }, { filter: 'brightness(1.5) saturate(1.2)' }, { filter: 'brightness(1)' }], { duration: 440, iterations: 6 });
      kl.animate([{ transform: 'translate(-50%,-50%) scale(1.6)', opacity: 0 }, { transform: 'translate(-50%,-50%) scale(1.18)', opacity: .55, offset: .5 }, { transform: 'translate(calc(-50% + 8px),calc(-50% - 10px)) scale(1.24)', opacity: .42 }], { duration: 2600, delay: 220, easing: 'ease-out', fill: 'forwards' });
      for (let i = 0; i < 3; i++) setTimeout(() => { try { flash(d, 'rgba(255,255,220,.7)', 200); } catch (e) {} }, 900 + i * 520);
      await wt(2700, tok); if (r3) r3.hide();

      // 5 金の炎の中に「鬼がかり」と 3,000 → そのままRUSHへ（虹の演出は出さない）
      bg.style.background = 'radial-gradient(ellipse at 50% 55%, #5a3400 0%, #1e1000 60%, #050200 100%)';
      flame('none', 1);
      st.innerHTML = '<img class="nf-orimg nf-gold" src="nf_emblem.webp" alt="" style="width:92%;margin-top:-14%"><div class="nf-or3k">' + pz('3,000!!', 'gold') + '</div>';
      fx.set({ bolts: 0, sparks: 'gold', rate: 2 });
      if (window.Fx2 && Fx2.on()) {     // ★v19 文字は使わず、金の絵と数字の絵で
        bg.innerHTML = '<img class="f2-rd" src="red_haikei.webp" alt="">'; flame('none', 0);
        st.innerHTML = '<img class="f2-ok nf-gold" style="filter:none" src="oni_kin.webp" alt=""><div class="nf-or3k f2-3k">' + Fx2.nums('3000', 'gd', 'clamp(78px,25cqw,130px)') + '</div>';
      }
      const ge = st.querySelector('.nf-gold'), k3 = st.querySelector('.nf-or3k');
      flash(d, '#fff3c4', 560); shake(lcd, 16, 520); fx.burst(120, 'gold'); fx.shock('#ffe066');
      try { StudioAudio.playJakin(); StudioAudio.playDon(); StudioAudio.play3000Jackpot(); triggerLamp('gold', '3,000!!'); } catch (e) {}
      ge.animate([{ transform: 'scale(2.2)', opacity: 0 }, { transform: 'scale(.95)', opacity: 1, offset: .6 }, { transform: 'scale(1)', opacity: 1 }], { duration: 560, easing: 'cubic-bezier(.2,.9,.3,1.1)', fill: 'forwards' });
      const kx = k3.classList.contains('f2-3k') ? '' : 'translateX(-50%) ';
      k3.animate([{ transform: kx + 'scale(2.4)', opacity: 0 }, { transform: kx + 'scale(.94)', opacity: 1, offset: .7 }, { transform: kx + 'scale(1)', opacity: 1 }], { duration: 520, delay: 420, easing: 'ease-out', fill: 'both' });
      setTimeout(() => { try { fx.shock('#ffffff', null, (d.clientHeight || 400) * .8); shake(lcd, 10, 300); } catch (e) {} }, 470);
      await wt(2600, tok);
    } finally {
      fx.stop(); cancelAnimationFrame(follow); if (star) star.remove(); if (r3) r3.hide();
      d.remove(); lcd.classList.remove('nf-passing');
    }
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
    const is300 = type === '300', src = img(is300 ? 's300' : 'last1500'), f2 = window.Fx2 && Fx2.on();
    if (!src) return false;
    await ready([src], light() ? 6000 : 2500);
    const d = fullOpen(); if (!d) return false;
    const logoK = is300 ? 'rezeroPurple' : 'rezeroChain';
    let logo = null; try { logo = Assets.getLogo(logoK); } catch (e) {}
    d.innerHTML = `<div class="nf-fimg" style="background-image:url(${src})"></div><div class="nf-fveil" style="position:absolute;inset:0"></div><div class="nf-ftxt" style="opacity:0">${logo ? `<img class="nf-flogo" src="${logo}" alt="">` : ''}${is300 ? `<div class="nf-fst">${pz('おめでとう!!', 'gold')}</div>` : ''}<div class="nf-fst f2-off">${pz('ST最終回転', 'red')}</div>${is300 ? `<div class="nf-fbig nf-row">${f2 ? `<span class="f2-rvn">${Fx2.nums('300', 'gd', 'clamp(76px,24vw,130px)')}</span>` : pz('300', 'rb')}<span class="nf-dake">${pz('だけどね', 'wht')}</span></div>` : `<div class="nf-fbig">${f2 ? `<span class="f2-rvn">${Fx2.nums('1500', 'gd', 'clamp(86px,28vw,150px)')}</span>` : pz('1,500!!', 'gold')}</div>`}<div class="nf-fext f2-off"></div></div>`;
    d.querySelector('.nf-fext').textContent = is300 ? '払出は300個…でも ST144回 復活!!' : '絶望からの逆転!!　ST144回 復活!!';
    const im = d.querySelector('.nf-fimg'), veil = d.querySelector('.nf-fveil'), tx = d.querySelector('.nf-ftxt');
    tx.style.zIndex = '8';
    const fx = makeFx(d, { sparks: is300 ? 'sakura' : 'gold', rate: is300 ? .5 : 1 });
    const rr = rays(d, is300 ? 'rgba(255,220,240,.35)' : 'rgba(255,235,170,.45)', 1, 14); rr.style.opacity = '0';
    const sw = sweep(d, 2); sw.style.opacity = '0';
    try {
      if (is300) {     // 暗転：黒の中から双子が浮かび上がる
        try { StudioAudio.playSoftHeartbeat(); } catch (e) {}
        im.animate([{ opacity: 0, transform: 'scale(1.18)', ...(light() ? {} : { filter: 'brightness(.2)' }) }, { opacity: 1, transform: 'scale(1.05)', ...(light() ? {} : { filter: 'brightness(.95)' }) }], { duration: 2600, easing: 'ease-out', fill: 'forwards' });
        await wt(2700, tok);
        try { StudioAudio.playFile('slam'); StudioAudio.play300Sound(); } catch (e) {}
        fx.set({ sparks: 'rainbow', rate: 1.2 }); setTimeout(() => { try { fx.set({ sparks: 'sakura', rate: .8 }); } catch (e) {} }, 1500);
        im.animate([{ transform: 'scale(1.05)' }, { transform: 'scale(1)' }], { duration: 3000, fill: 'forwards' });
        veil.style.background = 'linear-gradient(180deg, transparent 35%, rgba(0,0,0,.85) 100%)';
        veil.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 500, fill: 'forwards' });
      } else {         // 金：光が弾けてエミリアが全面に
        try { StudioAudio.playFile('slam'); StudioAudio.playSlash(); } catch (e) {}
        const fl = document.createElement('div'); fl.style.cssText = 'position:absolute;inset:0;background:radial-gradient(circle,#fff,#fde68a 40%,#b45309);z-index:3'; d.appendChild(fl);
        fl.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 900, fill: 'forwards' }).finished.then(() => fl.remove());
        im.animate([{ transform: 'scale(1.2)', ...(light() ? {} : { filter: 'brightness(1.5)' }) }, { transform: 'scale(1.04)', ...(light() ? {} : { filter: 'brightness(1)' }) }], { duration: 2600, easing: 'ease-out', fill: 'forwards' });
        try { FxCanvas.burstGold(50); } catch (e) {}
        await wt(2600, tok);
        try { StudioAudio.play1500Jackpot(true); FxCanvas.burstGold(60); } catch (e) {}
        im.animate([{ transform: 'scale(1.04)' }, { transform: 'scale(1)' }], { duration: 3000, fill: 'forwards' });
        veil.style.background = 'linear-gradient(180deg, transparent 35%, rgba(40,20,0,.85) 100%)';
        veil.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 500, fill: 'forwards' });
      }
      // 文字が出る瞬間：閃光・衝撃波・揺れ・光の筋
      flash(d, '#fff', 460, 9); shake(d, 14, 480); fx.burst(is300 ? 90 : 80, is300 ? 'rainbow' : 'gold'); fx.shock(is300 ? '#ffd1e8' : '#fff3b0', null, (d.clientHeight || 600) * .72);
      rr.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 400, fill: 'forwards' }); sw.style.opacity = '1';
      setTimeout(() => { try { fx.shock('#ffffff', null, (d.clientHeight || 600) * .72); shake(d, 7, 260); } catch (e) {} }, 380);
      tx.animate([{ opacity: 0, transform: 'translateY(16px)' }, { opacity: 1, transform: 'translateY(0)' }], { duration: 500, easing: 'ease-out', fill: 'forwards' });
      const big = d.querySelector('.nf-fbig'); big.animate([{ transform: 'scale(2.4)', opacity: 0 }, { transform: 'scale(.94)', opacity: 1, offset: .7 }, { transform: 'scale(1)' }], { duration: 520, delay: 160, easing: 'ease-out', fill: 'backwards' });
      await wt(3200, tok);
      await d.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 400, fill: 'forwards' }).finished;
    } finally { fx.stop(); fullClose(d); }
    return true;
  }

  return { pz, setOn, isOn, img, fsBg, clearFsBg, cutin, reachCut, queue, takeQueued, play, playPass, oniReach, sync, revival, fullOpen, fullClose, makeFx, flash, shake, rays, sweep, ready, preload };
})();
window.NewFx = NewFx;
// ★v17 本番ON：読み込みが終わったら背景を組み立て、画像は少しずつ先読み
(function () {
  const start = () => { try { NewFx.setOn(true); } catch (e) { console.error(e); } LoadQ.afterNormal(() => { try { NewFx.preload(); } catch (e) {} }); };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else setTimeout(start, 0);
})();
