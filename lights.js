/* 2BL 옥상 경관조명 야간 보기 — lights.js
 * 근거: 「천안일봉근린공원(공동주택)2BL 야간 경관조명 추가변경계획」(2026.03, 천안시 최종승인본)
 *   - EX1 캐노피 투사: LED 24W 선형(L1000, 30°, 3000K, 디밍), 옥상 구조물 캐노피 안쪽 3~5m, 8개동 234개
 *   - 휘도 평균 13.7 / 최소 1.1 / 최대 26.5 cd/㎡, RGB 연출 없음(전 동 3000K), 동절기 18:00~23:00
 *   - 위치도(빨간 막대): 201·202·205·207·208·210·212·214동, 각 동의 한 날개 끝(옥탑)
 * 캐노피 날개·방향·길이·폭은 승인본 위치도를 모형에 맞춰(동 중심 14개로 정합) 잰 값입니다.
 * 위치 오차는 대부분 1~4m, 201·202동은 약 9~11m까지 날 수 있습니다. 날개보다 크면 날개 크기로 줄입니다.
 * 밤 장면에는 세대 창 불빛(무작위)도 함께 켭니다.
 * Needs global THREE (r128) and window.SITE = {THREE, scene, camera, renderer, controls, model, data, groups, requestRender}.
 */
