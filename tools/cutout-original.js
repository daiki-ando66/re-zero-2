// ★遊ぶ時には読み込まれません。v17.11 まで、開くたびにスマホの中でやっていた「白い背景を消す・色を変える・切り分ける」処理の控えです。
// cut_*.webp はこの処理の結果を保存したものです（作り方は README.md）。
// -------------------------------------------------------------------------
// 2. 画像素材エンジン（rezeroロゴ全色生成・図柄・ロゴ・ウェディング素材）
// -------------------------------------------------------------------------
const Assets = (() => {
  let onigakariSrc = null;
  let remLampUrl = null;
  let botanUrl = null;
  let premiaFrameUrl = null;
  const yakumono = { white: null, red: null, gold: null, rainbow: null };
  const peteFrames = new Array(6).fill(null);
  const digits = {};
  const wedding = { bg1: null, gensitu: null, stairs: null, arch: null, btn: null, onigakari: null };
  const logos = {
    brainRush: null, wedding: null, brain6000: null, oniRush: null, oni6000: null,
    rezeroChain: null, rezeroPurple: null, furueru: null
  };
  const vstock = { oniHaikei: null, v1500: null, v300: null, bg1500: null, bg300: null, restart: null, niziiro: null };

  function applyCleanWhiteCutout(c, w, h, thresh = 230, softFlame = false) {
    const imgData = c.getImageData(0, 0, w, h);
    const d = imgData.data;
    const total = w * h;
    const visited = new Uint8Array(total);
    const isBg = (idx) => {
      const p = idx * 4;
      const r = d[p], g = d[p + 1], b = d[p + 2];
      return r > thresh && g > thresh && b > thresh && (Math.max(r, g, b) - Math.min(r, g, b)) < (softFlame ? 34 : 26);
    };

    const queue = new Int32Array(total);
    let head = 0, tail = 0;
    const push = (idx) => { if (!visited[idx]) { visited[idx] = 1; queue[tail++] = idx; } };
    for (let x = 0; x < w; x++) { push(x); push((h - 1) * w + x); }
    for (let y = 1; y < h - 1; y++) { push(y * w); push(y * w + (w - 1)); }

    while (head < tail) {
      const idx = queue[head++];
      if (!isBg(idx)) continue;
      d[idx * 4 + 3] = 0;
      const x = idx % w, y = (idx - x) / w;
      if (x > 0) push(idx - 1);
      if (x < w - 1) push(idx + 1);
      if (y > 0) push(idx - w);
      if (y < h - 1) push(idx + w);
    }

    if (softFlame) {
      for (let pass = 0; pass < 4; pass++) {
        const snap = new Uint8Array(total);
        for (let i = 0; i < total; i++) snap[i] = d[i * 4 + 3];
        for (let y = 1; y < h - 1; y++) {
          for (let x = 1; x < w - 1; x++) {
            const idx = y * w + x;
            if (snap[idx] === 0) continue;
            if (snap[idx - 1] < 200 || snap[idx + 1] < 200 || snap[idx - w] < 200 || snap[idx + w] < 200) {
              const p = idx * 4;
              const r = d[p], g = d[p + 1], b = d[p + 2];
              const minC = Math.min(r, g, b);
              if (minC > 165) {
                const newA = Math.max(0, Math.round(((255 - minC) / 90) * 255));
                d[p + 3] = Math.min(d[p + 3], newA);
                if (newA > 12) {
                  const f = 255 / Math.max(60, newA);
                  d[p] = Math.min(255, Math.round(Math.max(0, r - (255 - newA)) * f));
                  d[p + 1] = Math.min(255, Math.round(Math.max(0, g - (255 - newA)) * f));
                  d[p + 2] = Math.min(255, Math.round(Math.max(0, b - (255 - newA)) * f));
                }
              }
            }
          }
        }
      }
      c.putImageData(imgData, 0, 0);
      return;
    }

    const origA = new Uint8Array(total);
    for (let i = 0; i < total; i++) origA[i] = d[i * 4 + 3];
    for (let y = 1; y < h - 1; y++) {
      for (let x = 1; x < w - 1; x++) {
        const idx = y * w + x;
        if (origA[idx] === 0) continue;
        const nTrans = (origA[idx - 1] === 0 ? 1 : 0) + (origA[idx + 1] === 0 ? 1 : 0) + (origA[idx - w] === 0 ? 1 : 0) + (origA[idx + w] === 0 ? 1 : 0);
        if (nTrans > 0) {
          const p = idx * 4;
          const lum = (d[p] + d[p + 1] + d[p + 2]) / 3;
          if (lum > 195) d[p + 3] = 0;
          else d[p + 3] = Math.round(d[p + 3] * (nTrans >= 2 ? 0.45 : 0.72));
        }
      }
    }
    c.putImageData(imgData, 0, 0);
  }


  // ★rezero_logo.jpg / rezero.jpg：金フチを残して白文字内部だけ 赤/金/虹 へ着色生成★
  function processYakumonoLogo(img0) {
    try {
      const img = img0;
      const iw = img.naturalWidth || img.width, ih = img.naturalHeight || img.height;
      const scale = Math.min(1, 1200 / Math.max(iw, ih));
      const w = Math.max(10, Math.round(iw * scale));
      const h = Math.max(10, Math.round(ih * scale));
      const baseCv = document.createElement('canvas'); baseCv.width = w; baseCv.height = h;
      const bc = baseCv.getContext('2d');
      bc.imageSmoothingEnabled = true; bc.imageSmoothingQuality = 'high';
      bc.drawImage(img, 0, 0, w, h);
      applyCleanWhiteCutout(bc, w, h, 228, false);
      const trimmed = trimTransparentCanvas(baseCv, 4);
      yakumono.white = trimmed.toDataURL('image/png');

      const tw = trimmed.width, th = trimmed.height;
      const baseData = trimmed.getContext('2d').getImageData(0, 0, tw, th);

      function makeVariant(mode) {
        const cv = document.createElement('canvas'); cv.width = tw; cv.height = th;
        const c = cv.getContext('2d');
        const out = c.createImageData(tw, th);
        const s = baseData.data, d = out.data;
        const stops = [
          [244, 114, 182], [250, 204, 21], [74, 222, 128], [56, 189, 248], [192, 132, 252], [251, 113, 133]
        ];
        for (let y = 0; y < th; y++) {
          const vy = y / Math.max(1, th - 1);
          for (let x = 0; x < tw; x++) {
            const p = (y * tw + x) * 4;
            const r = s[p], g = s[p + 1], b = s[p + 2], a = s[p + 3];
            d[p] = r; d[p + 1] = g; d[p + 2] = b; d[p + 3] = a;
            if (a < 180) continue;
            const mx = Math.max(r, g, b), mn = Math.min(r, g, b);
            // 金フチ(彩度高)と黒縁(暗部)は保護し、白文字内部だけ着色
            if (mn > 195 && (mx - mn) < 34) {
              const lum = (r + g + b) / 765;
              if (mode === 'red') {
                d[p]     = Math.min(255, Math.round((255 - vy * 35) * lum));
                d[p + 1] = Math.round((155 - vy * 125) * lum);
                d[p + 2] = Math.round((145 - vy * 120) * lum);
              } else if (mode === 'gold') {
                d[p]     = Math.min(255, Math.round(255 * lum));
                d[p + 1] = Math.round((245 - vy * 70) * lum);
                d[p + 2] = Math.round((185 - vy * 155) * lum);
              } else if (mode === 'rainbow') {
                const t = ((x / Math.max(1, tw)) * 1.15 + vy * 0.25) % 1;
                const pos = t * (stops.length - 1);
                const i0 = Math.floor(pos), i1 = Math.min(stops.length - 1, i0 + 1), f = pos - i0;
                const cr = stops[i0][0] + (stops[i1][0] - stops[i0][0]) * f;
                const cg = stops[i0][1] + (stops[i1][1] - stops[i0][1]) * f;
                const cb = stops[i0][2] + (stops[i1][2] - stops[i0][2]) * f;
                d[p]     = Math.min(255, Math.round((cr * 0.86 + 38) * lum));
                d[p + 1] = Math.min(255, Math.round((cg * 0.86 + 38) * lum));
                d[p + 2] = Math.min(255, Math.round((cb * 0.86 + 38) * lum));
              }
            }
          }
        }
        c.putImageData(out, 0, 0);
        return cv.toDataURL('image/png');
      }

      yakumono.red = makeVariant('red');
      yakumono.gold = makeVariant('gold');
      yakumono.rainbow = makeVariant('rainbow');

      const el = document.getElementById('yakumonoLogoImg');
      if (el && !el.src) el.src = yakumono.white;
    } catch (e) {}
  }

  function processPremiaFrame(img) {
    try {
      const scale = Math.min(1, 960 / Math.max(img.naturalWidth, img.naturalHeight));
      const w = Math.max(1, Math.round(img.naturalWidth * scale));
      const h = Math.max(1, Math.round(img.naturalHeight * scale));
      const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
      const c = cv.getContext('2d');
      c.imageSmoothingEnabled = true; c.imageSmoothingQuality = 'high';
      c.drawImage(img, 0, 0, w, h);
      const imgData = c.getImageData(0, 0, w, h);
      const d = imgData.data;
      for (let i = 0; i < w * h; i++) {
        const p = i * 4;
        const r = d[p], g = d[p + 1], b = d[p + 2];
        const mx = Math.max(r, g, b), mn = Math.min(r, g, b);
        const sat = mx - mn;
        if (mx < 58 && sat < 24) d[p + 3] = 0;
        else if (mx < 90 && sat < 28) d[p + 3] = Math.round(((mx - 58) / 32) * 200);
      }
      c.putImageData(imgData, 0, 0);
      return cv.toDataURL('image/png');
    } catch (e) { return img.src; }
  }

  function trimTransparentCanvas(srcCv, pad = 3) {
    const w = srcCv.width, h = srcCv.height;
    const d = srcCv.getContext('2d').getImageData(0, 0, w, h).data;
    let minX = w, minY = h, maxX = -1, maxY = -1;
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        if (d[(y * w + x) * 4 + 3] > 20) {
          if (x < minX) minX = x; if (x > maxX) maxX = x;
          if (y < minY) minY = y; if (y > maxY) maxY = y;
        }
      }
    }
    if (maxX < minX || maxY < minY) return srcCv;
    minX = Math.max(0, minX - pad); minY = Math.max(0, minY - pad);
    maxX = Math.min(w - 1, maxX + pad); maxY = Math.min(h - 1, maxY + pad);
    const out = document.createElement('canvas');
    out.width = maxX - minX + 1; out.height = maxY - minY + 1;
    out.getContext('2d').drawImage(srcCv, minX, minY, out.width, out.height, 0, 0, out.width, out.height);
    return out;
  }

  function processSingleImage(img, maxDim = 960, { softFlame = false, trim = false } = {}) {
    try {
      const scale = Math.min(1, maxDim / Math.max(img.naturalWidth, img.naturalHeight));
      const w = Math.max(1, Math.round(img.naturalWidth * scale));
      const h = Math.max(1, Math.round(img.naturalHeight * scale));
      const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
      const c = cv.getContext('2d');
      c.imageSmoothingEnabled = true; c.imageSmoothingQuality = 'high';
      c.drawImage(img, 0, 0, w, h);
      applyCleanWhiteCutout(c, w, h, softFlame ? 226 : 230, softFlame);
      return (trim ? trimTransparentCanvas(cv, 4) : cv).toDataURL('image/png');
    } catch (e) { return img.src; }
  }

  function processDigitsGrid(img) {
    try {
      const W = img.naturalWidth, H = img.naturalHeight;
      const fullCv = document.createElement('canvas'); fullCv.width = W; fullCv.height = H;
      const fc = fullCv.getContext('2d'); fc.drawImage(img, 0, 0);
      const fd = fc.getImageData(0, 0, W, H).data;

      let midY = Math.round(H * 0.5), bestRowScore = -1;
      for (let y = Math.round(H * 0.44); y <= Math.round(H * 0.56); y++) {
        let whiteCnt = 0;
        for (let x = 0; x < W; x += 2) { const p = (y * W + x) * 4; if (fd[p] > 235 && fd[p + 1] > 235 && fd[p + 2] > 235) whiteCnt++; }
        if (whiteCnt > bestRowScore) { bestRowScore = whiteCnt; midY = y; }
      }

      const rows = [{ y0: 0, y1: midY }, { y0: midY, y1: H }];
      let num = 1;
      rows.forEach(row => {
        const xs = [0];
        [0.25, 0.50, 0.75].forEach(ratio => {
          let bestX = Math.round(W * ratio), bestColScore = -1;
          for (let x = Math.round(W * (ratio - 0.045)); x <= Math.round(W * (ratio + 0.045)); x++) {
            let whiteCnt = 0;
            for (let y = row.y0; y < row.y1; y += 2) { const p = (y * W + x) * 4; if (fd[p] > 235 && fd[p + 1] > 235 && fd[p + 2] > 235) whiteCnt++; }
            if (whiteCnt > bestColScore) { bestColScore = whiteCnt; bestX = x; }
          }
          xs.push(bestX);
        });
        xs.push(W);

        for (let col = 0; col < 4; col++) {
          const sx = xs[col], sw = Math.max(10, xs[col + 1] - sx);
          const sy = row.y0, sh = Math.max(10, row.y1 - sy);
          const cv = document.createElement('canvas'); cv.width = sw; cv.height = sh;
          const c = cv.getContext('2d'); c.imageSmoothingEnabled = true; c.imageSmoothingQuality = 'high';
          c.drawImage(img, sx, sy, sw, sh, 0, 0, sw, sh);
          applyCleanWhiteCutout(c, sw, sh, 228, false);
          digits[num++] = trimTransparentCanvas(cv, 3).toDataURL('image/png');
        }
      });
      if (typeof refreshAllDigitDisplays === 'function') refreshAllDigitDisplays();
    } catch (e) {}
  }

  function processPeteGrid(img) {
    try {
      const W = img.naturalWidth, H = img.naturalHeight;
      const cw = W / 3, ch = H / 2;
      const mx = Math.round(cw * 0.042), my = Math.round(ch * 0.048);
      const sw = Math.max(10, Math.round(cw - mx * 2)), sh = Math.max(10, Math.round(ch - my * 2));
      for (let idx = 0; idx < 6; idx++) {
        if (peteFrames[idx]) continue;
        const col = idx % 3, row = Math.floor(idx / 3);
        const sx = Math.round(col * cw + mx), sy = Math.round(row * ch + my);
        const outW = Math.min(640, Math.round(sw * 1.4)), outH = Math.min(640, Math.round(sh * 1.4));
        const cv = document.createElement('canvas'); cv.width = outW; cv.height = outH;
        const c = cv.getContext('2d'); c.imageSmoothingEnabled = true; c.imageSmoothingQuality = 'high';
        c.drawImage(img, sx, sy, sw, sh, 0, 0, outW, outH);
        if (idx <= 3) applyCleanWhiteCutout(c, outW, outH, 226, false);
        c.save(); c.globalCompositeOperation = 'destination-in';
        const rad = Math.max(outW, outH) * 0.62;
        const g = c.createRadialGradient(outW * 0.5, outH * 0.44, rad * 0.50, outW * 0.5, outH * 0.46, rad);
        g.addColorStop(0, 'rgba(0,0,0,1)'); g.addColorStop(0.80, 'rgba(0,0,0,0.96)'); g.addColorStop(1, 'rgba(0,0,0,0)');
        c.fillStyle = g; c.fillRect(0, 0, outW, outH); c.restore();
        peteFrames[idx] = cv.toDataURL('image/png');
      }
    } catch (e) {}
  }

  function tryLoadList(list, onSuccess) {
    let i = 0;
    function next() {
      if (i >= list.length) return;
      const src = list[i++];
      const img = new Image();
      img.onload = () => onSuccess(img, src);
      img.onerror = next;
      img.src = src;
    }
    next();
  }

  function preloadAll() {
    // ★v7.1 ロゴ役物（ファイル名ゆれ両対応）★
    tryLoadList(['rezero_logo.jpg'], processYakumonoLogo);

    tryLoadList(['onigakari.jpg'], (_img, src) => { onigakariSrc = src; });
    tryLoadList(['rem_lamp.jpg'], (img) => {
      remLampUrl = processSingleImage(img, 920);
      const r1 = document.getElementById('remLampImg'), r2 = document.getElementById('oniRemApproachImg');
      if (r1) r1.src = remLampUrl; if (r2) r2.src = remLampUrl;
      const r3 = document.getElementById('railRemImg'); if (r3) r3.src = remLampUrl;
      if (typeof syncRushStages === 'function') syncRushStages();
    });
    tryLoadList(['botan.jpg'], (img) => {
      botanUrl = processSingleImage(img, 680);
      ['brainBotanImg', 'reachBotanImg', 'uniBotanImg'].forEach(id => { const el = document.getElementById(id); if (el) el.src = botanUrl; });
    });
    tryLoadList(['pete.jpg'], (img) => { processPeteGrid(img); if (typeof syncRushStages === 'function') syncRushStages(); });

    tryLoadList(['zugara.jpg'], processDigitsGrid);
    tryLoadList(['0.jpg'], (img) => { digits[0] = processSingleImage(img, 540, { softFlame: true, trim: true }); });

    tryLoadList(['premia.jpg'], (img) => {
      premiaFrameUrl = processPremiaFrame(img);
      const pf = document.getElementById('premiaFrameImg');
      if (pf) pf.src = premiaFrameUrl;
    });

    tryLoadList(['oni_rush.jpg'], (img) => { logos.oniRush = processSingleImage(img, 920, { trim: true }); });
    tryLoadList(['oni_6000.jpg'], (img) => { logos.oni6000 = processSingleImage(img, 920, { softFlame: true, trim: true }); });
    tryLoadList(['nougahurueru.jpg'], (img) => { logos.brainRush = processSingleImage(img, 880, { trim: true }); });
    tryLoadList(['wd_logo.webp', 'wedding.jpg'], (img) => { logos.wedding = processSingleImage(img, 920, { trim: true }); });
    tryLoadList(['hurueru6000.jpg'], (img) => { logos.brain6000 = processSingleImage(img, 880, { softFlame: true, trim: true }); });
    tryLoadList(['rezero bonus.jpg'], (img) => { logos.rezeroChain = processSingleImage(img, 880, { trim: true }); });
    tryLoadList(['pete rezero bonus.jpg'], (img) => { logos.rezeroPurple = processSingleImage(img, 880, { trim: true }); });
    tryLoadList(['hurueru.jpg'], (img) => {
      logos.furueru = processSingleImage(img, 840, { softFlame: true, trim: true });
      const fImg = document.getElementById('brainFurueruImg'); if (fImg) fImg.src = logos.furueru;
    });

    tryLoadList(['gensitu_bride.jpg', 'wedding1.jpg'], (_img, src) => { wedding.bg1 = src; });   // v10.00 花嫁レム
    tryLoadList(['gensitu_text.webp', 'gensitu.jpg'], (img, src) => { wedding.gensitu = /\.webp$/.test(src) ? src : processSingleImage(img, 920, { trim: true }); });   // v10.00 金文字（背景透明）
    tryLoadList(['wd_kaidan.webp', 'kaidan.jpg'], (_img, src) => { wedding.stairs = src; });     // ★v11 軽い webp
    tryLoadList(['wd_hana.webp', 'hana.jpg'], (_img, src) => { wedding.arch = src; });
    tryLoadList(['wd_botan.webp', 'wed_botan.jpg'], (_img, src) => { wedding.btn = src; });
    tryLoadList(['wd_onigakari.webp', 'wed_onigakari.jpg'], (_img, src) => { wedding.onigakari = src; });

    tryLoadList(['v1500.jpg'], (img) => { vstock.v1500 = processSingleImage(img, 820, { trim: true }); });
    tryLoadList(['v300.jpg'], (img) => { vstock.v300 = processSingleImage(img, 820, { trim: true }); });
    tryLoadList(['1500.jpg'], (_img, src) => { vstock.bg1500 = src; });
    tryLoadList(['300.jpg'], (_img, src) => { vstock.bg300 = src; });
    tryLoadList(['restart.jpg'], (_img, src) => { vstock.restart = src; });
    tryLoadList(['niziiro.jpg'], (_img, src) => { vstock.niziiro = src; try { if (_img && _img.decode) _img.decode().catch(() => {}); } catch (e) {} });
    tryLoadList(['oni_haikei.jpg'], (_img, src) => { vstock.oniHaikei = src; const el = document.getElementById('oniHaikeiImg'); if (el) el.src = src; });
  }

  setTimeout(preloadAll, 10);

