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
  .f2-chal .lg { position:absolute; left:50%; top:12%; height:36%; max-width:88%; object-fit:contain; transform:translateX(-50%); }
  #universalBotanOverlay.f2-chal-ui { padding-top:36cqh; }
  #lcdFrame #reachTitle.f2-tl { line-height:0; filter:none !important; background:none !important; } #reachTitle.f2-tl img { display:block; margin:0 auto; width:84cqw; max-width:none; max-height:42cqh; object-fit:contain; }
  #reachTitle.f2-tl img[src*=aragae] { max-height:50cqh; } #lcdFrame #reachTitle.f2-tl img[src*=elsa] { width:62cqw; margin-top:-2cqh; } html.fx2, html.fx2 body { overflow-x:clip; }
  html.fx2 #scene-reach { position:absolute; inset:0; padding:0; } html.fx2 #lcdFrame.f2-sp #reachTitleBox { padding:0 !important; margin:9cqh 0 0; }
  .f2-hr { position:absolute; inset:0; z-index:57; overflow:hidden; background:rgba(0,0,0,.55); display:flex; align-items:center; justify-content:center; } .f2-hr .b { width:130%; flex:none; padding:10px 0; text-align:center; background:#12040a; border:solid #e9b640; border-width:3px 0; } .f2-hr .t { font-size:min(17cqw,72px); font-weight:900; line-height:1.15; white-space:nowrap; } .f2-hr i { position:absolute; inset:0; background:#fff; opacity:0; }
  html.fx2 #btnOniPush { width:46cqw; max-width:230px; } html.fx2 #reachBotanText { font-size:24px; } html.fx2 #lcdFrame.f2-sp #pushButtonArea { margin:auto 0 4cqh; }
  html.fx2 #btnUniBotanTap { width:46cqw; max-width:230px; }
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
  html.fx2 #fullscreenOverlay.fs-art:not(.fs-hero) { padding:10px 8px 26px; }
  html.fx2 #fullscreenOverlay.fs-art .fs-logo-img { animation:f2Slam .46s cubic-bezier(.2,.9,.25,1) .1s both, logoAlivePulse 1.6s ease-in-out .6s infinite; }
  html.fx2 .bonus-v-big { animation:f2Slam .42s cubic-bezier(.2,.9,.25,1) both, vBigPulse 1.8s ease-in-out .5s infinite; }
  /* 通常時：ほかの台と同じく、景色の上に大きな図柄をそのまま置く（箱・確率の札はなし） */
  html.fx2 #nfNorm { background:#0a0716; }
  html.fx2 #nfNorm img { display:none; }
#nfNorm .f2-bgl { display:none; } html.fx2 #nfNorm .f2-bgl { display:block; position:absolute; inset:-1%; background:50% 42%/cover no-repeat; } html.fx2 .nf-fire.f2 { animation:none !important; }
  html.fx2 #nfNorm::after { background:linear-gradient(180deg, rgba(5,2,14,.16), transparent 22%, transparent 74%, rgba(5,2,14,.24)); }
  html.fx2 #scene-normal { gap:0; }
  html.fx2 #scene-normal > div:first-child { gap:0; margin-top:3cqh; }
  html.fx2 #scene-normal .reel-box { flex:none; width:29cqw; height:34cqw; margin:0 .6cqw; background:none; border:0; box-shadow:none !important; border-radius:0; overflow:visible; }
  html.fx2 #scene-normal .normal-digit-img { width:104%; height:104%; max-width:none; filter:brightness(1.14) drop-shadow(0 0 2px #000) drop-shadow(0 5px 6px rgba(0,0,0,.6)); }
  html.fx2 #scene-normal .reel-tenpai .normal-digit-img { filter:drop-shadow(0 0 2px #fff) drop-shadow(0 0 12px #ffd24a); }
  html.fx2 #scene-normal > div:last-child { display:none; }
  html.fx2 #scene-normal #normalTitle { margin-top:2.5cqh; text-shadow:0 0 4px #000,0 2px 6px #000; }
  /* リーチ：題字は上、キャラは画面いっぱい、PUSHは下、図柄は左下に小さく */
  #f2Art { z-index:1; position:absolute; inset:0; opacity:0; background:#06020c center/cover no-repeat; }
  #f2Art { overflow:hidden; } #f2Art b { position:absolute; left:50%; top:50%; width:max(172cqw,132cqh); aspect-ratio:1; translate:-50% -50%; background:url(bg_uzu.webp) center/cover; } #f2Art.on b { animation:f2Uzu 36s linear infinite; } @keyframes f2Uzu { to { transform:rotate(-360deg); } }
  #f2Art.on { opacity:1; transition:opacity .16s; animation:f2Art 7s ease-out both; }
  @keyframes f2Art { from { transform:scale(1.12); } to { transform:scale(1); } }
  #f2Art i { position:absolute; left:-20%; right:-20%; bottom:-16%; height:84%; background:url(cut_rem.webp) center bottom/contain no-repeat; display:none; } #f2Art.rem i { display:block; }
  #f2Art.pete i { display:block; left:0; right:0; bottom:0; height:70%; background:var(--pt) 50% 50%/cover no-repeat; -webkit-mask-image:linear-gradient(transparent,#000 24%); mask-image:linear-gradient(transparent,#000 24%); }
  #f2Art::after { content:''; position:absolute; inset:0; background:linear-gradient(180deg, rgba(4,1,8,.2), transparent 30%, transparent 84%, rgba(4,1,8,.35) 100%); box-shadow:inset 0 0 70px 6px var(--f2a,transparent); }
  html.fx2 #lcdFrame.scn-reach.f2-sp #scene-reach { justify-content:flex-start; } html.fx2 #lcdFrame.f2-sp #reachSpCategory { display:none; }
  html.fx2 #lcdFrame.scn-reach.f2-sp #reachSub { margin-top:auto; font-size:12px; }
  html.fx2 #lcdFrame.scn-reach.f2-sp #nfNorm::after { background:none; } html.fx2 #lcdFrame.scn-reach.f2-uzu:not(.f2-sp) #nfNorm::after { background:linear-gradient(rgba(20,4,16,.1),rgba(20,4,16,.1)); }
  .f2-mini { z-index:17; inset:auto 5px 5px auto !important; width:22%; height:auto !important; display:flex; overflow:visible !important; } .f2-mini img { width:33.3%; aspect-ratio:3/4; object-fit:contain; filter:drop-shadow(0 2px 2px #000); }
  .f2-mini { transition:transform .26s cubic-bezier(.3,.8,.3,1); transform-origin:100% 100%; }
  .f2-mini.big { transform:translate(0, -27cqh) scale(3.95); }
  html.fx2 #lcdFrame.scn-reach:has(.f2-mini.big) #scene-reach { padding-top:44cqh; }
  #lcdFrame:not(.scn-reach) .f2-mini, #lcdFrame:not(.scn-reach) .f2-rl { display:none; }
  /* 先バレの後：左右のキャラ図柄がルーレットのように回って、テンパイ */
  /*   実機と同じ：1体が画面の半分。左右いっぱいに置き、1つの列に見えるのは1体だけ */
  .f2-rl { z-index:17; --cw:57cqw; --ch:92cqh; transition:opacity .16s; }
  .f2-rl.off { opacity:0; }
  .f2-rl .col { position:absolute; top:53%; width:var(--cw); height:0; } .f2-rl .col.l { left:-1cqw; } .f2-rl .col.r { right:-4cqw; }
  .f2-rl .st { position:absolute; left:0; top:calc(var(--ch) * -1.5); width:100%; will-change:transform; }
  .f2-rl .st img { display:block; width:100%; height:var(--ch); object-fit:contain; }
  .f2-rl .ok .st img:not(.hit) { visibility:hidden; }
  .f2-rl .big { position:absolute; left:50%; top:24cqw; width:46cqw; margin:-25cqw 0 0 -23cqw; opacity:0; filter:drop-shadow(0 0 2px #000) drop-shadow(0 4px 6px #000); }
  .f2-rl:not(.ten) .mid { opacity:0; }
  .f2-rl .mid { position:absolute; left:51.5%; top:53%; width:19cqw; height:21cqw; margin:-3cqw 0 0 -9.5cqw; object-fit:contain; filter:drop-shadow(0 0 2px #000) drop-shadow(0 3px 4px #000); }
  /* 初期画面（レム3・7・ラム5）と、7に昇格した時のエミリア */
  #f2Face { display:none; } html.fx2 #scene-normal:is(.f2-init, .f2-seven) #f2Face { display:block; position:absolute; inset:0; pointer-events:none; } html.fx2 #scene-normal:is(.f2-init, .f2-seven) .reel-box { visibility:hidden; }
  #f2Face img { position:absolute; object-fit:contain; } #f2Face :is(.a, .b) { width:57cqw; top:53%; transform:translateY(-50%); } #f2Face .a { left:-1cqw; } #f2Face .b { right:-4cqw; }
  #f2Face .c { width:24cqw; left:39.5cqw; top:53%; transform:translateY(-16%); } html.fx2 #lcdFrame:has(.f2-seven) .fx-niziiro-bg { opacity:1 !important; filter:none; } html.fx2 #lcdFrame:has(.f2-seven) .fx-niziiro-bg + div { display:none; } #f2Face .s7 { width:37cqw; top:50%; transform:translateY(-50%); filter:drop-shadow(0 0 2px #000) drop-shadow(0 4px 6px #000); } #f2Face .s7:nth-child(1) { left:-2.4cqw; } #f2Face .s7:nth-child(2) { left:29.1cqw; } #f2Face .s7:nth-child(3) { left:60.6cqw; }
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
  /* プレミアの文字と全画面：止まった1枚にして、毎コマ描き直さない。全画面の間は、うしろの台を描かない */
  html.fx2 .pz .sh { display:none; } html.fx2 .pz .f { animation:none; } html.fx2 .pz .o3 { filter:none; }
  html.fx2 :is(.nf-fbig, .nf-ftxt, .nf-fimg, .rw-num) { will-change:transform; }
  html.fx2 body:is([data-nffs="1"], [data-fullcover="1"]) :is(#cabinetShell, #softSparkleCanvas, #ambientBgLayer) { visibility:hidden !important; }
  html.fx2 :is(.sp-pf, .sp-rbframe, .sp-rbglow, .sp-sparkle, .sp-imgstars, .sp-sweep, .sp-burst) { display:none !important; }
  html.fx2 div:has(> img.sp-feather), html.fx2 img.sp-feather, html.fx2 :is(#fsLogoImg, .global-rainbow-burst) { filter:none !important; }
  html.fx2 #lcdFrame:has(.sp-full, .f2-wk, .f2-get, .art-hero) :is(#stageBgCanvas, #stageFxLayer) { visibility:hidden; }
  /* RUSHジャッジ失敗のリザルト */
  .f2-total { position:absolute; inset:0; z-index:41; overflow:hidden; background:#9ec3e6; pointer-events:none; container-type:size; } .f2-total img { max-width:none; max-height:none; }
  .f2-total .sc { position:absolute; inset:0; } .f2-total .bg { position:absolute; inset:0; width:100%; height:100%; object-fit:cover; object-position:50% 40%; will-change:transform,opacity; } .f2-total .bg.rm { object-position:50% 100%; }
  .f2-total .tt { position:absolute; left:12%; right:2%; bottom:5%; } .f2-total .t { display:block; height:7.5cqh; margin:0 0 .5cqh 2%; } .f2-total .n { display:flex; align-items:flex-end; justify-content:center; will-change:transform; } .f2-total .n img { height:16.5cqh; } .f2-total .n .p { height:8.5cqh; margin-left:1cqw; }
  .f2-total .la { position:absolute; inset:0; width:100%; height:100%; }
  .f2-total .wh { position:absolute; inset:0; background:#fff; opacity:0; }
  /* ウルガルムとの対決 */
  html.fx2 #f2Art.urga i { display:block; left:0; right:0; bottom:0; top:0; height:100%; background:url(urga_tate.webp) 50% 60%/cover no-repeat; }
  /* Re:Start */
  .f2-re { position:absolute; inset:0; z-index:38; overflow:hidden; background:#000; pointer-events:none; } .f2-re:has(.w) { background:#000 url(re_mono.webp) center/cover; }
  .f2-re .w { position:absolute; inset:0; background:#fff3c4; z-index:1; } .f2-re .lg { position:absolute; left:50%; top:52%; width:95%; max-width:none; transform:translate(-50%,-50%); z-index:2; will-change:transform; }
  .f2-re .mk { position:absolute; inset:0; } .f2-re .mk i { position:absolute; left:0; right:0; top:0; height:900%; background:url(re_maki.webp) 0 0/100% 100%; will-change:transform; }
  /* ペテルギウスとの対決：縦長の絵を液晶いっぱいに */
  /* 「絶望」の渦：エルザと、絶望に抗え */
  #f2Art:is(.elsa, .ara) b { background-image:url(zetsu.webp); } #f2Art.on:is(.elsa, .ara) b { animation-duration:16s; } #f2Art.ara b { width:max(150cqw,112cqh); }
  html.fx2 #f2Art.elsa i { display:block; left:-2%; right:-2%; top:24%; bottom:auto; height:auto; aspect-ratio:760/740; background:url(elsa_uzu.webp) center/100% 100% no-repeat; }
  /* 鬼がかりの金枠：窓は 左7.6% 右12.8% 上27.6% 下27.6% */
  .f2-waku { position:absolute; inset:0; z-index:15; pointer-events:none; will-change:transform; } .f2-waku img { position:absolute; inset:0; width:100%; height:100%; }
  #lcdFrame:not(.scn-reach) .f2-waku { display:none; }
  html.fx2 #lcdFrame.f2-wk #f2Art i { left:6%; right:11%; top:26%; bottom:auto; height:48%; aspect-ratio:auto; } html.fx2 #lcdFrame.f2-wk #f2Art.elsa i { background:url(elsa_sp.webp) 30% 50%/cover no-repeat; } html.fx2 #lcdFrame.f2-wk #f2Art.pete i { background-position:50% 72%; } html.fx2 #lcdFrame.f2-wk #f2Art.urga i { background-position:50% 66%; }
  html.fx2 #lcdFrame.f2-wk #reachTitleBox { visibility:hidden; } #lcdFrame.f2-wk #f2Art::after { background:none; }
  #lcdFrame.f2-wk .f2-mini { left:9%; right:13%; width:auto; inset:27.5% 13% auto 9% !important; justify-content:space-between; transition:none; } #lcdFrame.f2-wk .f2-mini img { width:19%; } #lcdFrame.f2-wk .f2-mini img:nth-child(2) { visibility:hidden; }
  html.fx2 #f2Art.pete i { height:100%; top:0; background:url(pete_tate.webp) 50% 100%/cover no-repeat; -webkit-mask-image:none; mask-image:none; }
  .f2-hibi { position:absolute; inset:0; overflow:hidden; pointer-events:none; }
  .f2-hibi i { position:absolute; background:url(hibi.webp) center/100% 100%; will-change:transform,opacity; }
  /* RUSHジャッジ成功 */
  #btnPush .sbg { position:absolute; inset:0; pointer-events:none; will-change:opacity; }
  #btnPush.sb-buru { animation:sbBuru .07s linear infinite !important; } @keyframes sbBuru { 0%,100% { transform:translate(-3px,1px) rotate(-2deg); } 50% { transform:translate(3px,-1px) rotate(2deg); } }
  .f2-land { position:absolute; inset:0; z-index:32; overflow:hidden; } .f2-land img { width:100%; height:100%; max-width:none; object-fit:cover; will-change:transform; } .f2-land i { position:absolute; inset:0; background:#fff; } html.fx2 #lcdFrame:has(.f2-land) :is(#stageBgCanvas, #stageFxLayer) { visibility:hidden; }
  .f2-ku { position:absolute; inset:0; z-index:3; overflow:hidden; } .f2-ku img { display:block; max-width:none; max-height:none; } .f2-ku .k3 { position:absolute; left:0; top:0; width:100%; height:300%; will-change:transform; } .f2-ku .k3 img { width:100%; height:33.3334%; } .f2-ku .fl { transform:scaleY(-1); } .f2-ku .ks { position:absolute; left:10.4%; top:0; width:49.8%; height:59.9%; will-change:transform; }
  .f2-get { position:absolute; inset:0; z-index:40; overflow:hidden; background:#140600; pointer-events:none; }
  .f2-get img { max-width:none; max-height:none; } .f2-get .cv { width:100%; height:100%; object-fit:cover; } .f2-get .em { position:relative; width:112%; } .f2-get .rd { position:absolute; inset:0; width:100%; height:100%; object-fit:cover; } .f2-get .rm { width:100%; height:100%; object-fit:cover; object-position:50% 20%; background:url(gold_bg.jpg) center/cover; }
  .f2-get .g1 { width:93%; margin:0 0 0 8%; display:inline-block; }
  .f2-get .lt { position:absolute; left:50%; top:50%; width:86%; aspect-ratio:420/520; background:url(get_lt2.webp) calc(var(--i)*33.333%) 50%/400% 100% no-repeat; }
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
  html.fx2 #cabinetShell { --fh:clamp(430px, calc(100dvh - 158px), 940px); --fw:min(101vw, 680px, calc(var(--fh) * .79)); width:var(--fw); max-width:none; height:min(var(--fh), calc(var(--fw) * 1.401)); margin:0 0 0 calc(50% - var(--fw) / 2); display:block; border:0; border-radius:0; background:#000; box-shadow:none; }
  html.fx2 #f2Cab { display:block; position:absolute; inset:0; z-index:36; pointer-events:none; } #f2Cab img { position:absolute; inset:0; width:100%; height:100%; } #f2Cab .l { opacity:0; transition:opacity .16s; }
  html.fx2 #yakumonoRail { position:absolute; inset:0 0 auto 0; height:13%; background:none; border:0; z-index:40; } html.fx2 #yakumonoLogoImg { width:calc(var(--fw) * .5); height:calc(var(--fw) * .268); } html.fx2 #yakumonoLogoWrap #yakumonoLogoImg { filter:none; opacity:0; } html.fx2 #yakumonoLogoWrap.yakumono-off { filter:none; opacity:1; } #f2Logo { display:none; } html.fx2 #f2Logo { display:block; position:absolute; left:50%; top:50%; width:calc(var(--fw) * .5325); height:calc(var(--fw) * .2928); transform:translate(-50%,-50%); } #f2Logo img { position:absolute; inset:0; width:100%; height:100%; opacity:0; transition:opacity .14s; } #f2Logo.off { opacity:.25; } html.fx2 #logoPocketShadow { display:none; } html.fx2 #yakumonoRail::before { display:none; }
  html.fx2 #lcdBox { position:absolute; left:8.59%; top:14.04%; width:82.7%; height:77.8%; container-type:size; border:0; border-radius:0; } html.fx2 #lcdFrame { border-radius:0; }
  html.fx2 #lcdBox::before, html.fx2 #lcdBox::after { display:none; }
  html.fx2 #reserveBar { display:none; }      /* 保留の丸は画面に出さない（中の抽選はそのまま） */
  html.fx2 #railHud { top:132%; right:10.4%; transform:none; }
  html.fx2 #cabinetShell.cabinet-red-glow #f2Cab .red, html.fx2 #cabinetShell.cabinet-gold-glow #f2Cab .gold, html.fx2 #cabinetShell.cabinet-rem-glow #f2Cab .blue { opacity:1; }
  html.fx2 #cabinetShell.cabinet-rainbow-glow #f2Cab .rb { opacity:1; animation:f2Lamp .7s ease-in-out infinite alternate; } @keyframes f2Lamp { from { opacity:.72; } to { opacity:1; } }
  html.fx2 #cabinetShell:has(.f2-chal) #f2Cab .l { opacity:0; animation:none; } html.fx2 #cabinetShell:has(.f2-chal:not(.red)) #f2Cab .purple, html.fx2 #cabinetShell:has(.f2-chal.red) #f2Cab .red { opacity:1; }     /* 虹は当たった時だけ */
  html.fx2 #cabinetShell[data-lc] #f2Cab .l { opacity:0; animation:none; } html.fx2 #cabinetShell[data-lc=purple] #f2Cab .purple, html.fx2 #cabinetShell[data-lc=blue] #f2Cab .blue, html.fx2 #cabinetShell[data-lc=red] #f2Cab .red, html.fx2 #cabinetShell[data-lc=gold] #f2Cab .gold { opacity:1; } html.fx2 #cabinetShell[data-lc=rainbow] #f2Cab .rb { opacity:1; animation:f2Lamp .7s ease-in-out infinite alternate; }     /* ランプ＝ロゴ役物と同じ色 */
  html.fx2 #cabinetShell.cabinet-blackout #f2Cab { filter:brightness(.22); }
  .f2-rip { position:absolute; inset:0; z-index:90; overflow:hidden; background:#050308; pointer-events:none; } .f2-rip img { max-width:none; max-height:none; }
  .f2-rip .bk { position:absolute; inset:0; overflow:hidden; } .f2-rip .nz { position:absolute; left:0; top:50%; height:100%; width:auto; filter:brightness(1.15) saturate(1.15); }
   .f2-rip .hn { position:absolute; left:50%; top:49.5%; width:190%; aspect-ratio:1100/620; transform-origin:69.1% 50%; transform:translate(-50%,-50%); opacity:0; z-index:5; } .f2-rip .hn img { position:absolute; left:0; top:0; width:100%; transform-origin:69.1% 50%; } .f2-rip .ob { position:absolute; left:69.1%; top:50%; aspect-ratio:1; opacity:0; background:url(kiri_hahen.webp) 0 0/600% 100%; will-change:transform; }
  .f2-rip .rd { position:absolute; inset:0; opacity:0; background:#ff1038; mix-blend-mode:multiply; } .f2-rip .nv { position:absolute; inset:0; opacity:0; z-index:4; background:#fff; mix-blend-mode:difference; } .f2-rip .hn { will-change:transform; }
  .f2-rip.wm { opacity:.002; } .f2-rip.wm :is(.hn, .sl, .ob) { opacity:1 !important; visibility:visible !important; }
  .f2-rip .ed { position:absolute; left:-20%; top:-10%; width:140%; height:120%; background:url(niziiro.jpg) 50% 50%/cover; will-change:transform; } .f2-rip .hn .ms { left:42.7%; top:28.5%; width:38.9%; transform-origin:67.8% 50%; }
  .f2-rip.st .hb { opacity:.8; }
  .f2-rip .g { position:absolute; inset:0; transform-origin:100% 47%; will-change:transform; } .f2-rip .g > * { position:absolute; inset:0; } .f2-rip .p { background:#000; overflow:hidden; isolation:isolate; }
  .f2-rip .cp { position:absolute !important; inset:0 !important; width:100%; height:100%; } .f2-rip .cp, .f2-rip .cp *, .f2-rip .cn, .f2-rip .cn * { animation:none !important; transition:none !important; will-change:auto !important; } .f2-rip .fs, .f2-rip .hb { position:absolute; inset:0; width:100%; height:100%; object-fit:cover; } .f2-rip .hb { mix-blend-mode:screen; opacity:0; z-index:2; }
   .f2-rip .w { z-index:7; position:absolute; inset:0; background:#fff; opacity:0; }
  .f2-rip.br .bk { visibility:hidden; } .f2-rip.br .nz { left:50%; } .f2-rip.br.go .bk { visibility:visible; } .f2-rip .bd, .f2-rip .bd .p { position:absolute; inset:0; }
  .f2-rip .ym { position:absolute; left:-30%; width:160%; aspect-ratio:900/620; z-index:4; will-change:transform; } .f2-rip .ym img { display:block; width:100%; height:100%; } .f2-rip .ym.a { top:-21%; transform:translateY(-62%); } .f2-rip .ym.b { bottom:-21%; transform:translateY(62%); } .f2-rip .ym::before { content:''; position:absolute; left:0; right:0; height:40%; background:#08010c; } .f2-rip .ym.a::before { bottom:99%; } .f2-rip .ym.b::before { top:99%; }
  .f2-rip .sl { position:absolute; width:15%; height:54%; z-index:3; opacity:0; will-change:transform; } .f2-rip .dm { position:absolute; inset:0; z-index:2; opacity:0; background:#0a0710; }
  .f2-tt { z-index:60; } .f2-tt > * { position:absolute; inset:0; } .f2-tt img { display:block; max-width:none; max-height:none; } .f2-tt .dk { background:#000; opacity:0; } .f2-tt .lt { left:50%; top:0; right:auto; bottom:auto; width:120%; filter:hue-rotate(60deg) saturate(.5) brightness(1.3); } .f2-tt .w { background:#fff; z-index:30; } .f2-tt .pg { z-index:5; overflow:hidden; } .f2-tt .cv, .f2-tt .rm { width:100%; height:100%; object-fit:cover; }
  .f2-tt .re { z-index:6; } .f2-tt .re img { position:absolute; right:-16%; top:12%; height:88%; } .f2-tt .tl { z-index:8; } .f2-tt .tl img { position:absolute; left:3%; bottom:9%; width:94%; }
  .f2-tt .n3 { z-index:10; inset:auto; width:48%; aspect-ratio:212/220; } .f2-tt .n3 img { position:absolute; inset:0; width:100%; height:100%; } .f2-tt .n3 .h { inset:-38%; width:176%; height:176%; object-fit:cover; mix-blend-mode:screen; -webkit-mask:radial-gradient(#000 30%,transparent 68%); mask:radial-gradient(#000 30%,transparent 68%); } .f2-tt .n3.r { right:0; top:14%; } .f2-tt .n3.l { left:0; top:14%; } .f2-tt .n3.c { left:22%; top:46%; width:56%; z-index:11; }
  #f2Mini { display:none; } html.fx2 #f2Mini { display:block; position:absolute; inset:0; z-index:41; pointer-events:none; --r:max(0px, calc((var(--fw) - 100vw) / 2)); } #f2Mini img { position:absolute; }
  #f2Mini .lp { right:calc(var(--r) + 3px); top:17.2%; width:25px; border-radius:3px; border:1px solid rgba(235,245,255,.75); filter:brightness(.42) saturate(.55); transition:filter .12s; }
  #cabinetShell:is(.mini-lit, .cabinet-rainbow-glow):not(:has(.f2-chal, .f2-total)) #f2Mini .lp { filter:brightness(1.18) saturate(1.15) drop-shadow(0 0 4px #fff) drop-shadow(0 0 9px #62d0ff); }
  #cabinetShell.mini-lit #f2Mini .lp { animation:f2MiniOn .5s cubic-bezier(.2,1.4,.4,1); } @keyframes f2MiniOn { 0% { scale:1; } 35% { scale:1.5; } 100% { scale:1; } }
  #f2Mini .pr { right:var(--r); bottom:0; width:47px; transform-origin:50% 96%; filter:none; }
  html.fx2 #cabinetShell.cabinet-blackout #f2Mini { filter:brightness(.25); }
  html.fx2 body:is([data-wed="1"], [data-nffs="1"]) #f2Mini { opacity:0; }     /* 画面まるごとの演出だけ。液晶の演出では消さない */
  /* ---- レムの役物：液晶の左にいつも居る。ふだんは少し引っ込み、光る・揺れる合図の時に身を乗り出す */
  html.fx2 #cabinetShell #railRem { --in:-20%; left:max(0px, calc((var(--fw) - 100vw) / 2)); top:30%; bottom:auto; height:61%; width:auto; aspect-ratio:268/1150; z-index:42; opacity:1 !important; translate:var(--in) 0; transform-origin:0 100%; filter:drop-shadow(3px 2px 5px rgba(0,0,0,.6)); }
  @media (min-width:481px) { html.fx2 #cabinetShell #railRem { --in:0%; } }
  html.fx2 #railRemSlot { -webkit-mask-image:none; mask-image:none; overflow:visible; } html.fx2 #railRemSlot #railRemImg { display:none; } #railRemSlot .f2y { display:none; } html.fx2 #railRemSlot .f2y { display:block; width:100%; height:100%; }
  html.fx2 #cabinetRemGlow { inset:0; z-index:1; border-radius:0; filter:none; animation:none; opacity:0; mix-blend-mode:color; background:none; transition:opacity .16s; -webkit-mask:url(rem_yaku.webp) 0 0/100% 100% no-repeat; mask:url(rem_yaku.webp) 0 0/100% 100% no-repeat; }
  /* 実機と同じく、筐体のランプと同じ色に光る */
  html.fx2 #cabinetShell[data-lc=gold] #cabinetRemGlow { opacity:.2; background:#ffc62e; } html.fx2 #cabinetShell[data-lc=red] #cabinetRemGlow { opacity:.3; background:#ff1f3a; } html.fx2 #cabinetShell[data-lc=blue] #cabinetRemGlow { opacity:.3; background:#35c6ff; } html.fx2 #cabinetShell[data-lc=purple] #cabinetRemGlow { opacity:.28; background:#b25cff; }
  html.fx2 #cabinetShell[data-lc=rainbow] #cabinetRemGlow { opacity:.32; background:linear-gradient(172deg,#3de08a,#27c9d8 26%,#4a8cff 46%,#c05cf0 66%,#ffb03a 88%); }
  html.fx2 #cabinetShell:has(.rem-glow-strobe) #railRem .f2y { animation:f2Blink .36s steps(2) infinite; } @keyframes f2Blink { from { filter:brightness(1); } to { filter:brightness(1.45); } }
  html.fx2 #cabinetShell:is(.iwakan-rempuru, :has(.rem-glow-strobe)) #railRem { animation:f2Pop 1.1s cubic-bezier(.3,.9,.3,1) both; }
  @keyframes f2Pop { 0%,100% { translate:var(--in) 0; } 14% { translate:4% 0; } 20%,76% { translate:0% 0; } }
  html.fx2 #cabinetShell.rail-rem-off #railRem { filter:brightness(0) drop-shadow(0 0 5px #7fd4ff); } html.fx2 #cabinetShell.cabinet-blackout #railRem { filter:brightness(.2); }
  html.fx2 #cabinetShell #yakumonoRail:has(.yakumono-dropped) { z-index:43; }      /* 落ちてきたロゴは、左のレムより手前 */
  html.fx2 body:is([data-wed="1"], [data-nffs="1"]) #cabinetShell #railRem { opacity:0 !important; }
  /* ---- RUSH中の表示：左上 RUSH×、右上 残りと RUSH TIME、左下 出玉（実機と同じ数字） */
  .f2n { display:none; } html.fx2 .f2n { display:inline-flex; } html.fx2 :is(#rhN, #rhD, #rushHudPlate small) { display:none; }
  html.fx2 #rushHudPlate { inset:0; padding:0; background:none; border:0; box-shadow:none; border-radius:0; }
  html.fx2 #rushHudPlate > div { position:absolute; left:3cqw; margin:0; display:flex; align-items:center; filter:drop-shadow(0 1px 2px #000); }
  html.fx2 #rushHudPlate .t { left:1cqw; top:1cqw; width:21cqw; aspect-ratio:211/84; font-size:0; background:url(hd_rush.webp) center/contain no-repeat; }
  html.fx2 #rushHudPlate .n { top:9.5cqw; } html.fx2 #rushHudPlate .n::before { content:''; width:5cqw; aspect-ratio:1; margin-right:1px; background:url(hd_x.webp) center/contain no-repeat; }
  html.fx2 #rushHudPlate .d { top:19cqw; font-size:0; } html.fx2 #rushHudPlate .d::after { content:''; width:5.6cqw; aspect-ratio:69/90; margin:1cqw 0 0 .5cqw; background:url(hd_pt.webp) center/contain no-repeat; }
  /* 数字は1枚の帯の絵をずらして出す：絵の入れ替えが無いので、消えない・横にずれない */
  .f2-ans { position:absolute; left:50%; bottom:1.5%; translate:-50% 0; z-index:46; max-width:86%; padding:3px 12px 4px; border-radius:7px; background:rgba(0,0,0,.86); border:1px solid rgba(251,191,36,.75); color:#fffbeb; font-size:14px; font-weight:900; white-space:nowrap; pointer-events:none; }
  html.fx2 #cabinetShell:has(.f2-rs, .sp-full, .v9-layer[data-cover], #fullscreenOverlay.fs-art:not(.hidden)) #rushMetaHud { visibility:hidden; }
  /* 重い描き方をやめる：図柄のぼかし・色ずれ・何重もの影 */
  @keyframes f2Reel { 0%, 100% { transform:translateY(-10px) scaleY(1.14); } 50% { transform:translateY(10px) scaleY(1.18); } } html.fx2 .oni-reel-spin { animation-name:f2Reel; } html.fx2 .fx-rgb-glitch { animation:none !important; }
  html.fx2 .bg-gold-wagara { background-attachment:scroll; }
  html.fx2 .rem-img-lit, html.fx2 .rem-img-rainbow, html.fx2 .rem-img-strobe { filter:brightness(1.25) saturate(1.35) drop-shadow(0 0 14px rgba(56,189,248,.95)) !important; } html.fx2 .rem-img-rainbow { animation:f2RemP .7s ease-in-out infinite alternate !important; } html.fx2 .rem-img-strobe { animation:f2RemP .36s steps(2) infinite !important; }
  @keyframes f2RemP { from { opacity:1; } to { opacity:.72; } } @keyframes f2RemW { from { opacity:.32; transform:scale(.97); } to { opacity:1; transform:scale(1.03); } } html.fx2 .rem-img-slow { animation-name:f2RemW !important; filter:brightness(1.1) saturate(1.3); }
  html.fx2-res #btnCloseResult:not(.kaworu-rainbow) { background:linear-gradient(#3a2a10,#140c04); border:2px solid #d9a63a; color:#ffe9a8; } html.fx2-res #resSummaryText { font-family:'Noto Sans JP',sans-serif; font-weight:900; }
  html.fx2 #fullscreenOverlay.fs-art #fsIwakanAns { top:73% !important; }
  .f2-rvn { display:inline-flex; filter:drop-shadow(0 4px 8px rgba(0,0,0,.7)); } html.fx2 #cabinetShell:has(.f2-gen) #rushMetaHud { visibility:hidden; }
  .f2-sp1 { display:inline-block; flex:none; height:var(--h); width:calc(var(--h) * var(--r)); margin:0 calc(var(--h) * -.035); background-size:1000% 100%; background-position:calc(var(--n) * 100% / 9) 0; background-repeat:no-repeat; }
  .f2-sp1.pd { --r:.87; margin:0 calc(var(--h) * -.07); background-image:url(sp_pd.webp); }
  html.fx2.f2-br #rushHudPlate .n::before { background-image:url(hd_x_p.webp); } html.fx2.f2-br #rushHudPlate .d::after { width:7.6cqw; aspect-ratio:117/90; background-image:url(hd_pt_p.webp); } html.f2-br .f2n:is(.red, .cyan) { filter:none; }
  .f2-cnt .s6 { height:46px; width:auto; max-width:none; margin-left:-2px; }
  .f2-sp1.gt { --r:.703; background-image:url(sp_gt.webp); } .f2-sp1.gb { --r:.922; margin:0 calc(var(--h) * -.08); background-image:url(sp_gb.webp); } .f2-sp1.gd { --r:.781; margin:0 calc(var(--h) * -.07); background-image:url(sp_gd.webp); } .f2-sp1.rd { --r:.797; background-image:url(sp_rd.webp); }
  html.fx2 #rushMetaHud > [title^="残保留"] { display:none; }
  html.fx2 .lamp-ripple { display:none; } html.fx2 #oniRushStage > .relative { translate:0 -4%; }
  html.fx2 #railHud { max-width:none; margin-top:22px; } html.fx2 #railHud .rush-meta-pill { background:none; border:0; box-shadow:none; padding:0; align-items:center; gap:3px; } html.fx2 #railHud .rush-meta-pill > span:not(.f2n) { font-size:12px; color:#f0dcff; -webkit-text-stroke:3px #1b0630; paint-order:stroke fill; }
  html.fx2 #hudRushRemain { display:none; } .f2n.fade { opacity:0; transition:opacity .2s; } .f2n.red { filter:hue-rotate(115deg) saturate(1.5); } .f2n.cyan { filter:hue-rotate(-50deg) brightness(1.3); }
  #f2Time { display:none; } html.fx2 #f2Time { display:flex; align-items:center; filter:drop-shadow(0 1px 2px #000); } #f2Time .lb { height:17px; margin-right:4px; } #f2Time .cl { height:14px; margin:0 -1px; } #f2Time > span { display:inline-flex; }
  .f2-cnt span { display:inline-flex; } .f2-cnt { z-index:61; inset:auto 0 3% 0 !important; height:auto !important; display:flex; align-items:flex-end; justify-content:center; overflow:visible !important; } .f2-cnt i { font:italic 900 40px/1 'Noto Sans JP',sans-serif; color:#ffe066; -webkit-text-stroke:5px #3a0a00; paint-order:stroke fill; margin:0 2px; }
  /* 余計な文字を出さない：絵・色・図柄・音だけで分かるようにする（押す合図と、操作の案内だけ残す） */
  html.fx2 #reachYokokuBadge, html.fx2 #reachStepBadge, html.fx2 #reachSpCategory, html.fx2 #reachSub, html.fx2 #pushHintText, html.fx2 #normalTitle, html.fx2 #normalSub:not(.f2-keep),
  html.fx2 #lcdFrame:not(.aya-bonus) #bonusSubLabel, html.fx2 #lcdFrame:not(.aya-bonus) #bonusDesc, html.fx2 #lcdFrame:not(.aya-bonus) #fsSub, html.fx2 #lcdFrame:not(.aya-bonus) #fsExtra, html.fx2 .f2-chal-ui #uniBotanLabel { display:none !important; }
  html.fx2 #uniBotanHint:not(.hidden) { font-size:0; text-shadow:none; } html.fx2 #uniBotanHint::before { content:'PUSH!!'; font:italic 900 34px/1 'Noto Sans JP',sans-serif; letter-spacing:.02em; background:linear-gradient(180deg,#fff 8%,#ffe98a 40%,#ff9d00 58%,#fff3b0 68%,#ff5a00 96%); -webkit-background-clip:text; background-clip:text; -webkit-text-fill-color:transparent; filter:drop-shadow(0 0 1px #3a0a00) drop-shadow(0 0 2px #3a0a00) drop-shadow(0 3px 3px #000); }
  html.fx2 #lcdFrame:not(.aya-bonus) .v-art > #bonusMainTitle { translate:0 -14px; }
  /* 明るさ：絵の上に重ねていた黒い幕を外し、図柄・V・数字を明るく（暗転の演出は別の仕組みなので、そのまま効く） */
  html.fx2 #lcdFrame:not(.aya-bonus) .art-vig, html.fx2 #oniHaikeiScrim, html.fx2 .nf-shade { display:none; }
  html.fx2 .nf-vig { opacity:.45; } html.fx2 #oniRushStage.nf-on #nfOni { background:radial-gradient(ellipse at 50% 72%, #8a5200 0%, #4a2800 52%, #1d0e00 100%); } html.fx2:not(.fx-classic) .nf-kanji { opacity:1; }
  html.fx2 #lcdFrame:not(.aya-bonus) .v-art > #bonusLogoWrap #bonusLogoImg { filter:brightness(1.18) drop-shadow(0 4px 7px rgba(0,0,0,.6)); } html.fx2 #lcdFrame:not(.aya-bonus) .art-bg:not(.art-rb) { filter:brightness(1.2); }
  html.fx2 #oniRushStage .oni-digit-img, html.fx2 #oniRushStage .oni-digit-slot.oni-digit-zero .oni-digit-img { filter:brightness(1.16) drop-shadow(0 0 2px #000) drop-shadow(0 5px 7px rgba(0,0,0,.7)); }
  html.fx2 #lcdFrame #reachTitle.f2-tl img { filter:brightness(1.18); }
  html.fx2 .f2-rl .st img, html.fx2 #f2Face img { filter:brightness(1.08); } html.fx2 #nfNorm .f2-bgl { filter:brightness(1.08); }
  /* 縦長に作り直した絵：液晶いっぱい */
  .sp-full div:has(> img.sp-feather) { width:100%; height:100%; } .sp-full img.sp-feather { width:100%; height:100%; max-height:none !important; object-fit:cover; object-position:50% 100%; filter:none !important; -webkit-mask-image:none; mask-image:none; }
  .sp-full > :not(:has(img.sp-feather)) { display:none !important; }      /* 絵の中に光も虹もあるので、上に重ねていたキラキラと枠は出さない */
  html.fx2 #cabinetShell:has(.f2-seven) #premiaFrameOverlay, html.fx2 #cabinetShell:has(.sp-full, .f2-get) :is(#premiaFrameOverlay, #railHud, #rushHudPlate), .sp-full .sp-imgstars { display:none !important; }

  html.fx2 #lcdFrame:has(#fullscreenOverlay:not(.hidden) .art-hero) .f2-cnt { display:none !important; }
  html.fx2 #lcdFrame:has(.sp-full) div:has(> .sp-btn-img) { bottom:1.5% !important; width:35% !important; }
  /* 鬼がかってますね：液晶いっぱい */
  html.fx2 #lcdOnigakariOverlay:has(#cutinFrameBox) { padding:0; } html.fx2 #lcdOnigakariOverlay > :has(> #cutinFrameBox) { position:absolute; inset:0; padding:0; }
  html.fx2 #cutinFrameBox img { object-position:50% 100%; } html.fx2 #cutinFrameBox { height:100%; aspect-ratio:auto; border:0; border-radius:0; } html.fx2 #cutinCapText { display:none; }
  /* 違和感の答え合わせと「これから脳が震える…」：液晶のいちばん下。数字や残り回数に重ねない */
  html.fx2 #subtleWhisperSlot { top:auto; right:auto; bottom:-11px; left:0; width:max-content; margin:0 auto; right:0; max-width:80%; padding:3px 12px 4px; text-align:center; background:rgba(0,0,0,.82); box-shadow:none; }
  /* RUSH中のV画面：個数も数字の絵で。300と1500は金、上乗せで止まらない時だけ虹（昇格前も本物と同じ色） */
  html.fx2 #lcdFrame:not(.aya-bonus) .v-art > #bonusMainTitle { display:block; position:relative; z-index:6; } html.fx2 #lcdFrame:not(.aya-bonus) .v-art::after { display:none; }
  html.fx2 .v-art > #bonusLogoWrap .bonus-v-big { max-height:57cqh; }
  html.fx2 #bonusMainTitle .f2-dg img { filter:brightness(1.15) drop-shadow(0 4px 5px rgba(0,0,0,.8)); }
  html.fx2-door #res6000Cell, html.fx2-door #res1500Cell { display:none; }
  /* 白鯨攻略戦（3000）：盤面の上に液晶と同じ大きさの台紙（.wh-in＝3:4）を敷き、白鯨・砲・ボタンを別々に動かす */
  .wh-bg { position:absolute; inset:0; z-index:44; overflow:hidden; background:#02060d; } .wh-fg { position:absolute; inset:0; z-index:58; pointer-events:none; }
  .wh-in { position:absolute; left:50%; top:50%; translate:-50% -50%; } .wh-in > * { position:absolute; } .wh-in img { position:absolute; inset:0; width:100%; height:100%; max-width:none; max-height:none; -webkit-user-drag:none; }
  .wh-in .full { inset:-3%; } .wh-btn { pointer-events:auto; touch-action:none; cursor:pointer; } .wh-btn::after { content:''; position:absolute; inset:-60% -14% -14%; }
  .wh-btn .gl { position:absolute; left:16%; top:2%; width:64%; height:56%; border-radius:50%; background:#fff; opacity:0; }
  .wh-gg { height:3.2%; border-radius:9px; background:rgba(0,0,0,.72); box-shadow:0 0 0 2px #ffe08a, 0 0 0 4px rgba(0,0,0,.7); overflow:hidden; } .wh-gg i { position:absolute; inset:2px; border-radius:7px; background:linear-gradient(#fff6c8,#ffb01f 55%,#ff5a1f); transform-origin:0 50%; transform:scaleX(0); }
  html.fx2 #cabinetShell:has(.wh-bg) #premiaFrameOverlay { display:none !important; }
  /* 終了画面：実機と同じ並び（TOTAL → RUSH TIME → RUSH × 回数 → 6000 × 回数） */
  html.fx2-res #resultModal > div { background:radial-gradient(ellipse at 50% 42%,rgba(4,2,10,.5),rgba(4,2,10,.12) 75%); border-color:transparent; box-shadow:none; padding:8px 4px; max-width:440px; }
  html.fx2-res #resultModal > div > :not(#f2Break):not(#resRank):not(#resSummaryText):not(#btnCloseResult) { display:none; }
  html.fx2-res #f2Break { display:block; margin:0 0 8px; font-family:'Noto Sans JP',sans-serif; color:#fff; font-weight:900; }
  html.fx2-res #f2Break > div { background:none; border:0; padding:0; }
  html.fx2-res #f2Break .tt { font-size:22px; letter-spacing:.06em; text-align:left; padding-left:8px; -webkit-text-stroke:5px #1b0630; paint-order:stroke fill; color:#d8b4fe; } html.fx2-res #f2Break .tt img { height:46px; display:block; }
  .f2-dg { display:inline-flex; align-items:flex-end; justify-content:center; } .f2-dg img { height:var(--h); width:auto; margin:0 -.5px; } .f2-dg em { font-style:normal; color:#ffd54a; font-size:calc(var(--h)*.3); margin-left:4px; -webkit-text-stroke:5px #1b0630; paint-order:stroke fill; }
  html.fx2-res #f2Break .tm { display:flex; align-items:center; justify-content:center; gap:10px; margin:10px 0 8px; font-size:30px; line-height:1; font-variant-numeric:tabular-nums; -webkit-text-stroke:5px #0b0612; paint-order:stroke fill; }
  html.fx2-res #f2Break .tm span { font-size:13px; line-height:1.05; color:#ffd54a; text-align:center; }
  .f2-dg.gt { vertical-align:middle; } .f2-dg.gt img { margin:0 .5px; }
  html.fx2-res #f2Break .rw { display:grid; grid-template-columns:1.15fr auto 1fr; align-items:center; gap:10px; margin-top:4px; } html.fx2-res #f2Break .rw > img { justify-self:end; height:84px; max-width:100%; object-fit:contain; }
  html.fx2-res #f2Break .rw > u { color:#ffd54a; text-decoration:none; font-size:28px; -webkit-text-stroke:5px #1b0630; paint-order:stroke fill; } html.fx2-res #f2Break .rw .f2-dg { justify-self:start; }
  html.fx2-res #f2Break .sb { font-size:15px; margin-top:10px; color:#ffd54a; -webkit-text-stroke:4px #0b0612; paint-order:stroke fill; } html.fx2-res #f2Break .sb b { font-size:20px; color:#ffd54a; margin:0 0 0 3px; } html.fx2-res #f2Break .sb s { display:inline-block; white-space:nowrap; text-decoration:none; margin:0 6px 4px; }
  html.fx2-res #resSummaryText { -webkit-text-stroke:3px #0b0612; paint-order:stroke fill; color:#ffe9a8; margin-bottom:10px; }
  /* 6000の一瞬の間 */
  .f2-hit { z-index:60; } .f2-hit .b, .f2-hit .w { position:absolute; inset:0; background:#000; } .f2-hit .w { background:#fff; opacity:0; }
  .f2-hit .c { position:absolute; left:-20%; width:140%; top:50%; height:7px; margin-top:-3px; background:linear-gradient(90deg,transparent,#fff 15%,#fff 85%,transparent); box-shadow:0 0 22px 5px #c4b5fd; transform:rotate(-24deg) scaleX(0); }
  `;
  document.head.appendChild(css);

  // ---------------- 1. 初当たり → 鬼がかりチャレンジ
  const CH = [-27, 27];      // 鎖の角度
  let chal = null, botanSrc = '';
  // ---------------- 先バレ（通常時）：ボタンの発光・ポポポキューン・裏ボタン。3つは別々のくじで、対決や結果の見せ方は変えない
  const SB = { rb: .30, popo: .20, ura: .40, sec: 3000 };      // 虹発光・ポポポ＝3,000の時だけ出す割合／裏ボタン＝RUSHの時の割合／受け付ける時間
  let ura = null;
  function sakibare(sc, rb) {      // 鳴らしたら true
    ura = null; if (!on()) return false;
    const f = (TestMode.active && DevForce.f2sb) || {}; DevForce.f2sb = null;
    const win3 = !!(sc.isHit && sc.is3000), glow = win3 && (f.rb || Math.random() < SB.rb), po = win3 && (f.popo || Math.random() < SB.popo), hit = !!(sc.isHit && /RUSH/.test(sc.hesoType || ''));
    btnGlow(glow); ura = { t: performance.now(), sc, ok: hit && (f.ura || Math.random() < SB.ura) };
    if (po) { snd('playPopopo', rb); try { vibe([40, 90, 40, 90, 85, 25, 130]); } catch (e) {} } else snd('playPokyun', rb);
    return true;
  }
  function btnGlow(rb) {
    const b = $('btnPush'); b.querySelectorAll('.sbg').forEach(e => e.remove()); const e = document.createElement('span'); e.className = 'sbg' + (rb ? ' rb' : ''); e.innerHTML = `<img src="bt_${rb ? 'rb' : 'r'}.webp" alt="">`; b.appendChild(e); const c = rb ? 'sb-rb' : 'sb-r'; b.classList.add(c);
    e.animate([{ opacity: 0 }, { opacity: 1, offset: .3 }, { opacity: 1, offset: .55 }, { opacity: 0 }], { duration: 520, iterations: 3 }).finished.then(() => { e.remove(); b.classList.remove(c); }, () => {});
  }
  // 裏ボタン：先バレから3秒以内の最初の1回だけ。ふるえたらRUSH確定
  function uraPush() {
    const u = ura; if (!u) return; ura = null; if (!on() || state.pendingReach !== u.sc || performance.now() - u.t > SB.sec || !u.ok) return;
    const b = $('btnPush'); b.classList.add('sb-buru'); snd('playBuru', 1.1); try { vibe([90, 30, 90, 30, 90, 30, 90, 30, 200]); } catch (e) {} setTimeout(() => b.classList.remove('sb-buru'), 1150);
  }
  $('btnPush').addEventListener('pointerdown', uraPush);
  // ★v19.18 落ちブル（実機の動画の順番）：ボタンとランプが白く光る → ボタンが台の中へガクッと落ちる → ランプもボタンも真っ暗（液晶はそのまま動く） → 虹に光って、落ちたまま震える。6000確定
  //   液晶の演出とは別に動くので、どの場面にも割り込める。落ちたボタンは、しばらくして勝手に戻る
  const OC = { white: 300, fall: 130, up: 3600 }; let ocOn = null;
  async function ochi(tok, { dark = 900, buru = 900, quick = false, mute = false } = {}) {     // quick：光らずにすぐ落ちる（長押しの決着など。うしろで流すだけで、場面は止めない）
    if (!on()) { if (!quick) await playOchiburuScroll(tok, { alarm: true }); return; }
    if (ocOn) ocOn(); const b = $('btnPush'), slot = b.parentNode, lay = (c, n) => { const e = document.createElement('span'); e.className = 'sbg ' + c; e.innerHTML = `<img src="${n}" alt="">`; b.appendChild(e); return e; }, lt = lay('', 'bt_w.webp');
    let done = false; const A = [], an = (e, k, ms, o = {}) => { const a = e.animate(k, { duration: ms, fill: 'both', ...o }); A.push(a); return a; };
    const end = () => { if (done) return; done = true; ocOn = null; A.forEach(a => a.cancel()); lt.remove(); b.querySelectorAll('.oc-r').forEach(e => e.remove()); b.classList.remove('sb-buru', 'sb-rb', 'oc-w'); slot.classList.remove('oc-d'); }; ocOn = end;
    const DOWN = '0 34px', w = (ms) => quick ? new Promise((r, j) => setTimeout(() => done ? j('CANCELLED') : r(), ms)) : wait(ms, tok);
    try {
      if (!quick) try { pmNote('ochiscroll'); } catch (e) {}
      an(lt, [{ opacity: 0 }, { opacity: 1 }], 60); b.classList.add('oc-w'); if (!quick) { setCabinetGlow(''); await w(OC.white); BgmEngine.cut(); }
      if (!mute) snd('playOchiburu', true);     // ★v19.20 落ちた瞬間に、落ちブルの音
      snd('playFile', 'slam'); snd('playGashan'); try { vibe([70]); } catch (e) {}
      an(b, [{ translate: '0 0' }, { translate: '0 39px', offset: .55, easing: 'ease-out' }, { translate: '0 30px', offset: .78 }, { translate: DOWN }], OC.fall * 1.8, { easing: 'cubic-bezier(.6,0,1,.7)' }); an(slot, [{ translate: '0 0' }, { translate: '0 4px', offset: .5 }, { translate: '0 0' }], 220, { delay: 110 });
      await w(OC.fall); lt.remove(); b.classList.remove('oc-w'); slot.classList.add('oc-d'); setCabinetGlow('off');
      await w(dark);
      slot.classList.remove('oc-d'); const rb = lay('rb oc-r', 'bt_rb.webp'); an(rb, [{ opacity: 0 }, { opacity: 1 }], 120); b.classList.add('sb-rb', 'sb-buru'); setCabinetGlow('rainbow'); if (!quick) try { triggerLamp('rainbow', '6,000!!'); } catch (e) {}
      snd('playBuru', 1.6); try { vibe([110, 25, 110, 25, 110, 25, 110, 25, 110, 25, 110, 25, 110, 25, 260]); } catch (e) {}
      setTimeout(() => { if (!done) b.classList.remove('sb-buru'); }, 1700);
      setTimeout(() => { if (done) return; an(b, [{ translate: DOWN }, { translate: '0 0' }], 420, { easing: 'cubic-bezier(.3,0,.3,1)' }); an(rb, [{ opacity: 1 }, { opacity: 0 }], 420); setTimeout(end, 600); }, OC.up);
      if (buru) await wait(buru, tok);
    } catch (e) { end(); throw e; }
  }
  // ★v19.23 1500 → 3000 → 4500 の上乗せ：段が上がるたびに、うしろで金の光が強く弾けて、数字が一回り大きくなる。4500で虹縁、6000で全部が虹
  function upStep(n) {
    const l = ensureBonusBgLayer(); if (!l) return; const im = document.createElement('img'); im.className = 'art-bg'; im.src = 'kin_hikari.webp'; im.alt = ''; l.appendChild(im);
    im.animate([{ opacity: 0, scale: 1.9 }, { opacity: n === 1 ? .6 : 1, scale: 1.25, offset: .4 }, { opacity: n === 1 ? .55 : 1, scale: n === 1 ? 1.1 : 1.35 }], { duration: 420, easing: 'ease-out', fill: 'both' }); bonusMainTitle.animate([{ scale: 1.9 }, { scale: .94, offset: .6 }, { scale: 1 + n * .07 }], { duration: 300, easing: 'ease-out', fill: 'forwards' }).id = 'upstep'; shake(6 + n * 4, 320); if (n === 2) setPremiaFrame(true);
  }
  const drop = (mute = false) => { if (on()) ochi(0, { dark: 240, buru: 0, quick: true, mute }).catch(() => {}); };     // 落ちブルの音が鳴る所では、どこでもボタンが落ちる
  // ★v19.05 押す所がない時も、沈む・短い音・軽い振動だけは返す（裏ボタンのふるえは消さない）
  function idlePush() { snd('playPush'); if (!$('btnPush').classList.contains('sb-buru')) try { vibe(12); } catch (e) {} }

  // 初当たり：役物が着地した瞬間に、画面いっぱいの虹へ（対決の絵や金枠は、この時に全部消す）
  let rb = null;
  function land() {
    if (!on()) return; unland(); artOff(); rb = mk('f2-land', '<img src="niziiro.jpg" alt=""><i></i>');
    rb.firstChild.animate([{ transform: 'scale(1.5)' }, { transform: 'scale(1)' }], { duration: 700, easing: 'cubic-bezier(.1,.8,.3,1)', fill: 'both' });
    rb.lastChild.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 360, easing: 'ease-out', fill: 'both' });
  }
  function unland() { if (rb) { rb.remove(); rb = null; } }
  function firstHit() { unland(); if (on() && scenePanes.bonus) { scenePanes.bonus.classList.add('f2-first'); shake(12, 360); } }
  async function challengeIn(red, tok) {
    if (!on()) return;
    endChallenge();
    chal = mk('f2-chal' + (red ? ' red' : ''), `<div class="bg"></div><div class="vg"></div>${red ? '' : CH.map(() => '<div class="ch"></div>').join('') + '<img class="lg" src="lg_chal.webp" alt="鬼がかりチャレンジ">'}`);
    if (!red) chal.querySelector('.lg').animate([{ transform: 'translateX(-50%) scale(1.9)', opacity: 0 }, { transform: 'translateX(-50%) scale(.95)', opacity: 1, offset: .7 }, { transform: 'translateX(-50%) scale(1)', opacity: 1 }], { duration: 420, delay: 90, easing: 'ease-out', fill: 'both' });
    try { FxCanvas.clearAll(); setPremiaFrame(false); setSunburst(false); } catch (e) {}     // 虹はここで一度消して、成功した時に戻す
    chal.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 110, fill: 'both' });
    chal.querySelectorAll('.ch').forEach((c, i) => c.animate([{ transform: `rotate(${CH[i]}deg) translateX(${i ? 105 : -105}%)` }, { transform: `rotate(${CH[i]}deg) translateX(${i ? -2 : 2}%)`, offset: .8 }, { transform: `rotate(${CH[i]}deg) translateX(0)` }], { duration: 380, delay: 60 + i * 160, easing: 'cubic-bezier(.2,.8,.3,1)', fill: 'both' }));
    setTimeout(() => snd('playGashan'), 120); setTimeout(() => { snd('playJakin'); shake(8, 220); }, 420);
    universalBotanOverlay.classList.add('f2-chal-ui'); universalBotanOverlay.classList.toggle('red', !!red);
    if (!botanSrc) botanSrc = uniBotanImg.src;
    uniBotanImg.src = red ? 'btn_red.webp' : 'btn.png';
    await wait(480, tok);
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
  // レース：上が留まった布が、ゆっくり波打つ。1枚の絵を横の細い帯に分けて、帯ごとに少しずつずらして描く（出ている間だけ動く）
  function laceOn(cv) {
    const W = cv.width = 380, H = cv.height = Math.round(380 * (lcdFrame.clientHeight / lcdFrame.clientWidth || 1.28)), c = cv.getContext('2d'), im = LoadQ.now('lace2.webp').el, T0 = performance.now();
    let x = 1.08, k = 1, a = null, last = 0, run = false;      // x：左への出ぐあい（1.08＝画面の外）、k：大きさ
    const ez = (p) => p * p * (3 - 2 * p);
    const layer = (t, ph, off, al) => {
      const w = W * 1.16 * k, h = H * 1.14 * k; c.globalAlpha = al;
      for (let y = 0; y < H; y += 2) {
        const u = y / H, A = W * (.015 + .075 * u), dx = A * Math.sin(7.2 * u - 1.9 * t + ph) + A * .35 * Math.sin(14.5 * u - 2.9 * t + ph * 2), sx = 1 + .05 * Math.sin(5 * u - 1.5 * t + ph);
        c.drawImage(im, 0, y / h * im.naturalHeight, im.naturalWidth, 2 / h * im.naturalHeight, x * W + off * W + dx, y, w * sx + W * .1, 2);
      }
    };
    const tick = (now) => {
      if (!cv.isConnected || !im.naturalWidth) { run = false; return; }
      requestAnimationFrame(tick); if (now - last < 30) return; last = now;
      if (a) { const p = Math.min(1, (now - a.t) / a.ms), e = ez(p); x = a.x0 + (a.x - a.x0) * e; k = a.k0 + (a.k - a.k0) * e; if (p === 1) a = null; }
      c.clearRect(0, 0, W, H); if (x >= 1.07) return;
      const t = (now - T0) / 1000; layer(t, 1.3, .07, .5); layer(t, 0, 0, 1);
    };
    return { to(nx, ms, nk = 1) { a = { x0: x, x: nx, k0: k, k: nk, ms, t: performance.now() }; if (!run) { run = true; requestAnimationFrame(tick); } } };
  }
  // RUSHジャッジ失敗のリザルト。復活する時も、ここまでの見た目・長さ・音は同じ。レースの煽りはまれ（復活の時と、本当の失敗の5%）
  async function failTotal(tok, lace = false) {
    await NewFx.ready(['total_tate.webp', 'lace2.webp', 'oni_tate.webp'], 4000);
    const gold = (n) => `<img src="gd_${n}.webp" alt="">`;
    const d = mk('f2-total', `<div class="sc"><img class="bg" src="total_tate.webp" alt=""><div class="tt"><img class="t" src="gd_total.webp" alt="TOTAL"><div class="n">${[1, 5, 0, 0].map(gold).join('')}<img class="p" src="hd_pt.webp" alt="pt"></div></div></div><canvas class="la"></canvas><div class="wh"></div>`);
    const q = (s) => d.querySelector(s), close = () => d.remove();
    d.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 260, fill: 'both' }); snd('playShara'); try { setCabinetGlow('rem'); triggerLamp('rem', ''); } catch (e) {}
    q('.bg').animate([{ transform: 'scale(1.06)' }, { transform: 'scale(1)' }], { duration: 4200, easing: 'ease-out', fill: 'both' });
    q('.n').animate([{ transform: 'scale(1.7)', opacity: 0 }, { transform: 'scale(.96)', opacity: 1, offset: .7 }, { transform: 'scale(1)' }], { duration: 340, delay: 260, easing: 'ease-out', fill: 'both' });
    setTimeout(() => { if (d.isConnected) snd('playDon'); }, 480);
    const L = laceOn(q('.la'));
    try {
      if (!lace) await wait(2600, tok);
      else {      // ゆっくり右から入ってきて、右はしでゆらゆら（真ん中までは出さない）
        await wait(1100, tok); snd('playWhoosh', 1.1); L.to(.42, 2200); await wait(2200, tok); L.to(.54, 1500); await wait(1400, tok);
      }
    } catch (e) { close(); throw e; }
    return { close,
      // 本当の失敗：レースはそのまま右へ流れて消える
      async away(tok) { if (!lace) return; L.to(1.1, 1500); await wait(1500, tok); },
      // 復活：レースが一気に画面をおおう → 白の中からレム →「鬼がかってますね」
      async lace(tok) {
        if (!d.isConnected) { lcdFrame.appendChild(d); d.style.background = 'transparent'; q('.sc').style.visibility = 'hidden'; }
        snd('playWhoosh', 1.4); BgmEngine.cut(); L.to(-1.45, 1800, 2.4);
        q('.wh').animate([{ opacity: 0 }, { opacity: 0, offset: .5 }, { opacity: 1 }], { duration: 1800, fill: 'both' });
        await wait(1850, tok);
        q('.sc').remove(); d.querySelectorAll('.la').forEach(e => e.remove()); d.style.background = '#fff';
        const r = document.createElement('img'); r.className = 'bg rm'; r.src = 'oni_tate.webp'; d.appendChild(r);
        r.animate([{ opacity: 0, transform: 'scale(1.1)' }, { opacity: 1, transform: 'scale(1.03)' }], { duration: 1500, easing: 'ease-in-out', fill: 'both' }); snd('playSoftHeartbeat');
        await wait(1500, tok);
        snd('playPokyun', true); shake(10, 360); try { vibe([90, 40, 160]); triggerLamp('rainbow', '鬼がかってますね!!'); setCabinetGlow('rainbow'); } catch (e) {}
        r.animate([{ opacity: 1, transform: 'scale(1.03)' }, { opacity: 1, transform: 'scale(1)' }], { duration: 1500, easing: 'ease-out', fill: 'both' });
        await wait(1500, tok);
      } };
  }
  // RUSHジャッジ成功：鬼がかり → 役物落下 → 金レム → R・U・S・H → RUSH GET（実機の流れ。動かすのは transform と opacity だけ）
  // 金の鎖：役物と同じ動き（落ちる・はねる・止まる）で、鎖と鉄球も落ちてくる。うしろの光は下へ流れ続ける
  const KU = ['ku_hikari.webp', 'ku_kusari.webp', 'ku_hoshi.webp'];
  function kusari(host, { star = false, delay = 0 } = {}) {
    const d = document.createElement('div'), three = (f) => `<img src="${f}" alt=""><img class="fl" src="${f}" alt=""><img src="${f}" alt="">`; d.className = 'f2-ku';
    d.innerHTML = `<div class="k3 kb">${three(KU[0])}</div><div class="k3 kc">${three(KU[1])}</div>${star ? `<img class="ks" src="${KU[2]}" alt="">` : ''}`; host.appendChild(d);
    const fall = (e, from, b) => e.animate([{ transform: `translateY(${from}%)`, offset: 0, easing: 'cubic-bezier(.5,0,.95,.6)' }, { transform: 'translateY(0)', offset: .38, easing: 'cubic-bezier(.2,.6,.4,1)' }, { transform: `translateY(${-b}%)`, offset: .52, easing: 'cubic-bezier(.5,0,.9,.6)' }, { transform: 'translateY(0)', offset: .66, easing: 'ease-out' }, { transform: `translateY(${-b * .3}%)`, offset: .8, easing: 'ease-in' }, { transform: 'translateY(0)', offset: 1 }], { duration: 760, delay, fill: 'both' });
    fall(d.querySelector('.kc'), -66.667, 1.6); if (star) fall(d.querySelector('.ks'), -108, 8);
    d.querySelector('.kb').animate([{ transform: 'translateY(-66.667%)' }, { transform: 'translateY(0)' }], { duration: 900, iterations: Infinity });
    return d;
  }
  async function rushGet(tok, { short = false, onOpen = null } = {}) {     // short：復活の時。文字から始める
    if (!on()) return false;
    const F = ['kin_hikari.webp', 'oni_kin.webp', 'red_haikei.webp', ...KU, 'nf_goldrem.webp', 'get_all.webp', 'get_lt2.webp', 'gold_bg.jpg'];
    await NewFx.ready(F, 4000);
    let r3 = null; const d = document.createElement('div'); d.className = 'f2-get f2-layer'; lcdFrame.appendChild(d); if (onOpen) onOpen();
    const el = (css, html = '') => { const e = document.createElement('div'); e.style.cssText = css; e.innerHTML = html; d.appendChild(e); return e; };
    const an = (e, k, ms, o = {}) => e.animate(k, { duration: ms, fill: 'both', easing: 'ease-out', ...o });
    const white = (ms = 420) => { const w = el('position:absolute;inset:0;background:#fffdf0;z-index:30'); an(w, [{ opacity: 1 }, { opacity: 0 }], ms).finished.then(() => w.remove(), () => {}); };
    const img = (f, c = '') => `<img class="${c}" src="${f}" alt="">`;
    try {
      // 1 鬼がかり
      const bg = el('position:absolute;inset:-4%;z-index:1;will-change:transform', img('kin_hikari.webp', 'cv'));
      an(bg, [{ transform: 'scale(1.35)' }, { transform: 'scale(1)' }], 2400);
      if (!short) {
      const em = el('position:absolute;inset:0;z-index:3;display:grid;place-items:center;will-change:transform', img('red_haikei.webp', 'rd') + img('oni_kin.webp', 'em'));
      try { setCabinetGlow('gold'); } catch (e) {}
      white(520); snd('playDon'); snd('play1500Jackpot', true); shake(18, 520); try { vibe([120, 40, 200]); triggerLamp('gold', 'RUSH!!'); } catch (e) {}
      an(em, [{ transform: 'scale(3)', opacity: 0 }, { transform: 'scale(.95)', opacity: 1, offset: .7 }, { transform: 'scale(1)' }], 460);
      an(em, [{ transform: 'scale(1)' }, { transform: 'scale(1.06)' }], 700, { easing: 'linear', delay: 460, fill: 'forwards' });
      await wait(1000, tok); em.remove();
      // 2 ロゴ役物が落ちて、鉄球の下で止まる。うしろは金の光と鎖
      const ku = kusari(d, { star: true }); white(260);
      triggerYakumonoDrop({ color: 'gold', holdMs: 840, withNiziiroBack: false, skipBurst: true, landOffset: lcdFrame.clientHeight * .19, scaleMul: .86, token: tok }).catch(() => {});
      await wait(1000, tok); ku.remove();
      // 3 金レム
      white(380); snd('playFile', 'ban'); shake(12, 380);
      r3 = window.Rem3D && Rem3D.show(1200);     // 枠より手前に立体で飛び出す。使えない端末は今までの絵
      const rm = el('position:absolute;inset:0;z-index:4;overflow:hidden;will-change:transform', r3 ? img('gold_bg.jpg', 'cv') : img('nf_goldrem.webp', 'rm'));
      an(rm, r3 ? [{ transform: 'scale(1)' }, { transform: 'scale(1.35)' }] : [{ transform: 'scale(1.5)' }, { transform: 'scale(1.06)', offset: .28 }, { transform: 'scale(1)' }], r3 ? 1250 : 1050);
      if (r3) setTimeout(() => { if (rm.isConnected) { shake(20, 420); snd('playFile', 'slam'); try { vibe([120]); } catch (e) {} } }, 250);
      await wait(r3 ? 1200 : 950, tok); if (r3) r3.hide();
      // 4 R・U・S・H（暗い中に1文字ずつ）
      rm.remove();
      }
      const bk = el('position:absolute;inset:0;background:#000;z-index:5'), ch = el('position:absolute;inset:0;z-index:6;overflow:hidden');
      for (let i = 0; i < 4; i++) {
        ch.innerHTML = `<i class="lt" style="--i:${i}"></i>`; snd('playDon');
        an(ch.firstChild, [{ transform: 'translate(-50%,-50%) scale(1.5)', opacity: .2 }, { transform: 'translate(-50%,-50%) scale(1)', opacity: 1 }], 110);
        await wait(190, tok);
      }
      // 5 RUSH GET
      bk.remove(); ch.remove(); white(560); snd('playGashan'); snd('playFile', 'vcon'); shake(20, 560);
      try { vibe([200, 60, 260]); triggerLamp('rainbow', 'RUSH GET!!'); setCabinetGlow('rainbow'); } catch (e) {}
      an(bg, [{ transform: 'scale(1.25)' }, { transform: 'scale(1)' }], 3000);
      const a = el('position:absolute;left:0;right:0;top:21%;z-index:7;text-align:center;will-change:transform', img('get_all.webp', 'g1'));
      an(a, [{ transform: 'scale(3.2) rotate(-8deg)', opacity: 0 }, { transform: 'scale(.94) rotate(1deg)', opacity: 1, offset: .7 }, { transform: 'scale(1)' }], 420);
      await wait(640, tok);
      [a].forEach((e, k) => an(e, [{ transform: 'scale(1)' }, { transform: 'scale(1.045)' }], 620, { iterations: 2, direction: 'alternate', easing: 'ease-in-out', delay: k * 120 }));
      await wait(1150, tok);
      await an(el('position:absolute;inset:0;background:#000;z-index:50'), [{ opacity: 0 }, { opacity: 1 }], 200).finished;
    } finally { if (r3) r3.hide(); d.remove(); }
    return true;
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
    if (!sc.nfPass) { lcdFrame.classList.add('f2-uzu');     // 図柄が回る間は街の景色のまま。紫の背景は対決タイトルから
       if (sc.bareType) roulette(sc); else reels(sc); }
  }

  // SPのタイトルをロゴの絵にする（金の「鬼がかったやり方」はRUSH確定のSPだけ。期待度の色は上の札と背景の光で見せる）
  let mini = 0;
  const who = (sc) => /ペテルギウス/.test(sc.title) ? 'pete' : /ウルガルム/.test(sc.title) ? 'urga' : /エルザ/.test(sc.title) ? 'elsa' : /抗え/.test(sc.title) ? 'ara' : sc.isPremier ? 'rem' : '';
  function art(sc) {
    const a = $('f2Art'); if (!a) return; const w = who(sc), gold = sc.titleColor === 'gold';
    a.className = 'on ' + w;
    a.style.setProperty('--pt', `url(${gold ? 'wd_pt2' : 'wd_pt4'}.webp)`);
    lcdFrame.classList.add('f2-sp');
  }
  // 鬼がかったやり方SP：赤・金のカットインの後だけ、金枠が落ちてきて窓の中で対決する（期待度はカットインの色と同じ。当たり外れでは変えない）
  async function waku(sc, tok) {
    const a = $('f2Art');
    if (!on() || !a || !a.classList.contains('on') || sc.isWhale || !/鬼がかった/.test(sc.category || '') || !(sc.isPremier || /red|gold/.test(sc.cutinColor))) return;
    await NewFx.ready(['oni_waku.webp', 'elsa_sp.webp'], 700); if (!LoadQ.now('oni_waku.webp').el.naturalWidth || tok !== seqToken) return;
    const w = document.createElement('div'); w.className = 'f2-waku'; w.innerHTML = '<img src="oni_waku.webp" alt="">'; lcdFrame.appendChild(w);
    w.animate([{ transform: 'scale(1.5)', opacity: 0 }, { transform: 'scale(.985)', opacity: 1, offset: .75 }, { transform: 'scale(1)', opacity: 1 }], { duration: 300, easing: 'ease-in' });
    setTimeout(() => { if (w.isConnected) { lcdFrame.classList.add('f2-wk'); snd('playGashan'); shake(14, 360); } }, 220);
    await wait(420, tok);
  }
  const digit = (n) => n >= 1 && n <= 8 ? `zg_${n}.webp` : null;      // 通常時の数字図柄（RUSH中は今までの赤・青の図柄のまま）
  // 先バレの後：左→右の順に止まってテンパイ。止まる数字は先に決まっている物（当たり外れで動きや時間は変えない）
  //   図柄が目で追える速さで、だんだん遅くなって止まる。[流す枚数, 時間]
  const ZV = '?v=2';      // 図柄の絵を差し替えたら上げる（前の絵がスマホに残るため）
  const RL = { l: [2, 0, 1200], r: [3, 1200, 1900], hold: 700 };      // [流す体数, 始まり, 時間]。左が止まってから右が流れる
  let rl = null;
  function roulette(sc) {
    const t = sc.tenpaiNum || 7, at = (i) => ((t - i) % 8 + 8) % 8 + 1, imgs = (c) => Array.from({ length: c + 2 }, (_, i) => `<img${i === 1 ? ' class="hit"' : ''} src="zt_${at(i)}.webp${ZV}" alt="">`).join('');
    const m = rl = mk('f2-rl', ['l', 'r'].map(k => `<div class="col ${k}"><div class="st">${imgs(RL[k][0])}</div><img class="big" src="${digit(t)}" alt=""></div>`).join('') + `<img class="mid" src="${digit(1)}" alt="">`);
    const mid = m.querySelector('.mid'); let n = 1;
    clearInterval(mini); mini = setInterval(() => { if (!m.isConnected) return clearInterval(mini); n = n % 8 + 1; mid.src = digit(n); }, 300);
    ['l', 'r'].forEach(k => {
      const col = m.querySelector('.' + k), st = col.firstChild, [c, delay, d] = RL[k];
      st.animate([{ transform: `translateY(calc(var(--ch) * -${c + .9}))` }, { transform: 'none' }], { duration: d, delay, easing: 'cubic-bezier(.35,.55,.5,1)', fill: 'backwards' }).finished.then(() => {
        if (!m.isConnected) return; col.classList.add('ok'); snd(k === 'l' ? 'playCursor' : 'playGashan'); numPop(col);
        if (k === 'r') { m.classList.add('ten'); shake(8, 220); }
      }).catch(() => {});
    });
  }
  // 止まったら：数字が大きく飛び出して、もとの大きさに戻る（実機と同じ）
  const numPop = (col) => {
    col.querySelector('.big').animate([{ opacity: 0, transform: 'scale(.55) rotateY(-180deg)' }, { opacity: 1, transform: 'scale(1) rotateY(0deg)', offset: .3 }, { opacity: 1, transform: 'scale(1)', offset: .78 }, { opacity: 0, transform: 'scale(.55)' }], { duration: 620, easing: 'ease-out' });
    col.querySelector('.hit').animate([{ filter: 'brightness(1)' }, { filter: 'brightness(1)', offset: .78 }, { filter: 'brightness(1.5)', offset: .86 }, { filter: 'brightness(1)' }], { duration: 800 });
  };
  const reachWait = (sc) => on() && rl && rl.isConnected && sc.bareType ? RL.r[1] + RL.r[2] + RL.hold - 700 : 0;
  // 連続回転・オート：回転は速いまま、図柄は左→中→右と1つずつ送る（全部が一度に変わると目で追えない）
  let rollT = 0, rollI = 0;
  const slide = (e, delay = 0) => e && e.animate([{ transform: 'translateY(-38%)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 200, delay, easing: 'ease-out', fill: 'backwards' });
  const slideAll = () => { if (on()) reelNums.forEach((e, i) => slide(e.querySelector('img'), i * 90)); };
  function roll(v) {
    if (!on()) return false;
    const now = performance.now(); if (now - rollT < 190) return true; rollT = now;
    rollI = (rollI + 1) % 3; const e = reelNums[rollI]; renderDigitIntoEl(e, v[rollI], 'normal-digit-img', ''); slide(e.querySelector('img'));
    return true;
  }
  // 通常時の画面に出すキャラ図柄（初期画面・7に昇格）
  let faceNow = 'init';
  function face(k) {
    faceNow = k; const sn = $('scene-normal'); if (!sn) return;
    const c = on() ? k : ''; if ((sn.dataset.f2 || '') === c) return; sn.dataset.f2 = c;
    sn.classList.toggle('f2-init', c === 'init'); sn.classList.toggle('f2-seven', c === 'seven');
    let d = $('f2Face'); if (!d) { d = document.createElement('div'); d.id = 'f2Face'; sn.insertBefore(d, sn.children[1]); }
    d.innerHTML = c === 'init' ? '<img class="a" src="zt_3.webp?v=2" alt="3"><img class="b" src="zt_5.webp?v=2" alt="5"><img class="c" src="zf_7.webp" alt="7">' : c === 'seven' ? '<img class="s7" src="zg_7.webp" alt="7"><img class="s7" src="zg_7.webp" alt="7"><img class="s7" src="zg_7.webp" alt="7">' : '';
    if (c === 'seven') d.querySelectorAll('.s7').forEach((e, i) => e.animate([{ opacity: 0, transform: 'translateY(-50%) scale(2.6)' }, { opacity: 1, transform: 'translateY(-50%) scale(.94)', offset: .7 }, { opacity: 1, transform: 'translateY(-50%) scale(1)' }], { duration: 260, delay: i * 90, easing: 'ease-out', fill: 'backwards' }));
  }
  const isInit = () => faceNow === 'init';
  function reels(sc, big = true) {
    const t = sc.tenpaiNum || 7, src = digit;
    const m = mk('f2-mini' + (big ? ' big' : ''), [t, 1, t].map(n => `<img src="${src(n)}" alt="">`).join('')), mid = m.children[1]; let n = 1;
    clearInterval(mini); mini = setInterval(() => { if (!m.isConnected) return clearInterval(mini); n = n % 8 + 1; mid.src = src(n); }, 300);
  }
  function artOff() { clearInterval(mini); const a = $('f2Art'); if (a) a.className = ''; lcdFrame.classList.remove('f2-sp', 'f2-uzu', 'f2-wk'); lcdFrame.querySelectorAll('.f2-mini, .f2-rl, .f2-waku').forEach(e => e.remove()); rl = null; }
  // カットインの帯：元からあるアニメの絵（レム・ペテルギウス）に、色つきの放射を敷いたもの
  const cutin = (color) => on() ? `ci_${who(state.pendingReach || { title: '' }) === 'pete' ? 'pete' : 'rem'}_${color}.webp` : null;
  function title(sc) {
    const e = $('reachTitle'); if (!e) return; e.classList.remove('f2-tl', 'f2-kp'); if (!on() || !sc) return;
    if (sc.nfPass || sc.isWhale) e.classList.add('f2-kp');
    if (sc.nfPass) return;
    if (rl) { const o = rl; rl = null; o.classList.add('off'); setTimeout(() => o.remove(), 180); reels(sc, false); }
    lcdFrame.querySelectorAll('.f2-mini').forEach(x => x.classList.remove('big'));
    if (sc.isWhale) { const a = $('f2Art'); if (a) a.className = 'on'; return; }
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
    setTimeout(() => { if (d.hold) setTimeout(() => d.remove(), 1500); else d.remove(); }, 860); rg = d;     // hold：この文字ごと引き裂く時は、裂けるまで残す
    return 800;
  }
  // ★v19.07 Re:ady → GO! の間に回し始めたら、文字はすぐ消す
  let rg = null;
  function rgSkip() { const d = rg; if (!d) return; rg = null; if (d.isConnected) d.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 140, fill: 'forwards' }).finished.then(() => d.remove(), () => d.remove()); }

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
    b.innerHTML = `<div class="tt"><img src="gd_total.webp" alt="TOTAL"></div>${digits(S.rushDisp, 'min(17.5vw,84px)', '個', S.rushDisp >= BIG || S.rushWeddingCount > 0 ? 'rd' : 'gd')}
      <div class="tm"><span>RUSH<br>TIME</span>${gt(`${p2(Math.floor(sec / 3600))}:${p2(Math.floor(sec / 60) % 60)}:${p2(sec % 60)}`, '32px')}</div>
      <div class="rw"><img src="${L(brain ? 'brainRush' : 'oniRush')}" alt="RUSH"><u>×</u>${digits(p2(S.rushChains || 0), '50px')}</div>
      <div class="rw"><img src="${L(brain ? 'brain6000' : 'oni6000')}" alt="6000"><u>×</u>${digits(p2(n6), '50px')}</div>
      <div class="sb">${rest > 0 ? `<s>${gt(3000, '20px')}<b>×${gt(rest, '20px')}</b></s>` : ''}<s>${gt(1500, '20px')}<b>×${gt(n15, '20px')}</b></s><s>${gt(300, '20px')}<b>×${gt(n3, '20px')}</b></s>${S.rushRestartCount ? `<s>Re:Start<b>×${gt(S.rushRestartCount, '20px')}</b></s>` : ''}</div>`;
    const big = b.querySelector('.tt').nextElementSibling; big.querySelectorAll('img').forEach((e, i) => e.animate([{ transform: 'translateY(-40px) scale(1.5)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 200, delay: 480 + i * 60, easing: 'ease-out', fill: 'both' }));
  }
  const BIG = 10000;      // 終了画面の合計：1万発からが虹。それより少ない時は金
  const gt = (v, h) => `<span class="f2-dg gt" style="--h:${h}">${[...String(v)].map(c => `<img src="gt_${c === ':' ? 'c' : c}.webp" alt="${c}">`).join('')}</span>`;
  const digits = (v, h, unit = '', set = 'gd') => `<div class="f2-dg" style="--h:${h}">${[...String(v)].map(c => `<img src="${set}_${c}.webp${set === 'gd' ? '?v=2' : ''}" alt="${c}">`).join('')}${unit ? `<em>${unit}</em>` : ''}</div>`;
  function closeDoor() {
    const d = $('f2Door'); if (d) d.remove(); const b = $('f2Break'); if (b) b.remove();
    document.documentElement.classList.remove('fx2-door', 'fx2-res'); resultModal.classList.remove('f2-in');
  }
  new MutationObserver(() => { if (resultModal.classList.contains('hidden') && document.documentElement.classList.contains('fx2-door')) closeDoor(); }).observe(resultModal, { attributes: true, attributeFilter: ['class'] });
  ['6000', '1500'].forEach(k => { const e = $('res' + k); if (e && e.parentNode) e.parentNode.id = `res${k}Cell`; });

  // ---------------- 5.5 切り裂き（実機の動画をコマ送りで見て作った順番）
  //   前ぶれなしで、いきなり赤く光って斜めに裂け、割れたガラスの絵で止まる。裂いているのはモーニングスター：左から突き破り、炎を引いてまん中まで押し込む（長い溜め）→ ロゴが先に光る → 裂け切って上下の面が飛び、その向こうがもう6000 → 真っ暗に光の点 → 返り値 open() の爆発で6000
  const RIP = { fly: 130, red: 130, hold: 1800, cue: 130, open: 250 };
  // 今の画面の写しを入れる（切る絵）
  function ripPic(p, kind) {
    if (kind === 'now') {     // ★v19.11 いま出ている画面をそのまま写す（レディーゴーや、RUSHに戻ったあとの引き裂き）
      [...lcdFrame.children].forEach(e => { if (e.id === 'fxCanvas' || e.classList.contains('f2-rip') || !e.getClientRects().length) return; const cs = getComputedStyle(e); if (cs.visibility === 'hidden' || cs.opacity === '0') return;
        const c = e.cloneNode(true); c.classList.add('cn'); c.style.zIndex = cs.zIndex; c.style.opacity = cs.opacity; if (e.tagName === 'CANVAS') { try { c.width = e.width; c.height = e.height; c.getContext('2d', { willReadFrequently: true }).drawImage(e, 0, 0); } catch (x) {} }
        if (e.matches('.f2-re, .f2-rg')) { const a = e.querySelectorAll('*'), b = c.querySelectorAll('*'); a.forEach((n, i) => { const k = getComputedStyle(n); b[i].style.transform = k.transform; b[i].style.opacity = k.opacity; }); }
        p.append(c); });
      const h = document.createElement('img'); h.src = 'hibi.webp'; h.className = 'hb'; h.style.zIndex = 99; p.append(h); return;
    }
    const add = (e, z) => { e.classList.add('cp'); e.style.zIndex = z; p.append(e); }, img = (f, c) => Object.assign(document.createElement('img'), { src: f, className: c });
    if (kind === 'restart') p.append(img('restart_tate.webp', 'fs')); else { const bg = ensureBonusBgLayer(); if (bg) add(bg.cloneNode(true), 0); add($('scene-bonus').cloneNode(true), 1); }
    p.append(img('hibi.webp', 'hb'));
  }
  // 見えない濃さで先に1回描いておく（裂けはじめに、絵の用意で止まらないように）
  async function warm(d, tok) {
    d.classList.add('wm'); await Promise.race([Promise.all([...d.querySelectorAll('img')].map(i => i.decode ? i.decode().catch(() => {}) : 0)), new Promise(r => setTimeout(r, 180))]);
    await new Promise(r => { const t = setTimeout(r, 160); requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(() => { clearTimeout(t); r(); }))); });
    d.classList.remove('wm'); if (tok !== seqToken) throw 'CANCELLED';
  }
  async function rip(kind, tok) {
    if (state.rushMode === 'brain') return ripBrain(kind, tok);
    await NewFx.ready(['hibi.webp', 'niziiro.jpg', 'kiri_hono2.webp', 'kiri_hoshi.webp', 'kiri_hahen.webp', 'kiri_glass.webp'], 1500);
    lcdFrame.querySelectorAll('.f2-rip').forEach(e => e.remove());
    const d = mk('f2-rip kr', '<div class="ed"></div><div class="g t"><div class="p"></div></div><div class="g b"><div class="p"></div></div><div class="rd"></div><div class="hn"><img src="kiri_hono2.webp" alt=""><img class="ms" src="kiri_hoshi.webp" alt=""></div><div class="nv"></div><div class="w"></div>');
    const q = (s) => d.querySelector(s), an = (e, k, ms, o = {}) => e.animate(k, { duration: ms, fill: 'both', easing: 'ease-out', ...o });
    // ぎざぎざの裂け目：上下で同じ線を使う
    const P = []; for (let x = 0; x <= 100; x += 4 + Math.random() * 5) P.push([x, 53 - x * .07 + (Math.random() - .5) * 5]); P.push([100.5, 46]);
    const pts = (dy) => P.map(([x, y]) => `${x.toFixed(1)}% ${(y + dy).toFixed(1)}%`), top = (dy) => `polygon(0 -20%,100.5% -20%,${pts(dy).reverse().join(',')})`, bot = (dy) => `polygon(${pts(dy).join(',')},100.5% 120%,0 120%)`;
    ['t', 'b'].forEach(k => { ripPic(q(`.g.${k} .p`), kind);
      q(`.g.${k} .p`).style.clipPath = k === 't' ? top(0) : bot(0); });
    const T = q('.g.t'), B = q('.g.b'), HN = q('.hn'), MS = q('.ms'), FL = HN.firstChild;
    d.querySelectorAll('.p').forEach(e => { e.style.filter = 'grayscale(.62) contrast(1.55) brightness(1.02)'; }); d.classList.add('st');     // 色は始めから決めておく（途中で描き直すと、その時に止まって見える）
    // x=星のまん中（液晶の幅を1として） z=大きさ
    const hp = (x, z) => `translate(${((x - 1.811) / 1.9 * 100).toFixed(2)}%,-50%) scale(${z.toFixed(3)})`;
    // 上の面(1)・下の面(-1)：右はしを軸に、左から口を開ける。a=開く角度 x=横ずれ f=めくれ z=大きさ k=星に引っぱられるねじれ
    const face = (v, a, x, f, z, k = 0) => `perspective(620px) translate(${x.toFixed(2)}%,${(-v * a * .62).toFixed(2)}%) rotate(${(v * a).toFixed(2)}deg) skewX(${(v * k).toFixed(2)}deg) rotateX(${(v * f).toFixed(2)}deg) scale(${z.toFixed(3)})`;
    // ひと続きの動き：裂けた瞬間に大きく開き、そのまま止まらず、だんだん速く裂け進む（細かく点を打って、つなぎ目を無くす）
    const H = RIP.red + RIP.hold + RIP.cue, NK = 30, cont = (fn) => [...Array(NK + 1).keys()].map(i => { const t = i / NK; return { transform: fn(t, 1 - Math.exp(-15 * t), Math.pow(t, 1.75)) }; });
    // 巻き込まれる破片：絵は1枚にまとめてあり、1つの動きだけで、星のまわりを回って吸い込まれる
    const OB = [...Array(18)].map((_, i) => { const m = document.createElement('i'), z = 5 + Math.random() ** 2 * 6; m.className = 'ob'; m.style.cssText = `width:${z}%;margin:${-z / 2}% 0 0 ${-z / 2}%;background-position:${i % 6 * 20}% 0`; i % 3 ? HN.insertBefore(m, MS) : HN.append(m); return m; });
    try {
      await warm(d, tok);
      // 1 前ぶれなし。音が消えるのと同時に、左からモーニングスターが画面を突き破る（はじめは黒い影・画面は白黒の反転）
      const NV = q('.nv'); BgmEngine.cut(); snd('playFile', 'cutin'); snd('playSlash'); snd('playWhoosh', .14); NV.style.opacity = 1; HN.style.opacity = 1; FL.style.opacity = 0;
      an(HN, [{ transform: hp(-.12, 2.1) }, { transform: hp(.26, 1.15) }], RIP.fly, { easing: 'cubic-bezier(.5,0,.9,.7)' });
      an(T, [{ transform: face(1, 0, 0, 0, 1) }, { transform: face(1, 0, 2, 5, 1.02) }], RIP.fly, { easing: 'ease-in' }); an(B, [{ transform: face(-1, 0, 0, 0, 1) }, { transform: face(-1, 0, 2, 5, 1.02) }], RIP.fly, { easing: 'ease-in' });     // 当たる前に、画面が右へ押されてしなる
      await wait(RIP.fly, tok);
      // 2 裂ける：赤く光って、上と下の面が左から口を開ける。モーニングスターは炎を引いて、止まらずに押し込む
      NV.remove(); snd('playFile', 'slam'); snd('playFile', 'glass'); shake(18, 320); try { vibe([110, 60, 20, 190, 25, 170, 30, 140, 35, 110, 40, 80, 45, 60, 50, 40, 60]); setCabinetGlow('off'); } catch (e) {}
      an(q('.w'), [{ opacity: .8 }, { opacity: 0 }], 130); an(q('.rd'), [{ opacity: .9 }, { opacity: 0 }], 360, { easing: 'ease-in' }); an(FL, [{ opacity: 0, transform: 'scaleX(.35)' }, { opacity: 1, transform: 'none' }], 320); FL.animate([{ scale: '1 .62' }, { scale: '1 .5' }], { duration: H, fill: 'both' });
      an(q('.ed'), [{ transform: 'scale(1)' }, { transform: 'scale(1.35)' }], H + RIP.open, { easing: 'linear' });     // 裂け目の奥は、もう6000の虹。開くほどのぞく
      an(d, [{ transform: 'none' }, { transform: 'translate(3%,-1%) rotate(1.5deg) scale(1.05)', offset: .25 }, { transform: 'none' }], 620);
      an(HN, cont((t, e, g) => hp(.26 + .05 * e + .31 * g, 1.15 + .04 * e + .28 * g)), H, { easing: 'linear' });
      an(T, cont((t, e, g) => face(1, 6 * e + 13 * g, 2 + 2 * e + 2 * g, 5 + 8 * e + 8 * g, 1.02 + .11 * e + .17 * g, 5 * e + 11 * g)), H, { easing: 'linear' });
      an(B, cont((t, e, g) => face(-1, 5 * e + 11 * g, 2 + 2 * e + g, 5 + 8 * e + 8 * g, 1.02 + .11 * e + .22 * g, 5 * e + 11 * g)), H, { easing: 'linear' });
      const px = HN.clientWidth / 100; OB.forEach((m, i) => { const v = i % 2 ? 1 : -1, t = H * (.04 + .8 * (i + Math.random()) / OB.length), a0 = 8 + Math.random() * 26, R = 16 + Math.random() * 7, o = (a, d2, s2, z, op, off) => ({ transform: `rotate(${v * a}deg) translate(${(d2 * px).toFixed(1)}px,0) rotate(${v * s2}deg) scale(${z})`, opacity: op, offset: off });
        an(m, [o(a0, R, 0, 1.2, 0, 0), o(a0 + 22, R * .8, 90, 1.1, 1, .2), o(105, 9, 250, .8, 1, .62), o(160, 13, 360, .6, 1, .85), o(184, 24, 450, .5, 0, 1)], 620, { delay: t, easing: 'linear' }); });
      MS.animate([{ translate: '0 0', rotate: '-2deg' }, { translate: '.7% -.9%', rotate: '1deg' }, { translate: '0 0', rotate: '2deg' }], { duration: 120, iterations: Infinity, direction: 'alternate', easing: 'ease-in-out' });
      snd('playWhoosh', RIP.hold / 1000); await wait(RIP.red + RIP.hold, tok);
      // 3 裂け切る合図：ロゴとランプが一瞬先に戻る
      try { setCabinetGlow('gold'); } catch (e) {} await wait(RIP.cue, tok);
    } catch (e) { d.remove(); throw e; }
    return () => {     // 4 裂け切って、上下の面が飛び、モーニングスターが右手前へ抜ける。その向こうが、もう6000（割れるだけの間や、暗転は入れない）
      ripAt = performance.now(); d.style.background = 'none'; q('.ed').remove(); snd('playFile', 'glass'); snd('playFile', 'slam'); const E = { easing: 'cubic-bezier(.35,.1,.7,.6)' };
      an(T, [{ transform: face(1, 19, 6, 21, 1.3, 16) }, { transform: 'translate(-6%,-95%) ' + face(1, 34, 2, 30, 1.45, 16) }], RIP.open, E); an(B, [{ transform: face(-1, 16, 5, 21, 1.35, 16) }, { transform: 'translate(-6%,95%) ' + face(-1, 30, 2, 30, 1.5, 16) }], RIP.open, E);
      OB.forEach(m => m.remove()); an(FL, [{ opacity: 1 }, { opacity: 0 }], RIP.open * .7); an(HN, [{ transform: hp(.62, 1.47) }, { transform: hp(1.9, 3.2), offset: .7 }, { transform: hp(3.6, 3.5) }], RIP.open + 50, { easing: 'ease-in' });
      an(q('.w'), [{ opacity: .85 }, { opacity: 0 }], 200); shake(22, 520); try { vibe([160, 40, 220]); } catch (e) {} setTimeout(() => d.remove(), RIP.open + 60);
    };
  }

  // ---------------- 5.6 白バレの凸当たり（実機の動画の順番）：何の合図も無く、回っている画面が止まって金のロゴが落ちる → 金の鎖と鉄球 → 金レム → 鬼がかったやり方 → 3が右・左・まん中と刺さる → 返り値なし。このあとは白バレの当たりへ
  const TT = { stop: 170, logo: 1050, ku: 1150, rem: 1450, title: 1250, hit: 620, last: 700 };
  async function totsu(sc, tok) {
    const F = [...KU, 'kiri_baku.webp', 'gold_bg.jpg', 'nf_goldrem.webp', 'nf_rem.webp', 'cut_rem.webp', 'lg_oniyari.webp', 'zg_3.webp', 'hibi.webp']; await Promise.all([NewFx.ready(F, 2500), wait(450, tok)]);
    const d = mk('f2-tt', '<div class="dk"></div><img class="lt" src="kiri_baku.webp" alt="">'); sc.ttEnd = () => { d.remove(); sc.ttEnd = null; };
    const an = (e, k, ms, o = {}) => e.animate(k, { duration: ms, fill: 'both', easing: 'ease-out', ...o });
    const el = (c, html = '') => { const e = document.createElement('div'); e.className = c; e.innerHTML = html; d.append(e); return e; };
    const white = (ms, o = 1) => { const w = el('w'); an(w, [{ opacity: o }, { opacity: 0 }], ms).finished.then(() => w.remove(), () => {}); };
    // 1 止まって、暗くなる。役物のうしろから白い光
    BgmEngine.cut(); snd('playFile', 'cutin'); try { setCabinetGlow('off'); vibe([40]); } catch (e) {}
    an(d.querySelector('.dk'), [{ opacity: 0 }, { opacity: .88 }], 110); an(d.querySelector('.lt'), [{ opacity: 0, transform: 'translate(-50%,-50%) scale(.1)' }, { opacity: 1, transform: 'translate(-50%,-50%) scale(1)' }], TT.stop);
    await wait(TT.stop, tok);
    // 2 ロゴがいきなり落ちる → うしろに金の光と鎖
    const drop = triggerYakumonoDrop({ color: 'gold', holdMs: TT.logo, withNiziiroBack: false, skipBurst: true, token: tok, onImpact: () => { if (!d.isConnected) return; d.querySelector('.lt')?.remove(); kusari(d, { star: true }); white(360); snd('playFile', 'slam'); snd('playGashan'); shake(20, 480); try { vibe([130, 40, 90]); } catch (e) {} } });
    await drop; await wait(TT.ku - 300, tok);
    // 3 金レム（枠より手前に立体で）
    d.querySelector('.f2-ku')?.remove(); const r3 = window.Rem3D && Rem3D.show(TT.rem); white(380); snd('playFile', 'ban'); shake(14, 380);
    const rm = el('pg', `<img class="${r3 ? 'cv' : 'rm'}" src="${r3 ? 'gold_bg.jpg' : 'nf_goldrem.webp'}" alt="">`); an(rm, [{ transform: 'scale(1)' }, { transform: 'scale(1.3)' }], TT.rem);
    try { await wait(TT.rem, tok); } finally { if (r3) r3.hide(); }
    // 4 鬼がかったやり方
    rm.remove(); white(420); snd('playDon'); snd('playKyuin'); shake(16, 420); try { setCabinetGlow('rem'); vibe([90]); } catch (e) {}
    const bg = el('pg', '<img class="cv" src="nf_rem.webp" alt="">'), re = el('pg re', '<img src="cut_rem.webp" alt="">'), tl = el('pg tl', '<img src="lg_oniyari.webp" alt="">');
    an(bg, [{ transform: 'scale(1.5)' }, { transform: 'scale(1.05)' }], 2600); an(re, [{ transform: 'translateX(30%) scale(1.2)' }, { transform: 'translateX(0) scale(1)', offset: .25 }, { transform: 'translateX(-2%) scale(1.03)' }], TT.title);
    an(tl, [{ transform: 'scale(2.6)', opacity: 0 }, { transform: 'scale(.95)', opacity: 1, offset: .75 }, { transform: 'scale(1)' }], 380, { delay: 120 });
    await wait(TT.title, tok); tl.remove();
    // 5 3が刺さる：右 → 左 → まん中。そのたびにレムが一瞬よぎる
    for (const [i, c] of ['r', 'l', 'c'].entries()) {
      an(re, [{ transform: `translateX(${[40, -40, 0][i]}%) scale(1.5)`, opacity: 1 }, { transform: `translateX(${[-12, 12, 0][i]}%) scale(${[1.9, 1.9, 2.3][i]})`, opacity: 1, offset: .75 }, { transform: `translateX(${[-30, 30, 0][i]}%) scale(2.4)`, opacity: i < 2 ? .25 : 0 }], 300); snd('playSlash');
      await wait(220, tok);
      const n = el('n3 ' + c, '<img class="h" src="hibi.webp" alt=""><img src="zg_3.webp" alt="">'); white(200, .75); snd('playFile', 'slam'); snd('playDon'); shake([12, 14, 22][i], 340); try { vibe([70 + i * 40]); } catch (e) {}
      an(n.lastChild, [{ transform: 'scale(2.4)', opacity: .4 }, { transform: 'scale(.92)', opacity: 1, offset: .6 }, { transform: 'scale(1)' }], 240); an(n.firstChild, [{ opacity: 0, transform: 'scale(.3)' }, { opacity: .95, transform: 'scale(1)' }], 160, { delay: 90 });
      await wait((i < 2 ? TT.hit : TT.last) - 220 * (i < 2), tok);
    }
    // 6 ためて、当たりのロゴへ（この絵は、ロゴが着地する時に消える）
    d.querySelectorAll('.n3').forEach(e => an(e, [{ transform: 'none' }, { transform: 'scale(1.08)' }], 600)); try { setCabinetGlow('off'); } catch (e) {}
  }

  // ---------------- 6. 6000の着地：一瞬の暗転 → 切り裂く光 → ロゴがドンと落ちる（待ち時間は増やさない）
  // 脳が震えるRUSHの切り裂き：前ぶれなしで、いきなり紫の闇が上下から画面を押しつぶす → 残った帯に爪あとが走り、虹がもれる（溜め）→ 握りつぶして真っ暗 → 一気に開く
  const RIPB = { hold: 1550, crush: 110 };
  async function ripBrain(kind, tok) {
    await NewFx.ready(['hibi.webp', 'kiri_yami.webp', 'kiri_tsume.webp', 'niziiro.jpg'], 1500);
    lcdFrame.querySelectorAll('.f2-rip').forEach(e => e.remove());
    const d = mk('f2-rip br', '<div class="bk"><img class="nz" src="niziiro.jpg" alt=""></div><div class="bd"><div class="p"></div><div class="dm"></div></div><div class="ym a"><img src="kiri_yami.webp" alt=""></div><div class="ym b"><img src="kiri_yami.webp" alt=""></div><div class="w"></div>');
    const q = (s) => d.querySelector(s), an = (e, k, ms, o = {}) => e.animate(k, { duration: ms, fill: 'both', easing: 'ease-out', ...o });
    const p = q('.p'), bd = q('.bd'), ya = q('.ym.a'), yb = q('.ym.b'); ripPic(p, kind);
    // 闇は絵1枚を上下に使う（下は逆さ）。k = 閉じ具合（%）と傾き
    const yami = (ms, K, ez) => { an(ya, K.map(([y, r]) => ({ transform: `translateY(${y}%) rotate(${r}deg)` })), ms, { easing: ez }); an(yb, K.map(([y, r]) => ({ transform: `translateY(${-y}%) rotate(${r}deg)` })), ms, { easing: ez }); };
    // 爪あと：光る裂け目の絵。大きさと傾きを少しずつ変える
    const sl = [...Array(7)].map((_, i) => { const e = document.createElement('img'); e.src = 'kiri_tsume.webp'; e.className = 'sl'; const sx = (i % 2 ? .75 : 1.15) + Math.random() * .3; e.style.cssText = `left:${-6 + i * 14.5 + Math.random() * 4}%;top:${20 + Math.random() * 8}%`; e.t = `rotate(${29 + Math.random() * 9}deg) scale(${(i % 3 === 1 ? -sx : sx).toFixed(2)},${(.82 + Math.random() * .3).toFixed(2)})`; bd.append(e); return e; });
    try {
      await warm(d, tok);
      // 1 前ぶれなし。いきなり闇が上下から押しつぶす
      BgmEngine.cut(); snd('playFile', 'cutin'); snd('playFile', 'slam'); snd('playSlash'); shake(16, 320); try { vibe([90]); setCabinetGlow('off'); } catch (e) {}
      an(q('.w'), [{ opacity: .9 }, { opacity: 0 }], 260); yami(150, [[-62, 0], [9, -5], [0, -3]], 'ease-out'); yb.firstChild.style.transform = 'rotate(180deg)'; an(q('.hb'), [{ opacity: 0 }, { opacity: .45 }], 300); an(q('.dm'), [{ opacity: 0 }, { opacity: .42 }], RIPB.hold * .6, { delay: 170 });
      const fl = (e, a, b) => an(e, [{ translate: `${a}% 0` }, { translate: `${b}% 0` }], RIPB.hold + 500, { easing: 'linear' }); fl(ya.firstChild, 0, -11); fl(yb.firstChild, 0, 11);     // 闇はゆっくり流れ続ける
      // 爪あと：3本は引き裂かれた瞬間に、残りは溜めの間に1本ずつ
      [1, 4, 2, 5, 0, 3, 6].map(k => sl[k]).forEach((e, i) => { const at = i < 3 ? 30 + i * 45 : 190 + RIPB.hold * .86 * Math.pow((i - 2) / 4, .7); an(e, [{ opacity: 0, transform: e.t + ' scaleY(.15)' }, { opacity: 1, transform: e.t }], 130, { delay: at }); setTimeout(() => { if (d.isConnected && tok === seqToken) { snd('playCursor'); try { vibe(16 + i * 4); } catch (x) {} } }, at); });
      await wait(190, tok);
      // 3 溜め：帯がねじれながら細くなり、爪あとがだんだん速く増える
      yami(RIPB.hold, [[0, -3], [3, -6], [8, -11]], 'ease-in'); snd('playWhoosh', RIPB.hold / 1000);
      const tr = bd.animate([{ translate: '0 0' }, { translate: '1.5px -1px' }, { translate: '-1.5px 1px' }, { translate: '0 0' }], { duration: 85, iterations: Infinity });
      await wait(RIPB.hold, tok); tr.cancel();
      // 4 握りつぶして、真っ暗
      yami(RIPB.crush, [[8, -11], [30, -11]], 'ease-in'); [ya, yb].forEach(e => an(e, [{ opacity: 1 }, { opacity: 0 }], 60, { delay: RIPB.crush }));
      await wait(RIPB.crush, tok); bd.style.visibility = 'hidden';
    } catch (e) { d.remove(); throw e; }
    return () => {     // 5 白く光って、虹が開く
      ripAt = performance.now(); d.classList.add('go'); an(q('.nz'), [{ transform: 'translate(-50%,-50%) scale(1.02)' }, { transform: 'translate(-50%,-50%) scale(1.3)' }], 300); an(q('.w'), [{ opacity: 1 }, { opacity: 0 }], 300); shake(22, 520); try { vibe([160, 40, 220]); } catch (e) {} setTimeout(() => d.remove(), 290);
    };
  }

  let ripAt = -1e9;
  function hit6000() {
    if (!on()) return;
    if (performance.now() - ripAt < 400) { count6000(); return; }     // 切り裂きで開いた時は、暗転と細い光を重ねない
    lcdFrame.querySelectorAll('.f2-hit').forEach(e => e.remove());
    const d = mk('f2-hit', '<div class="b"></div><div class="c"></div><div class="w"></div>');
    d.querySelector('.b').animate([{ opacity: 1 }, { opacity: 1, offset: .55 }, { opacity: 0 }], { duration: 210, fill: 'both' });
    d.querySelector('.c').animate([{ transform: 'rotate(-24deg) scaleX(0)' }, { transform: 'rotate(-24deg) scaleX(1)', offset: .5 }, { transform: 'rotate(-24deg) scaleX(1) scaleY(0)' }], { duration: 260, fill: 'both' });
    d.querySelector('.w').animate([{ opacity: 0 }, { opacity: .8 }, { opacity: 0 }], { duration: 220, delay: 110, fill: 'both' });
    setTimeout(() => shake(18, 420), 190); setTimeout(() => d.remove(), 420); count6000();
  }

  // 6000：取れた数を「○○/6000」で数え上げる（画面が変わったら消す。待ち時間は増やさない）
  let cnt = 0;
  function count6000() {
    clearInterval(cnt); lcdFrame.querySelectorAll('.f2-cnt').forEach(e => e.remove());
    const d = mk('f2-cnt hidden', `<span></span><img class="s6" src="sl_6000.webp" alt="/6000">`), sp = d.firstChild, t0 = performance.now() + 260; let seen = false;
    cnt = setInterval(() => {
      const open = !fullscreenOverlay.classList.contains('hidden'), t = performance.now() - t0; seen = seen || open; d.classList.toggle('hidden', !open);
      if (!d.isConnected || (seen && !open) || t > 3600) { clearInterval(cnt); d.remove(); return; }
      if (t > 1700) return; const v = Math.min(6000, Math.round(6000 * Math.max(0, t) / 1500 / 15) * 15); strip(sp, v, nset('gd'), '46px');
    }, 60);
  }
  // RUSH中の数字を絵にする。元の文字はそのまま残し、変わったら写す（違和感の演出は元の文字を書き換えるので、それも写る）
  const sib = (e, cls) => { let n = e.nextElementSibling; if (!n || !n.classList.contains('f2n')) { n = document.createElement('span'); n.className = 'f2n'; e.after(n); } return n; };
  const strip = (el, v, set, h) => {      // 変わった桁だけ、絵の位置をずらす
    v = String(v); if (el.dataset.s !== set + v.length) { el.dataset.s = set + v.length; el.innerHTML = [...v].map(() => `<b class="f2-sp1 ${set}" style="--h:${h}"></b>`).join(''); }
    [...v].forEach((c, i) => { const b = el.children[i]; if (b.dataset.n !== c) { b.dataset.n = c; b.style.setProperty('--n', c); } });
  };
  const nums = (v, set, h) => [...String(v)].map(c => `<b class="f2-sp1 ${set}" style="--h:${h};--n:${c}"></b>`).join('');
  const nset = (s) => state.rushMode === 'brain' ? 'pd' : s;      // 脳が震えるRUSHの数字は桃紫
  function hud() {
    const r = $('hudRushRemain'), n = $('rhN'), d = $('rhD'); if (!on()) return;
    if (r) { const c = r.className, v = r.textContent.replace(/\D/g, ''), x = sib(r); strip(x, v, /rainbow/.test(c) ? 'rd' : nset('gb'), '27px'); x.className = 'f2n' + (/crimson/.test(c) ? ' red' : /cyan/.test(c) ? ' cyan' : '') + (/fade-remain/.test(c) ? ' fade' : ''); }
    if (n) strip(sib(n), n.textContent.padStart(2, '0'), nset('gd'), '8.8cqw'); if (d) strip(sib(d), d.textContent.replace(/\D/g, '') || '0', nset('gd'), '6.6cqw');
  }
  new MutationObserver(hud).observe($('hudRushRemain'), { attributes: true, attributeFilter: ['class'], childList: true, characterData: true, subtree: true });
  { const t = setInterval(() => { if (!$('rhN')) return; clearInterval(t); const m = new MutationObserver(hud), o = { childList: true, characterData: true, subtree: true }; m.observe($('rhN'), o); m.observe($('rhD'), o); hud(); }, 300); }
  { const t = document.createElement('div'); t.id = 'f2Time'; $('rushMetaHud').insertBefore(t, $('rushMetaHud').children[1]);
    t.innerHTML = '<img class="lb" src="hd_time.webp" alt="RUSH TIME"><span></span><img class="cl" src="gt_c.webp" alt=":"><span></span><img class="cl" src="gt_c.webp" alt=":"><span></span>';
    const p2 = (x) => String(x).padStart(2, '0'), sp = t.querySelectorAll('span');
    const tick = () => {      // 1秒ちょうどの所で進める（間隔がばらつかない）
      let w = 500; const B = on() && state.rushMode === 'brain' && state.phase !== 'NORMAL', R = document.documentElement.classList;
      if (R.contains('f2-br') !== B) { R.toggle('f2-br', B); hud(); }
      if (on() && !document.hidden && state.phase !== 'NORMAL' && window.__rushT0 && !$('rushMetaHud').classList.contains('hidden')) {
        const e = Math.max(0, Date.now() - window.__rushT0), s = Math.floor(e / 1000); w = 1010 - e % 1000;
        [Math.floor(s / 3600), Math.floor(s / 60) % 60, s % 60].forEach((x, i) => strip(sp[i], p2(x), nset('gt'), '14px'));
      }
      setTimeout(tick, w);
    };
    tick(); }

  // ボーナスの個数は、文字ではなく虹の数字で
  new MutationObserver(() => { const e = $('bonusMainTitle'); if (!on() || e.querySelector('.f2-dg') || lcdFrame.classList.contains('aya-bonus')) return; const m = e.textContent.match(/([\d,]+)\s*BONUS/); if (m) e.innerHTML = digits(m[1].replace(/,/g, ''), 'min(21vw,96px)', '', /^(300|1,?500|3,?000)$/.test(m[1]) ? 'gd' : 'rd'); }).observe($('bonusMainTitle'), { childList: true, characterData: true, subtree: true });
  new MutationObserver(() => { const e = $('normalSub'); e.classList.toggle('f2-keep', /精算|リセット/.test(e.textContent)); }).observe($('normalSub'), { childList: true, characterData: true, subtree: true });

  // 通常時の景色：当たりのたびに次へ（通常時に戻った時に変える＝当たる前には変わらない）。当たらなくても2000回転ごとに変わる
  const BG = ['town', 'garden', 'market', 'tree', 'street', 'lib'];
  let bgHits = null, bgNow = -1;
  const stage = () => {
    const n = $('nfNorm'); if (!n || !on()) return;
    if (bgHits === null || state.firstHits < bgHits || state.activeScene === 'normal') bgHits = state.firstHits;
    const k = (bgHits + Math.floor(state.totalNormalSpins / 2000)) % BG.length; if (k === bgNow) return;
    bgNow = k; const old = [...n.querySelectorAll('.f2-bgl')], im = new Image(), src = (i) => `bg_${BG[i % BG.length]}.webp`;
    im.fetchPriority = 'high'; im.onerror = () => { if (bgNow === k) setTimeout(() => { if (bgNow === k) { bgNow = -1; stage(); } }, 1500); };      // 届かなければ、もう一度取りに行く
    im.onload = () => {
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
  // ★v19.06 筐体の小さな役物：右上のミニランプ（点いたら当たり濃厚）と、右下のレムぷる（揺れたらチャンス）
  { const d = document.createElement('div'); d.id = 'f2Mini'; d.innerHTML = '<img class="lp" src="mini_lamp.webp" alt=""><img class="pr" src="puru_rem.webp" alt="">'; $('cabinetShell').appendChild(d); }
  const MINI = { lampN: .05, lampR: .04, puruHit: .15, puruMiss: .056 };     // 点く・揺れる割合。先バレの信頼度60%の中で、揺れた時は約80%になる
  const lamp = (v) => { const c = $('cabinetShell').classList; if (v && !c.contains('mini-lit')) snd('playFile', 'charin'); c.toggle('mini-lit', !!v); };     // RUSHジャッジの間は消す（RUSH濃厚と間違えないように）
  function puru(ms = 1100, sound = false) {
    const im = document.querySelector('#f2Mini .pr'); im.getAnimations().forEach(a => a.cancel());
    im.animate([{ translate: '0 0', rotate: '0deg' }, { translate: '-2px 1px', rotate: '-6deg' }, { translate: '2px -1px', rotate: '6deg' }, { translate: '-1px -1px', rotate: '-4deg' }, { translate: '0 0', rotate: '0deg' }], { duration: 110, iterations: Math.round(ms / 110) });
    im.animate([{ scale: '1', filter: 'brightness(1)' }, { scale: '1.14', filter: 'brightness(1.3)', offset: .12 }, { scale: '1.14', filter: 'brightness(1.3)', offset: .85 }, { scale: '1', filter: 'brightness(1)' }], { duration: ms, easing: 'ease-out' });
    if (sound) for (let i = 0; i < 7; i++) setTimeout(() => snd('playCursor'), i * 130);
  }
  // 通常時：リーチの始まりに重ねて出す（待ち時間は増やさない）
  function omen(sc, res) {
    const f = (TestMode.active && DevForce.f2mini) || null; DevForce.f2mini = null; if (!on()) return;
    const tok = seqToken, hit = !!res.isHit, later = (ms, fn) => setTimeout(() => { if (tok === seqToken && state.phase === 'REACH') fn(); }, ms);
    if (f === 'lamp' || (!f && hit && Math.random() < MINI.lampN)) later(650, () => lamp(true));
    else if (f === 'puru' || (!f && res.bareType === 'red' && Math.random() < (hit ? MINI.puruHit : MINI.puruMiss))) later(450, () => puru(1100, true));
  }
  // RUSH中：当たりの時だけ、ごくたまに点く
  function rushLamp() { const f = TestMode.active && DevForce.f2mini === 'lamp'; if (f) DevForce.f2mini = null; if (!on() || !(f || Math.random() < MINI.lampR)) return false; lamp(true); return true; }
  // 左のレム：お試し中は筐体の前に出す。★v19.07 筐体の物なので、液晶の演出では消さない・動かさない（画面まるごとの演出の間だけ出さない）
  const rem = () => { const e = $('railRem'), s = $('railRemSlot'), host = on() ? $('cabinetShell') : $('lcdBox'); if (!e || !s) return;
    if (!s.querySelector('.f2y')) s.insertAdjacentHTML('beforeend', '<img class="f2y" src="rem_yaku.webp" alt="">');
    if (e.parentNode !== host) host.prepend(e); };
  // ロゴ役物の色：ランプ・今の画面とそろえる（7色の絵を重ねて、1枚だけ見せる）
  const LOGO = ['white', 'blue', 'green', 'purple', 'red', 'gold', 'rainbow'];
  function logoKey() {
    const c = $('cabinetShell').classList, y = $('yakumonoLogoWrap').classList, has = (q) => lcdFrame.querySelector(q);
    if (has('.f2-get')) return c.contains('cabinet-rainbow-glow') ? 'rainbow' : 'gold';
    if (has('.nf-or :is(.nf-gr, .nf-gold)')) return 'gold';
    if (y.contains('yakumono-dropped')) return y.contains('yakumono-rainbow') ? 'rainbow' : y.contains('yakumono-gold') ? 'gold' : y.contains('yakumono-red') ? 'red' : 'white';
    if (has('.f2-chal')) return has('.f2-chal.red') ? 'red' : 'purple';
    if (has('.f2-total, .f2-re')) return 'blue';
    if (c.contains('cabinet-rainbow-glow') || has('img[src*="tonari_tate"], img[src*="hikkome_tate"], img[src*="ochiburu"]')) return 'rainbow';
    if (c.contains('cabinet-red-glow')) return 'red';
    if (c.contains('cabinet-rem-glow')) return 'blue';
    if (y.contains('yakumono-chance')) return 'green';
    const rush = state.phase !== 'NORMAL' && state.rushOpen;
    if (rush && state.rushMode === 'brain') return 'purple';
    if (rush && state.rushMode === 'rem') return 'blue';
    if (c.contains('cabinet-gold-glow')) return 'gold';
    return y.contains('yakumono-rainbow') ? 'rainbow' : y.contains('yakumono-red') ? 'red' : y.contains('yakumono-gold') ? 'gold' : 'white';
  }
  let logoNow = '';
  function logo() {
    if (!on()) return; let d = $('f2Logo');
    if (!d) { d = document.createElement('div'); d.id = 'f2Logo'; d.innerHTML = LOGO.map(k => `<img class="${k}" src="lgy_${k}.webp?v=2" alt="">`).join(''); $('yakumonoLogoWrap').appendChild(d); }
    d.classList.toggle('off', $('yakumonoLogoWrap').classList.contains('yakumono-off'));
    const k = logoKey(); $('controlDock').classList.toggle('lampoff', $('cabinetShell').classList.contains('cabinet-blackout')); if (k === logoNow) return; logoNow = k; $('cabinetShell').dataset.lc = $('controlDock').dataset.lc = k;
    LOGO.forEach((n, i) => { d.children[i].style.opacity = n === k ? 1 : 0; });
  }
  { const o = new MutationObserver(logo); [$('cabinetShell'), $('yakumonoLogoWrap')].forEach(e => o.observe(e, { attributes: true, attributeFilter: ['class'] })); o.observe(lcdFrame, { childList: true }); }
  setInterval(logo, 400);
  const cab = () => { const d = $('f2Cab'); if (on() && !d.firstChild) d.innerHTML = '<img src="waku.webp" alt="">' + ['purple', 'red', 'gold', 'blue', 'rb'].map(k => `<img class="l ${k}" src="waku_${k}.webp" alt="">`).join(''); };
  function sync() {
    cab(); logo(); stage(); rem(); hud();
    document.documentElement.classList.toggle('fx2', on()); if (!on()) { clear(); closeDoor(); }
    if (typeof refreshAllDigitDisplays === 'function') refreshAllDigitDisplays();
    const b = $('btnFx2Toggle'); if (b) b.textContent = want ? '🆕 大幅アップデート：ON（押すと今の画面と見比べ）' : '大幅アップデート：OFF（今の画面）';
  }
  // システムで描く輪・稲妻・炎・虹の紙ふぶきは出さない（金の紙ふぶきだけ、少し）
  ['spawnRing', 'spawnLightning', 'burstFlames', 'burstRainbow', 'spawnRedCracks'].forEach(k => { const org = FxCanvas[k]; if (org) FxCanvas[k] = (...a) => { if (!on()) return org(...a); if (k === 'spawnRedCracks') hibi(lcdFrame, { hold: 700, z: 59 }); }; });
  // Re:Start。1 ロゴが奥から叩きつけられ、画面は白黒で止まる（6000への昇格の時も、ここまでは全く同じ）
  function restartIn() {
    if (!on()) return;
    const d = mk('f2-re', '<div class="w"></div><img class="lg" src="re_gin.webp" alt="">');
    d.querySelector('.w').animate([{ opacity: 1 }, { opacity: 0 }], { duration: 420, easing: 'ease-out', fill: 'both' });
    d.querySelector('.lg').animate([{ transform: 'translate(-50%,-50%) scale(4.2)', opacity: .2 }, { transform: 'translate(-50%,-50%) scale(1)', opacity: 1, offset: .62 }, { transform: 'translate(-50%,-50%) scale(1)', opacity: 1, offset: .9 }, { transform: 'translate(-50%,-50%) scale(1)', opacity: 0 }], { duration: 420, easing: 'cubic-bezier(.5,0,.9,.6)', fill: 'both' });
    setTimeout(() => { if (d.isConnected) { snd('playDon'); shake(16, 360); } }, 250); setTimeout(() => d.remove(), 460);
  }
  // 2 本物だけ：ロゴに色が戻り、今までの場面が今→昔へ巻き戻る。残り回数も144へ → 暗転
  async function restartGo(tok, { stop = false } = {}) {     // stop：色が戻った所で返す（ここで引き裂く昇格用。それまでは本物と同じ）
    const d = mk('f2-re', '<div class="mk"><i></i></div><img class="lg" src="re_ao.webp" alt="">'), r = $('hudRushRemain'), from = Math.max(0, +(r && r.textContent.replace(/\D/g, '')) || 0), T = 850, t0 = performance.now();
    try {
      snd('playWhoosh', .85); snd('playGashan');
      d.querySelector('.mk i').animate([{ transform: 'translateY(0)' }, { transform: 'translateY(-100%)' }], { duration: T, easing: 'steps(9, end)', fill: 'both' });      // 1場面 約0.09秒。明るさは絵の方でそろえてある
      for (let k = 0; k < 1;) { k = Math.min(1, (performance.now() - t0) / T); if (r) r.textContent = String(Math.round(from + (144 - from) * k)); await wait(30, tok); }
      if (stop) return;
      d.querySelector('.mk').remove(); snd('playPuchun');
      await d.querySelector('.lg').animate([{ transform: 'translate(-50%,-50%) scale(1)', opacity: 1 }, { transform: 'translate(-50%,-50%) scale(1.06,.02)', opacity: 1, offset: .7 }, { transform: 'translate(-50%,-50%) scale(0,.02)', opacity: 0 }], { duration: 170, easing: 'ease-in', fill: 'both' }).finished;
      await wait(70, tok);
    } finally { if (!stop || tok !== seqToken) d.remove(); }
  }
  // ひび割れ：絵を1枚貼り、割れる時はその絵を切り分けて落とす（動かすのは transform と opacity だけ）
  function hibi(host, { x, y, z = 46, hold = 300 } = {}) {
    if (!on() || !host) return null;
    const W = host.clientWidth, H = host.clientHeight; if (x == null) { x = W / 2; y = H / 2; }
    const h = Math.max(H * .55, Math.max(y, H - y), Math.max(x, W - x) * 858 / 720) * 2.04, w = h * 720 / 858;
    const d = document.createElement('div'); d.className = 'f2-hibi'; d.style.zIndex = z;
    const P = (clip) => { const i = document.createElement('i'); i.style.cssText = `left:${x - w / 2}px;top:${y - h * .51}px;width:${w}px;height:${h}px;${clip ? `clip-path:polygon(${clip})` : ''}`; d.appendChild(i); return i; };
    const one = P(); host.appendChild(d);
    one.animate([{ transform: 'scale(.55)', opacity: 0 }, { transform: 'scale(1.03)', opacity: 1, offset: .6 }, { transform: 'scale(1)', opacity: 1 }], { duration: 130, easing: 'ease-out' });
    const shatter = () => {
      if (!one.isConnected) return; one.remove();
      const R = [[0, 0], [30, 0], [62, 0], [100, 0], [100, 34], [100, 66], [100, 100], [66, 100], [34, 100], [0, 100], [0, 62], [0, 28]];     // ふちの点。真ん中から放射状に切る
      R.forEach((p, k) => { const q = R[(k + 1) % R.length], mx = (p[0] + q[0]) / 2 - 50, my = (p[1] + q[1]) / 2 - 50;
        P(`50% 51%, ${p[0]}% ${p[1]}%, ${q[0]}% ${q[1]}%`).animate([{ transform: 'none', opacity: 1 }, { transform: `translate(${mx * .12}%, ${my * .1}%) rotate(${mx * .05}deg)`, opacity: 1, offset: .25 }, { transform: `translate(${mx * .7}%, ${60 + my * .5}%) rotate(${mx * .9}deg) scale(.8)`, opacity: 0 }], { duration: 620 + (k % 4) * 70, easing: 'cubic-bezier(.5,0,.9,.6)', fill: 'forwards' }); });
      setTimeout(() => d.remove(), 900);
    };
    if (hold) { setTimeout(shatter, hold); setTimeout(() => d.remove(), hold + 950); }
    return { el: d, shatter, pulse: () => one.animate([{ transform: 'scale(1)', opacity: .55 }, { transform: 'scale(1.05)', opacity: 1, offset: .3 }, { transform: 'scale(1)', opacity: 1 }], { duration: 300, easing: 'ease-out' }) };
  }
  function setOn(v) { want = !!v; sync(); }
  if (typeof playKaworuSequence === 'function') { const org = playKaworuSequence; window.playKaworuSequence = async (...a) => { keep++; try { return await org(...a); } finally { keep--; } }; }

  // ---------------- 白鯨攻略戦（初当たり3000だけ）：月の夜 → 白鯨が枠の外まで飛びかかる → 長押しで力をためて撃破 → 白鯨討伐3000
  const WH = ['wh_moon.webp', 'wh_gekiha.webp', 'wh_3000.webp', 'wh_bg.webp', 'wh_kujira.webp', 'wh_hou.webp', 'wh_btn.webp', 'wh_naga.webp', 'niziiro.jpg'];
  const WP = { gekiha: [9.84, 18.49, 79.86, 14.76], t3000: [8.22, 43.66, 83.91, 48], kujira: [15.62, 11.89, 84.38, 65.54], hou: [7.87, 65.97, 89.47, 25.26], btn: [9.72, 30.56, 32.64, 20.05], naga: [10.42, 21.27, 28.24, 9.29], gg: [11.5, 51.6, 29, 3.2] };     // 絵の中での場所（左・上・幅・高さ %）
  const whSize = (e) => { const W = lcdFrame.clientWidth, H = lcdFrame.clientHeight, w = Math.max(W, H * .75); e.style.width = w + 'px'; e.style.height = w / .75 + 'px'; };
  const whPart = (host, k, html, z) => { const e = document.createElement('div'); if (k) { const p = WP[k]; e.style.cssText = `left:${p[0]}%;top:${p[1]}%;width:${p[2]}%;height:${p[3]}%;will-change:transform`; } else e.className = 'full'; if (z) e.style.zIndex = z; e.innerHTML = html; host.appendChild(e); return e; };
  const whAn = (e, k, ms, o = {}) => e.animate(k, { duration: ms, fill: 'both', easing: 'ease-out', ...o });
  const whImg = (f) => `<img src="wh_${f}.webp" alt="" draggable="false">`;
  const whWhite = (d, ms, c = '#fff') => { const w = document.createElement('div'); w.style.cssText = `position:absolute;inset:0;z-index:30;background:${c}`; d.appendChild(w); if (ms) whAn(w, [{ opacity: 1 }, { opacity: 0 }], ms).finished.then(() => w.remove(), () => {}); return w; };
  async function whale(tok) {
    await NewFx.ready(WH, 4000); lcdFrame.querySelectorAll('.wh-bg').forEach(e => e.remove());
    const cab = $('cabinetShell'), d = mk('wh-bg', '<div class="wh-in"></div>'), a = d.firstChild; whSize(a); let fg = null, r3 = null, raf = 0, up = null;
    try {
      // 1 月の夜
      const mo = whPart(a, '', whImg('moon')); whAn(mo, [{ opacity: 0, transform: 'scale(1.22)' }, { opacity: 1, offset: .2 }, { transform: 'scale(1)' }], 2100); snd('playWhaleSiren');
      await wait(620, tok);
      const g = whPart(a, 'gekiha', whImg('gekiha')); whAn(g, [{ transform: 'scale(2.6)', opacity: 0 }, { transform: 'scale(.95)', opacity: 1, offset: .75 }, { transform: 'scale(1)' }], 260); snd('playDon');
      await wait(480, tok);
      const t3 = whPart(a, 't3000', whImg('3000')); whAn(t3, [{ transform: 'scale(2.8)', opacity: 0 }, { transform: 'scale(.95)', opacity: 1, offset: .75 }, { transform: 'scale(1)' }], 280); setTimeout(() => { if (t3.isConnected) { shake(7, 380); snd('playFile', 'slam'); } }, 200);
      await wait(1150, tok);
      // 2 白鯨が飛びかかる
      mo.remove(); g.remove(); t3.remove(); whWhite(d, 320); const bg = whPart(a, '', whImg('bg')); whAn(bg, [{ transform: 'scale(1.5)' }, { transform: 'scale(1)' }], 900);
      const br = cab.getBoundingClientRect(), k = cab.offsetWidth / br.width, ar = a.getBoundingClientRect(), R = { left: (ar.left - br.left) * k, top: (ar.top - br.top) * k, width: ar.width * k, height: ar.height * k };
      fg = document.createElement('div'); fg.className = 'wh-fg'; cab.appendChild(fg); const inn = document.createElement('div'); inn.className = 'wh-in'; inn.style.cssText = `left:${R.left}px;top:${R.top}px;width:${R.width}px;height:${R.height}px;translate:none;z-index:2`;
      const c = { p: 0, hit: 0 }, p = WP.kujira, KR = { left: R.left + R.width * p[0] / 100, top: R.top + R.height * p[1] / 100, width: R.width * p[2] / 100, height: R.height * p[3] / 100 };
      r3 = window.Rem3D && Rem3D.whale(fg, KR, c); let fl = null; fg.appendChild(inn);
      if (!r3) { fl = whPart(inn, 'kujira', whImg('kujira')); whAn(fl, [{ transform: 'scale(.1) rotate(20deg)', opacity: 0 }, { transform: 'scale(1.3)', opacity: 1, offset: .5 }, { transform: 'scale(1)' }], 700); }
      snd('playWhaleSiren'); setTimeout(() => { if (d.isConnected) { shake(9, 460); snd('playFile', 'ban'); try { vibe([160]); } catch (e) {} } }, 270);
      await wait(720, tok);
      // 3 砲とボタン
      const ho = whPart(inn, 'hou', whImg('hou')); whAn(ho, [{ transform: 'translateX(-120%) rotate(-8deg)' }, { transform: 'translateX(4%)', offset: .75 }, { transform: 'none' }], 420); snd('playGashan');
      await wait(380, tok);
      const na = whPart(inn, 'naga', whImg('naga')), bt = whPart(inn, 'btn', whImg('btn') + '<div class="gl"></div>'), gg = whPart(inn, 'gg', '<i></i>'); bt.classList.add('wh-btn'); gg.className = 'wh-gg'; const gl = bt.lastChild, gi = gg.firstChild;
      [na, bt].forEach(e => whAn(e, [{ transform: 'scale(0)' }, { transform: 'scale(1.18)', offset: .7 }, { transform: 'scale(1)' }], 300)); whAn(gg, [{ opacity: 0 }, { opacity: 1 }], 300);
      const beat = na.animate([{ scale: 1 }, { scale: 1.1 }, { scale: 1 }], { duration: 700, iterations: Infinity, easing: 'ease-in-out' });
      try { triggerLamp('rainbow', '長押し!!'); } catch (e) {}
      // 4 長押し：押している間だけたまる。離すと、ゆっくり戻る
      await new Promise((res, rej) => {
        let on2 = false, last = performance.now(), vb = 0; const down = (e) => { e.preventDefault(); if (!on2) { on2 = true; snd('playWhoosh', .5); } };
        up = () => { on2 = false; }; bt.addEventListener('pointerdown', down); ['pointerup', 'pointercancel', 'blur'].forEach(x => window.addEventListener(x, up)); setSpaceTarget(bt, { hold: true });
        const f = (now) => {
          if (tok !== seqToken) return rej('CANCELLED'); const dt = Math.min(60, now - last); last = now; c.p = Math.max(0, Math.min(1, c.p + (on2 ? dt / 1500 : -dt / 900))); const P = c.p, j = P * 5;
          gi.style.transform = `scaleX(${P})`; gl.style.opacity = P * .8; bt.style.translate = on2 ? `0 ${2 + Math.sin(now / 17) * j * .4}px` : '0 0'; ho.style.translate = `${-P * 26 + Math.sin(now / 13) * j * .6}px ${Math.cos(now / 11) * j * .6}px`; bg.style.scale = 1 + P * .22; if (fl) fl.style.scale = 1 + P * .3;
          if (on2 && now - vb > 180) { vb = now; try { vibe([20 + P * 70 | 0]); } catch (e) {} }
          if (P >= 1) return res(); raf = requestAnimationFrame(f);
        }; raf = requestAnimationFrame(f);
      });
      // 5 撃破
      setSpaceTarget(null); drop(); beat.cancel(); [na, bt, gg].forEach(e => whAn(e, [{ opacity: 1 }, { opacity: 0 }], 120)); snd('playFile', 'ban'); snd('playSlash'); try { vibe([260, 50, 200]); } catch (e) {}
      whAn(ho, [{ transform: 'none' }, { transform: 'translate(26%,-62%) rotate(-32deg) scale(1.15)' }], 130, { easing: 'ease-in' }); await wait(130, tok);
      c.hit = performance.now(); whWhite(fg, 360); shake(11, 620); snd('playFile', 'slam'); if (fl) whAn(fl, [{ transform: 'none', opacity: 1 }, { transform: 'scale(.15) rotate(40deg)', opacity: 0 }], 600, { easing: 'ease-in' });
      whAn(ho, [{ transform: 'translate(26%,-62%) rotate(-32deg) scale(1.15)' }, { transform: 'translate(60%,-190%) rotate(-32deg) scale(.5)', opacity: 0 }], 520, { easing: 'ease-in' });
      await wait(560, tok);
    } finally { cancelAnimationFrame(raf); setSpaceTarget(null); if (up) ['pointerup', 'pointercancel', 'blur'].forEach(x => window.removeEventListener(x, up)); if (r3) r3.hide(); if (fg) fg.remove(); if (tok !== seqToken) d.remove(); }
  }
  // 虹の中に「白鯨討伐 3000 BONUS」
  async function whaleWin(tok) {
    lcdFrame.querySelectorAll('.wh-bg').forEach(e => e.remove()); const d = mk('wh-bg', '<div class="wh-in"></div>'), a = d.firstChild; whSize(a); let r3 = null;
    try {
      const bg = whPart(a, '', '<img src="niziiro.jpg" alt="" style="object-fit:cover">'); whAn(bg, [{ transform: 'scale(1.5)' }, { transform: 'scale(1)' }], 1600); whWhite(d, 520); setAmbientBg('rainbow'); setSunburst(true); setPremiaFrame(true); triggerLamp('rainbow', '3,000!!');
      const im = document.createElement('img'); im.src = 'wh_3000.webp'; im.alt = '白鯨討伐 3000 BONUS'; im.style.cssText = 'inset:auto;left:5%;top:24%;width:90%;height:auto'; a.appendChild(im);
      r3 = window.Rem3D && Rem3D.slam(im, 'wh_3000.webp', 'wh3000', [.42, .20, .02]); if (!r3) whAn(im, [{ transform: 'scale(2.8)', opacity: 0 }, { transform: 'scale(.95)', opacity: 1, offset: .75 }, { transform: 'scale(1)' }], 320);
      setTimeout(() => { if (d.isConnected) { shake(9, 520); snd('playFile', 'slam'); snd('play3000Jackpot'); try { vibe([200, 60, 300]); FxCanvas.burstRainbow(56); } catch (e) {} } }, 250);
      await wait(2700, tok);
    } finally { if (r3) r3.hide(); d.remove(); clearGlobalChaosEffects(); }
  }
  // 大きな絵の「ぼかし・明るさ」の動きはスマホで重いので、移動と透明度だけにする（最後が元の見た目に戻る物・消える物だけ）
  { const org = Element.prototype.animate; Element.prototype.animate = function (kf, op) {
    if (on() && Array.isArray(kf) && kf.length > 1 && kf.some(k => k && /blur|brightness/.test(k.filter || ''))) { const z = kf[kf.length - 1], fl = z.filter || ''; if (!fl || z.opacity === 0 || !/[a-z-]+\((?!1\)|0\)|0px\)|1\.0)/.test(fl)) kf = kf.map(({ filter, ...r }) => r); }
    return org.call(this, kf, op); }; }
  let pre = false;
  function preload() { if (pre || !on()) return; pre = true; if (window.Rem3D) setTimeout(Rem3D.init, 2500); ['niziiro.jpg', 'gd_total.webp', 'oni_kin.webp', ...KU, ...WH.slice(0, 8), 'oni_waku.webp', 'zetsu.webp', 'elsa_uzu.webp', 'elsa_sp.webp', 'sl_6000.webp', 'hd_pt_p.webp', 'hd_x_p.webp', ...['gt', 'gb', 'gd', 'rd', 'pd'].map(x => `sp_${x}.webp`), 'hibi.webp', 'kiri_hono2.webp', 'kiri_hoshi.webp', 'kiri_hahen.webp', 'kiri_glass.webp', 'kiri_baku.webp', 'kiri_yami.webp', 'kiri_tsume.webp', 'total_tate.webp', 'lace2.webp', 'urga_tate.webp', 'restart_tate.webp', 're_mono.webp', 're_gin.webp', 're_ao.webp', 're_maki.webp', 'pete_tate.webp', 'excellent_tate.webp', 'kin_hikari.webp', 'get_all.webp', 'get_lt2.webp', 'nf_emblem.webp', 'nf_goldrem.webp', 'nf_re_g.webp', 'nf_re.webp', 'nf_300.webp', 'nf_last1500.webp', 'oni_tate.webp', 'atk_tate.webp', 'push_tate.webp', 'hikkome_tate.webp', 'tonari_tate.webp', 'hd_pt.webp', 'hd_rush.webp', 'hd_x.webp', 'hd_time.webp', 'bg_uzu.webp', 'zf_7.webp', ...[...'12345678'].flatMap(n => [`zg_${n}.webp`, `zt_${n}.webp${ZV}`]), 'nf_rem.webp', 'cut_rem.webp', 'wd_pt4.webp', '1500.jpg', ...['rem', 'pete'].flatMap(c => ['green', 'red', 'gold'].map(k => `ci_${c}_${k}.webp`)), 'red_haikei.webp', 'lg_last.webp', 'btn_red.webp', 'nf_kline.webp', 'btn.png', 'door_p.webp', ...[...'0123456789'].flatMap(n => [`rd_${n}.webp`, `gd_${n}.webp?v=2`, `gt_${n}.webp`, `gb_${n}.webp`]), ...['ready', 'go', 'ready_g', 'go_g', 'oniyari', 'aragae', 'pete', 'elsa', 'urga', 'chal', 'rsel'].map(n => `lg_${n}.webp`)].forEach(f => LoadQ.add(2, f)); }     // ★v19 一度に全部ではなく、3枚ずつ順に読む

  // ---------------- テストツールのボタン
  const reachTest = (o) => { devReturnToNormal(); DevForce.f2reach = o; startNormalReach({ isHit: !!o.hesoType, hesoType: o.hesoType || null, bareType: 'red' }); };
  const sbTest = (h, f) => { devReturnToNormal(); DevForce.f2sb = f; startNormalReach({ isHit: true, hesoType: h, bareType: 'red' }); };
  const lastTest = (bt) => runRushFxTest({ setup: () => { state.stRemaining = 4; if (bt && bt !== 'RESTART') DevForce.f2rev = true;
    const m = { isReserve: false, remSakibare: false, remPat: 'NORMAL' }; state.stLookaheadQueue = [0, 1, 2, 3].map(i => ({ ...m, hit: i === 3 && !!bt, bonusType: i === 3 && bt ? bt : null })); updateStatsUI(); } });
  const TEST = {
    f2_toggle: () => { setOn(!want); showToast(want ? '🆕 大幅アップデート ON' : '大幅アップデート OFF（今の画面）', 1700); },
    f2_r3: async () => { devReturnToNormal(); if (window.Rem3D) await Rem3D.init(); try { await rushGet(seqToken); } catch (e) {} try { setCabinetGlow('idle'); } catch (e) {} },
    f2_win: () => { DevForce.f2chal = 'win'; direct('1500_RUSH'); },
    f2_red: () => { DevForce.f2chal = 'red'; direct('1500_RUSH'); },
    f2_rev: () => { DevForce.f2chal = 'rev'; direct('1500_RUSH'); },
    f2_lose: () => { DevForce.f2chal = 'lose'; direct('1500_NORM'); },
    f2_lace: () => { DevForce.f2chal = 'lace'; direct('1500_NORM'); },
    f2_shiro: () => { devReturnToNormal(); DevForce.shiro = true; startNormalReach({ isHit: true, hesoType: '3000_RUSH', bareType: null }); },
    f2_totsu: () => { devReturnToNormal(); DevForce.totsu = DevForce.shiro = true; startNormalReach({ isHit: true, hesoType: '3000_RUSH', bareType: null }); },
    f2_init: () => { devReturnToNormal(); setReels(7, 3, 7, { init: true }); },
    f2_reach: () => reachTest({ titleColor: 'red', cutinColor: 'red' }),
    f2_pete: () => reachTest({ titleColor: "red", cutinColor: "red", badge: "鬼がかり予告", category: "鬼がかったやり方SP", title: "vs ペテルギウス", sub: "見えざる手を断ち切れ!!" }),
    f2_elsa: () => reachTest({ titleColor: "red", cutinColor: "red", badge: "鬼がかり予告", category: "鬼がかったやり方SP", title: "vs エルザ", sub: "運命のジャッジ!!" }),
    f2_elsag: () => reachTest({ titleColor: 'white', cutinColor: 'green', badge: '鬼がかり予告', category: '鬼がかったやり方SP', title: 'vs エルザ', sub: '運命のジャッジ!!' }),
    f2_ara: () => reachTest({ titleColor: "red", cutinColor: "red", badge: "抗えチャンス", category: "抗えSPリーチ", title: "死の運命に抗え", sub: "ボタン一撃で突破せよ!!" }),
    f2_rsel: () => { devReturnToNormal(); RushSelect.open("onigakari").then(() => devReturnToNormal()); },
    f2_restart: () => runRushFxTest({ setup: () => { state.stRemaining = 89; state.stLookaheadQueue = [{ hit: true, bonusType: 'RESTART', isReserve: false, remSakibare: false, remPat: 'NORMAL' }]; updateStatsUI(); } }),
    f2_rip: (k = '1500') => runRushFxTest({ setup: () => { setTimeout(() => runRush6000Sequence({ forceFake: k, crash: 'slash' }), 900); } }),
    f2_ripb: (k = '1500') => runRushFxTest({ mode: 'brain', setup: () => { setTimeout(() => runRush6000Sequence({ forceFake: k, crash: 'slash' }), 900); } }), f2_ripb3: () => TEST.f2_ripb('300'),
    f2_ripgo: (k = 'restart', t = 'go', m) => { DevForce.promoAt = t; runRushFxTest({ mode: m, setup: () => { setTimeout(() => runRush6000Sequence({ forceFake: k, crash: 'slash' }), 900); } }); }, f2_riprw: () => TEST.f2_ripgo('restart', 'rew'), f2_ripfa: () => TEST.f2_ripgo('1500', 'fast'), f2_ripla: () => TEST.f2_ripgo('300', 'late'), f2_ripgob: () => TEST.f2_ripgo('restart', 'go', 'brain'),
    f2_rip3: () => TEST.f2_rip('300'), f2_ripr: () => TEST.f2_rip('restart'),
    f2_nlamp: () => { devReturnToNormal(); DevForce.f2mini = 'lamp'; startNormalReach({ isHit: true, hesoType: '1500_RUSH', bareType: 'red' }); },
    f2_npuru: () => { devReturnToNormal(); DevForce.f2mini = 'puru'; startNormalReach({ isHit: true, hesoType: '1500_RUSH', bareType: 'red' }); },
    f2_rlamp: () => runRushFxTest({ hit: 'BONUS_1500', setup: () => { DevForce.f2mini = 'lamp'; } }),
    f2_ura: () => sbTest('1500_RUSH', { ura: 1 }),
    f2_sbrb: () => sbTest('3000_RUSH', { rb: 1 }),
    f2_popo: () => sbTest('3000_RUSH', { popo: 1 }),
    f2_sp: () => reachTest({ isPremier: true, titleColor: 'gold', cutinColor: 'gold', badge: '鬼がかってますね予告', category: '鬼がかったやり方SP', title: 'vs ウルガルム', sub: 'レム覚醒!! 運命の一撃!!', hesoType: '1500_RUSH' }),
    f2_go: () => runRushFxTest({ setup: () => { const t = setInterval(() => { clearInterval(t); readyGo('INIT_1500'); }, 950); } }),
    f2_gogold: () => runRushFxTest({ setup: () => { setTimeout(() => readyGo('BONUS_6000', { gold: true }), 950); } }),
    f2_last10: () => runRushFxTest({ setup: () => { state.stRemaining = 11; for (let i = 0; i < 16; i++) state.stLookaheadQueue.push({ hit: false, bonusType: null, isReserve: false, remSakibare: false, remPat: 'NORMAL' }); updateStatsUI(); } }),
    f2_last: () => lastTest(false), f2_last15: () => lastTest('BONUS_1500'), f2_last3: () => lastTest('BONUS_300'), f2_lastre: () => lastTest('RESTART'),
    f2_door: (small) => runRushFxTest({ setup: () => { window.__rushT0 = Date.now() - 2537000; Object.assign(state, small === 1 ? { rushDisp: 4830, rushNet: 4490, rushChains: 3, rush6000Count: 0, rush1500Count: 3, rush300Count: 1 } : { rushDisp: 24300, rushNet: 22600, rushChains: 7, rush6000Count: 3, rush1500Count: 4, rush300Count: 1 }); setTimeout(() => { if (state.phase === 'RUSH') { stopAuto(); finishRush(null, false); } }, 600); } }),
    f2_door2: () => { TEST.f2_door(1); },
    f2_6000: () => runRushFxTest({ hit: 'BONUS_6000', setup: () => { DevForce.surprise = 'ochi'; } })
  };
  function direct(heso) {      // リーチを飛ばして、当たりの瞬間から見る
    const c = DevForce.f2chal; devReturnToNormal(); DevForce.f2chal = c;
    const sc = buildNormalScenario({ isHit: true, hesoType: heso, bareType: 'red' }); Object.assign(sc, { isPremier: false, isWhale: false });
    setActiveScene('reach'); state.phase = 'REACH'; setControlMode('BUSY'); state.pendingReach = sc; resolveNormalReach();
  }
  function test(k) { promoTestMenu.classList.add('hidden'); if (k !== 'f2_toggle' && !want) showToast('大幅アップデートOFFの見た目です', 1500); TEST[k](); }

  // 保留連：当たりの画面の上に「保留連」の帯が走り、白く光って次の当たりの画面へ
  async function horyu(tok) {
    document.querySelectorAll('.f2-hr').forEach(x => x.remove());
    const d = document.createElement('div'); d.className = 'f2-hr'; d.innerHTML = `<div class="b"><div class="t">${window.NewFx ? NewFx.pz('保留連!!', 'gold') : '保留連!!'}</div></div><i></i>`; lcdFrame.appendChild(d);
    d.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 80, fill: 'both' });
    d.querySelector('.b').animate([{ transform: 'rotate(-6deg) scaleX(0)' }, { transform: 'rotate(-6deg) scaleX(1)' }], { duration: 140, easing: 'ease-out', fill: 'both' });
    d.querySelector('.t').animate([{ transform: 'scale(2.4)', opacity: 0 }, { transform: 'scale(.94)', opacity: 1, offset: .7 }, { transform: 'none', opacity: 1 }], { duration: 240, delay: 60, easing: 'ease-out', fill: 'both' });
    snd('playFile', 'ban'); setTimeout(() => { if (d.isConnected) { shake(8, 240); try { vibe([60]); } catch (e) {} } }, 210);
    try {
      await wait(720, tok); d.querySelector('i').animate([{ opacity: 0 }, { opacity: .8 }], { duration: 90, fill: 'both' }); await wait(95, tok);
      d.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 220, fill: 'both' }); setTimeout(() => d.remove(), 230);
    } catch (e) { d.remove(); throw e; }
  }
  return { rip, totsu, rgSkip, lamp, puru, omen, rushLamp, idlePush, ochi, drop, upStep, horyu, whale, whaleWin, nums, sakibare, land, unland, kusari, hibi, failTotal, restartIn, restartGo, rushGet, digit, face, isInit, reachWait, roll, slideAll, on, lite, sync, setOn, preload, firstHit, challengeIn, challengeLabel, challengeWin, challengeLose, endChallenge, reach, title, waku, cutin, readyGo, tension, lastSpin, lastStop, door, hit6000, clear, test };
})();
window.Fx2 = Fx2; Fx2.sync();
{ const put = () => { const n = document.getElementById('nfNorm'); if (!n) return setTimeout(put, 50); const k = document.createElement('div'); k.id = 'f2Art'; k.innerHTML = '<b></b><i></i>'; n.appendChild(k); Fx2.sync(); }; put(); }     // 背景の箱ができたら、1回目の景色を貼る（箱より先に読み込みが終わると、回すまで真っ暗だった）
// 公開中は、開いたあとに絵を少しずつ先読みする（お試し中は TestMode が呼ぶ）
if (typeof LoadQ !== 'undefined') LoadQ.afterNormal(() => { try { Fx2.preload(); } catch (e) {} });
