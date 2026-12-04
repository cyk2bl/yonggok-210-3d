/* 2BL 옥상 경관조명 야간 보기 — lights.js (4팀장)
 * 근거: lights_evidence.md (점등식 2026.10.31 드론사진 KakaoTalk_20261101_101529912*, 20261007 사실관계 PT초안).
 * 옥상 캐노피(퍼걸러) 안쪽 3000K LED 라인 — 8개동(201·202·205·207·208·210·212·214).
 * 캐노피의 날개 위치·크기는 사진 판독과 동별 기구 수(1m 기구 × n개 ≈ 둘레)로 정한 추정값.
 * Needs global THREE (r128) and window.SITE = {THREE, scene, camera, renderer, controls, model, groups, requestRender, isolate}.
 */
(function () {
  'use strict';

  // ---- evidence table (see lights_evidence.md). wing = index into dongs[k].wings, n = 승인안 기구 수
  var CANOPY = {
    '201': { wing: 2, n: 31, conf: '확정', place: '규칙 추정' },
    '202': { wing: 2, n: 30, conf: '확정', place: '규칙 추정' },
    '205': { wing: 0, n: 32, conf: '추정', place: '규칙 추정' },
    '207': { wing: 2, n: 28, conf: '추정', place: '규칙 추정' },
    '208': { wing: 2, n: 34, conf: '확정', place: '사진 대조' },
    '210': { wing: 0, n: 25, conf: '확정', place: '사진 대조' },
    '212': { wing: 2, n: 30, conf: '확정', place: '사진 대조' },
    '214': { wing: 0, n: 24, conf: '확정', place: '사진 대조' }
  };
  var WARM = 0xFFB46B;      // ~3000K
  var STRIP = 0xFFD9A8;     // LED line core
  var NIGHT_BG = 0x0A0F1C;
  var CANOPY_H = 4.4;       // m above roof (추정)

  function start(S) {
    if (!S || !S.scene || S.__lights) return;
    var T = S.THREE || window.THREE; if (!T) return;
    S.__lights = true;
    var scene = S.scene;
    var render = function () { if (typeof S.requestRender === 'function') S.requestRender(); };

    // ---------- model normalisation (model_full.json or compact page data)
    function pairs(f) { var a = []; for (var i = 0; i + 1 < f.length; i += 2) a.push([f[i], f[i + 1]]); return a; }
    function dongs(model) {
      var src = model && model.dongs; if (!src) return [];
      var ents = Array.isArray(src) ? src.map(function (d) { return [String(d.id || d.key || d.name || '').replace(/\D/g, ''), d]; }) : Object.keys(src).map(function (k) { return [k, src[k]]; });
      return ents.map(function (e) {
        var k = e[0], d = e[1];
        if (d.wings) return { k: k, base: +d.base_el, ff: +d.first_floor_m, typ: +(d.typ_floor_m || 2.83), c: d.center_xz,
          wings: d.wings.map(function (w) { return { poly: w.poly, top: +(w.top_floor || w.top) }; }) };
        return { k: k, base: +d.b, ff: +d.ff, typ: 2.83, c: d.c, wings: (d.w || []).map(function (w) { return { poly: pairs(w.p), top: +w.top }; }) };
      });
    }

    // ---------- canvas textures
    function canvasTex(w, h, draw) {
      var c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
      var t = new T.CanvasTexture(c); t.encoding = T.sRGBEncoding; return t;
    }
    var glowTex = canvasTex(128, 128, function (g, w, h) {
      var r = g.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
      r.addColorStop(0, 'rgba(255,214,160,1)'); r.addColorStop(0.18, 'rgba(255,178,100,0.55)');
      r.addColorStop(0.5, 'rgba(255,150,70,0.14)'); r.addColorStop(1, 'rgba(255,140,60,0)');
      g.fillStyle = r; g.fillRect(0, 0, w, h);
    });
    // vertical wash: bright at top (LED line), fading down; slat stripes across
    var washTex = canvasTex(64, 128, function (g, w, h) {
      for (var y = 0; y < h; y++) {
        var k = Math.pow(1 - y / h, 1.6);            // canvas y=0 is top -> uv v=1 (top)
        for (var x = 0; x < w; x++) {
          var s = (x % 16) < 9 ? 1 : 0.45;
          g.fillStyle = 'rgba(255,190,120,' + (k * s).toFixed(3) + ')'; g.fillRect(x, y, 1, 1);
        }
      }
    });
    washTex.wrapS = T.RepeatWrapping;
    var louverTex = canvasTex(64, 8, function (g, w, h) {
      for (var x = 0; x < w; x++) { var s = (x % 16) < 7 ? 0.95 : 0.18; g.fillStyle = 'rgba(255,186,112,' + s + ')'; g.fillRect(x, 0, 1, h); }
    });
    louverTex.wrapS = T.RepeatWrapping;

    // ---------- materials (night only)
    var M = {
      frame: new T.MeshStandardMaterial({ color: 0x40352c, roughness: 0.55, metalness: 0.25, side: T.DoubleSide }),
      strip: new T.MeshBasicMaterial({ color: STRIP }),
      wash: new T.MeshBasicMaterial({ map: washTex, color: WARM, transparent: true, opacity: 0.85, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide }),
      louver: new T.MeshBasicMaterial({ map: louverTex, color: WARM, transparent: true, opacity: 0.55, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide }),
      glow: new T.SpriteMaterial({ map: glowTex, color: 0xFFA552, transparent: true, opacity: 0.8, blending: T.AdditiveBlending, depthWrite: false })
    };

    // ---------- geometry helpers (oriented local frame: a along wing long axis, b across)
    function Frame(cx, cz, ux, uz) { this.cx = cx; this.cz = cz; this.ux = ux; this.uz = uz; this.vx = -uz; this.vz = ux; }
    Frame.prototype.p = function (a, b, y) { return [this.cx + this.ux * a + this.vx * b, y, this.cz + this.uz * a + this.vz * b]; };
    function Buf() { this.pos = []; this.uv = []; }
    Buf.prototype.quad = function (p0, p1, p2, p3, uv) {   // p0..p3 ccw
      var P = this.pos, U = this.uv, q = [p0, p1, p2, p0, p2, p3], t = uv || [[0, 0], [1, 0], [1, 1], [0, 1]], ti = [0, 1, 2, 0, 2, 3];
      for (var i = 0; i < 6; i++) { P.push(q[i][0], q[i][1], q[i][2]); U.push(t[ti[i]][0], t[ti[i]][1]); }
    };
    Buf.prototype.box = function (F, a0, a1, b0, b1, y0, y1) {
      var c = [F.p(a0, b0, y0), F.p(a1, b0, y0), F.p(a1, b1, y0), F.p(a0, b1, y0), F.p(a0, b0, y1), F.p(a1, b0, y1), F.p(a1, b1, y1), F.p(a0, b1, y1)];
      this.quad(c[0], c[1], c[5], c[4]); this.quad(c[1], c[2], c[6], c[5]); this.quad(c[2], c[3], c[7], c[6]);
      this.quad(c[3], c[0], c[4], c[7]); this.quad(c[4], c[5], c[6], c[7]); this.quad(c[3], c[2], c[1], c[0]);
    };
    Buf.prototype.geo = function () {
      var g = new T.BufferGeometry();
      g.setAttribute('position', new T.Float32BufferAttribute(this.pos, 3));
      g.setAttribute('uv', new T.Float32BufferAttribute(this.uv, 2));
      g.computeVertexNormals(); return g;
    };

    function axisOf(poly) {      // PCA long axis of a wing outline
      var n = poly.length, mx = 0, mz = 0, i;
      for (i = 0; i < n; i++) { mx += poly[i][0] / n; mz += poly[i][1] / n; }
      var sxx = 0, szz = 0, sxz = 0;
      for (i = 0; i < n; i++) { var dx = poly[i][0] - mx, dz = poly[i][1] - mz; sxx += dx * dx; szz += dz * dz; sxz += dx * dz; }
      var ang = 0.5 * Math.atan2(2 * sxz, sxx - szz), ux = Math.cos(ang), uz = Math.sin(ang);
      var amin = 1e9, amax = -1e9, bmin = 1e9, bmax = -1e9;
      for (i = 0; i < n; i++) {
        var px = poly[i][0] - mx, pz = poly[i][1] - mz, a = px * ux + pz * uz, b = -px * uz + pz * ux;
        amin = Math.min(amin, a); amax = Math.max(amax, a); bmin = Math.min(bmin, b); bmax = Math.max(bmax, b);
      }
      // centre of the oriented box
      var ac = (amin + amax) / 2, bc = (bmin + bmax) / 2;
      return { cx: mx + ux * ac - uz * bc, cz: mz + uz * ac + ux * bc, ux: ux, uz: uz, L: amax - amin, W: bmax - bmin };
    }

    // ---------- build one canopy
    function buildCanopy(d, spec) {
      var w = d.wings[spec.wing] || d.wings[0]; if (!w || !w.poly || w.poly.length < 3) return null;
      var roof = d.base + d.ff + (w.top - 1) * d.typ + 0.25;
      var ax = axisOf(w.poly);
      var Wc = Math.max(4, ax.W - 0.8);
      var Lc = Math.min(Math.max(5, spec.n / 2 - Wc), Math.max(5, ax.L - 1.2));   // inner perimeter ≈ n × 1m
      var F = new Frame(ax.cx, ax.cz, ax.ux, ax.uz);
      var a0 = -Lc / 2, a1 = Lc / 2, b0 = -Wc / 2, b1 = Wc / 2, y0 = roof, y1 = roof + CANOPY_H, t = 0.32;
      var bays = Lc > 8 ? 3 : 2, i;

      var fr = new Buf();
      for (i = 0; i <= bays; i++) {                       // posts on both long sides
        var a = a0 + (Lc * i) / bays; var aa = Math.min(Math.max(a - t / 2, a0), a1 - t);
        fr.box(F, aa, aa + t, b0, b0 + t, y0, y1); fr.box(F, aa, aa + t, b1 - t, b1, y0, y1);
      }
      fr.box(F, a0, a1, b0, b0 + t, y1 - 0.45, y1); fr.box(F, a0, a1, b1 - t, b1, y1 - 0.45, y1);   // beams
      fr.box(F, a0, a0 + t, b0, b1, y1 - 0.45, y1); fr.box(F, a1 - t, a1, b0, b1, y1 - 0.45, y1);
      var ns = Math.min(28, Math.floor(Lc / 0.7));
      for (i = 1; i < ns; i++) { var sa = a0 + (Lc * i) / ns; fr.box(F, sa - 0.05, sa + 0.05, b0, b1, y1 - 0.38, y1 - 0.06); }  // louvers

      var st = new Buf(), e = 0.12, ys = y1 - 0.58;          // LED lines under the beams (inner side)
      st.box(F, a0 + t, a1 - t, b0 + t, b0 + t + e, ys - e, ys); st.box(F, a0 + t, a1 - t, b1 - t - e, b1 - t, ys - e, ys);
      st.box(F, a0 + t, a0 + t + e, b0 + t, b1 - t, ys - e, ys); st.box(F, a1 - t - e, a1 - t, b0 + t, b1 - t, ys - e, ys);

      var wa = new Buf(), r = 0.05, yb = y0 + 0.15, yt = y1 - 0.5;   // inner wash planes, uv.v = 1 at top
      var ru = Lc / 1.1, rv = Wc / 1.1;
      wa.quad(F.p(a0 + t + r, b0 + t + r, yb), F.p(a1 - t - r, b0 + t + r, yb), F.p(a1 - t - r, b0 + t + r, yt), F.p(a0 + t + r, b0 + t + r, yt), [[0, 0], [ru, 0], [ru, 1], [0, 1]]);
      wa.quad(F.p(a1 - t - r, b1 - t - r, yb), F.p(a0 + t + r, b1 - t - r, yb), F.p(a0 + t + r, b1 - t - r, yt), F.p(a1 - t - r, b1 - t - r, yt), [[0, 0], [ru, 0], [ru, 1], [0, 1]]);
      wa.quad(F.p(a0 + t + r, b1 - t - r, yb), F.p(a0 + t + r, b0 + t + r, yb), F.p(a0 + t + r, b0 + t + r, yt), F.p(a0 + t + r, b1 - t - r, yt), [[0, 0], [rv, 0], [rv, 1], [0, 1]]);
      wa.quad(F.p(a1 - t - r, b0 + t + r, yb), F.p(a1 - t - r, b1 - t - r, yb), F.p(a1 - t - r, b1 - t - r, yt), F.p(a1 - t - r, b0 + t + r, yt), [[0, 0], [rv, 0], [rv, 1], [0, 1]]);
      var lo = new Buf(), yl = y1 - 0.4, nl = ns / 1.0;      // lit louver plane (seen from above / below)
      lo.quad(F.p(a0, b0, yl), F.p(a1, b0, yl), F.p(a1, b1, yl), F.p(a0, b1, yl), [[0, 0], [nl, 0], [nl, 1], [0, 1]]);

      var g = new T.Group(); g.name = 'canopy-' + d.k; g.userData.dong = d.k;
      var m1 = new T.Mesh(fr.geo(), M.frame), m2 = new T.Mesh(st.geo(), M.strip), m3 = new T.Mesh(wa.geo(), M.wash), m4 = new T.Mesh(lo.geo(), M.louver);
      m3.renderOrder = 2; m4.renderOrder = 2;
      [m1, m2, m3, m4].forEach(function (m) { m.castShadow = m === m1; m.receiveShadow = false; m.userData.nightLight = true; g.add(m); });
      var c = F.p(0, 0, y0 + CANOPY_H * 0.55);
      var sp = new T.Sprite(M.glow); sp.position.set(c[0], c[1], c[2]); var s = (Lc + Wc) * 3.2; sp.scale.set(s, s, 1); sp.renderOrder = 3; g.add(sp);
      var pl = new T.PointLight(WARM, 1.6, 34, 2); pl.position.set(c[0], y0 + CANOPY_H * 0.7, c[2]); pl.castShadow = false; g.add(pl);
      g.userData.info = { dong: d.k, wing: spec.wing, roof: roof, Lc: Lc, Wc: Wc, center: [ax.cx, ax.cz], conf: spec.conf, place: spec.place };
      return g;
    }

    // ---------- night group
    var night = new T.Group(); night.name = 'night-landscape-lights';
    var moon = new T.DirectionalLight(0x9DB2FF, 0.13); moon.position.set(260, 220, -180); moon.castShadow = false;
    var mtar = new T.Object3D(); mtar.position.set(70, 60, 80); moon.target = mtar;
    var hemi = new T.HemisphereLight(0x5F739C, 0x0B0B0F, 0.15);
    night.add(moon, mtar, hemi);
    var canopies = {};
    var DL = dongs(S.model);
    DL.forEach(function (d) { var sp = CANOPY[d.k]; if (!sp) return; var g = buildCanopy(d, sp); if (g) { canopies[d.k] = g; night.add(g); } });

    // ---------- state save / restore
    var on = false, saved = null, nightBg = new T.Color(NIGHT_BG);
    function dongMeshes() {
      var out = [], seen = new Set();
      function add(o) { if (o && o.isMesh && !seen.has(o)) { seen.add(o); out.push(o); } }
      var gd = S.groups && S.groups.dongs;
      if (gd) {
        if (gd.traverse) gd.traverse(add);
        else if (Array.isArray(gd)) gd.forEach(function (g) { if (g && g.traverse) g.traverse(add); });
        else Object.keys(gd).forEach(function (k) { var g = gd[k]; if (g && g.traverse) g.traverse(add); else add(g); });
      }
      if (!out.length) scene.traverse(function (o) { if (o.isMesh && o.userData && o.userData.dong !== undefined && !o.userData.nightLight) add(o); });
      return out;
    }
    function enter() {
      saved = { bg: scene.background, fog: scene.fog, lights: [], mats: [] };
      scene.traverse(function (o) { if (o.isLight) { saved.lights.push([o, o.visible]); o.visible = false; } });
      var mats = new Set();
      dongMeshes().forEach(function (m) { (Array.isArray(m.material) ? m.material : [m.material]).forEach(function (x) { if (x && x.emissive) mats.add(x); }); });
      mats.forEach(function (x) { saved.mats.push([x, x.emissive.clone(), x.emissiveIntensity]); x.emissive.setRGB(0.012, 0.009, 0.005); x.emissiveIntensity = 1; });
      scene.background = nightBg; scene.fog = null;
      scene.add(night); applyIsolate();
    }
    function leave() {
      if (!saved) return;
      scene.remove(night);
      saved.lights.forEach(function (p) { p[0].visible = p[1]; });
      saved.mats.forEach(function (p) { p[0].emissive.copy(p[1]); p[0].emissiveIntensity = p[2]; });
      scene.background = saved.bg; scene.fog = saved.fog; saved = null;
    }
    function set(v) {
      v = !!v; if (v === on) return; on = v;
      if (on) enter(); else leave();
      btn.setAttribute('aria-pressed', String(on)); cap.hidden = !on; wrap.classList.toggle('on', on);
      try { window.dispatchEvent(new CustomEvent('site-night', { detail: { active: on, bg: '#' + nightBg.getHexString() } })); } catch (e) { /* ignore */ }
      render();
    }
    // page re-themes scene.background; keep night sky, remember the new day value
    function rethemed() { if (!on || !saved) return; if (scene.background !== nightBg) { saved.bg = scene.background; scene.background = nightBg; } render(); }
    try { var mq = window.matchMedia('(prefers-color-scheme: dark)'); mq.addEventListener ? mq.addEventListener('change', rethemed) : mq.addListener(rethemed); } catch (e) { /* ignore */ }
    new MutationObserver(function () { setTimeout(rethemed, 0); }).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme', 'class'] });

    // ---------- isolation: keep only the isolated dong's lights
    function isoKey(ev) {
      var a = ev && ev.detail !== undefined ? ev.detail : undefined;
      if (a && typeof a === 'object') a = a.active !== undefined ? a.active : (a.dong !== undefined ? a.dong : a.key);
      if (a === undefined && S.isolate) a = S.isolate.active;
      if (a === true && S.isolate) a = S.isolate.dong || S.isolate.key;
      if (a === null || a === undefined || a === false || a === '') return null;
      return String(a).replace(/\D/g, '') || null;
    }
    var iso = null;
    // 단독 보기 대상은 '세대 한 층'이므로 선택 동 캐노피도 색은 쓰지 않고(colorWrite:false) 그림자만 남긴다
    var MAT_DEF = {}; Object.keys(M).forEach(function (k) { MAT_DEF[k] = { cw: M[k].colorWrite, dw: M[k].depthWrite }; });
    function applyIsolate() {
      Object.keys(canopies).forEach(function (k) { canopies[k].visible = !iso || iso === k; });
      Object.keys(M).forEach(function (k) { M[k].colorWrite = iso ? false : MAT_DEF[k].cw; M[k].depthWrite = iso ? false : MAT_DEF[k].dw; });
    }
    window.addEventListener('site-isolate', function (ev) { iso = isoKey(ev); applyIsolate(); render(); });
    iso = isoKey(null);

    // ---------- UI
    var css = document.createElement('style');
    css.textContent =
      '.nlx{position:absolute;z-index:4;top:calc(10px + env(safe-area-inset-top,0px));right:calc(10px + env(safe-area-inset-right,0px));display:grid;justify-items:end;gap:4px;max-width:calc(100% - 20px);pointer-events:none}' +
      '.nlx button{pointer-events:auto;font:inherit;font-size:13px;font-weight:600;line-height:1.2;padding:7px 11px;min-height:34px;border-radius:5px;cursor:pointer;display:inline-flex;align-items:center;gap:7px;' +
      'background:color-mix(in srgb,var(--panel,#fff) 90%,transparent);color:var(--ink,#16202B);border:1px solid var(--line,#D3DAE2);box-shadow:0 1px 4px rgba(0,0,0,.12)}' +
      '.nlx button:hover{border-color:var(--accent,#2C55E0)}' +
      '.nlx button:focus-visible{outline:2px solid var(--accent,#2C55E0);outline-offset:2px}' +
      '.nlx button i{width:10px;height:10px;border-radius:50%;background:var(--muted,#8893a2);flex:none}' +
      '.nlx.on button{background:#1B2233;color:#FFE2B8;border-color:#7A5A2E}' +
      '.nlx.on button i{background:#FFB46B;box-shadow:0 0 8px 2px rgba(255,170,90,.75)}' +
      '.nlx p{margin:0;font-size:11.5px;line-height:1.4;padding:4px 8px;border-radius:4px;max-width:min(310px,42vw);text-align:right;background:rgba(14,19,30,.82);color:#E7DCCB;border:1px solid rgba(255,200,140,.25)}' +
      '.nlx p[hidden]{display:none}' +
      ':root.cap .nlx button{display:none}';
    document.head.appendChild(css);
    var host = document.getElementById('vp') || (S.renderer && S.renderer.domElement && S.renderer.domElement.parentElement) || document.body;
    if (host !== document.body && getComputedStyle(host).position === 'static') host.style.position = 'relative';
    var wrap = document.createElement('div'); wrap.className = 'nlx';
    var btn = document.createElement('button'); btn.type = 'button'; btn.setAttribute('aria-pressed', 'false');
    btn.title = '점등식(2026.10.31) 사진 기준 옥상 경관조명 야간 보기';
    btn.innerHTML = '<i aria-hidden="true"></i>야간 경관조명';
    var cap = document.createElement('p'); cap.hidden = true; cap.setAttribute('aria-live', 'polite');
    cap.textContent = '점등식(10.31) 드론사진 기준 8개동 · 3000K · 위치·크기 추정';
    wrap.appendChild(btn); wrap.appendChild(cap); host.appendChild(wrap);
    btn.addEventListener('click', function () { set(!on); });

    S.nightLights = { set: set, toggle: function () { set(!on); }, get on() { return on; }, data: CANOPY,
      info: function () { return Object.keys(canopies).map(function (k) { return canopies[k].userData.info; }); } };
    if (/[?&]night\b/.test(location.search)) set(true);
  }

  if (window.SITE) start(window.SITE);
  window.addEventListener('site-ready', function () { start(window.SITE); });
})();
