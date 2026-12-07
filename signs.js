/* 2BL 벽면이용간판(호반 광고문구) — signs.js
 * 근거: 옥외광고물 심의 자료(천안시 정보공개)
 *   - 2026.05.14 협의 회신: 옥상간판 불가, 210동은 좌측·배면 중 1개만
 *   - 2026.05.18 재신청 5개(벽면이용간판, LED): 201 우측 1.5×15.2m · 202 배면 1.4×14.15m · 205 배면 1.7×17.22m
 *     · 210 좌측 10.65×1.8m(가로) · 214 좌측 1.4×14.15m, 문구 HOBAN SUMMIT / HOBAN
 *   - 2026.05.27 협의 회신(조건부): 광원 노출 금지, 점멸·동영상 금지, 벽면 밀착·돌출 40cm 이내(충남 조례 제8조)
 *   - 2026.06 옥외광고물 심의위원회 원안의결
 * 크기·문구는 신청서 값, 위치(벽면·높이)는 모형에서 맞춘 추정값입니다(심의도서 도면 일부가 잘려 있음).
 * 낮에는 짙은 회청색 금속 글자, 'site-night'(야간 경관조명) 때는 흰색 LED로 빛납니다.
 */
(function () {
  'use strict';

  // center = [x, y(간판 중심 높이), z], normal = 벽 바깥 방향 [x, z]
  var SIGNS = [
    { dong: '201', side: '우측', text: 'HOBAN SUMMIT', w: 1.5, h: 15.2, vertical: true, center: [128.803, 97.62, 245.115], normal: [0.7071, 0.7071] },
    { dong: '202', side: '배면', text: 'HOBAN SUMMIT', w: 1.4, h: 14.15, vertical: true, center: [174.864, 84.175, 164.936], normal: [0.7071, -0.7071] },
    { dong: '205', side: '배면', text: 'HOBAN SUMMIT', w: 1.7, h: 17.22, vertical: true, center: [89.021, 142.93, 22.086], normal: [0.7071, -0.7071] },
    { dong: '210', side: '좌측', text: 'HOBAN', w: 10.65, h: 1.8, vertical: false, center: [-10.83, 154.42, -4.12], normal: [-0.7071, 0.7071], off: 0.42, note: '3라인 최상부 띠 — 추정(벽이 0.3m 튀어나온 곳 기준)' },
    { dong: '214', side: '좌측', text: 'HOBAN SUMMIT', w: 1.4, h: 14.15, vertical: true, center: [0.004, 100.975, 204.852], normal: [-0.7071, 0.7071] }
  ];
  var LED = 0xFFF7E6;     // 전면발광 채널 글자(아크릴 덮개, 광원 비노출) — 안티그래비티 제안색
  var OFFSET = 0.12;      // 벽에서 띄움(m), 조례 40cm 이내

  function start(S) {
    if (!S || !S.scene || S.__signs) return;
    var T = S.THREE || window.THREE; if (!T) return;
    S.__signs = true;
    var render = function () { if (typeof S.requestRender === 'function') S.requestRender(); };

    function textCanvas(sp) {
      // 글자는 긴 변 방향으로 한 줄. 세로 간판은 시계 방향 90° 돌려 위에서 아래로 읽힘
      var PX = 96;                                   // px per metre
      var cw = Math.round(sp.w * PX), ch = Math.round(sp.h * PX);
      var c = document.createElement('canvas'); c.width = cw; c.height = ch;
      var g = c.getContext('2d');
      var longPx = sp.vertical ? ch : cw, shortPx = sp.vertical ? cw : ch;
      g.save();
      if (sp.vertical) { g.translate(cw, 0); g.rotate(Math.PI / 2); }
      var size = shortPx * 0.78, font = function (s) { return '800 ' + s + 'px "Pretendard","Noto Sans KR","Arial Black",Arial,sans-serif'; };
      g.font = font(size);
      var tw = g.measureText(sp.text).width, maxW = longPx * 0.96;
      if (tw > maxW) { size *= maxW / tw; g.font = font(size); tw = g.measureText(sp.text).width; }
      var spacing = Math.max(0, (maxW - tw) / Math.max(1, sp.text.length - 1));   // 남는 길이는 자간으로
      spacing = Math.min(spacing, size * 0.35);
      var total = tw + spacing * (sp.text.length - 1), x = (longPx - total) / 2;
      g.fillStyle = '#ffffff'; g.textBaseline = 'middle';
      for (var i = 0; i < sp.text.length; i++) { var ch1 = sp.text[i]; g.fillText(ch1, x, shortPx / 2); x += g.measureText(ch1).width + spacing; }
      g.restore();
      return c;
    }
    function glowCanvas(src) {
      var pad = 24, c = document.createElement('canvas'); c.width = src.width + pad * 2; c.height = src.height + pad * 2;
      var g = c.getContext('2d'); g.filter = 'blur(10px)'; g.drawImage(src, pad, pad); g.filter = 'none';
      return { canvas: c, padX: pad / src.width, padY: pad / src.height };
    }

    var group = new T.Group(); group.name = 'hoban-signs';
    var items = [];
    SIGNS.forEach(function (sp) {
      var cv = textCanvas(sp), tex = new T.CanvasTexture(cv);
      tex.encoding = T.sRGBEncoding; tex.anisotropy = (S.renderer && S.renderer.capabilities) ? S.renderer.capabilities.getMaxAnisotropy() : 4;
      var mat = new T.MeshStandardMaterial({ map: tex, color: 0x3E4654, metalness: 0.35, roughness: 0.45, transparent: true, alphaTest: 0.35,
        emissive: 0x000000, emissiveMap: tex, emissiveIntensity: 1, side: T.FrontSide, depthWrite: true });
      var mesh = new T.Mesh(new T.PlaneGeometry(sp.w, sp.h), mat);
      var nx = sp.normal[0], nz = sp.normal[1];
      var off = sp.off || OFFSET;
      mesh.position.set(sp.center[0] + nx * off, sp.center[1], sp.center[2] + nz * off);
      mesh.rotation.y = Math.atan2(nx, nz);
      mesh.userData = { dong: sp.dong, sign: true };

      var gl = glowCanvas(cv), gtex = new T.CanvasTexture(gl.canvas); gtex.encoding = T.sRGBEncoding;
      var gmat = new T.MeshBasicMaterial({ map: gtex, color: 0xDDE6FF, transparent: true, opacity: 0.55, blending: T.AdditiveBlending, depthWrite: false });
      var halo = new T.Mesh(new T.PlaneGeometry(sp.w * (1 + 2 * gl.padX), sp.h * (1 + 2 * gl.padY)), gmat);
      halo.position.copy(mesh.position).add(new T.Vector3(nx * 0.04, 0, nz * 0.04)); halo.rotation.copy(mesh.rotation);
      halo.visible = false; halo.renderOrder = 3;

      var g = new T.Group(); g.name = 'sign-' + sp.dong; g.add(mesh, halo); group.add(g);
      items.push({ spec: sp, group: g, mesh: mesh, mat: mat, halo: halo });
    });
    S.scene.add(group);

    var night = false, iso = null;
    function apply() {
      items.forEach(function (it) {
        it.group.visible = !iso;                         // 세대 단독 보기 중에는 숨김
        it.mat.emissive.setHex(night ? LED : 0x000000);
        it.mat.emissiveIntensity = night ? 1.25 : 1;
        it.mat.color.setHex(night ? 0x8A9099 : 0x3E4654);
        it.halo.visible = night;
      });
      render();
    }
    window.addEventListener('site-night', function (ev) { night = !!(ev && ev.detail && ev.detail.active); apply(); });
    window.addEventListener('site-focus', function (ev) { var dt = ev && ev.detail; iso = dt && dt.active && dt.dong ? String(dt.dong) : null; apply(); });
    window.addEventListener('site-isolate', function (ev) {
      var a = ev && ev.detail !== undefined ? ev.detail : null;
      if (a && typeof a === 'object') a = a.active !== undefined ? a.active : (a.dong !== undefined ? a.dong : a.key);
      iso = (a === null || a === undefined || a === false || a === '') ? null : String(a); apply();
    });
    if (S.nightLights && S.nightLights.on) night = true;
    apply();

    S.signs = { data: SIGNS, group: group, set: function (v) { group.visible = !!v; render(); } };
  }

  if (window.SITE) start(window.SITE);
  window.addEventListener('site-ready', function () { start(window.SITE); });
})();
