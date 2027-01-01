// お試し版の入口：いつものテスト用パスワードを入れると、テストモードで始まる。終わるとホールへ戻る（記録・出玉・ランキングには残らない）
(() => {
  const cover = document.createElement('div');
  cover.style.cssText = 'position:fixed;inset:0;z-index:100000;background:#0d0614;color:#fff;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:14px;padding:24px;text-align:center;font-family:"Noto Sans JP",sans-serif;font-weight:900;';
  cover.innerHTML = '<div style="font-size:22px">リゼロ 大幅アップデート<br>お試し版</div><div style="font-size:13px;color:#d8c8ee;line-height:1.7">テスト用パスワードを入れてください。<br>出玉・履歴・ランキングには残りません。</div><input type="password" inputmode="numeric" autocomplete="off" aria-label="パスワード" style="width:180px;padding:12px;border-radius:12px;border:2px solid #a855f7;background:#1d1030;color:#fff;font-size:20px;text-align:center"><button style="width:180px;padding:13px;border-radius:12px;background:#7c3aed;color:#fff;font-size:16px;font-weight:900">はじめる</button><div data-m style="font-size:13px;color:#fca5a5;min-height:20px"></div>';
  document.body.appendChild(cover);
  const inp = cover.querySelector('input'), msg = cover.querySelector('[data-m]');
  const go = () => {
    if (inp.value !== '0218') { msg.textContent = 'パスワードが違います'; inp.value = ''; return; }
    testUnlocked = true;
    if (!TestMode.enter()) { msg.textContent = '準備中です。もう一度押してください'; return; }
    cover.remove(); promoTestMenu.classList.remove('hidden');
  };
  cover.querySelector('button').onclick = go; inp.addEventListener('keydown', e => { e.stopPropagation(); if (e.key === 'Enter') go(); });
  new MutationObserver(() => { if (!cover.isConnected && !TestMode.active) location.replace('/'); }).observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
})();
