// 1枚絵を立体に見せる表示：絵に「奥行きの絵」（R=手前/奥、GB=面の向き、A=切り抜き）を当て、WebGL で動かす。
//   show() 金レム（枠より手前）／logo() 落ちてくるロゴ役物／six() 6000のロゴ／cut() リーチのカットイン
// 使えない端末では何もせず、今までの絵のまま。画面を描くキャンバスは1枚だけで、あとから始めた物が優先。
window.Rem3D = (() => {
  const GX = 36, GY = 48, CAM = 2.6;
  const DEP = { rem: 'nf_goldrem_d.webp', logo: 'd_logo.webp', oni6000: 'd_oni6000.webp', brain6000: 'd_brain6000.webp', c_pete: 'd_pete.webp', c_rem: 'd_rem.webp' };
  let cv = null, gl = null, U = null, n = 0, ok = false, boot = null, cur = null; const tex = {};
  // S=絵の半分の幅・高さ・起伏・板の奥行き  C=画面の半分の幅・高さ・中心のずれ  F=切り抜き・厚みの色の濃さ・透けた所を捨てる・ふちのぼかし
  const VS = `attribute vec2 a;uniform sampler2D D;uniform vec4 R,S,C;varying vec2 v;
  void main(){v=a;float d=texture2D(D,a).r;vec3 p=vec3((a.x*2.-1.)*S.x,(1.-a.y*2.)*S.y,(d-.35)*S.z+S.w);
  float c=cos(R.x),s=sin(R.x);p=vec3(p.x*c+p.z*s,p.y,p.z*c-p.x*s);c=cos(R.y);s=sin(R.y);p=vec3(p.x,p.y*c-p.z*s,p.y*s+p.z*c);c=cos(R.z);s=sin(R.z);p.xy=vec2(p.x*c-p.y*s,p.x*s+p.y*c);
  p.z+=R.w;float w=max(.12,${CAM.toFixed(1)}-p.z);gl_Position=vec4(p.x*${CAM.toFixed(1)}/C.x+C.z*w,p.y*${CAM.toFixed(1)}/C.y+C.w*w,0.,w);}`;
  const FS = `precision mediump float;uniform sampler2D I,D;uniform vec4 L,F;uniform vec3 E,G;varying vec2 v;
  void main(){vec4 c=texture2D(I,v),q=texture2D(D,v);if(F.x>.5)c*=smoothstep(.1,.9,(q.a-.5)*2.);
  c*=mix(1.,smoothstep(1.,.93,v.y)*smoothstep(0.,.03,v.x)*smoothstep(1.,.97,v.x),F.w);
  if(F.z>.5){if(c.a<.8)discard;gl_FragColor=vec4((c.rgb*.35+G*.65)*F.y,1.)*E.x;return;}
  vec3 nn=normalize(vec3((q.gb-.5)*2.,.55)),l=normalize(L.xyz);float df=dot(nn,l),sp=pow(max(dot(nn,normalize(l+vec3(0.,0.,1.))),0.),22.);
  vec3 g=c.rgb*(.78+.34*df)+vec3(1.,.88,.5)*sp*E.z*c.a*L.w;
  gl_FragColor=vec4(mix(g,c.rgb*vec3(1.,.72,.3),E.y),c.a*(1.-E.y))*E.x;}`;
  const load = (s) => new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = s; });
  function up(i, pm) {
    const t = gl.createTexture(), g2 = window.WebGL2RenderingContext && gl instanceof WebGL2RenderingContext; gl.bindTexture(gl.TEXTURE_2D, t);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, pm); gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, pm ? gl.BROWSER_DEFAULT_WEBGL : gl.NONE); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, i);
    [[gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR]].forEach(([a, b]) => gl.texParameteri(gl.TEXTURE_2D, a, b));
    if (pm && g2) { gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); } return t;
  }
  const want = {}; const need = (k, src, pm) => want[k] || (want[k] = load(src).then(async i => { try { await i.decode(); } catch (e) {} if (ok) { gl.activeTexture(gl.TEXTURE2); tex[k] = up(i, pm); } }).catch(() => {}));
  const pic = (src) => tex[src] || (need(src, src, true), null), dep = (k) => tex['d:' + k] || (need('d:' + k, DEP[k], false), null);
  function init() {
    if (boot) return boot;
    return boot = (async () => {
      cv = document.createElement('canvas'); cv.width = cv.height = 8; const op = { alpha: true, antialias: false, depth: false, premultipliedAlpha: true };
      gl = cv.getContext('webgl2', op) || cv.getContext('webgl', op); if (!gl || !gl.getParameter(gl.MAX_VERTEX_TEXTURE_IMAGE_UNITS)) return;
      const sh = (t, s) => { const o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o); if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(o)); return o; };
      const p = gl.createProgram(); gl.attachShader(p, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(p, sh(gl.FRAGMENT_SHADER, FS)); gl.bindAttribLocation(p, 0, 'a'); gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error('link'); gl.useProgram(p);
      U = {}; for (const k of ['R', 'S', 'C', 'L', 'F', 'E', 'G', 'I', 'D']) U[k] = gl.getUniformLocation(p, k); gl.uniform1i(U.I, 0); gl.uniform1i(U.D, 1);
      const vs = [], ix = []; for (let y = 0; y <= GY; y++) for (let x = 0; x <= GX; x++) vs.push(x / GX, y / GY);
      for (let y = 0; y < GY; y++) for (let x = 0; x < GX; x++) { const a = y * (GX + 1) + x, b = a + GX + 1; ix.push(a, b, a + 1, a + 1, b, b + 1); } n = ix.length;
      const q = (GX + 1) * (GY + 1); vs.push(0, 0, 0, 1, 1, 0, 1, 1); ix.push(q, q + 1, q + 2, q + 2, q + 1, q + 3);      // 最後の6つは、平らな板
      gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(vs), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(ix), gl.STATIC_DRAW);
      gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.clearColor(0, 0, 0, 0); ok = true; cv.addEventListener('webglcontextlost', () => { ok = false; hide(); });
      await Promise.all([need('nf_goldrem.webp', 'nf_goldrem.webp', true), need('d:rem', DEP.rem, false), need('lgy_gold.webp?v=2', 'lgy_gold.webp?v=2', true), need('lgy_rainbow.webp?v=2', 'lgy_rainbow.webp?v=2', true), need('lgy_red.webp?v=2', 'lgy_red.webp?v=2', true), need('d:logo', DEP.logo, false)]);
      setTimeout(async () => { for (const f of ['cut_oni6000.webp', 'cut_brain6000.webp', 'ci_rem_red.webp', 'ci_rem_gold.webp', 'ci_pete_red.webp', 'ci_pete_gold.webp']) { pic(f); await want[f]; } ['oni6000', 'brain6000', 'c_pete', 'c_rem'].forEach(dep); }, 1500);
    })().catch((e) => { ok = false; console.warn('Rem3D', e && e.message); });
  }
  const lerp = (a, b, k) => a + (b - a) * k, c01 = (x) => Math.max(0, Math.min(1, x)), out = (x) => 1 - Math.pow(1 - c01(x), 3), io = (x) => { x = c01(x); return x * x * (3 - 2 * x); };
  const bind = (i, d) => { gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, i); gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, d); };
  const light = (x, k = 1, p = .34) => { gl.uniform4f(U.L, x, .55, .75, k); light.p = p; };
  // o：向き yaw/pit/rol・距離 z
  const draw = (o, s, { flat = false, a = 1, echo = 0, cut = 0, dark = 1, edge = 0, fade = 0 } = {}) => {
    gl.uniform4f(U.R, o.yaw || 0, o.pit || 0, o.rol || 0, o.z || 0); gl.uniform4f(U.S, s[0], s[1], flat ? 0 : s[2], s[3] || 0); gl.uniform3f(U.E, a, echo, light.p); gl.uniform4f(U.F, cut, dark, edge, fade);
    gl.drawElements(gl.TRIANGLES, flat ? 6 : n, gl.UNSIGNED_SHORT, flat ? (n * 2) : 0);
  };
  // 厚みのある板：うしろから少しずつ重ねて、側面を作る
  const solid = (o, w, h, thick, col, k = 12) => { gl.uniform3f(U.G, ...col); for (let i = 0; i < k; i++) draw(o, [w, h, 0, -thick * (1 - i / k)], { flat: true, edge: 1, dark: .30 + .5 * i / k }); draw(o, [w, h, 0, 0], { flat: true }); };
  const view = (w, h, x = 0, y = 0) => gl.uniform4f(U.C, w, h, x, y);
  // box の中にキャンバスを置いて、frame(経過ms) が false を返すまで描く
  function play(box, w, h, frame, end) {
    hide(); cv.className = 'r3'; const cw = Math.max(8, Math.round(w)), ch = Math.max(8, Math.round(h)); if (cv.width !== cw || cv.height !== ch) { cv.width = cw; cv.height = ch; } gl.viewport(0, 0, cw, ch); box.appendChild(cv);
    const me = cur = { raf: 0, end, hide: () => { if (cur === me) hide(); } }, t0 = performance.now();
    const f = (now) => { if (cur !== me) return; if (!cv.isConnected || gl.isContextLost()) return hide(); gl.clear(gl.COLOR_BUFFER_BIT); if (frame(Math.max(0, now - t0)) === false) return hide(); me.raf = requestAnimationFrame(f); };
    f(t0); return cur === me ? me : null;
  }
  function hide() { if (!cur) return; const c = cur; cur = null; cancelAnimationFrame(c.raf); cv.remove(); try { c.end(); } catch (e) {} }
  const can = () => ok && !gl.isContextLost(), dpr = () => Math.min(1.5, window.devicePixelRatio || 1);

  // ---- 金レム。奥から飛び出す → 目の前まで来る → 引いて止まる → ゆっくり首を振る → 最後にもう一度迫る
  function pose(t, ms) {
    const IN = 260, BK = 620, o = { yaw: 0, pit: 0, rol: 0, z: 0 };
    if (t < IN) { const k = c01(t / IN); o.z = lerp(-5.5, .98, k * k); o.yaw = lerp(-.95, .2, k); o.pit = lerp(.5, -.12, k); o.rol = lerp(-.3, .05, k); }
    else { const k = out((t - IN) / (BK - IN)), u = (t - IN) / 1000; o.z = lerp(.98, .1, k) + .1 * u; o.yaw = .2 * (1 - k) + .26 * Math.sin(u * 2.6 + .2) * k; o.pit = lerp(-.12, .02, k) + .07 * Math.sin(u * 1.9); o.rol = .05 * (1 - k) + .025 * Math.sin(u * 1.6) * k; }
    const e = io((t - (ms - 260)) / 260); o.z += e * .75; o.yaw *= 1 - e * .7; return o;
  }
  function show(ms) {
    const cab = document.getElementById('cabinetShell'); if (!can() || !cab) return null; const I = pic('nf_goldrem.webp'), D = dep('rem'); if (!I || !D) return null;
    const w = cab.clientWidth, h = cab.clientHeight, q = dpr(), S = [.75, 1, .56], box = document.createElement('div'); box.className = 'r3-box'; box.innerHTML = '<i></i>'; cab.appendChild(box);
    return play(box, w * q, h * q, (t) => { if (t > ms + 400) return false; bind(I, D); view(.75, .75 * h / w, 0, -.07); light(Math.sin(t / 1000 * 3.4 - 1.2) * 1.1); draw(pose(Math.min(t, ms), ms), S, { fade: 1 });
      const g = t - 260; if (g > 0 && g < 620) for (let i = 0; i < 2; i++) { const k = c01((g - i * 110) / 480); if (k > 0 && k < 1) { light(0, 0); draw({ z: .98 + .35 * k + i * .1, yaw: .2, pit: -.12, rol: .05 }, S, { fade: 1, a: .26 * (1 - k), echo: 1 }); } }     // 手前のガラスに焼き付いた残像
    }, () => box.remove());
  }

  // 着地のあと：大きくゆれて、だんだん収まり、ゆっくり首を振る
  const wob = (u, k = 1) => { const d = Math.exp(-u * 4.2) * k, s = c01((u - .35) / .5); return { yaw: .42 * d * Math.sin(u * 17) + .30 * s * Math.sin(u * 2.4 - .6), pit: -.34 * d * Math.cos(u * 15) + .09 * s * Math.sin(u * 1.8), rol: .07 * d * Math.sin(u * 13), z: .3 * d * Math.cos(u * 11) }; };
  const EDGE = { gold: [.42, .22, .02], rainbow: [.30, .10, .42], red: [.38, .03, .05], white: [.28, .30, .38], blue: [.05, .16, .40], green: [.03, .28, .14], purple: [.24, .06, .38] };
  // ---- ロゴ役物：落ちる動きは元の役物のまま（同じ箱に入れる）。傾き・厚み・光だけを足す
  function logo() {
    const wrap = document.getElementById('yakumonoLogoWrap'), d = document.getElementById('f2Logo'), cab = document.getElementById('cabinetShell'); if (!can() || !wrap || !d) return;
    const key = () => cab.dataset.lc || 'gold', src = (k) => `lgy_${k}.webp?v=2`, D = dep('logo'); let I = pic(src(key())); if (!D || !I) return; hide();
    const w = d.offsetWidth, h = d.offsetHeight; if (!w) return; const box = document.createElement('div'); box.className = 'r3-lg'; box.style.cssText = `width:${w * 1.7}px;height:${h * 2.5}px`; wrap.appendChild(box); d.classList.add('r3-off');
    const q = Math.min(2.1 * dpr(), 1000 / (w * 1.7)), hh = h / w; let back = 0;
    play(box, w * 1.7 * q, h * 2.5 * q, (t) => {
      if (!wrap.classList.contains('yakumono-dropped')) return false; if (!back && !Yakumono.isDropped()) back = t;
      const k = key(), J = pic(src(k)) || I; if (!J) return; I = J; bind(J, D); view(1.7, hh * 2.5); const u = (t - 290) / 1000; let o;
      if (u < 0) { const e = c01(t / 290); o = { yaw: lerp(0, .55, Math.sin(e * 3.14)), pit: lerp(0, -1.0, Math.sin(Math.min(1, e * 1.15) * 2.73)), rol: -.16 * Math.sin(e * 3.14), z: .25 * e }; } else o = wob(u);
      const r = back ? 1 - io((t - back) / 320) : 1; for (const m in o) o[m] *= r;
      light(u < 0 ? -1.2 : Math.sin(u * 3.2 - 1.4) * 1.4, 1, .55 * r); solid(o, 1, hh, .26 * Math.max(.05, r) * c01(t / 120), EDGE[k] || EDGE.gold);
    }, () => { box.remove(); d.classList.remove('r3-off'); });
  }

  // ---- 6000のロゴ：目の前から回りながら叩きつけられる
  function six(key) {
    const im = document.getElementById('fsLogoImg'), wrap = document.getElementById('fsLogoWrap'), ov = document.getElementById('fullscreenOverlay'); if (!can() || !im || !DEP[key]) return; const src = `cut_${key}.webp`, I = pic(src), D = dep(key); if (!I || !D) return;
    const go = () => { hide(); const W = im.offsetWidth, H = im.offsetHeight; if (!W || !H || ov.classList.contains('hidden')) return; const ar = im.naturalWidth / im.naturalHeight, w = Math.min(W, H * ar), h = w / ar, url = im.src;
      const box = document.createElement('div'); box.className = 'r3-lg'; box.style.cssText = `left:${im.offsetLeft + W / 2}px;top:${im.offsetTop + H / 2}px;width:${w * 1.5}px;height:${h * 2}px`; wrap.appendChild(box); im.classList.add('r3-off');
      const q = Math.min(dpr(), 900 / (w * 1.5)), hh = h / w, brain = key === 'brain6000';
      play(box, w * 1.5 * q, h * 2 * q, (t) => {
        if (ov.classList.contains('hidden') || im.src !== url) return false; bind(I, D); view(1.5, hh * 2); const u = (t - 300) / 1000; if (t < 60) return; let o;
        if (u < 0) { const e = c01((t - 60) / 240), f = 1 - e * e; o = { yaw: -.9 * f, pit: .8 * f, rol: .35 * f, z: 1.5 * f }; } else o = wob(u, .9);
        light(Math.sin(u * 2.8 - 1.4) * 1.4, 1, .5); solid(o, 1, hh, .24, brain ? [.40, .10, .30] : [.42, .20, .02]);
      }, () => { box.remove(); im.classList.remove('r3-off'); }); };
    if (im.complete && im.naturalWidth) go(); else im.addEventListener('load', go, { once: true });
  }

  // ---- リーチのカットイン：帯の中で、キャラだけが手前へ迫ってくる（色ごとの絵はそのまま。動きはどの色も同じ）
  function cut(im, ms) {
    const m = /(ci_(pete|rem)_\w+\.webp)/.exec(im.src); if (!can() || !m) return null; const I = pic(m[1]), D = dep('c_' + m[2]); if (!I || !D || !im.offsetWidth) return null;
    const w = im.offsetWidth, h = im.offsetHeight, q = Math.min(dpr(), 800 / w), ch = h / w, s = Math.max(1, ch * 2), iw = s, ih = s / 2, box = document.createElement('div'); box.className = 'r3-ci'; im.after(box);      // 絵は横2:縦1。帯いっぱいに広げる
    const pete = m[2] === 'pete', ox = pete ? -.28 : -.16, oy = pete ? .02 : .11;
    return play(box, w * q, h * q, (t) => { bind(I, D); const e = out(t / 420), u = t / 1000, z = lerp(-.7, .02, e) + .10 * Math.min(1.4, u) + .7 * io((t - ms + 120) / 280);
      view(1, ch, ox, oy); light(0, .0, 0); draw({ z: -.05 - .12 * u, yaw: -.05 * Math.sin(u * 2.4) }, [iw * 1.12, ih * 1.12, 0, 0], { flat: true });
      light(Math.sin(u * 3 - 1) * 1.2, .5, .22); draw({ z, yaw: lerp(.5, 0, e) + .16 * Math.sin(u * 3.2), pit: .05 * Math.sin(u * 2.4), rol: lerp(.10, 0, e) }, [iw, ih, pete ? .62 : .72, 0], { cut: 1 });
    }, () => box.remove());
  }
  const st = document.createElement('style'); st.textContent = '.r3-box{position:absolute;inset:0;z-index:58;pointer-events:none;overflow:hidden}.r3-box canvas,.r3-lg canvas,.r3-ci canvas{position:absolute;inset:0;width:100%;height:100%;max-width:none;max-height:none}.r3-lg{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);pointer-events:none;z-index:3}.r3-off{opacity:0 !important;animation:none !important;transition:none !important}.r3-ci{position:absolute;inset:-12% 0;transform:rotate(7deg) scale(1.14);pointer-events:none}.r3-box i{position:absolute;inset:0;background:#000;opacity:.5;-webkit-mask:linear-gradient(#000,#000),linear-gradient(#000,#000);-webkit-mask-size:82.7% 77.8%,100% 100%;-webkit-mask-position:49.7% 63.2%,0 0;-webkit-mask-repeat:no-repeat;-webkit-mask-composite:xor;mask-composite:exclude}'; document.head.appendChild(st);
  return { init, show, hide, pose, logo, six, cut, pic, dep, get ok() { return ok; } };
})();
