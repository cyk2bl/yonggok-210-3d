/* real_plants.js — 실사 화면용 나무·관목 (three r128 전역 THREE)
 * 위치·수종: 조경도면(사업계획승인 2BL)의 나무 기호 1,209주와 관목 띠. 단지 밖 숲은 녹지 범위 안에 고르게 심은 것.
 * 그림(잎·가지)은 모두 이 파일이 그때그때 그립니다. 외부 이미지 없음.
 */
(function () {
  'use strict';
  function RNG(s) { return function () { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }

  // 수종: [모양, 키(m), 폭비율, 11월 색, 11월 잎(full/some), 여름 색, 봄꽃 색(없으면 null), 꽃 달]
  var SP = {
    '소나무5': ['pine', 8.5, .55, '#3f5233', 0, '#3f5a33'], '소나무4': ['pine', 7, .55, '#3f5233', 0, '#3f5a33'],
    '선주목': ['cone', 2.6, .36, '#33472a', 0, '#35502c'], '스트로브': ['cone', 4.2, .46, '#4a6246', 0, '#4c6b48'],
    '에메랄드': ['cone', 3, .3, '#4d6a35', 0, '#4f7236'], '전나무': ['cone', 5.5, .42, '#36492f', 0, '#375232'], '서양측백': ['cone', 2.6, .34, '#4c6436', 0, '#4f6c37'],
    '감': ['spread', 4.4, .8, '#c0602a', 'some', '#4d6b30'], '계수': ['oval', 6, .5, '#cf9f3a', 'full', '#5f8038'],
    '꽃사과': ['spread', 3.8, .8, '#a8743a', 'some', '#55743a', '#f3dfe4', 4], '느티20': ['vase', 8.5, .82, '#b26c36', 'full', '#4c6d2f'],
    '느티15': ['vase', 7, .8, '#b77a3c', 'some', '#4f7031'], '대왕참': ['oval', 7, .5, '#a04f2a', 'full', '#47672e'],
    '때죽': ['spread', 4.6, .78, '#ac9446', 'some', '#577639'], '매화': ['spread', 3.6, .95, '#a28442', 'some', '#577436', '#f6e9ea', 3],
    '모감주': ['oval', 5, .66, '#c08a38', 'full', '#5b7a35'], '모과': ['oval', 5, .55, '#b58f45', 'some', '#577537'],
    '배롱': ['spread', 4, .85, '#b3522f', 'some', '#4d6d33'], '백목련': ['oval', 5, .62, '#b08d49', 'some', '#5a7a3a', '#f7f4ea', 4],
    '복자기': ['spread', 5, .82, '#bb3a28', 'full', '#4e6d33'], '산딸': ['spread', 4.4, .78, '#9e3d30', 'full', '#567537'],
    '산사': ['spread', 4.4, .78, '#a9683a', 'some', '#527136'], '산수유': ['spread', 4, .9, '#b06a3a', 'some', '#58773a', '#e8cf4c', 3],
    '살구': ['spread', 4.6, .85, '#bd8a3a', 'some', '#567537', '#f5dfe2', 4], '왕벚': ['vase', 6, .85, '#b45c34', 'some', '#4d6c33', '#f7e3e8', 4],
    '이팝': ['oval', 5.6, .66, '#bba448', 'some', '#5b7b38', '#f8f8f0', 5], '자작': ['birch', 6.4, .4, '#cfae48', 'some', '#6b8a40'],
    '중국단풍': ['oval', 6, .62, '#c4602c', 'full', '#527235'], '청단풍20': ['spread', 4.6, .92, '#b5452a', 'full', '#5a7b38'], '청단풍10': ['spread', 3.4, .9, '#bd5a2e', 'full', '#5a7b38'],
    '튤립': ['oval', 7.4, .46, '#c79d38', 'some', '#5a7b36'], '홍단풍': ['spread', 4, .95, '#8a2d28', 'full', '#7a2f2c'], '팽': ['vase', 8.5, .8, '#b89a45', 'full', '#4c6c30']
  };
  var OUTSP = [['vase', 8.5, .75, '#a8682f', 'full', '#456529'], ['oval', 9.5, .6, '#8f5a2c', 'full', '#48682c'], ['pine', 10, .5, '#2f4128', 0, '#33492a'], ['vase', 9, .75, '#bf8a35', 'some', '#4d6c2e'], ['oval', 8, .6, '#a2432a', 'some', '#4a692c'], ['pine', 9, .5, '#34472b', 0, '#364d2c']];
  var SHR = [['#6a332b', '#4a6a30'], ['#3a4d2e', '#3e5c2e'], ['#735033', '#4c6a30']];

  // ---------- 잎·가지 그림
  function drawTex(T, kind, S) {
    var c = document.createElement('canvas'); c.width = c.height = S; var x = c.getContext('2d'), r = RNG(kind.length * 977 + kind.charCodeAt(0) * 13), i, k;
    function leaf(px, py, L, W, a, v) { x.save(); x.translate(px, py); x.rotate(a); var g = v | 0; x.fillStyle = 'rgb(' + g + ',' + (g * .985 | 0) + ',' + (g * .95 | 0) + ')'; x.beginPath(); x.moveTo(0, 0); x.quadraticCurveTo(L * .45, -W, L, 0); x.quadraticCurveTo(L * .45, W, 0, 0); x.fill(); x.restore(); }
    function twigs(n, dark) {
      x.strokeStyle = dark; x.lineCap = 'round';
      (function br(px, py, a, L, w, d) { var ex = px + Math.cos(a) * L, ey = py + Math.sin(a) * L; x.lineWidth = Math.max(w, S / 200); x.beginPath(); x.moveTo(px, py); x.quadraticCurveTo((px + ex) / 2 + (r() - .5) * L * .2, (py + ey) / 2, ex, ey); x.stroke(); if (d <= 0) return; var m = 2 + (r() * 2 | 0); for (var q = 0; q < m; q++) { var t = .45 + r() * .55; br(px + (ex - px) * t, py + (ey - py) * t, a + (r() - .5) * 1.7, L * (.5 + r() * .25), w * .62, d - 1); } })(S * .5, S * .99, -Math.PI / 2, S * .38, S * .018, n);
    }
    if (kind === 'full') { twigs(3, '#6e655c'); for (i = 0; i < 420; i++) { var a = r() * 6.283, d = Math.sqrt(r()) * S * .45; if (Math.sin(a * 5 + 1) * .5 + .5 < (d / S - .3) * 5) continue; leaf(S / 2 + Math.cos(a) * d, S / 2 + Math.sin(a) * d * .95, S * (.044 + r() * .03), S * .017, r() * 6.283, 95 + r() * 160); } }
    else if (kind === 'some') { twigs(4, '#726a61'); for (i = 0; i < 190; i++) { a = r() * 6.283; d = Math.sqrt(r()) * S * .45; if (Math.sin(a * 4 + 2) * .5 + .5 < (d / S - .2) * 3.5) continue; leaf(S / 2 + Math.cos(a) * d, S * .47 + Math.sin(a) * d * .9, S * (.044 + r() * .03), S * .017, r() * 6.283, 100 + r() * 155); } }
    else if (kind === 'bare') { twigs(4, '#7d736a'); x.translate(S * .02, 0); twigs(4, '#857b71'); }
    else if (kind === 'needle') { for (k = 0; k < 26; k++) { a = r() * 6.283; d = Math.sqrt(r()) * S * .33; var cx = S / 2 + Math.cos(a) * d, cy = S / 2 + Math.sin(a) * d * .8; for (i = 0; i < 26; i++) { var b = r() * 6.283, v = 120 + r() * 130 | 0; x.strokeStyle = 'rgb(' + v + ',' + v + ',' + (v * .95 | 0) + ')'; x.lineWidth = S / 170; x.beginPath(); x.moveTo(cx, cy); x.lineTo(cx + Math.cos(b) * S * .12, cy + Math.sin(b) * S * .12); x.stroke(); } } }
    else if (kind === 'fan') { for (k = 0; k < 9; k++) { var a0 = -Math.PI / 2 + (k - 4) * .24; for (i = 0; i < 46; i++) { var t = .12 + i / 46 * .86, L0 = S * .92 * (1 - Math.abs(k - 4) * .07); cx = S / 2 + Math.cos(a0) * L0 * t; cy = S + Math.sin(a0) * L0 * t; v = 105 + t * 90 + r() * 50 | 0; x.strokeStyle = 'rgb(' + v + ',' + v + ',' + (v * .94 | 0) + ')'; x.lineWidth = S / 110; b = a0 + (i % 2 ? 1 : -1) * (.7 + r() * .4); x.beginPath(); x.moveTo(cx, cy); x.lineTo(cx + Math.cos(b) * S * .075, cy + Math.sin(b) * S * .075); x.stroke(); } } }
    else { for (i = 0; i < 460; i++) { a = r() * 6.283; d = Math.sqrt(r()) * S * .45; leaf(S / 2 + Math.cos(a) * d, S / 2 + Math.sin(a) * d, S * .05, S * .017, a + (r() - .5) * 2, 80 + r() * 175); } }
    var im = x.getImageData(0, 0, S, S), D = im.data, out = new Uint8Array(S * S * 4), sr = 0, n = 0;
    for (i = 0; i < D.length; i += 4) if (D[i + 3] > 200) { sr += D[i]; n++; }
    sr = n ? sr / n : 180;
    for (var yy = 0; yy < S; yy++) for (var xx = 0; xx < S; xx++) { var s = (yy * S + xx) * 4, o = ((S - 1 - yy) * S + xx) * 4, A = D[s + 3]; out[o] = A > 24 ? D[s] : sr; out[o + 1] = A > 24 ? D[s + 1] : sr; out[o + 2] = A > 24 ? D[s + 2] : sr * .95; out[o + 3] = A; }
    var tx = new T.DataTexture(out, S, S, T.RGBAFormat); tx.encoding = T.sRGBEncoding; tx.magFilter = T.LinearFilter; tx.minFilter = T.LinearMipmapLinearFilter; tx.generateMipmaps = true; tx.anisotropy = 4; tx.needsUpdate = true; return tx;
  }

  // ---------- 나무 모양 (키 1 기준)
  function Buf() { this.p = []; this.n = []; this.u = []; this.c = []; }
  Buf.prototype.geo = function (T) { var g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(this.n, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(this.u, 2)); g.setAttribute('color', new T.Float32BufferAttribute(this.c, 3)); return g; };
  function tube(B, a, b, r0, r1, sides, col) {
    var dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], L = Math.hypot(dx, dy, dz) || 1; dx /= L; dy /= L; dz /= L;
    var ux = Math.abs(dy) > .9 ? 1 : 0, uy = ux ? 0 : 1, vx = uy * dz, vy = -ux * dz, vz = ux * dy - uy * dx, m = Math.hypot(vx, vy, vz); vx /= m; vy /= m; vz /= m;
    var wx = dy * vz - dz * vy, wy = dz * vx - dx * vz, wz = dx * vy - dy * vx, P = [];
    for (var i = 0; i <= sides; i++) { var t = i / sides * 6.28318, c = Math.cos(t), s = Math.sin(t); P.push([vx * c + wx * s, vy * c + wy * s, vz * c + wz * s]); }
    for (i = 0; i < sides; i++) { var n0 = P[i], n1 = P[i + 1], q = [[a, n0, r0], [a, n1, r0], [b, n1, r1], [a, n0, r0], [b, n1, r1], [b, n0, r1]]; for (var k = 0; k < 6; k++) { var e = q[k]; B.p.push(e[0][0] + e[1][0] * e[2], e[0][1] + e[1][1] * e[2], e[0][2] + e[1][2] * e[2]); B.n.push(e[1][0], e[1][1], e[1][2]); B.u.push(i / sides, k); B.c.push(col[0], col[1], col[2]); } }
  }
  function card(B, c, up, side, w, h, nr, ao) { // 가운데 c, 위 방향 up, 옆 방향 side
    var q = [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]];
    for (var i = 0; i < 6; i++) { var a = q[i][0] * w / 2, b = q[i][1] * h / 2; B.p.push(c[0] + side[0] * a + up[0] * b, c[1] + side[1] * a + up[1] * b, c[2] + side[2] * a + up[2] * b); B.n.push(nr[0], nr[1], nr[2]); B.u.push((q[i][0] + 1) / 2, (q[i][1] + 1) / 2); B.c.push(ao, ao, ao); }
  }
  function nz(v) { var l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; }
  function cr(a, b) { return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]; }
  function treeGeo(T, kind, wr, seed, cards) {
    var r = RNG(seed * 7919 + 17), W = new Buf(), L = new Buf(), i, k, R = wr / 2;
    var bark = kind === 'birch' ? [.78, .77, .73] : kind === 'pine' ? [.27, .15, .09] : [.16, .125, .10];
    if (kind === 'cone') {
      tube(W, [0, 0, 0], [0, .9, 0], .018, .004, 5, bark); var layers = Math.max(7, Math.round(cards / 9));
      for (i = 0; i < layers; i++) { var t = i / (layers - 1), y = .1 + t * .84, rr = R * Math.pow(1 - t, .8) + .02, m = Math.max(4, Math.round(9 * (1 - t * .55)));
        for (k = 0; k < m; k++) { var a = k / m * 6.283 + i * 2.4 + r() * .4, d = [Math.cos(a), 0, Math.sin(a)], len = rr * 1.12 + .03; var up = nz([d[0], .28 - .5 * (1 - t), d[2]]); var sd = nz(cr(up, [0, 1, 0])); card(L, [d[0] * len * .5, y + up[1] * len * .3, d[2] * len * .5], up, sd, len * 1.05 + .03, len * 1.1, nz([d[0], .55, d[2]]), .55 + .45 * Math.min(1, t + .35)); } }
      card(L, [0, .95, 0], [0, 1, 0], [1, 0, 0], .07, .14, [0, 1, 0], 1); return { wood: W.geo(T), leaf: L.geo(T) };
    }
    if (kind === 'pine') {
      var P = [[0, 0, 0]], px = 0, pz = 0, seg = 6; for (i = 1; i <= seg; i++) { px += (r() - .5) * .07; pz += (r() - .5) * .07; P.push([px, i / seg * .86, pz]); }
      for (i = 0; i < seg; i++) tube(W, P[i], P[i + 1], .026 * (1 - i / seg * .7), .026 * (1 - (i + 1) / seg * .7), 6, i < 2 ? [.17, .13, .10] : bark);
      var cl = 9, per = Math.max(5, Math.round(cards / cl));
      for (i = 0; i < cl; i++) { t = .52 + i / cl * .46; var b0 = P[Math.min(seg, Math.floor(t / .86 * seg))]; a = i * 2.4 + r(); var ext = R * (1.05 - (t - .5) * 1.1) * (i === cl - 1 ? .1 : 1), cc = [b0[0] + Math.cos(a) * ext * .72, t + .02, b0[2] + Math.sin(a) * ext * .72]; tube(W, [b0[0], t - .05, b0[2]], cc, .009, .004, 4, bark);
        for (k = 0; k < per; k++) { var o = [(r() - .5) * .28, (r() - .5) * .07, (r() - .5) * .28], u = nz([(r() - .5) * .9, .5 + r(), (r() - .5) * .9]), s = nz(cr(u, [r() - .5, .2, r() - .5])); card(L, [cc[0] + o[0], cc[1] + o[1], cc[2] + o[2]], k % 2 ? nz(cr(u, s)) : u, s, .17, .15, nz([o[0] * 3, 1 + o[1] * 6, o[2] * 3]), .62 + .38 * Math.min(1, (o[1] + .05) * 9)); } }
      return { wood: W.geo(T), leaf: L.geo(T) };
    }
    var th = kind === 'vase' ? .26 : kind === 'spread' ? .2 : kind === 'birch' ? .34 : .28, cy = kind === 'spread' ? .62 : .64, ry = 1 - cy - .02, top = [(r() - .5) * .03, th, (r() - .5) * .03];
    tube(W, [0, 0, 0], top, kind === 'vase' ? .026 : .02, .017, 7, bark);
    var limbs = kind === 'vase' ? 7 : 6, tips = [];
    if (kind === 'oval' || kind === 'birch') tube(W, top, [top[0] * 1.5, .9, top[2] * 1.5], .016, .004, 5, bark);
    for (i = 0; i < limbs; i++) {
      a = i / limbs * 6.283 + r() * .5; var el = kind === 'vase' ? .75 + r() * .45 : kind === 'spread' ? .35 + r() * .6 : .2 + (i / limbs) * 1.0, e = [Math.cos(a) * Math.cos(el) * R * .8, cy - .06 + Math.sin(el) * ry * .72 - (kind === 'oval' || kind === 'birch' ? .16 : 0), Math.sin(a) * Math.cos(el) * R * .8];
      var st = (kind === 'oval' || kind === 'birch') ? [top[0], th + i / limbs * .36, top[2]] : top, mid = [st[0] + (e[0] - st[0]) * .5 + (r() - .5) * .04, st[1] + (e[1] - st[1]) * .56, st[2] + (e[2] - st[2]) * .5 + (r() - .5) * .04];
      tube(W, st, mid, .012, .008, 5, bark); tube(W, mid, e, .008, .004, 4, bark);
      for (k = 0; k < 4; k++) { var b = r() * 6.283, q = .4 + r() * .6, f = [mid[0] + (e[0] - mid[0]) * q, mid[1] + (e[1] - mid[1]) * q, mid[2] + (e[2] - mid[2]) * q], g = [f[0] + Math.cos(b) * R * .42, f[1] + .04 + r() * .13, f[2] + Math.sin(b) * R * .42]; tube(W, f, g, .0045, .0018, 3, bark); tips.push(g); }
      tips.push(e);
    }
    for (i = 0; i < cards; i++) {
      var c; if (i < tips.length) c = tips[i].slice(); else { a = r() * 6.283; var z = r() * 1.75 - .75, h = Math.sqrt(Math.max(0, 1 - Math.min(1, z * z))), ra = Math.pow(r(), .33); c = [Math.cos(a) * h * R * ra * .92, cy + z * ry * ra * .92, Math.sin(a) * h * R * ra * .92]; if (kind === 'vase' && c[1] < cy - ry * .5) c[1] = cy - ry * .5 + r() * .1; }
      var out = nz([c[0] / R, (c[1] - cy) / ry * .8 + .15, c[2] / R]); up = nz([out[0] + (r() - .5) * .9, out[1] + .35 + (r() - .5) * .6, out[2] + (r() - .5) * .9]); sd = nz(cr(up, nz([r() - .5, r() - .5, r() - .5]))); var sz = .15 + r() * .07, dep = Math.hypot(c[0] / R, (c[1] - cy) / ry, c[2] / R); card(L, c, up, sd, sz * (.85 + R * .5), sz * (.85 + R * .5), nz([out[0], out[1] + .35, out[2]]), .5 + .5 * Math.min(1, dep * .8 + Math.max(0, out[1]) * .3));
    }
    return { wood: W.geo(T), leaf: L.geo(T) };
  }
  function shrubGeo(T, seed, n) { var r = RNG(seed * 31 + 5), L = new Buf(); for (var i = 0; i < n; i++) { var a = i / n * 6.283 * 2.4, el = i < 2 ? 1.2 : .25 + r() * .6, d = nz([Math.cos(a) * Math.cos(el), Math.sin(el), Math.sin(a) * Math.cos(el)]), up = nz([d[0] * .5 + (r() - .5) * .4, .9, d[2] * .5 + (r() - .5) * .4]), sd = nz(cr(up, d)); card(L, [d[0] * .3, .16 + d[1] * .36, d[2] * .3], up, sd, .85, .72, nz([d[0], d[1] + .6, d[2]]), .5 + .5 * d[1]); } return L.geo(T); }

  /* build({T, patch, heightAt, data, phone}) -> {group, setSeason(kind, month), stats} */
  window.REAL_PLANTS = {
    build: function (o) {
      var T = o.T, group = new T.Group(), farGroup = new T.Group(), farH = o.heightAt, into = group, S = o.phone ? 128 : 512, tex = {}, r = RNG(4242), sets = [], stats = { trees: 0, forest: 0, shrubs: 0, tris: 0 };
      ['full', 'some', 'bare', 'needle', 'fan', 'shrub'].forEach(function (k) { tex[k] = drawTex(T, k, S); });
      var lin = function (h) { return new T.Color(h).convertSRGBToLinear(); };
      var woodM = o.patch(new T.MeshStandardMaterial({ vertexColors: true, roughness: .95 }), 'wood', { color: '#include <color_fragment>\n { float nr=1.-smoothstep(12.,45.,length(cameraPosition-vWp)); if(nr>0.){ float a=vn(vec2((vWp.x+vWp.z)*46.,vWp.y*5.)), b=vn(vec2((vWp.x-vWp.z)*46.+7.,vWp.y*6.)), c=vn(vec2((vWp.x+vWp.z)*7.,vWp.y*1.7)); diffuseColor.rgb*=mix(1.,(.42+.55*a+.45*b)*(.72+.5*c),nr); } }' }); // 가까이서 보이는 나무껍질 결
      function leafMat(t) { return o.patch(new T.MeshStandardMaterial({ map: tex[t], alphaTest: .42, side: T.DoubleSide, vertexColors: true, roughness: .8, envMapIntensity: .35 }), 'leaf', { size: S }); }
      function depthMat(t) { return new T.MeshDepthMaterial({ depthPacking: T.RGBADepthPacking, map: tex[t], alphaTest: .42, side: T.DoubleSide }); }
      var LM = {}, DM = {}; ['full', 'some', 'bare', 'needle', 'fan', 'shrub'].forEach(function (k) { LM[k] = leafMat(k); DM[k] = depthMat(k); });
      var m4 = new T.Matrix4(), q4 = new T.Quaternion(), Y = new T.Vector3(0, 1, 0), P = new T.Vector3(), Sc = new T.Vector3(), cc = new T.Color(), c2 = new T.Color();
      function put(kind, wr, H, seed, cards, list, sp) { // list: [x,z,scale]
        if (!list.length) return;
        var G = treeGeo(T, kind, wr, seed, cards), w = new T.InstancedMesh(G.wood, woodM, list.length), f = new T.InstancedMesh(G.leaf, LM.some, list.length), rnd = [];
        list.forEach(function (e, i) { var y = farH(e[0], e[1]) - .08, s = H * e[2]; q4.setFromAxisAngle(Y, r() * 6.283); m4.compose(P.set(e[0], y, e[1]), q4, Sc.set(s * (.92 + r() * .16), s, s * (.92 + r() * .16))); w.setMatrixAt(i, m4); f.setMatrixAt(i, m4); rnd.push([r(), r(), r()]); f.setColorAt(i, cc.set(0xffffff)); });
        [w, f].forEach(function (m) { m.castShadow = m.receiveShadow = true; m.frustumCulled = false; into.add(m); });
        w.name = 'real-wood'; f.name = 'real-leaf'; sets.push({ f: f, sp: sp, kind: kind, rnd: rnd, n: list.length }); stats.tris += list.length * (G.wood.attributes.position.count + G.leaf.attributes.position.count) / 3;
      }
      var C = o.phone ? 42 : 96;
      Object.keys(o.data.trees).forEach(function (k, ki) {
        var sp = SP[k]; if (!sp) return; var a = o.data.trees[k], L = [[], []];
        for (var i = 0; i < a.length; i += 2) L[(i / 2) % 2].push([a[i], a[i + 1], .86 + r() * .28]);
        stats.trees += a.length / 2; var nv = a.length > 24 && !o.phone ? 2 : 1; if (nv === 1) L = [L[0].concat(L[1])];
        L.forEach(function (l, v) { put(sp[0], sp[2], sp[1], ki * 7 + v + 1, sp[0] === 'cone' ? (o.phone ? 50 : 96) : sp[0] === 'pine' ? C * 1.1 : C, l, sp); });
      });
      var fl = OUTSP.map(function () { return []; }), fn = OUTSP.map(function () { return []; }), fd = o.data.forest;
      for (var i = 0; i < fd.length; i += 3) { if (o.phone && (i / 3) % 2) continue; var kk = Math.floor(r() * OUTSP.length); (o.far && o.far(fd[i] / 10, fd[i + 1] / 10) ? fl : fn)[kk].push([fd[i] / 10, fd[i + 1] / 10, (fd[i + 2] === 1 ? .95 : .72) + r() * .4]); stats.forest++; }
      fn.forEach(function (l, v) { put(OUTSP[v][0], OUTSP[v][2], OUTSP[v][1], 300 + v, o.phone ? 30 : 64, l, OUTSP[v]); }); into = farGroup; fl.forEach(function (l, v) { put(OUTSP[v][0], OUTSP[v][2], OUTSP[v][1], 300 + v, o.phone ? 30 : 64, l, OUTSP[v]); }); into = group;
      function add(list, G, h) { var L = OUTSP.map(function () { return []; }); farH = h; into = G; for (var i = 0; i < list.length; i += 3) { if (o.phone && (i / 3) % 3) continue; var kk = Math.floor(r() * OUTSP.length); L[kk].push([list[i] / 10, list[i + 1] / 10, (list[i + 2] === 1 ? .95 : .74) + r() * .36]); stats.forest++; } L.forEach(function (l, v) { put(OUTSP[v][0], OUTSP[v][2], OUTSP[v][1], 320 + v, o.phone ? 24 : 52, l, OUTSP[v]); }); farH = o.heightAt; into = group; }
      var sd = o.data.shrubs, sl = [[], [], []], step = o.phone ? 3 : 1;
      for (i = 0; i < sd.length; i += 3 * step) sl[sd[i + 2]].push([sd[i] / 10, sd[i + 1] / 10]);
      var sg = [shrubGeo(T, 1, o.phone ? 6 : 9)], shr = [];
      sl.forEach(function (l, k) { if (!l.length) return; var m = new T.InstancedMesh(sg[0], LM.shrub, l.length), rnd = []; l.forEach(function (e, j) { var s = (o.phone ? 1.35 : .82) + r() * .3; q4.setFromAxisAngle(Y, r() * 6.283); m4.compose(P.set(e[0], o.heightAt(e[0], e[1]) - .06, e[1]), q4, Sc.set(s, s * (k === 1 ? .8 : .95), s)); m.setMatrixAt(j, m4); m.setColorAt(j, cc.set(0xffffff)); rnd.push([r(), r(), r()]); }); m.castShadow = m.receiveShadow = true; m.frustumCulled = false; m.customDepthMaterial = DM.shrub; m.name = 'real-shrub'; group.add(m); shr.push({ m: m, k: k, rnd: rnd }); stats.shrubs += l.length; stats.tris += l.length * sg[0].attributes.position.count / 3; });

      function jitter(c, q, a) { var h = {}; c.getHSL(h); c.setHSL((h.h + (q[0] - .5) * .045 * a + 1) % 1, Math.min(1, h.s * (.70 + q[1] * .28)), Math.min(.95, h.l * (.8 + q[2] * .42))); return c; }
      // season: 'video'(11월 하순) | 'summer' | 'month' + month(0~11)
      function setSeason(kind, month) {
        var mo = kind === 'video' ? 10 : kind === 'summer' ? 6 : month;
        sets.forEach(function (s) {
          var sp = s.sp, ever = sp[0] === 'pine' || sp[0] === 'cone', t, col;
          if (ever) { t = sp[0] === 'pine' ? 'needle' : 'fan'; col = mo >= 4 && mo <= 9 ? sp[5] : sp[3]; }
          else if (sp[6] && mo === sp[7] - 1) { t = 'full'; col = sp[6]; }
          else if (mo === 11 || mo <= 2) { t = 'bare'; col = '#9a8f84'; }
          else if (mo === 3) { t = 'some'; col = '#8fa84a'; }
          else if (mo === 4) { t = 'full'; col = '#7d9a42'; }
          else if (mo <= 8) { t = 'full'; col = sp[5]; }
          else if (mo === 9) { t = 'full'; col = '#' + new T.Color(sp[5]).lerp(new T.Color(sp[3]), .5).getHexString(); }
          else { t = sp[4] || 'some'; col = '#' + new T.Color(sp[3]).lerp(new T.Color('#7f7440'), sp[3] === '#8a2d28' ? .1 : .34).getHexString(); }
          s.f.material = LM[t]; s.f.customDepthMaterial = DM[t];
          for (var i = 0; i < s.n; i++) { cc.set(col); if (mo === 10 && !ever && s.rnd[i][1] < .3) cc.lerp(c2.set(sp[5]), .55); jitter(cc, s.rnd[i], ever ? .4 : t === 'bare' ? 0 : 1); cc.convertSRGBToLinear().multiplyScalar(t === 'bare' ? .8 : ever ? 1.45 : 1.28); s.f.setColorAt(i, cc); }
          s.f.instanceColor.needsUpdate = true;
        });
        shr.forEach(function (s) { var g = mo >= 3 && mo <= 9, col = SHR[s.k][g ? 1 : 0]; for (var i = 0; i < s.rnd.length; i++) { cc.set(col); jitter(cc, s.rnd[i], .7); s.m.setColorAt(i, cc.convertSRGBToLinear().multiplyScalar(1.3)); } s.m.instanceColor.needsUpdate = true; });
        return { month: mo, green: mo >= 4 && mo <= 8 ? 1 : mo === 3 || mo === 9 ? .5 : mo === 11 || mo <= 2 ? -.25 : 0 };
      }
      return { group: group, farGroup: farGroup, add: add, setSeason: setSeason, stats: stats };
    }
  };
})();
