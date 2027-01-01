// =========================================================================
// ★v19 大幅アップデート（お試し）：見せ方だけを変える部品。確率・出玉・記録には関与しない
//   PUBLIC = false の間は、テストモードの中だけで動く（一般の画面は今までどおり）
//   テストツールの「大幅アップデート」ボタンで、新旧を見比べられる
// =========================================================================
const Fx2 = (() => {
  const PUBLIC = false;
  let want = true;
  const $ = (id) => document.getElementById(id);
  const isTest = () => typeof TestMode !== 'undefined' && TestMode.active;
  const on = () => want && (PUBLIC || isTest());
  // 描画の軽い版を使うか。カヲル・綾波（と、ほかのウェディング）の間は今までの描き方のまま
  let keep = 0;
  const lite = () => on() && !keep && document.body.dataset.wed !== '1' && !(typeof state !== 'undefined' && state.rushAya);
  const snd = (k, ...a) => { try { StudioAudio[k](...a); } catch (e) {} };
  const mk = (cls, html = '', host = lcdFrame) => { const d = document.createElement('div'); d.className = 'f2-layer ' + cls; d.innerHTML = html; host.appendChild(d); return d; };
  const shake = (px, ms) => { try { NewFx.shake(lcdFrame, px, ms); } catch (e) {} };

  // 鎖：銀の輪を並べた絵（横に繰り返す）
  const chainSvg = `<svg xmlns='http://www.w3.org/2000/svg' width='76' height='30' viewBox='0 0 76 30'><defs><linearGradient id='g' x1='0' y1='0' x2='0' y2='1'><stop offset='0' stop-color='#fff'/><stop offset='.35' stop-color='#a9a4bd'/><stop offset='.6' stop-color='#4b4560'/><stop offset='1' stop-color='#cfc9e2'/></linearGradient></defs><g fill='none'><rect x='5' y='6' width='42' height='18' rx='9' stroke='#08040e' stroke-width='9'/><rect x='5' y='6' width='42' height='18' rx='9' stroke='url(#g)' stroke-width='5'/></g><rect x='38' y='10' width='45' height='10' rx='5' fill='#08040e'/><rect x='40' y='12' width='41' height='6' rx='3' fill='url(#g)'/><rect x='-38' y='10' width='45' height='10' rx='5' fill='#08040e'/><rect x='-36' y='12' width='41' height='6' rx='3' fill='url(#g)'/></svg>`;
  const chainUrl = `url("data:image/svg+xml,${encodeURIComponent(chainSvg).replace(/'/g, '%27')}")`;

  const css = document.createElement('style');
  css.textContent = `
  .f2-layer { position:absolute; inset:0; overflow:hidden; pointer-events:none; }
  .f2-pz { font-family:'Noto Sans JP',sans-serif; font-weight:900; white-space:nowrap; }
  /* 鬼がかりチャレンジ */
  .f2-chal { z-index:44; background:#07030d; }
  .f2-chal .bg { position:absolute; inset:-6%; background:url(nf_rem.webp) center/cover; filter:brightness(.42) saturate(.9); }
  .f2-chal .vg { position:absolute; inset:0; background:radial-gradient(ellipse at 50% 52%, rgba(88,28,135,.18) 10%, rgba(6,2,12,.9) 92%); }
  .f2-chal.red { background:#b00012; } .f2-chal.red .bg { inset:0; background:url(red_haikei.webp) 50% 0/auto 88% no-repeat, linear-gradient(#e0101c,#7a000c); background-size:cover; background-position:50% 0; filter:none; transform-origin:50% 70%; animation:f2Red .5s ease-in-out infinite alternate; }
  .f2-chal.red .vg { background:radial-gradient(ellipse at 50% 74%, rgba(255,255,255,.35), rgba(255,40,40,0) 46%); }
  @keyframes f2Red { from { transform:scale(1); } to { transform:scale(1.06); } }
  .f2-chal .ch { position:absolute; left:-35%; width:170%; top:50%; height:30px; margin-top:-15px; background:${chainUrl} 0 0/76px 30px repeat-x; will-change:transform; }
  .f2-chal .lg { position:absolute; left:50%; top:12%; height:36%; max-width:96%; object-fit:contain; transform:translateX(-50%); }
  #universalBotanOverlay.f2-chal-ui { padding-top:36cqh; }
  #lcdFrame #reachTitle.f2-tl { line-height:0; filter:none !important; background:none !important; } #reachTitle.f2-tl img { display:block; margin:0 auto; width:min(86cqw,400px); max-height:25cqh; object-fit:contain; }
  #reachTitle.f2-tl img[src*=oniyari] { max-height:19cqh; }
  #reachTitleBox:has(.f2-tl)::before { opacity:.55; }
  .f2-chal-ui { background:none !important; -webkit-backdrop-filter:none !important; backdrop-filter:none !important; }
  .f2-chal-ui #uniBotanLabel { position:relative; top:-16px; font-family:'Noto Sans JP',sans-serif; font-size:clamp(22px,6.9vw,40px); line-height:1.15; letter-spacing:.02em; background:none; -webkit-text-fill-color:#fff; color:#fff; white-space:pre-line; animation:none; filter:none;
    text-shadow:0 0 3px #12021f,0 0 3px #12021f,2px 2px 0 #12021f,-2px 2px 0 #12021f,2px -2px 0 #12021f,-2px -2px 0 #12021f,0 0 18px #a855f7,0 4px 12px #000; }
  .f2-chal-ui.red #uniBotanLabel { text-shadow:0 0 3px #2a0006,0 0 3px #2a0006,2px 2px 0 #2a0006,-2px 2px 0 #2a0006,2px -2px 0 #2a0006,-2px -2px 0 #2a0006,0 0 20px #ff2038,0 4px 12px #000; }
  #universalBotanOverlay.f2-chal-ui.red #uniBotanImg { filter:drop-shadow(0 0 10px #fff) drop-shadow(0 6px 10px rgba(60,0,0,.8)) !important; }
  .f2-chal-ui #uniBotanHint { color:#fff; font-size:13px; text-shadow:0 0 4px #000,0 0 4px #000; }
  .f2-chal-ui #uniBotanLabel .sm { display:block; font-size:.5em; margin-top:4px; }
  /* 初当たりのロゴ */
  html.fx2 .f2-first #bonusLogoWrap { position:relative; }
  html.fx2 .f2-first #bonusLogoWrap::before { content:''; position:absolute; left:50%; top:50%; width:125%; height:165%; transform:translate(-50%,-50%); background:radial-gradient(closest-side, rgba(0,0,0,.72), rgba(0,0,0,.4) 55%, transparent); z-index:0; }
  html.fx2 .f2-first #bonusLogoImg { max-height:min(26dvh,230px); max-width:min(86vw,440px); filter:drop-shadow(0 0 2px #000) drop-shadow(0 7px 9px rgba(0,0,0,.9)); animation:f2Slam .42s cubic-bezier(.2,.9,.25,1) both; }
  html.fx2 .f2-first .logo-alive-halo { display:none; }
  @keyframes f2Slam { 0% { transform:scale(3.1); opacity:0; } 42% { transform:scale(.9); opacity:1; } 64% { transform:scale(1.06); } 100% { transform:scale(1); opacity:1; } }
  html.fx2 #fullscreenOverlay.fs-art .fs-logo-img { animation:f2Slam .46s cubic-bezier(.2,.9,.25,1) .1s both, logoAlivePulse 1.6s ease-in-out .6s infinite; }
  html.fx2 .bonus-v-big { animation:f2Slam .42s cubic-bezier(.2,.9,.25,1) both, vBigPulse 1.8s ease-in-out .5s infinite; }
  /* 通常時：ほかの台と同じく、景色の上に大きな図柄をそのまま置く（箱・確率の札はなし） */
  html.fx2 #nfNorm { background:#0a0716; }
  html.fx2 #nfNorm img { display:none; }
#nfNorm .f2-bgl { display:none; } html.fx2 #nfNorm .f2-bgl { display:block; position:absolute; inset:-1%; background:50% 42%/cover no-repeat; animation:f2Walk 16s ease-in-out infinite alternate; will-change:transform; }
  html.fx2 #nfNorm::after { background:linear-gradient(180deg, rgba(5,2,14,.5), transparent 26%, transparent 62%, rgba(5,2,14,.72)); }
  @keyframes f2Walk { from { transform:scale(1); } to { transform:scale(1.14); } }
  html.fx2 #scene-normal { gap:0; }
  html.fx2 #scene-normal > div:first-child { gap:0; margin-top:3cqh; }
  html.fx2 #scene-normal .reel-box { width:min(31cqw,200px); height:min(41cqw,260px); background:none; border:0; box-shadow:none !important; border-radius:0; overflow:visible; }
  html.fx2 #scene-normal .normal-digit-img { width:104%; height:104%; max-width:none; filter:drop-shadow(0 0 2px #000) drop-shadow(0 6px 7px rgba(0,0,0,.85)); }
  html.fx2 #scene-normal .reel-tenpai .normal-digit-img { filter:drop-shadow(0 0 2px #fff) drop-shadow(0 0 12px #ffd24a); }
  html.fx2 #scene-normal > div:last-child { display:none; }
  html.fx2 #scene-normal #normalTitle { margin-top:2.5cqh; text-shadow:0 0 4px #000,0 2px 6px #000; }
  /* リーチ：題字は上、キャラは画面いっぱい、PUSHは下、図柄は左下に小さく */
  #f2Art { position:absolute; inset:0; opacity:0; background:#06020c center/cover no-repeat; }
  #f2Art.on { opacity:1; transition:opacity .16s; animation:f2Art 7s ease-out both; }
  @keyframes f2Art { from { transform:scale(1.12); } to { transform:scale(1); } }
  #f2Art i { position:absolute; left:-20%; right:-20%; bottom:-16%; height:84%; background:url(cut_rem.webp) center bottom/contain no-repeat; display:none; } #f2Art.rem i { display:block; }
  #f2Art.pete i { display:block; left:0; right:0; bottom:0; height:70%; background:var(--pt) 50% 50%/cover no-repeat; -webkit-mask-image:linear-gradient(transparent,#000 24%); mask-image:linear-gradient(transparent,#000 24%); }
  #f2Art::after { content:''; position:absolute; inset:0; background:linear-gradient(180deg, rgba(4,1,8,.55), transparent 42%, transparent 74%, rgba(4,1,8,.75) 100%); box-shadow:inset 0 0 70px 6px var(--f2a,transparent); }
  html.fx2 #lcdFrame.scn-reach.f2-sp #scene-reach { justify-content:flex-start; } html.fx2 #lcdFrame.f2-sp #reachSpCategory { display:none; }
  html.fx2 #lcdFrame.scn-reach.f2-sp #reachSub { margin-top:auto; font-size:12px; }
  html.fx2 #lcdFrame.scn-reach.f2-sp #nfNorm::after { background:none; }
  .f2-mini { z-index:17; inset:auto auto 5px 7px !important; width:27%; height:auto !important; display:flex; overflow:visible !important; } .f2-mini img { width:33.3%; aspect-ratio:3/4; object-fit:contain; filter:drop-shadow(0 2px 2px #000); }
  .f2-mini { transition:transform .26s cubic-bezier(.3,.8,.3,1); transform-origin:0 100%; }
  .f2-mini.big { transform:translate(calc(50cqw - 7px - 46cqw), -27cqh) scale(3.41); }
  html.fx2 #lcdFrame.scn-reach:has(.f2-mini.big) #scene-reach { padding-top:44cqh; }
  #lcdFrame:not(.scn-reach) .f2-mini { display:none; }
  /* リーチを暗く締める */
  html.fx2 #lcdFrame.scn-reach #nfNorm::after { background:radial-gradient(ellipse at 50% 52%, var(--f2a,rgba(126,34,206,.3)) 0%, rgba(6,2,12,.42) 52%, rgba(4,1,8,.9) 100%); }
  .f2-kline { z-index:3; display:flex; align-items:center; justify-content:center; }
  .f2-kline img { width:92%; opacity:.3; animation:f2K 1.6s ease-in-out infinite alternate; }
  @keyframes f2K { to { opacity:.5; } }
  /* Re:ady → GO! */
  .f2-rg { z-index:47; }
  .f2-rg .dk { position:absolute; inset:0; background:radial-gradient(ellipse at 50% 50%, rgba(20,6,34,.84), rgba(4,1,8,.6)); }
  .f2-rg .t { position:absolute; left:0; right:0; top:50%; text-align:center; font-family:'Noto Sans JP',sans-serif; font-weight:900; font-style:italic; line-height:1; will-change:transform,opacity; white-space:nowrap; }
  .f2-rg .t span { display:inline-block; padding:.12em .2em; -webkit-background-clip:text; background-clip:text; color:transparent; -webkit-text-fill-color:transparent; }
  .f2-rg .rd { font-size:min(21vw,112px); margin-top:-.6em; letter-spacing:-.02em; filter:drop-shadow(0 0 2px #1b0630) drop-shadow(0 0 2px #1b0630) drop-shadow(0 5px 6px #000); }
  .f2-rg .rd span { background-image:linear-gradient(180deg,#fff 8%,#d7cdf0 34%,#6d4fa3 52%,#efe6ff 60%,#9b7fd0 92%); }
  .f2-rg.gold .rd span { background-image:linear-gradient(180deg,#fff 8%,#ffe98a 34%,#b36a00 52%,#fff6c4 60%,#f0a91b 92%); }
  .f2-rg .go { font-size:min(42vw,230px); margin-top:-.62em; filter:drop-shadow(0 0 3px #5a1200) drop-shadow(0 0 3px #5a1200) drop-shadow(0 7px 8px #000); }
  .f2-rg .go span { background-image:linear-gradient(180deg,#fff 10%,#ffe36a 36%,#ff7a00 54%,#fff3b0 63%,#ff3d00 95%); }
  .f2-rg .rd, .f2-rg .go { margin:0; filter:none; top:0; bottom:0; display:flex; align-items:center; justify-content:center; }
  .f2-rg .t img { display:block; max-width:94%; max-height:70%; } .f2-rg .go img { max-width:74%; }
  .f2-rg .ln { position:absolute; left:-10%; right:-10%; top:50%; height:3px; background:linear-gradient(90deg,transparent,#e9d5ff 30%,#fff 50%,#e9d5ff 70%,transparent); }
  .f2-rg.gold .ln { background:linear-gradient(90deg,transparent,#fde68a 30%,#fff 50%,#fde68a 70%,transparent); }
  /* 残り10回転 */
  .f2-last { z-index:30; box-shadow:inset 0 0 calc(26px + var(--k)*6px) calc(2px + var(--k)*1.6px) rgba(147,51,234,.85); }
  .f2-last.end { box-shadow:inset 0 0 90px 20px rgba(220,20,60,.9); }
  /* 軽くする：見えない時まで効いていた「色の重ね合わせ」と、絵の上に重なる光の膜をやめる */
  html.fx2 #premiaFrameOverlay:not(.premia-on) { mix-blend-mode:normal; visibility:hidden; }
  html.fx2 #oniRushStage:not(.oni-bg-blue) #oniHaikeiTint { mix-blend-mode:normal; visibility:hidden; }
  html.fx2 .nf-kanji-rb:not(.nf-rbw) { display:none; }
  html.fx2 #ayaAfterLayer:not(.on) { mix-blend-mode:normal; visibility:hidden; }
  html.fx2 .sp-burst, html.fx2 .sp-sweep, html.fx2 .oni-pulse, html.fx2 .oni-fx-layer.oni-rays, html.fx2 .nf-cut .nf-lines { mix-blend-mode:normal !important; }
  html.fx2 .oni-fx-layer.oni-rays-hue { animation:none; }
  html.fx2 .oni-crack { filter:none; }
  html.fx2 #lcdFrame.fx-rainbow:not(.aya-bonus)::after { animation:none; }
  html.fx2 #sunburstLayer { display:none; }
  html.fx2 .global-rainbow-burst { background:radial-gradient(ellipse at 50% 40%, rgba(255,250,225,.55), rgba(255,255,255,0) 70%); animation-duration:.34s; animation-fill-mode:both; }
  /* 鉄の扉 */
  #f2Door { position:fixed; inset:0; z-index:49; overflow:hidden; background:#000; }
  #f2Door .d { position:absolute; top:0; bottom:0; width:50%; overflow:hidden; }
  #f2Door .d i { position:absolute; top:0; bottom:0; width:100vw; background:#0b0912 url(door_p.webp) center top/cover no-repeat; }
  #f2Door .l i { left:0; } #f2Door .r i { right:0; }
  @media (orientation:landscape) { #f2Door .d i { background-image:url(door_w.webp); background-position:center; } }
  #f2Door .l { left:0; } #f2Door .r { right:0; }
  #f2Door .s { position:absolute; left:50%; top:0; bottom:0; width:60px; margin-left:-30px; background:linear-gradient(90deg,transparent,rgba(216,180,254,.9),#fff,rgba(216,180,254,.9),transparent); opacity:0; }
  html.fx2-door #resultModal { background:transparent; -webkit-backdrop-filter:none; backdrop-filter:none; }
  html.fx2-door #resultModal > div { background:linear-gradient(180deg,rgba(34,18,48,.97),rgba(10,5,16,.98)); border-color:#a78bfa; }
  html.fx2-door #resultModal.f2-in > div { animation:f2Card .34s cubic-bezier(.2,.9,.3,1.1) .36s both; }
  @keyframes f2Card { from { transform:translateY(-26px) scale(1.12); opacity:0; } to { transform:none; opacity:1; } }
  #f2Break { display:grid; grid-auto-flow:column; grid-auto-columns:1fr; gap:6px; margin-bottom:10px; }
  #f2Break > div { background:rgba(0,0,0,.6); border:1px solid rgba(216,180,254,.5); border-radius:10px; padding:7px 2px; font-weight:900; line-height:1.1; }
  #f2Break small { display:block; font-size:13px; color:#ddd6fe; } #f2Break b { font-size:22px; color:#fff; } #f2Break .g { border-color:#fde047; } #f2Break .g small, #f2Break .g b { color:#fde68a; }
  #reachTitle.f2-tl img { transition:opacity .16s; } html.fx2:has(#yakumonoLogoWrap.yakumono-dropped) #reachTitle.f2-tl img { opacity:0; }   /* 役物のロゴが降りている間は、題名を重ねない */
  html.fx2 .f2-off, html.fx2 .rw-sub { display:none !important; }
  html.fx2 #reachTitle:not(.f2-tl):not(.f2-kp) { visibility:hidden; }
  .f2-lastshow { display:flex; align-items:center; justify-content:center; background:rgba(0,0,0,.5); z-index:44; }
  .f2-lastshow img { width:80%; margin-top:-16%; filter:drop-shadow(0 6px 12px rgba(0,0,0,.85)); }
  /* ---- 筐体：枠の絵（窓は 横8.59〜91.3%・縦14.04〜91.8%）。ランプは色ごとの絵を重ねて、不透明度だけで切り替える */
  #f2Cab { display:none; }
  html.fx2 #cabinetShell { --fh:clamp(430px, calc(100dvh - 158px), 940px); --fw:min(100vw, 680px, calc(var(--fh) * .78)); width:var(--fw); max-width:none; height:min(var(--fh), calc(var(--fw) * 1.401)); margin:0 0 0 calc(50% - var(--fw) / 2); display:block; border:0; border-radius:0; background:#000; box-shadow:none; }
  html.fx2 #f2Cab { display:block; position:absolute; inset:0; z-index:36; pointer-events:none; } #f2Cab img { position:absolute; inset:0; width:100%; height:100%; } #f2Cab .l { opacity:0; transition:opacity .16s; }
  html.fx2 #yakumonoRail { position:absolute; inset:0 0 auto 0; height:13%; background:none; border:0; z-index:40; } html.fx2 #yakumonoLogoImg { width:calc(var(--fw) * .47); height:calc(var(--fw) * .235); } html.fx2 #logoPocketShadow { display:none; } html.fx2 #yakumonoRail::before { display:none; }
  html.fx2 #lcdBox { position:absolute; left:8.59%; top:14.04%; width:82.7%; height:77.8%; container-type:size; border:0; border-radius:0; } html.fx2 #lcdFrame { border-radius:0; }
  html.fx2 #lcdBox::before, html.fx2 #lcdBox::after { display:none; }
  html.fx2 #reserveBar { position:absolute; z-index:41; left:27.3%; width:45.3%; top:93.7%; height:5.2%; padding:0; background:none; border:0; } html.fx2 #reserveLabel, html.fx2 #lampStatusText { display:none; }
  html.fx2 #railHud { top:132%; right:10.4%; transform:none; }
  html.fx2 #cabinetShell.cabinet-red-glow #f2Cab .red, html.fx2 #cabinetShell.cabinet-gold-glow #f2Cab .gold, html.fx2 #cabinetShell.cabinet-rem-glow #f2Cab .blue { opacity:1; }
  html.fx2 #cabinetShell.cabinet-rainbow-glow #f2Cab .rb { opacity:1; animation:f2Lamp .7s ease-in-out infinite alternate; } @keyframes f2Lamp { from { opacity:.72; } to { opacity:1; } }
  html.fx2 #cabinetShell:has(.f2-chal) #f2Cab .l { opacity:0; animation:none; } html.fx2 #cabinetShell:has(.f2-chal:not(.red)) #f2Cab .purple, html.fx2 #cabinetShell:has(.f2-chal.red) #f2Cab .red { opacity:1; }     /* 虹は当たった時だけ */
  html.fx2 #cabinetShell.cabinet-blackout #f2Cab { filter:brightness(.22); }
  /* 余計な文字を出さない：絵・色・図柄・音だけで分かるようにする（押す合図と、操作の案内だけ残す） */
  html.fx2 #reachYokokuBadge, html.fx2 #reachStepBadge, html.fx2 #reachSpCategory, html.fx2 #reachSub, html.fx2 #pushHintText, html.fx2 #normalTitle, html.fx2 #normalSub:not(.f2-keep), html.fx2 #subtleWhisperSlot,
  html.fx2 #lcdFrame:not(.aya-bonus) #bonusSubLabel, html.fx2 #lcdFrame:not(.aya-bonus) #bonusDesc, html.fx2 #lcdFrame:not(.aya-bonus) #fsSub, html.fx2 #lcdFrame:not(.aya-bonus) #fsExtra, html.fx2 .f2-chal-ui #uniBotanLabel { display:none !important; }
  html.fx2 #uniBotanHint:not(.hidden) { font-size:0; text-shadow:none; } html.fx2 #uniBotanHint::before { content:'PUSH!!'; font:italic 900 34px/1 'Noto Sans JP',sans-serif; letter-spacing:.02em; background:linear-gradient(180deg,#fff 8%,#ffe98a 40%,#ff9d00 58%,#fff3b0 68%,#ff5a00 96%); -webkit-background-clip:text; background-clip:text; -webkit-text-fill-color:transparent; filter:drop-shadow(0 0 1px #3a0a00) drop-shadow(0 0 2px #3a0a00) drop-shadow(0 3px 3px #000); }
  /* RUSH中のV画面：個数も数字の絵で。300は銀、1500は金、上乗せで止まらない時だけ虹（昇格前も本物と同じ色） */
  html.fx2 #lcdFrame:not(.aya-bonus) .v-art > #bonusMainTitle { display:block; position:relative; z-index:6; } html.fx2 #lcdFrame:not(.aya-bonus) .v-art::after { display:none; }
  html.fx2 .v-art > #bonusLogoWrap .bonus-v-big { max-height:57cqh; }
  html.fx2 .v-art[data-pay^="300"] .f2-dg { filter:grayscale(1) brightness(1.25); } html.fx2 .v-art[data-pay^="1,500"] .f2-dg { filter:grayscale(1) sepia(1) saturate(5) hue-rotate(-12deg) brightness(1.08); }
  html.fx2 #bonusMainTitle .f2-dg img { filter:drop-shadow(0 4px 5px rgba(0,0,0,.8)); }
  html.fx2-door #res6000Cell, html.fx2-door #res1500Cell { display:none; }
  /* 終了画面：実機と同じ並び（TOTAL → RUSH TIME → RUSH × 回数 → 6000 × 回数） */
  html.fx2-res #resultModal > div { background:radial-gradient(ellipse at 50% 42%,rgba(4,2,10,.5),rgba(4,2,10,.12) 75%); border-color:transparent; box-shadow:none; padding:8px 4px; max-width:440px; }
  html.fx2-res #resultModal > div > :not(#f2Break):not(#resRank):not(#resSummaryText):not(#btnCloseResult) { display:none; }
  html.fx2-res #f2Break { display:block; margin:0 0 8px; font-family:'Noto Sans JP',sans-serif; color:#fff; font-weight:900; }
  html.fx2-res #f2Break > div { background:none; border:0; padding:0; }
  html.fx2-res #f2Break .tt { font-size:22px; letter-spacing:.06em; text-align:left; padding-left:8px; -webkit-text-stroke:5px #1b0630; paint-order:stroke fill; color:#d8b4fe; }
  .f2-dg { display:inline-flex; align-items:flex-end; justify-content:center; } .f2-dg img { height:var(--h); width:auto; margin:0 -.5px; } .f2-dg em { font-style:normal; font-size:calc(var(--h)*.3); margin-left:4px; -webkit-text-stroke:5px #1b0630; paint-order:stroke fill; }
  html.fx2-res #f2Break .tm { display:flex; align-items:center; justify-content:center; gap:10px; margin:10px 0 8px; font-size:30px; line-height:1; font-variant-numeric:tabular-nums; -webkit-text-stroke:5px #0b0612; paint-order:stroke fill; }
  html.fx2-res #f2Break .tm span { font-size:13px; line-height:1.05; color:#fca5a5; text-align:center; }
  html.fx2-res #f2Break .rw { display:grid; grid-template-columns:1.15fr auto 1fr; align-items:center; gap:10px; margin-top:4px; } html.fx2-res #f2Break .rw > img { justify-self:end; height:84px; max-width:100%; object-fit:contain; }
  html.fx2-res #f2Break .rw > u { text-decoration:none; font-size:28px; -webkit-text-stroke:5px #1b0630; paint-order:stroke fill; } html.fx2-res #f2Break .rw .f2-dg { justify-self:start; }
  html.fx2-res #f2Break .sb { font-size:15px; margin-top:10px; -webkit-text-stroke:4px #0b0612; paint-order:stroke fill; } html.fx2-res #f2Break .sb b { font-size:20px; margin:0 12px 0 3px; }
  html.fx2-res #resSummaryText { -webkit-text-stroke:3px #0b0612; paint-order:stroke fill; color:#fff; margin-bottom:10px; }
  /* 6000の一瞬の間 */
  .f2-hit { z-index:60; } .f2-hit .b, .f2-hit .w { position:absolute; inset:0; background:#000; } .f2-hit .w { background:#fff; opacity:0; }
  .f2-hit .c { position:absolute; left:-20%; width:140%; top:50%; height:7px; margin-top:-3px; background:linear-gradient(90deg,transparent,#fff 15%,#fff 85%,transparent); box-shadow:0 0 22px 5px #c4b5fd; transform:rotate(-24deg) scaleX(0); }
  `;
  document.head.appendChild(css);

  // ---------------- 1. 初当たり → 鬼がかりチャレンジ
  const CH = [-27, 27];      // 鎖の角度
  let chal = null, botanSrc = '';
  function firstHit() { if (on() && scenePanes.bonus) { scenePanes.bonus.classList.add('f2-first'); shake(12, 360); } }
  async function challengeIn(red, tok) {
    if (!on()) return;
    endChallenge();
    chal = mk('f2-chal' + (red ? ' red' : ''), `<div class="bg"></div><div class="vg"></div>${red ? '' : CH.map(() => '<div class="ch"></div>').join('') + '<img class="lg" src="lg_chal.webp" alt="鬼がかりチャレンジ">'}`);
    if (!red) chal.querySelector('.lg').animate([{ transform: 'translateX(-50%) scale(1.9)', opacity: 0 }, { transform: 'translateX(-50%) scale(.95)', opacity: 1, offset: .7 }, { transform: 'translateX(-50%) scale(1)', opacity: 1 }], { duration: 260, delay: 90, easing: 'ease-out', fill: 'both' });
    try { FxCanvas.clearAll(); setPremiaFrame(false); setSunburst(false); } catch (e) {}     // 虹はここで一度消して、成功した時に戻す
    chal.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 110, fill: 'both' });
    chal.querySelectorAll('.ch').forEach((c, i) => c.animate([{ transform: `rotate(${CH[i]}deg) translateX(${i ? 105 : -105}%)` }, { transform: `rotate(${CH[i]}deg) translateX(${i ? -2 : 2}%)`, offset: .8 }, { transform: `rotate(${CH[i]}deg) translateX(0)` }], { duration: 230, delay: 60 + i * 120, easing: 'cubic-bezier(.2,.8,.3,1)', fill: 'both' }));
    setTimeout(() => snd('playGashan'), 120); setTimeout(() => { snd('playJakin'); shake(8, 220); }, 290);
    universalBotanOverlay.classList.add('f2-chal-ui'); universalBotanOverlay.classList.toggle('red', !!red);
    if (!botanSrc) botanSrc = uniBotanImg.src;
    uniBotanImg.src = red ? 'btn_red.webp' : 'btn.png';
    await wait(380, tok);
  }
  const challengeLabel = (red) => red ? '赤ボタン濃厚!!' : '55%でRUSH';
  // 成功：鎖が砕けて閃光（このあと虹のRUSH画面）
  async function challengeWin(tok) {
    if (!on() || !chal) return;
    const c = chal;
    try {
      snd('playDon'); shake(16, 380);
      try { FxCanvas.spawnRing('#fff7d6', 340, 12); FxCanvas.burstGold(40); } catch (e) {}
      c.querySelectorAll('.ch').forEach((el, i) => el.animate([{ transform: `rotate(${CH[i]}deg) scaleY(1)`, opacity: 1 }, { transform: `rotate(${CH[i] * 2.1}deg) translate(${i ? 30 : -30}%,${i ? 170 : -170}px) scaleY(2.4)`, opacity: 0 }], { duration: 200, easing: 'ease-out', fill: 'forwards' }));
      c.animate([{ filter: 'brightness(1)' }, { filter: 'brightness(5)' }], { duration: 170, fill: 'forwards' });
      await wait(160, tok);
    } finally { endChallenge(); }
  }
  // 失敗：鎖が締まって暗くなる（復活する時の「いったん失敗」も同じ見た目）
  function challengeLose() {
    if (!chal) return; const c = chal;
    c.querySelectorAll('.ch').forEach((el, i) => el.animate([{ transform: `rotate(${CH[i]}deg) scaleY(1)` }, { transform: `rotate(${CH[i]}deg) scaleY(1.35)` }], { duration: 160, fill: 'forwards' }));
    c.animate([{ filter: 'brightness(1)' }, { filter: 'brightness(.35)' }], { duration: 260, fill: 'forwards' });
  }
  function endChallenge() {
    if (chal) { chal.remove(); chal = null; }
    universalBotanOverlay.classList.remove('f2-chal-ui', 'red');
    if (botanSrc) { uniBotanImg.src = botanSrc; botanSrc = ''; }
    if (scenePanes.bonus) scenePanes.bonus.classList.remove('f2-first');
  }

  // ---------------- 2. リーチ：先バレの色に合わせた光。「鬼」の線はRUSH確定のSPだけ
  function reach(sc) {
    lcdFrame.querySelectorAll('.f2-kline').forEach(e => e.remove()); artOff();
    if (!on() || !sc) return;
    const c = sc.isPremier || sc.isWhale ? 'rgba(217,119,6,.42)' : sc.titleColor === 'gold' ? 'rgba(217,119,6,.36)' : sc.titleColor === 'red' ? 'rgba(190,18,60,.36)' : 'rgba(126,34,206,.32)';
    lcdFrame.style.setProperty('--f2a', c); $('reachTitle').classList.remove('f2-tl', 'f2-kp');
    if (!sc.nfPass) reels(sc);
  }

  // SPのタイトルをロゴの絵にする（金の「鬼がかったやり方」はRUSH確定のSPだけ。期待度の色は上の札と背景の光で見せる）
  let mini = 0;
  const who = (sc) => /ペテルギウス/.test(sc.title) ? 'pete' : /ウルガルム/.test(sc.title) || sc.isPremier ? 'rem' : '';
  function art(sc) {
    const a = $('f2Art'); if (!a) return; const w = who(sc), red = sc.titleColor === 'red', gold = sc.titleColor === 'gold';
    a.className = 'on ' + w;
    a.style.setProperty('--pt', `url(${gold ? 'wd_pt2' : 'wd_pt4'}.webp)`);
    a.style.backgroundImage = w === 'pete' ? 'radial-gradient(ellipse at 50% 70%, #3b0f52, #07030d 75%)' : `linear-gradient(rgba(8,2,14,.3),rgba(8,2,14,.3)), url(${w || red || gold ? '1500.jpg' : '300.jpg'})`;
    lcdFrame.classList.add('f2-sp');
  }
  function reels(sc) {
    const t = sc.tenpaiNum || 7, src = (n) => Assets.getDigit(n);
    const m = mk('f2-mini big', [t, 1, t].map(n => `<img src="${src(n)}" alt="">`).join('')), mid = m.children[1]; let n = 1;
    clearInterval(mini); mini = setInterval(() => { if (!m.isConnected) return clearInterval(mini); n = n % 8 + 1; mid.src = src(n); }, 130);
  }
  function artOff() { clearInterval(mini); const a = $('f2Art'); if (a) a.className = ''; lcdFrame.classList.remove('f2-sp'); lcdFrame.querySelectorAll('.f2-mini').forEach(e => e.remove()); }
  // カットインの帯：元からあるアニメの絵（レム・ペテルギウス）に、色つきの放射を敷いたもの
  const cutin = (color) => on() ? `ci_${who(state.pendingReach || { title: '' }) || 'rem'}_${color}.webp` : null;
  function title(sc) {
    const e = $('reachTitle'); if (!e) return; e.classList.remove('f2-tl', 'f2-kp'); if (!on() || !sc) return;
    if (sc.nfPass || sc.isWhale) e.classList.add('f2-kp');
    if (sc.nfPass) return;
    lcdFrame.querySelectorAll('.f2-mini').forEach(x => x.classList.remove('big'));
    if (sc.isWhale) return;
    art(sc);
    const f = sc.isPremier && /鬼がかった/.test(sc.category) ? 'oniyari' : /ペテルギウス/.test(sc.title) ? 'pete' : /エルザ/.test(sc.title) ? 'elsa' : /抗え/.test(sc.title) ? 'aragae' : /ウルガルム/.test(sc.title) ? 'urga' : '';
    if (!f) { e.classList.add('f2-kp'); return; }
    e.innerHTML = `<img src="lg_${f}.webp" alt="${sc.title}">`; e.classList.add('f2-tl');
  }

  // ---------------- 3. Re:ady → GO!（合計 約0.8秒）。300・1500のあとは出さない
  const RG_FROM = ['INIT_1500', 'INIT_3000', 'RESTART', 'BONUS_6000'];
  function readyGo(from, { gold = false } = {}) {
    if (!on() || !RG_FROM.includes(from)) return 0;
    lcdFrame.querySelectorAll('.f2-rg').forEach(e => e.remove());
    const g = gold ? '_g' : '';
    const d = mk('f2-rg' + (gold ? ' gold' : ''), `<div class="dk"></div><div class="ln"></div><div class="t rd"><img src="lg_ready${g}.webp" alt="Re:ady"></div><div class="t go"><img src="lg_go${g}.webp" alt="GO"></div>`);
    const rd = d.querySelector('.rd'), go = d.querySelector('.go'), T = 430;
    snd(gold ? 'playShara' : 'playCursor'); snd('playWhoosh', .36);
    d.querySelector('.dk').animate([{ opacity: 0 }, { opacity: 1, offset: .12 }, { opacity: 1, offset: .56 }, { opacity: 0 }], { duration: 800, fill: 'both' });
    d.querySelector('.ln').animate([{ transform: 'scaleX(0)' }, { transform: 'scaleX(1)', offset: .6 }, { transform: 'scaleX(1) scaleY(0)' }], { duration: T, easing: 'ease-out', fill: 'both' });
    rd.animate([{ transform: 'translateX(-46%) skewX(-16deg)', opacity: 0 }, { transform: 'translateX(-1.5%)', opacity: 1, offset: .3 }, { transform: 'translateX(1.5%)', opacity: 1, offset: .88 }, { transform: 'translateX(4%) scale(.84)', opacity: 0 }], { duration: T, fill: 'both' });
    go.animate([{ transform: 'scale(.3)', opacity: 0 }, { transform: 'scale(1.12)', opacity: 1, offset: .24 }, { transform: 'scale(1)', opacity: 1, offset: .55 }, { transform: 'scale(2.5)', opacity: 0 }], { duration: 400, delay: T, easing: 'ease-out', fill: 'both' });
    setTimeout(() => { if (d.isConnected) { snd('playDon'); snd('playSlash'); shake(10, 240); try { FxCanvas.spawnRing(gold ? '#fde047' : '#ffb347', 320, 9); } catch (e) {} } }, T);
    setTimeout(() => d.remove(), 860);
    return 800;
  }

  // ---------------- 4. 残り10回転：ふちの紫と、右上の小さな札（真ん中の大きな数字は「カウントダウン予告」と紛らわしいので使わない）
  let last = null;
  function tension(n) {
    if (!on() || !(n > 0 && n <= 10)) { if (last) { last.remove(); last = null; } return; }
    if (!last || !last.isConnected) last = mk('f2-last', '');
    last.style.setProperty('--k', 10 - n); last.classList.toggle('end', n === 1);
  }

  // ---------------- 4.5 最終回転：毎回 LAST（リコリコと同じ流れ）。結果がどうなっても、ここまでの見た目と長さは同じ
  const lastReels = () => state.rushMode === 'brain' ? brainReels : state.rushMode === 'rem' ? remReels : oniReels;
  async function lastSpin(tok) {
    tension(1); BgmEngine.cut();
    (state.rushMode === 'brain' ? randomBrainMissReels : state.rushMode === 'rem' ? randomRemMissReels : randomOniMissReels)(true);
    const d = mk('f2-lastshow', '<img src="lg_last.webp" alt="LAST">'), im = d.firstChild;
    d.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 120, fill: 'both' });
    im.animate([{ transform: 'scale(2.6)', opacity: 0 }, { transform: 'scale(.95)', opacity: 1, offset: .5 }, { transform: 'none', opacity: 1 }], { duration: 300, easing: 'ease-in', fill: 'both' });
    setTimeout(() => { if (d.isConnected) { snd('playDon'); shake(8, 220); try { vibe([40]); } catch (e) {} } }, 150); setTimeout(() => { if (d.isConnected) snd('playSoftHeartbeat'); }, 620);
    try {
      await wait(1100, tok);
      await d.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 130, fill: 'both' }).finished;
    } finally { d.remove(); }
  }
  async function lastStop(tok) {      // 左・右・中の順に止まって、ハズレの目
    const R = lastReels();
    for (const [i, t] of [[0, 130], [2, 190], [1, 420]]) { if (R[i]) R[i].classList.remove('oni-reel-spin'); snd('playCursor'); await wait(t, tok); }
  }

  // ---------------- 5. RUSH終了：鉄の扉が閉まり、その上に結果
  function door() {
    if (!on()) return;
    closeDoor(); tension(0);
    if (state.rushAya || state.rushKwDone) return;      // 綾波・カヲルのあとの終了画面は、今までのまま（扉も出さない）
    const d = document.createElement('div'); d.id = 'f2Door'; d.innerHTML = '<div class="d l"><i></i></div><div class="d r"><i></i></div><div class="s"></div>';
    d.style.background = 'transparent'; document.body.appendChild(d);
    document.documentElement.classList.add('fx2-door'); resultModal.classList.add('f2-in');
    const E = { duration: 250, easing: 'cubic-bezier(.6,.02,.9,.5)', fill: 'both' };
    d.querySelector('.l').animate([{ transform: 'translateX(-100%)' }, { transform: 'none' }], E);
    d.querySelector('.r').animate([{ transform: 'translateX(100%)' }, { transform: 'none' }], E);
    d.querySelector('.s').animate([{ opacity: 0 }, { opacity: 1 }, { opacity: 0 }], { duration: 320, delay: 240, fill: 'both' });
    setTimeout(() => {
      if (!d.isConnected) return; d.style.background = '#000'; snd('playGashan'); snd('playDon');
      d.animate([0, 9, -7, 5, -3, 0].map(y => ({ transform: `translateY(${y}px)` })), { duration: 260 }); try { vibe([60]); } catch (e) {}
    }, 245);
    // 内訳：合計と合うように並べる（3000直行で始まった分は 3000 として出す）
    const S = state, n6 = S.rush6000Count || 0, n15 = S.rush1500Count || 0, n3 = S.rush300Count || 0;
    const rest = Math.round((S.rushDisp - n6 * SPEC.DISP_6000 - n15 * SPEC.DISP_1500 - n3 * SPEC.DISP_300) / SPEC.DISP_3000);
    let b = $('f2Break'); if (!b) { b = document.createElement('div'); b.id = 'f2Break'; const g = $('resNet').closest('.grid'); g.parentNode.insertBefore(b, g.nextSibling); }
    document.documentElement.classList.add('fx2-res');
    const sec = Math.max(0, Math.round((Date.now() - (window.__rushT0 || Date.now())) / 1000)), p2 = (n) => String(n).padStart(2, '0');
    const L = (k) => Assets.getLogo(k) || `cut_${k}.webp`, brain = S.rushMode === 'brain';
    b.innerHTML = `<div class="tt">TOTAL</div>${(S.rushWeddingCount > 0 && typeof DiaNum !== 'undefined' && DiaNum.html(S.rushDisp, 'min(14vw,68px)', '個')) || digits(S.rushDisp, 'min(17.5vw,84px)', '個')}
      <div class="tm"><span>RUSH<br>TIME</span>${p2(Math.floor(sec / 3600))}:${p2(Math.floor(sec / 60) % 60)}:${p2(sec % 60)}</div>
      <div class="rw"><img src="${L(brain ? 'brainRush' : 'oniRush')}" alt="RUSH"><u>×</u>${digits(p2(S.rushChains || 0), '50px')}</div>
      <div class="rw"><img src="${L(brain ? 'brain6000' : 'oni6000')}" alt="6000"><u>×</u>${digits(p2(n6), '50px')}</div>
      <div class="sb">${rest > 0 ? `3000<b>×${rest}</b>` : ''}1500<b>×${n15}</b>300<b>×${n3}</b>${S.rushRestartCount ? `Re:Start<b>×${S.rushRestartCount}</b>` : ''}</div>`;
    const big = b.querySelector('.tt').nextElementSibling; big.querySelectorAll('img').forEach((e, i) => e.animate([{ transform: 'translateY(-40px) scale(1.5)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 200, delay: 480 + i * 60, easing: 'ease-out', fill: 'both' }));
  }
  const digits = (v, h, unit = '') => `<div class="f2-dg" style="--h:${h}">${[...String(v)].map(c => `<img src="rd_${c}.webp" alt="${c}">`).join('')}${unit ? `<em>${unit}</em>` : ''}</div>`;
  function closeDoor() {
    const d = $('f2Door'); if (d) d.remove(); const b = $('f2Break'); if (b) b.remove();
    document.documentElement.classList.remove('fx2-door', 'fx2-res'); resultModal.classList.remove('f2-in');
  }
  new MutationObserver(() => { if (resultModal.classList.contains('hidden') && document.documentElement.classList.contains('fx2-door')) closeDoor(); }).observe(resultModal, { attributes: true, attributeFilter: ['class'] });
  ['6000', '1500'].forEach(k => { const e = $('res' + k); if (e && e.parentNode) e.parentNode.id = `res${k}Cell`; });

  // ---------------- 6. 6000の着地：一瞬の暗転 → 切り裂く光 → ロゴがドンと落ちる（待ち時間は増やさない）
  function hit6000() {
    if (!on()) return;
    lcdFrame.querySelectorAll('.f2-hit').forEach(e => e.remove());
    const d = mk('f2-hit', '<div class="b"></div><div class="c"></div><div class="w"></div>');
    d.querySelector('.b').animate([{ opacity: 1 }, { opacity: 1, offset: .55 }, { opacity: 0 }], { duration: 210, fill: 'both' });
    d.querySelector('.c').animate([{ transform: 'rotate(-24deg) scaleX(0)' }, { transform: 'rotate(-24deg) scaleX(1)', offset: .5 }, { transform: 'rotate(-24deg) scaleX(1) scaleY(0)' }], { duration: 260, fill: 'both' });
    d.querySelector('.w').animate([{ opacity: 0 }, { opacity: .8 }, { opacity: 0 }], { duration: 220, delay: 110, fill: 'both' });
    setTimeout(() => shake(18, 420), 190); setTimeout(() => d.remove(), 420);
  }

  // ボーナスの個数は、文字ではなく虹の数字で
  new MutationObserver(() => { const e = $('bonusMainTitle'); if (!on() || e.querySelector('.f2-dg') || lcdFrame.classList.contains('aya-bonus')) return; const m = e.textContent.match(/([\d,]+)\s*BONUS/); if (m) e.innerHTML = digits(m[1].replace(/,/g, ''), 'min(21vw,96px)'); }).observe($('bonusMainTitle'), { childList: true, characterData: true, subtree: true });
  new MutationObserver(() => { const e = $('normalSub'); e.classList.toggle('f2-keep', /精算|リセット/.test(e.textContent)); }).observe($('normalSub'), { childList: true, characterData: true, subtree: true });

  // 通常時の景色：当たりのたびに次へ（通常時に戻った時に変える＝当たる前には変わらない）。当たらなくても2000回転ごとに変わる
  const BG = ['town', 'garden', 'market', 'tree', 'street', 'lib'];
  let bgHits = null, bgNow = -1;
  const stage = () => {
    const n = $('nfNorm'); if (!n || !on()) return;
    if (bgHits === null || state.firstHits < bgHits || state.activeScene === 'normal') bgHits = state.firstHits;
    const k = (bgHits + Math.floor(state.totalNormalSpins / 2000)) % BG.length; if (k === bgNow) return;
    bgNow = k; const old = [...n.querySelectorAll('.f2-bgl')], im = new Image(), src = (i) => `bg_${BG[i % BG.length]}.webp`;
    im.onload = im.onerror = () => {
      if (bgNow !== k) return;
      const d = document.createElement('div'); d.className = 'f2-bgl'; d.style.backgroundImage = `url(${src(k)})`; n.appendChild(d);
      if (old.length) d.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 700 }).onfinish = () => old.forEach(e => e.remove());
      new Image().src = src(k + 1);
    };
    im.src = src(k);
  };
  new MutationObserver(stage).observe(lcdFrame, { attributes: true, attributeFilter: ['class'] });
  new MutationObserver(stage).observe($('dashTotalSpin'), { childList: true, characterData: true, subtree: true });

  function clear() { endChallenge(); artOff(); tension(0); lcdFrame.querySelectorAll('.f2-layer').forEach(e => e.remove()); }
  { const d = document.createElement('div'); d.id = 'f2Cab'; $('cabinetShell').appendChild(d); }
  const cab = () => { const d = $('f2Cab'); if (on() && !d.firstChild) d.innerHTML = '<img src="waku.webp" alt="">' + ['purple', 'red', 'gold', 'blue', 'rb'].map(k => `<img class="l ${k}" src="waku_${k}.webp" alt="">`).join(''); };
  function sync() {
    cab(); stage();
    document.documentElement.classList.toggle('fx2', on()); if (!on()) { clear(); closeDoor(); }
    const b = $('btnFx2Toggle'); if (b) b.textContent = want ? '🆕 大幅アップデート：ON（押すと今の画面と見比べ）' : '大幅アップデート：OFF（今の画面）';
  }
  function setOn(v) { want = !!v; sync(); }
  if (typeof playKaworuSequence === 'function') { const org = playKaworuSequence; window.playKaworuSequence = async (...a) => { keep++; try { return await org(...a); } finally { keep--; } }; }
  let pre = false;
  function preload() { if (pre || !on()) return; pre = true; ['nf_rem.webp', 'cut_rem.webp', 'wd_pt4.webp', '1500.jpg', ...['rem', 'pete'].flatMap(c => ['green', 'red', 'gold'].map(k => `ci_${c}_${k}.webp`)), 'red_haikei.webp', 'lg_last.webp', 'btn_red.webp', 'nf_kline.webp', 'btn.png', 'door_p.webp', ...[...'0123456789'].map(n => `rd_${n}.webp`), ...['ready', 'go', 'ready_g', 'go_g', 'oniyari', 'aragae', 'pete', 'elsa', 'urga', 'chal', 'rsel'].map(n => `lg_${n}.webp`)].forEach(f => { const i = new Image(); i.src = f; }); }

  // ---------------- テストツールのボタン
  const reachTest = (o) => { devReturnToNormal(); DevForce.f2reach = o; startNormalReach({ isHit: !!o.hesoType, hesoType: o.hesoType || null, bareType: 'red' }); };
  const lastTest = (bt) => runRushFxTest({ setup: () => { state.stRemaining = 4; if (bt && bt !== 'RESTART') DevForce.f2rev = true;
    const m = { isReserve: false, remSakibare: false, remPat: 'NORMAL' }; state.stLookaheadQueue = [0, 1, 2, 3].map(i => ({ ...m, hit: i === 3 && !!bt, bonusType: i === 3 && bt ? bt : null })); updateStatsUI(); } });
  const TEST = {
    f2_toggle: () => { setOn(!want); showToast(want ? '🆕 大幅アップデート ON' : '大幅アップデート OFF（今の画面）', 1700); },
    f2_win: () => { DevForce.f2chal = 'win'; direct('1500_RUSH'); },
    f2_red: () => { DevForce.f2chal = 'red'; direct('1500_RUSH'); },
    f2_rev: () => { DevForce.f2chal = 'rev'; direct('1500_RUSH'); },
    f2_lose: () => direct('1500_NORM'),
    f2_reach: () => reachTest({ titleColor: 'red', cutinColor: 'red' }),
    f2_pete: () => reachTest({ titleColor: "red", cutinColor: "red", badge: "鬼がかり予告", category: "鬼がかったやり方SP", title: "vs ペテルギウス", sub: "見えざる手を断ち切れ!!" }),
    f2_elsa: () => reachTest({ titleColor: "red", cutinColor: "red", badge: "鬼がかり予告", category: "鬼がかったやり方SP", title: "vs エルザ", sub: "運命のジャッジ!!" }),
    f2_ara: () => reachTest({ titleColor: "red", cutinColor: "red", badge: "抗えチャンス", category: "抗えSPリーチ", title: "死の運命に抗え", sub: "ボタン一撃で突破せよ!!" }),
    f2_rsel: () => { devReturnToNormal(); RushSelect.open("onigakari").then(() => devReturnToNormal()); },
    f2_sp: () => reachTest({ isPremier: true, titleColor: 'gold', cutinColor: 'gold', badge: '鬼がかってますね予告', category: '鬼がかったやり方SP', title: 'vs ウルガルム', sub: 'レム覚醒!! 運命の一撃!!', hesoType: '1500_RUSH' }),
    f2_go: () => runRushFxTest({ setup: () => { const t = setInterval(() => { clearInterval(t); readyGo('INIT_1500'); }, 950); } }),
    f2_gogold: () => runRushFxTest({ setup: () => { setTimeout(() => readyGo('BONUS_6000', { gold: true }), 950); } }),
    f2_last10: () => runRushFxTest({ setup: () => { state.stRemaining = 11; for (let i = 0; i < 16; i++) state.stLookaheadQueue.push({ hit: false, bonusType: null, isReserve: false, remSakibare: false, remPat: 'NORMAL' }); updateStatsUI(); } }),
    f2_last: () => lastTest(false), f2_last15: () => lastTest('BONUS_1500'), f2_last3: () => lastTest('BONUS_300'), f2_lastre: () => lastTest('RESTART'),
    f2_door: () => runRushFxTest({ setup: () => { window.__rushT0 = Date.now() - 2537000; state.rushDisp = 24300; state.rushNet = 22600; state.rushChains = 7; state.rush6000Count = 3; state.rush1500Count = 4; state.rush300Count = 1; setTimeout(() => { if (state.phase === 'RUSH') { stopAuto(); finishRush(null, false); } }, 600); } }),
    f2_6000: () => runRushFxTest({ hit: 'BONUS_6000', setup: () => { DevForce.surprise = 'ochi'; } })
  };
  function direct(heso) {      // リーチを飛ばして、当たりの瞬間から見る
    const c = DevForce.f2chal; devReturnToNormal(); DevForce.f2chal = c;
    const sc = buildNormalScenario({ isHit: true, hesoType: heso, bareType: 'red' }); Object.assign(sc, { isPremier: false, isWhale: false });
    setActiveScene('reach'); state.phase = 'REACH'; setControlMode('BUSY'); state.pendingReach = sc; resolveNormalReach();
  }
  function test(k) { promoTestMenu.classList.add('hidden'); if (k !== 'f2_toggle' && !want) showToast('大幅アップデートOFFの見た目です', 1500); TEST[k](); }

  return { on, lite, sync, setOn, preload, firstHit, challengeIn, challengeLabel, challengeWin, challengeLose, endChallenge, reach, title, cutin, readyGo, tension, lastSpin, lastStop, door, hit6000, clear, test };
})();
window.Fx2 = Fx2; Fx2.sync();
{ const put = () => { const n = document.getElementById('nfNorm'); if (!n) return setTimeout(put, 400); const k = document.createElement('div'); k.id = 'f2Art'; k.innerHTML = '<i></i>'; n.appendChild(k); }; put(); }
