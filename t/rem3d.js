// 金レムの3D表示：1枚絵（nf_goldrem.webp）に奥行きの絵（nf_goldrem_d.webp）を当てて立体にし、液晶の枠より手前に出す。
// 使えない端末では show() が null を返すので、呼ぶ側は今までの絵を出す。
window.Rem3D = (() => {
  const SRC = 'nf_goldrem.webp', DEP = 'nf_goldrem_d.webp', GX = 36, GY = 48, K = .56, CAM = 2.6;
  let cv = null, gl = null, U = null, n = 0, ok = false, boot = null, cur = null;
  const VS = `attribute vec2 a;uniform sampler2D D;uniform vec4 R;uniform vec4 T;varying vec2 v;
  void main(){v=a;float d=texture2D(D,a).r;vec3 p=vec3((a.x-.5)*1.5,(.5-a.y)*2.,(d-.35)*${K.toFixed(2)});
  float c=cos(R.x),s=sin(R.x);p=vec3(p.x*c+p.z*s,p.y,p.z*c-p.x*s);c=cos(R.y);s=sin(R.y);p=vec3(p.x,p.y*c-p.z*s,p.y*s+p.z*c);c=cos(R.z);s=sin(R.z);p.xy=vec2(p.x*c-p.y*s,p.x*s+p.y*c);
  p.z+=T.z;float w=${CAM.toFixed(1)}-p.z;float k=${CAM.toFixed(1)}*R.w;gl_Position=vec4(p.x*k/.75+T.x*w,p.y*k*T.w/.75+T.y*w,0.,w);}`;
  const FS = `precision mediump float;uniform sampler2D I,D;uniform vec4 L;uniform vec2 E;varying vec2 v;
  void main(){vec4 c=texture2D(I,v);c*=smoothstep(1.,.93,v.y)*smoothstep(0.,.03,v.x)*smoothstep(1.,.97,v.x);
  vec2 m=(texture2D(D,v).gb-.5)*2.;vec3 nn=normalize(vec3(m,.55));
  vec3 l=normalize(L.xyz);float df=dot(nn,l),sp=pow(max(dot(nn,normalize(l+vec3(0.,0.,1.))),0.),22.);
  vec3 g=c.rgb*(.78+.34*df)+vec3(1.,.88,.5)*sp*.34*c.a*L.w;
  gl_FragColor=vec4(mix(g,c.rgb*vec3(1.,.72,.3),E.y),c.a*(1.-E.y))*E.x;}`;
  const load = (s) => new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = s; });
  function init() {
    if (boot) return boot;
    return boot = (async () => {
      const [im, dp] = await Promise.all([load(SRC), load(DEP)]); try { await im.decode(); } catch (e) {}
      cv = document.createElement('canvas'); cv.className = 'r3'; cv.width = cv.height = 8;
      const op = { alpha: true, antialias: false, depth: false, premultipliedAlpha: true }; gl = cv.getContext('webgl2', op) || cv.getContext('webgl', op); if (!gl || !gl.getParameter(gl.MAX_VERTEX_TEXTURE_IMAGE_UNITS)) return;
      const sh = (t, s) => { const o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o); if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(o)); return o; };
      const p = gl.createProgram(); gl.attachShader(p, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(p, sh(gl.FRAGMENT_SHADER, FS)); gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error('link'); gl.useProgram(p);
      U = {}; for (const k of ['R', 'T', 'L', 'E', 'I', 'D']) U[k] = gl.getUniformLocation(p, k);
      const vs = [], ix = []; for (let y = 0; y <= GY; y++) for (let x = 0; x <= GX; x++) vs.push(x / GX, y / GY);
      for (let y = 0; y < GY; y++) for (let x = 0; x < GX; x++) { const a = y * (GX + 1) + x, b = a + GX + 1; ix.push(a, b, a + 1, a + 1, b, b + 1); } n = ix.length;
      gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(vs), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.bindAttribLocation(p, 0, 'a'); gl.vertexAttribPointer(gl.getAttribLocation(p, 'a'), 2, gl.FLOAT, false, 0, 0);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(ix), gl.STATIC_DRAW);
      [[im, 'I', 1], [dp, 'D', 0]].forEach(([i, u, pm], k) => { gl.activeTexture(gl.TEXTURE0 + k); gl.bindTexture(gl.TEXTURE_2D, gl.createTexture()); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, !!pm); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, i);
        [[gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR]].forEach(([a, b]) => gl.texParameteri(gl.TEXTURE_2D, a, b)); gl.uniform1i(U[u], k);
        if (!k && window.WebGL2RenderingContext && gl instanceof WebGL2RenderingContext) { gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); } });
      gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.clearColor(0, 0, 0, 0); ok = true;
      cv.addEventListener('webglcontextlost', () => { ok = false; });
    })().catch((e) => { ok = false; console.warn('Rem3D', e && e.message); });
  }
  const lerp = (a, b, k) => a + (b - a) * k, c01 = (x) => Math.max(0, Math.min(1, x)), out = (x) => 1 - Math.pow(1 - c01(x), 3), io = (x) => { x = c01(x); return x * x * (3 - 2 * x); };
  // 動き（ミリ秒 → 向き・距離）。奥から飛び出す → 目の前まで来る → 引いて止まる → ゆっくり首を振る → 最後にもう一度迫る
  function pose(t, ms) {
    const IN = 260, BK = 620, o = { yaw: 0, pit: 0, rol: 0, z: 0 };
    if (t < IN) { const k = c01(t / IN); o.z = lerp(-5.5, .98, k * k); o.yaw = lerp(-.95, .2, k); o.pit = lerp(.5, -.12, k); o.rol = lerp(-.3, .05, k); }
    else { const k = out((t - IN) / (BK - IN)), u = (t - IN) / 1000; o.z = lerp(.98, .1, k) + .1 * u; o.yaw = .2 * (1 - k) +   .26 * Math.sin(u * 2.6 + .2) * k; o.pit = lerp(-.12, .02, k) + .07 * Math.sin(u * 1.9); o.rol = .05 * (1 - k) + .025 * Math.sin(u * 1.6) * k; }
    const e = io((t - (ms - 260)) / 260); o.z += e * .75; o.yaw *= 1 - e * .7; return o;
  }
  const draw = (o, asp, base, e, echo, lx, sp) => { gl.uniform4f(U.R, o.yaw, o.pit, o.rol, base); gl.uniform4f(U.T, 0, o.ty, o.z, asp); gl.uniform4f(U.L, lx, .55, .75, sp); gl.uniform2f(U.E, e, echo); gl.drawElements(gl.TRIANGLES, n, gl.UNSIGNED_SHORT, 0); };
  function show(ms) {
    const cab = document.getElementById('cabinetShell'); if (!ok || !cab || gl.isContextLost()) return null; hide();
    const w = cab.clientWidth, h = cab.clientHeight, q = Math.min(1.5, window.devicePixelRatio || 1); const cw = Math.round(w * q), ch = Math.round(h * q); if (cv.width !== cw || cv.height !== ch) { cv.width = cw; cv.height = ch; } gl.viewport(0, 0, cw, ch);
    const box = document.createElement('div'); box.className = 'r3-box'; box.innerHTML = '<i></i>'; box.appendChild(cv); cab.appendChild(box);
    const asp = w / h, t0 = performance.now(), me = cur = { box, raf: 0, hide };
    const f = (now) => { if (cur !== me) return; if (!box.isConnected || gl.isContextLost()) return hide(); const t = Math.max(0, now - t0), o = pose(Math.min(t, ms), ms); o.ty = -.07;
      gl.clear(gl.COLOR_BUFFER_BIT); const lx = Math.sin(t / 1000 * 3.4 - 1.2) * 1.1;
      draw(o, asp, 1, 1, 0, lx, 1);
      const g = t - 260; if (g > 0 && g < 620) for (let i = 0; i < 2; i++) { const k = c01((g - i * 110) / 480); if (k > 0 && k < 1) draw({ ...o, z: .98 + .35 * k + i * .1, yaw: .2, pit: -.12, rol: .05 }, asp, 1, .26 * (1 - k), 1, 0, 0); }     // 手前のガラスに焼き付いた残像
      if (t < ms + 400) me.raf = requestAnimationFrame(f); else hide(); };
    f(t0); return me;
  }
  function hide() { if (!cur) return; const c = cur; cur = null; cancelAnimationFrame(c.raf); c.box.remove(); }
  const st = document.createElement('style'); st.textContent = '.r3-box{position:absolute;inset:0;z-index:58;pointer-events:none;overflow:hidden}.r3-box canvas{position:absolute;inset:0;width:100%;height:100%}.r3-box i{position:absolute;inset:0;background:#000;opacity:.5;-webkit-mask:linear-gradient(#000,#000),linear-gradient(#000,#000);-webkit-mask-size:82.7% 77.8%,100% 100%;-webkit-mask-position:49.7% 63.2%,0 0;-webkit-mask-repeat:no-repeat;-webkit-mask-composite:xor;mask-composite:exclude}'; document.head.appendChild(st);
  return { init, show, hide, pose, get ok() { return ok; } };
})();