(function () {
  'use strict';

  // ---- wing = index into MODEL.dongs[k].wings (승인본 위치도 대조), n = 승인안 기구 수(합계 234)
  // L = 위치도 빨간 막대 길이(m), W = 두 막대 간격(m), ax = 막대 방향(x,z) — 위치도 축척 약 0.69m/px로 잰 값(오차 ±1m 안팎)
  var CANOPY = {
    '201': { wing: 1, n: 31, L: 14.5, W: 7.9, ax: [0.725, 0.689], conf: '확정', place: '승인 위치도 대조' },
    '202': { wing: 0, n: 30, L: 10.6, W: 6.4, ax: [-0.733, 0.681], conf: '확정', place: '승인 위치도 대조' },
    '205': { wing: 0, n: 32, L: 13.0, W: 8.8, ax: [-0.721, 0.693], conf: '확정', place: '승인 위치도 대조' },
    '207': { wing: 0, n: 28, L: 11.6, W: 6.9, ax: [-0.732, 0.681], conf: '확정', place: '승인 위치도 대조' },
    '208': { wing: 3, n: 34, L: 12.6, W: 6.8, ax: [0.708, 0.706], conf: '확정', place: '승인 위치도 대조' },
    '210': { wing: 2, n: 25, L: 13.1, W: 6.3, ax: [0.746, 0.666], conf: '확정', place: '승인 위치도 대조' },
    '212': { wing: 3, n: 30, L: 13.5, W: 6.6, ax: [0.731, 0.683], conf: '확정', place: '승인 위치도 대조' },
    '214': { wing: 1, n: 24, L: 12.0, W: 6.9, ax: [-0.709, 0.705], conf: '확정', place: '승인 위치도 대조' }
  };
  var WARM = 0xFFB46B;      // ~3000K
  var STRIP = 0xFFF4E0;     // LED line core (안티그래비티 제안)
  var NIGHT_BG = 0x0B111C;   // 안티그래비티 제안(천정 #05080E ~ 지평 #121824)의 중간
  var CANOPY_H = 4.4;       // m above roof (승인본: 캐노피 3~5m)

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
          wings: d.wings.map(function (w) { return { poly: w.poly, top: +(w.top_floor || w.top), low: +(w.lowest_unit_floor || 2) }; }) };
        return { k: k, base: +d.b, ff: +d.ff, typ: 2.83, c: d.c, wings: (d.w || []).map(function (w) { return { poly: pairs(w.p), top: +w.top, low: +(w.low || 2) }; }) };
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
      glow: new T.SpriteMaterial({ map: glowTex, color: 0xFFB46B, transparent: true, opacity: 0.8, blending: T.AdditiveBlending, depthWrite: false })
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

    function axisOf(poly, fixed) {      // PCA long axis of a wing outline (fixed = 위치도 막대 방향이 있으면 그것을 씀)
      var n = poly.length, mx = 0, mz = 0, i;
      for (i = 0; i < n; i++) { mx += poly[i][0] / n; mz += poly[i][1] / n; }
      var sxx = 0, szz = 0, sxz = 0;
      for (i = 0; i < n; i++) { var dx = poly[i][0] - mx, dz = poly[i][1] - mz; sxx += dx * dx; szz += dz * dz; sxz += dx * dz; }
      var ang = 0.5 * Math.atan2(2 * sxz, sxx - szz), ux = Math.cos(ang), uz = Math.sin(ang);
      if (fixed) { var fl = Math.hypot(fixed[0], fixed[1]) || 1; ux = fixed[0] / fl; uz = fixed[1] / fl; }
      var amin = 1e9, amax = -1e9, bmin = 1e9, bmax = -1e9;
      for (i = 0; i < n; i++) {
        var px = poly[i][0] - mx, pz = poly[i][1] - mz, a = px * ux + pz * uz, b = -px * uz + pz * ux;
        amin = Math.min(amin, a); amax = Math.max(amax, a); bmin = Math.min(bmin, b); bmax = Math.max(bmax, b);
      }
      // centre of the oriented box
      var ac = (amin + amax) / 2, bc = (bmin + bmax) / 2;
      return { cx: mx + ux * ac - uz * bc, cz: mz + uz * ac + ux * bc, ux: ux, uz: uz, L: amax - amin, W: bmax - bmin };
    }
    function dongCenter(d) {
      if (d.c && d.c.length >= 2) return d.c;
      var x = 0, z = 0, n = 0;
      d.wings.forEach(function (w) { w.poly.forEach(function (p) { x += p[0]; z += p[1]; n++; }); });
      return n ? [x / n, z / n] : [0, 0];
    }

    // ---------- build one canopy (승인 위치도: 날개 바깥 끝 옥탑 위)
    function buildCanopy(d, spec) {
      var w = d.wings[spec.wing] || d.wings[0]; if (!w || !w.poly || w.poly.length < 3) return null;
      var roof = d.base + d.ff + (w.top - 1) * d.typ + 0.25;
      var ax = axisOf(w.poly, spec.ax);
      var Wc = Math.min(spec.W || (ax.W - 0.8), Math.max(4, ax.W));
      var Lc = Math.min(spec.L || spec.n / 2, Math.max(5, ax.L));   // 긴 변 두 줄 × 약 n/2 m, 날개보다 길면 날개 길이로
      // 동 중심에서 먼 쪽 끝으로 밀어 둔다(승인 위치도의 빨간 막대가 날개 끝에 붙어 있음)
      var dc = dongCenter(d), sgn = ((ax.cx - dc[0]) * ax.ux + (ax.cz - dc[1]) * ax.uz) >= 0 ? 1 : -1;
      var shift = sgn * Math.max(0, ax.L / 2 - Lc / 2);
      var F = new Frame(ax.cx + ax.ux * shift, ax.cz + ax.uz * shift, ax.ux, ax.uz);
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
      var sp = new T.Sprite(M.glow); sp.position.set(c[0], c[1], c[2]); var s = (Lc + Wc) * 1.8; sp.scale.set(s, s, 1); sp.renderOrder = 3; g.add(sp);
      var pl = new T.PointLight(WARM, 4.2, 10, 2); pl.position.set(c[0], y0 + CANOPY_H * 0.7, c[2]); pl.castShadow = false; g.add(pl);
      g.userData.info = { dong: d.k, wing: spec.wing, n: spec.n, roof: roof, Lc: Lc, Wc: Wc, axis: [ax.ux, ax.uz], planL: spec.L, planW: spec.W, center: [F.cx, F.cz], conf: spec.conf, place: spec.place };
      return g;
    }

    // ---------- night group
    var night = new T.Group(); night.name = 'night-landscape-lights';
    var moon = new T.DirectionalLight(0x9DB2FF, 0.13); moon.position.set(260, 220, -180); moon.castShadow = false;
    var mtar = new T.Object3D(); mtar.position.set(70, 60, 80); moon.target = mtar;
    var hemi = new T.HemisphereLight(0x2C384A, 0x0B0B0F, 0.2);
    night.add(moon, mtar, hemi);
    var canopies = {};
    var DL = dongs(S.model);
    DL.forEach(function (d) { var sp = CANOPY[d.k]; if (!sp) return; var g = buildCanopy(d, sp); if (g) { canopies[d.k] = g; night.add(g); } });

    // ---------- 세대 창 불빛 (밤 20시 무렵 느낌, 고정 난수 — 실제 점등 세대와 무관)
    var WIN = { ratio: 0.15, w: 1.7, h: 1.35, pitch: 3.4, colors: [[1.0, 0.69, 0.26], [1.0, 0.69, 0.26], [1.0, 0.78, 0.45], [1.0, 0.85, 0.62], [0.83, 0.91, 1.0]] };   // 웜 #FFB042 위주, 쿨 #D4E8FF 약 20%
    var seed = 210;
    function rnd() { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; }
    function inPoly(x, z, poly) {
      var c = false;
      for (var i = 0, j = poly.length - 1; i < poly.length; j = i++) {
        var xi = poly[i][0], zi = poly[i][1], xj = poly[j][0], zj = poly[j][1];
        if (((zi > z) !== (zj > z)) && (x < (xj - xi) * (z - zi) / (zj - zi) + xi)) c = !c;
      }
      return c;
    }
    function buildWindows() {
      var pos = [], col = [];
      DL.forEach(function (d) {
        d.wings.forEach(function (w, wi) {
          if (!w.poly || w.poly.length < 3) return;
          var poly = w.poly, n = poly.length;
          for (var i = 0; i < n; i++) {
            var p = poly[i], q = poly[(i + 1) % n], ex = q[0] - p[0], ez = q[1] - p[1], len = Math.hypot(ex, ez);
            if (len < 4) continue;
            var ux = ex / len, uz = ez / len, nx = uz, nz = -ux;              // candidate outward normal
            var mx = (p[0] + q[0]) / 2, mz = (p[1] + q[1]) / 2;
            if (inPoly(mx + nx * 0.5, mz + nz * 0.5, poly)) { nx = -nx; nz = -nz; }
            var cols = Math.floor((len - 0.8) / WIN.pitch); if (cols < 1) continue;
            var off = (len - cols * WIN.pitch) / 2 + WIN.pitch / 2;
            for (var c = 0; c < cols; c++) {
              var a = off + c * WIN.pitch, cx = p[0] + ux * a + nx * 0.12, cz = p[1] + uz * a + nz * 0.12;
              var hidden = false;                                            // 다른 날개 안쪽(맞붙은 면)은 건너뜀
              for (var o = 0; o < d.wings.length && !hidden; o++) if (o !== wi && d.wings[o].poly && inPoly(cx + nx * 0.4, cz + nz * 0.4, d.wings[o].poly)) hidden = true;
              if (hidden) continue;
              for (var f = Math.max(1, w.low); f <= w.top; f++) {
                if (rnd() > WIN.ratio) continue;
                var y0 = (f === 1 ? d.base : d.base + d.ff + (f - 2) * d.typ) + 0.75, y1 = y0 + WIN.h, hw = WIN.w / 2;
                var x0 = cx - ux * hw, z0 = cz - uz * hw, x1 = cx + ux * hw, z1 = cz + uz * hw;
                pos.push(x0, y0, z0, x1, y0, z1, x1, y1, z1, x0, y0, z0, x1, y1, z1, x0, y1, z0);
                var k = WIN.colors[Math.floor(rnd() * WIN.colors.length)], dim = 0.55 + rnd() * 0.45;
                for (var v = 0; v < 6; v++) col.push(k[0] * dim, k[1] * dim, k[2] * dim);
              }
            }
          }
        });
      });
      var g = new T.BufferGeometry();
      g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
      g.setAttribute('color', new T.Float32BufferAttribute(col, 3));
      var m = new T.Mesh(g, M.win); m.name = 'night-windows'; m.userData.nightLight = true; m.renderOrder = 1;
      return m;
    }
    M.win = new T.MeshBasicMaterial({ vertexColors: true, side: T.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    var windows = buildWindows(); night.add(windows);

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
    // 페이지의 세대 포커스(index.html 'site-focus' {active, dong})도 같은 방식으로 처리
    window.addEventListener('site-focus', function (ev) { var dt = ev && ev.detail; iso = dt && dt.active && dt.dong ? String(dt.dong).replace(/\D/g, '') : null; applyIsolate(); render(); });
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
    btn.title = '2026.03 천안시 승인 경관조명 계획 기준 옥상 캐노피 조명 야간 보기';
    btn.innerHTML = '<i aria-hidden="true"></i>야간 경관조명';
    var cap = document.createElement('p'); cap.hidden = true; cap.setAttribute('aria-live', 'polite');
    cap.textContent = '2026.03 승인본 기준 8개동 · 3000K · 캐노피 LED 234개 · 크기는 추정 · 창 불빛은 임의';
    wrap.appendChild(btn); wrap.appendChild(cap); host.appendChild(wrap);
    btn.addEventListener('click', function () { set(!on); });

    S.nightLights = { set: set, toggle: function () { set(!on); }, get on() { return on; }, data: CANOPY,
      info: function () { return Object.keys(canopies).map(function (k) { return canopies[k].userData.info; }); } };
    if (/[?&]night\b/.test(location.search)) set(true);
  }

  if (window.SITE) start(window.SITE);
  window.addEventListener('site-ready', function () { start(window.SITE); });
})();
