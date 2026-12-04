/* fade.js — 단지 밖 주변 아파트를 흐린 "유령" 표현으로 바꾼다 (three r128 전역 THREE).
   - 채도 없는 테마색, 낮은 불투명도(기본 16%), depthWrite 끔, 텍스처·외곽선 없음
   - 가장자리(비스듬한 면)와 단지에서 먼 곳일수록 더 옅어지고 배경색으로 녹아드는 안개 효과
   - 그림자는 그대로 드리움(r128 그림자 패스는 transparent를 무시하고 깊이만 씀)
   - "숨김"·단지 격리(site-isolate) 때는 colorWrite:false → 안 보이지만 그림자는 남음
   찾는 순서: SITE.groups.outside → userData.outside/kind/ctx 표시 → 정점색(0.62,0.65,0.72) 추정 */
(function () {
  'use strict';
  if (window.__siteFade) return;
  var KEY = 'site-fade-v1', DEF = 16;
  var st = { pct: DEF, hide: false, iso: false, night: false, nightBg: '#0A0F1C' };
  try { var sv = JSON.parse(localStorage.getItem(KEY) || 'null'); if (sv) { if (sv.pct >= 0 && sv.pct <= 100) st.pct = +sv.pct; st.hide = !!sv.hide; } } catch (e) {}
  function save() { try { localStorage.setItem(KEY, JSON.stringify({ pct: st.pct, hide: st.hide })); } catch (e) {} }

  var S = null, T = null, meshes = [], mats = [], ui = null, started = false;

  // ---------- find outside meshes
  function collect(x, out) {
    if (!x) return;
    if (Array.isArray(x) || (typeof x.length === 'number' && !x.isObject3D)) { for (var i = 0; i < x.length; i++) collect(x[i], out); return; }
    if (x.isObject3D) x.traverse(function (o) { if (o.isMesh && out.indexOf(o) < 0) out.push(o); });
  }
  function flagged(o) {
    var u = o.userData || {};
    return u.outside === true || u.ctx === true || u.kind === 'outside' || u.group === 'outside' || u.role === 'outside';
  }
  function looksOutside(o) { // 원본 index.html: 바깥 건물 벽 정점색 tint = [0.62,0.65,0.72], 재질 2개(벽·지붕)
    if (!Array.isArray(o.material) || o.material.length !== 2 || o.userData.dong) return false;
    var c = o.geometry && o.geometry.attributes && o.geometry.attributes.color; if (!c || c.count < 6) return false;
    var a = c.array; return Math.abs(a[0] - 0.62) < 0.005 && Math.abs(a[1] - 0.65) < 0.005 && Math.abs(a[2] - 0.72) < 0.005;
  }
  function findOutside() {
    var out = [];
    if (S.groups && S.groups.outside) collect(S.groups.outside, out);
    if (!out.length) S.scene.traverse(function (o) { if (o.isMesh && flagged(o)) out.push(o); });
    if (!out.length) S.scene.traverse(function (o) { if (o.isMesh && looksOutside(o)) out.push(o); });
    return out;
  }

  // ---------- theme colours (linear)
  function cssCol(name, fb) {
    var v = ''; try { v = getComputedStyle(document.documentElement).getPropertyValue(name).trim(); } catch (e) {}
    var c = new T.Color(); try { c.setStyle(/^#|^rgb/.test(v) ? v : fb); } catch (e) { c.setStyle(fb); }
    return c.convertSRGBToLinear();
  }
  function isDark() {
    var r = document.documentElement.getAttribute('data-theme');
    if (r === 'dark') return true; if (r === 'light') return false;
    return !!(window.matchMedia && matchMedia('(prefers-color-scheme: dark)').matches);
  }
  function themeCols() {
    if (st.night) { // lights.js 야간: 밤하늘 배경 기준, 배경보다 조금 밝은 무채색 회청색
      var nb = new T.Color(st.nightBg).convertSRGBToLinear();
      return { bg: nb, ghost: nb.clone().lerp(new T.Color('#4A5468').convertSRGBToLinear(), 0.55), opk: 0.6 };
    }
    var bg = cssCol('--scene-bg', '#DCE3EA'), ink = cssCol('--ink', '#16202B');
    var g = bg.clone().lerp(ink, isDark() ? 0.34 : 0.46); // 무채색에 가깝게(배경 쪽 회청색)
    var l = g.r * 0.2126 + g.g * 0.7152 + g.b * 0.0722; g.r = g.r * 0.25 + l * 0.75; g.g = g.g * 0.25 + l * 0.75; g.b = g.b * 0.25 + l * 0.75;
    return { bg: bg, ghost: g, opk: 1 };
  }

  // ---------- ghost material
  var VS = [
    'varying vec3 vW; varying vec3 vN;',
    'void main(){',
    '  vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz;',
    '  vN = normalize(mat3(modelMatrix) * normal);',
    '  gl_Position = projectionMatrix * viewMatrix * w;',
    '}'].join('\n');
  var FS = [
    'uniform vec3 uCol; uniform vec3 uBg; uniform float uOp; uniform float uRoof;',
    'uniform vec2 uC; uniform vec2 uHaze; uniform vec2 uY;',
    'varying vec3 vW; varying vec3 vN;',
    'void main(){',
    '  vec3 V = normalize(cameraPosition - vW); vec3 N = normalize(vN);',
    '  float ndv = abs(dot(N, V));',
    '  float edge = mix(0.38, 1.0, smoothstep(0.04, 0.55, ndv));',          // 비스듬한 면 = 더 옅게 → 부드러운 실루엣
    '  float haze = smoothstep(uHaze.x, uHaze.y, length(vW.xz - uC));',      // 단지에서 멀수록 안개
    '  float up = smoothstep(uY.x, uY.y, vW.y);',                            // 위로 갈수록 살짝 흐려짐
    '  vec3 col = uCol * (1.0 + uRoof * step(0.5, N.y));',
    '  col = mix(col, uBg, clamp(haze * 0.75 + up * 0.15, 0.0, 0.9));',
    '  float a = uOp * edge * (1.0 - 0.55 * haze) * (1.0 - 0.3 * up);',
    '  if (uOp > 0.95) a = 1.0;',
    '  gl_FragColor = linearToOutputTexel(vec4(col, a));',
    '}'].join('\n');
  function ghostMat(roof) {
    return new T.ShaderMaterial({
      uniforms: {
        uCol: { value: new T.Color(0.5, 0.5, 0.5) }, uBg: { value: new T.Color(0.8, 0.8, 0.8) },
        uOp: { value: 0.16 }, uRoof: { value: roof ? 0.12 : 0 },
        uC: { value: new T.Vector2() }, uHaze: { value: new T.Vector2(150, 400) }, uY: { value: new T.Vector2(60, 140) }
      },
      vertexShader: VS, fragmentShader: FS,
      transparent: true, depthWrite: false, depthTest: true, side: T.FrontSide, fog: false, lights: false
    });
  }

  function siteFrame() { // 단지(동) 범위 → 안개 중심·반경, 높이 범위
    var box = new T.Box3(), b = new T.Box3(), n = 0;
    var dongs = [];
    if (S.groups && S.groups.dongs) collect(S.groups.dongs, dongs);
    if (!dongs.length) S.scene.traverse(function (o) { if (o.isMesh && o.userData && o.userData.dong) dongs.push(o); });
    dongs.forEach(function (o) { if (meshes.indexOf(o) < 0) { b.setFromObject(o); box.union(b); n++; } });
    var ob = new T.Box3(); meshes.forEach(function (o) { b.setFromObject(o); ob.union(b); });
    if (!n) box.copy(ob);
    var c = box.getCenter(new T.Vector3()), sz = box.getSize(new T.Vector3());
    var r = Math.max(40, Math.hypot(sz.x, sz.z) / 2);
    return { cx: c.x, cz: c.z, near: r * 0.55, far: r * 1.75, y0: ob.isEmpty() ? 40 : ob.min.y + 12, y1: ob.isEmpty() ? 140 : ob.max.y + 8 };
  }

  function apply() {
    if (!meshes.length) return;
    var hidden = st.hide || st.iso, cols = themeCols(), op = st.pct / 100; if (op <= 0.95) op *= cols.opk;
    mats.forEach(function (m) {
      m.uniforms.uCol.value.copy(cols.ghost); m.uniforms.uBg.value.copy(cols.bg); m.uniforms.uOp.value = op;
      var solid = op > 0.95 && !hidden;
      m.transparent = !solid; m.depthWrite = solid;
      m.colorWrite = !hidden && op > 0.001;   // 0% 또는 숨김: 색은 안 쓰고 그림자만
      m.visible = true;                        // visible=false면 그림자 패스에서도 빠지므로 항상 true
    });
    meshes.forEach(function (o) { o.visible = true; o.castShadow = true; o.receiveShadow = false; o.renderOrder = 2; });
    if (ui) syncUI();
    render();
  }
  function render() {
    if (S.requestRender) { try { S.requestRender(); return; } catch (e) {} }
    try { S.renderer.render(S.scene, S.camera); } catch (e) {}
  }

  // ---------- floating control
  function buildUI() {
    var host = (S.renderer && S.renderer.domElement && S.renderer.domElement.parentElement) || document.getElementById('vp');
    if (!host) return;
    if (getComputedStyle(host).position === 'static') host.style.position = 'relative';
    var css = document.createElement('style');
    css.textContent =
      '.sfade{position:absolute;z-index:4;left:max(10px,env(safe-area-inset-left,0px));bottom:max(10px,env(safe-area-inset-bottom,0px));' +
      'display:flex;align-items:center;gap:8px;flex-wrap:wrap;max-width:calc(100% - 20px);box-sizing:border-box;' +
      'font:500 12px/1.3 var(--sans,system-ui,sans-serif);color:var(--ink,#16202B);padding:5px 8px;border-radius:5px;' +
      'background:color-mix(in srgb,var(--panel,#fff) 86%,transparent);border:1px solid var(--line,#D3DAE2);touch-action:manipulation}' +
            '.sfade b{font-weight:600;white-space:nowrap}' +
      '.sfade input[type=range]{width:96px;margin:0;accent-color:var(--accent,#2C55E0);min-height:22px}' +
      '.sfade output{font-family:var(--mono,ui-monospace,monospace);font-variant-numeric:tabular-nums;min-width:3.2em;text-align:right;color:var(--muted,#566273)}' +
      '.sfade label{display:flex;align-items:center;gap:4px;white-space:nowrap;cursor:pointer}' +
      '.sfade input[type=checkbox]{margin:0;width:15px;height:15px;accent-color:var(--accent,#2C55E0)}' +
      '.sfade.iso input{opacity:.45}.sfade .iso{display:none;color:var(--muted,#566273)}.sfade.iso .iso{display:inline}' +
      ':root.cap .sfade{display:none}';
    document.head.appendChild(css);
    var el = document.createElement('div'); el.className = 'sfade'; el.setAttribute('role', 'group'); el.setAttribute('aria-label', '주변 아파트 표시');
    el.innerHTML = '<b id="sfadeLbl">주변 아파트</b>' +
      '<input type="range" min="0" max="100" step="1" aria-labelledby="sfadeLbl" title="단지 밖 건물 불투명도 (그림자는 항상 계산)">' +
      '<output aria-live="polite"></output>' +
      '<label title="안 보이게 하되 그림자는 유지"><input type="checkbox">숨김</label>' +
      '<span class="iso">· 격리 중</span>';
    ['pointerdown', 'wheel', 'touchstart'].forEach(function (t) { el.addEventListener(t, function (e) { e.stopPropagation(); }, { passive: true }); });
    var r = el.querySelector('input[type=range]'), o = el.querySelector('output'), h = el.querySelector('input[type=checkbox]');
    r.addEventListener('input', function () { st.pct = +r.value; if (st.hide && st.pct > 0) st.hide = false; save(); apply(); });
    h.addEventListener('change', function () { st.hide = h.checked; save(); apply(); });
    host.appendChild(el);
    ui = { el: el, r: r, o: o, h: h, host: host };
    // 오른쪽 아래 안내(.hint)와 겹치면 그 위로 올린다
    var fit = function () {
      el.style.bottom = '';
      var hint = host.querySelector('.hint'); if (!hint || hint.offsetParent === null) return;
      var a = el.getBoundingClientRect(), b = hint.getBoundingClientRect(), hb = host.getBoundingClientRect();
      if (a.right > b.left - 6 && a.bottom > b.top - 6) el.style.bottom = 'calc(' + Math.round(hb.bottom - b.top + 6) + 'px + env(safe-area-inset-bottom,0px))';
    };
    if (window.ResizeObserver) new ResizeObserver(fit).observe(host); setTimeout(fit, 0); fit();
  }
  function syncUI() {
    ui.r.value = String(st.pct); ui.o.textContent = (st.hide || st.iso) ? '숨김' : st.pct + '%';
    ui.h.checked = st.hide; ui.r.disabled = ui.h.disabled = st.iso; ui.el.classList.toggle('iso', st.iso);
  }

  // ---------- start
  function start(site) {
    if (started || !site || !site.scene) return;
    S = site; T = site.THREE || window.THREE; if (!T) return;
    meshes = findOutside();
    if (!meshes.length) { console.warn('[fade.js] 주변 건물 메시를 찾지 못함: SITE.groups.outside 또는 userData.outside=true 필요'); return; }
    started = true;
    var f = siteFrame();
    meshes.forEach(function (o) {
      var list = Array.isArray(o.material) ? o.material : [o.material];
      var nm = list.map(function (m, i) {
        var g = ghostMat(list.length > 1 ? i === list.length - 1 : false);
        g.uniforms.uC.value.set(f.cx, f.cz); g.uniforms.uHaze.value.set(f.near, f.far); g.uniforms.uY.value.set(f.y0, f.y1);
        g.name = 'ghost:' + (m && m.name || i); mats.push(g); return g;
      });
      o.userData.origMaterial = o.material;
      o.material = Array.isArray(o.material) ? nm : nm[0];
      o.userData.ghost = true;
    });
    st.iso = !!(S.isolate && S.isolate.active);
    buildUI();
    window.addEventListener('site-isolate', function (e) { st.iso = !!(e.detail && e.detail.active); apply(); });
    // lights.js 야간 경관조명 on/off → 야간 배경 기준으로 색·불투명도 재계산, off면 주간 값 그대로
    window.addEventListener('site-night', function (e) { var d = e.detail || {}; st.night = !!d.active; if (d.bg) st.nightBg = d.bg; apply(); });
    st.night = !!(S.nightLights && S.nightLights.on);
    var re = function () { apply(); };
    new MutationObserver(re).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    var mq = window.matchMedia && matchMedia('(prefers-color-scheme: dark)');
    if (mq) mq.addEventListener ? mq.addEventListener('change', re) : mq.addListener(re);
    window.__siteFade = {
      meshes: meshes, state: st,
      set: function (o) { if (o.pct !== undefined) st.pct = Math.max(0, Math.min(100, +o.pct)); if (o.hide !== undefined) st.hide = !!o.hide; apply(); },
      restore: function () { meshes.forEach(function (m) { m.material = m.userData.origMaterial; m.receiveShadow = true; }); render(); }
    };
    apply();
  }

  if (window.SITE) start(window.SITE);
  else {
    window.addEventListener('site-ready', function (e) { start((e && e.detail && e.detail.scene) ? e.detail : window.SITE); });
    // SITE 훅이 없을 때 대비: 첫 렌더 호출에서 scene/camera를 잡는다
    var tries = 0, poll = setInterval(function () { if (window.SITE) { clearInterval(poll); start(window.SITE); } else if (++tries > 100) clearInterval(poll); }, 100);
    // (r128 renderer.render는 인스턴스 메서드라 Scene.onBeforeRender(renderer, scene, camera)를 한 번 가로챈다)
    if (window.THREE && THREE.Scene) {
      var sp = THREE.Scene.prototype, orig = sp.onBeforeRender, busy = false;
      sp.onBeforeRender = function (rd, scene, cam) {
        if (!busy && !started && !window.SITE && scene && scene.isScene && cam && cam.isCamera) {
          busy = true; sp.onBeforeRender = orig;
          setTimeout(function () { if (!started) start(window.SITE || { THREE: THREE, scene: scene, camera: cam, renderer: rd, groups: {} }); });
        }
        return orig.apply(this, arguments);
      };
    }
  }
})();
