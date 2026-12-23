/* real_night.js — 야간 경관조명의 불빛 (real.js가 밤 화면을 처음 켤 때 불러 씁니다)
 * - 색과 밝기: 2026.10.31 점등식 사진·드론 영상을 보고 맞춤. 가로등·산책로등의 자리와 개수, 먼 도시 불빛은 어림
 * - 길을 따라 놓은 등불이 바닥에 비치는 밝기를 그림(빛 지도)으로 한 번 구워서 땅·나무·벽에 함께 씁니다
 */
(function () {
  'use strict';
  window.REAL_NIGHT = { build: function (K, AR, tw) {
    var T = K.T, D = K.D, Geo = K.Geo, P2 = K.P2, edges = K.edges, inP = K.inP, hsh = K.hsh, phone = K.phone, G = new T.Group(), hAt = AR.heightAt; G.name = 'real-night';
    var site = P2(D.site), IN = [-150, -165, 441, 468, phone ? 1.5 : .75], OUT = [-1008, -1056, 2112, 2016, phone ? 6 : 4], lamps = [], pts = [], poles = [];
    function lamp(x, z, s, c, k) { lamps.push([x, z, s, c[0] * k, c[1] * k, c[2] * k]); }
    function pt(x, y, z, s, c, k) { pts.push([x, y, z, s, c[0] * k, c[1] * k, c[2] * k]); }
    var WARM = [1, .66, .36], CREAM = [1, .72, .46], ROAD = [1, .84, .52], COOL = [.86, .95, 1], ORG = [1, .48, .14];

    // ---------- 단지 산책로등: 포장과 녹지가 만나는 자리에 11 m쯤 간격으로
    var pick = [], i, j, k;
    var solid = []; Object.keys(D.dongs).forEach(function (k) { D.dongs[k].w.forEach(function (w) { solid.push(P2(w.p)); }); D.dongs[k].cores.forEach(function (c) { solid.push(P2(c)); }); }); D.fac.forEach(function (f) { solid.push(P2(f.p)); });
    function pave(x, z) { if (K.maskAt(x, z, 1) > .42) return 0; for (var i = 0; i < solid.length; i++) if (inP(x, z, solid[i]) || inP(x + 1.2, z, solid[i]) || inP(x - 1.2, z, solid[i]) || inP(x, z + 1.2, solid[i]) || inP(x, z - 1.2, solid[i])) return 0; return 1; }
    var C = []; for (var x = -60; x < 230; x += 2.6) for (var z = -60; z < 260; z += 2.6) { if (!inP(x, z, site) || pave(x, z) < .62) continue; var e = 0; [[2.4, 0], [-2.4, 0], [0, 2.4], [0, -2.4]].forEach(function (q) { if (K.maskAt(x + q[0], z + q[1], 1) > .5) e++; }); C.push([x, z, hsh(x, z) - (e ? .7 : 0)]); }
    C.sort(function (a, b) { return a[2] - b[2]; });
    C.forEach(function (c) { var R = 10.5 + 3 * hsh(c[1], c[0]); for (var i = 0; i < pick.length; i++) if (Math.hypot(pick[i][0] - c[0], pick[i][1] - c[1]) < R) return; pick.push(c); });
    pick.forEach(function (c, i) { var k = .75 + .5 * hsh(i, 4), y = hAt(c[0], c[1]); lamp(c[0], c[1], 6.2, CREAM, 1.25 * k); lamp(c[0], c[1], 2, WARM, 1.5 * k); pt(c[0], y + 3.7, c[1], .24, [1, .74, .42], 8); poles.push([c[0], y, c[1], 3.7]); });
    // 소나무 밑 조명과 화단 조명
    ['소나무5', '소나무4', '백목련', '배롱', '홍단풍'].forEach(function (n, q) { var a = K.trees[n] || []; for (var i = 0; i < a.length; i += 2) if (inP(a[i], a[i + 1], site) && (q < 2 || hsh(i, 8) > .4)) { var t = hsh(i, q) * 6.28, x = a[i] + Math.cos(t) * .9, z = a[i + 1] + Math.sin(t) * .9; lamp(x, z, 1.5, ORG, 4.2); pt(x, hAt(x, z) + .3, z, .14, ORG, 6); } });
    var tn = K.trees['청단풍20'] || []; for (i = 0; i < tn.length; i += 8) if (inP(tn[i], tn[i + 1], site)) lamp(tn[i], tn[i + 1], 1.4, WARM, 2);

    // ---------- 동 출입구·1층, 부대시설 앞
    Object.keys(D.dongs).forEach(function (dk) { D.dongs[dk].w.forEach(function (w, wi) { edges(P2(w.p)).forEach(function (e) { var d = e.n[0] * w.n[0] + e.n[1] * w.n[1]; if (e.L < 3) return; var n = Math.max(1, Math.round(e.L / 7)); for (var i = 0; i < n; i++) { if (hsh(i + wi * 3, +dk) < (d < -.8 ? .25 : .6)) continue; var s = (i + .5) / n * e.L; lamp(e.a[0] + e.t[0] * s + e.n[0] * 1.8, e.a[1] + e.t[1] * s + e.n[1] * 1.8, 2.3, d < -.8 ? [1, .94, .84] : WARM, d < -.8 ? 1.1 : .8); } }); }); });
    D.fac.forEach(function (f, fi) { edges(P2(f.p)).forEach(function (e, ei) { if (e.L < 4) return; for (var s = 3; s < e.L; s += 7) if (hsh(fi, ei + s) > .35) lamp(e.a[0] + e.t[0] * s + e.n[0] * 1.6, e.a[1] + e.t[1] * s + e.n[1] * 1.6, 2.6, [1, .86, .66], 1.1); }); });
    // ---------- 문주 3곳: 처마 밑 빛줄과 글자
    var line = new Geo(), tc = document.createElement('canvas'); tc.width = 1024; tc.height = 64; var cx = tc.getContext('2d'); cx.fillStyle = '#fff'; cx.textBaseline = 'middle'; cx.font = '600 26px Montserrat, "Segoe UI", Arial, sans-serif'; cx.fillText('HOBAN', 196, 33); cx.font = '800 48px Montserrat, "Segoe UI", Arial, sans-serif'; cx.fillText('SUMMIT', 306, 33); cx.font = '600 24px Montserrat, "Segoe UI", Arial, sans-serif'; cx.fillText('CENTRAL PARK Ⅱ', 530, 35);
    var tt = new T.CanvasTexture(tc); tt.encoding = T.sRGBEncoding; tt.anisotropy = 4;
    var txtM = new T.MeshBasicMaterial({ map: tt, transparent: true, depthWrite: false, toneMapped: false, color: new T.Color(2.2, 2.2, 2.3), side: T.DoubleSide });
    K.gates.forEach(function (q) {
      var L = Math.hypot(q[1][0] - q[0][0], q[1][1] - q[0][1]), a = [(q[1][0] - q[0][0]) / L, (q[1][1] - q[0][1]) / L], b = [-a[1], a[0]], y = q[2], mx = (q[0][0] + q[1][0]) / 2, mz = (q[0][1] + q[1][1]) / 2, o = (mx - 58) * b[0] + (mz - 78) * b[1] > 0 ? 1 : -1;
      [-1.32, 1.24].forEach(function (s) { line.box(q[0], a, b, .5, L - .5, s, s + .08, y + 4.74, y + 4.83, [6, 3.6, 1.7]); }); for (var s = 1; s < L - 1; s += 1.1) line.box(q[0], a, b, s, s + .05, -1.2, 1.2, y + 4.79, y + 4.83, [1.7, .85, .34]);
      for (s = 2; s < L; s += 4.5) { lamp(q[0][0] + a[0] * s, q[0][1] + a[1] * s, 4.4, [1, .70, .40], .75); } [0, L].forEach(function (s) { lamp(q[0][0] + a[0] * s + b[0] * o * 3, q[0][1] + a[1] * s + b[1] * o * 3, 3, [1, .80, .56], .8); });
      var W = Math.min(16, L * .82), m = new T.Mesh(new T.PlaneGeometry(W, W / 16), txtM); m.position.set(mx + b[0] * o * 1.68, y + 5.4, mz + b[1] * o * 1.68); m.rotation.y = Math.atan2(b[0] * o, b[1] * o); m.renderOrder = 3; m.name = 'real-gate-text'; G.add(m);
    });
    var lineM = new T.Mesh(line.mesh(K.detM, 'x', false).geometry, new T.MeshBasicMaterial({ vertexColors: true, toneMapped: false })); lineM.name = 'real-gate-led'; G.add(lineM);

    // ---------- 큰길 가로등 (오픈스트리트맵 도로 선을 따라)
    var near = [];
    tw.r.forEach(function (r, ri) {
      var p = [], big = r[0] === 2, st = big ? 23 : 28, off = big ? (r[1] ? 5.5 : 9.5) : 5, acc = st * .4, side = 1; for (i = 2; i < r.length; i += 2) p.push([r[i] / 10, r[i + 1] / 10]);
      for (i = 1; i < p.length; i++) { var a = p[i - 1], b = p[i], L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (!L) continue; var t = [(b[0] - a[0]) / L, (b[1] - a[1]) / L]; while (acc < L) { var x = a[0] + t[0] * acc - t[1] * off * side, z = a[1] + t[1] * acc + t[0] * off * side, y = hAt(x, z), c = hsh(ri, i + acc) > .82 ? COOL : ROAD; near.push([x, z]);
          lamp(x + t[1] * side * 2.5, z - t[0] * side * 2.5, big ? 11 : 9, c, big ? 1.35 : 1.05); lamp(x + t[1] * side * 2, z - t[0] * side * 2, 4, c, .8); pt(x + t[1] * side * 1.8, y + 8.4, z - t[0] * side * 1.8, .42, c, 9); if (Math.hypot(x - 60, z - 80) < 330) poles.push([x, y, z, 8.4, t[1] * side * 1.8, -t[0] * side * 1.8]); side = -side; acc += st; } acc -= L; }
    });
    var sE = edges(site); function road(x, z) { return x > -146 && x < 287 && z > -161 && z < 299 ? K.maskAt(x, z, 0) : K.maskOut(x, z); }
    // 골목길: 도로 그림의 아스팔트 위에 드문드문, 약하게
    var al = [], cell = {}; for (x = -1000; x < 1096; x += 9) for (z = -1048; z < 952; z += 9) { var h = hsh(x, z); if (h > .5) continue; var qx = x + (h - .25) * 10, qz = z + (hsh(z, x) - .5) * 8; if (inP(qx, qz, site) || road(qx, qz) < .6) continue; var sdq = Math.abs(qx - 72) < 230 && Math.abs(qz - 78) < 240 ? K.siteDist(qx, qz, site, sE) : 999; al.push([qx, qz, hsh(qx, qz) - (sdq < 26 ? 1 : 0), sdq]); }
    al.sort(function (a, b) { return a[2] - b[2]; }); function busy(x, z, R) { var a = Math.floor(x / 50), b = Math.floor(z / 50); for (var i = a - 1; i <= a + 1; i++) for (var j = b - 1; j <= b + 1; j++) if ((cell[i + ',' + j] || []).some(function (q) { return Math.hypot(q[0] - x, q[1] - z) < R; })) return true; return false; } function put(x, z) { var q = Math.floor(x / 50) + ',' + Math.floor(z / 50); (cell[q] = cell[q] || []).push([x, z]); } near.forEach(function (n) { put(n[0], n[1]); });
    al.forEach(function (c, i) { if (busy(c[0], c[1], c[3] < 26 ? 19 : Math.hypot(c[0] - 60, c[1] - 80) < 330 ? 29 : 42)) return; put(c[0], c[1]); var q = hsh(i, 6), nr = Math.hypot(c[0] - 60, c[1] - 80) < 330, col = q > .72 ? COOL : q > .14 ? ROAD : ORG, k = (.12 + .26 * hsh(i, 2)) * (nr ? 1.8 : 1); if (c[3] < 26) { col = [1, .80, .46]; k = 1.05; } lamp(c[0], c[1], 9, col, k); pt(c[0], hAt(c[0], c[1]) + 5, c[1], .3, col, 4); });
    // 산책길 불빛 몇 개 (산은 검게)
    for (x = 90; x < 460; x += 26) for (z = -430; z < -40; z += 26) if (hsh(x, z) < .10 && hAt(x, z) > 78 && K.maskOut(x, z) < .15) { lamp(x, z, 3, ORG, 1.4); pt(x, hAt(x, z) + 3.4, z, .3, ORG, 5); }

    // ---------- 먼 도시 (어림): 건물 덩어리와 불빛
    function farN(x, z) { var y = K.farY(x, z), dx = Math.abs(x - 48) - 1055, dz = Math.abs(z + 48) - 1007, r = Math.max(dx, dz), t = Math.max(0, Math.min(1, (r - 200) / 150)); return y + (40 + (y - 40) * .36 - y) * t; }
    (function () {
      var n = phone ? 320 : 1300, g = new T.BoxGeometry(1, 1, 1), M = new T.Matrix4(), q = new T.Quaternion(), Y = new T.Vector3(0, 1, 0), a = new Float32Array(n * 4), c = new T.Color(), k = 0, i; g.translate(0, .5, 0); var m = new T.InstancedMesh(g, K.townM, n), TOP = [[1, .10, .12], [1, .10, .12], [1, .10, .12], [.62, .18, 1], [1, .62, .22]];
      for (i = 0; k < n && i < n * 4; i++) { var cl = Math.floor(hsh(i, 51) * 34), hi = cl < 13, t = cl < 10 ? -1.75 + (hsh(cl, 52) - .5) * 2.5 : hsh(cl, 52) * 6.283, R = 1090 + (hi ? 900 : 1300) * hsh(cl, 53), u = Math.sqrt(-2 * Math.log(1e-3 + .999 * hsh(i, 54))) * (hi ? 115 : 200), v = hsh(i, 55) * 6.283, x = 48 + Math.cos(t) * R + Math.cos(v) * u, z = -48 + Math.sin(t) * R + Math.sin(v) * u; if (Math.abs(x - 48) < 1062 && Math.abs(z + 48) < 1014) continue; var y = farN(x, z); if (y > 88) continue;
        var tall = hi && hsh(i, 56) > .55, h = tall ? 45 + 62 * hsh(cl, 57) + 14 * hsh(i, 57) : 8 + 20 * hsh(i, 57), w = tall ? 26 + 14 * hsh(i, 58) : 14 + 16 * hsh(i, 58), d = tall ? 14 + 6 * hsh(i, 59) : 12 + 10 * hsh(i, 59), ro = hsh(cl, 60) * 3 + (hsh(i, 60) > .6 ? 1.57 : 0); q.setFromAxisAngle(Y, ro); m.setMatrixAt(k, M.compose(new T.Vector3(x, y - 2, z), q, new T.Vector3(w, h + 2, d))); m.setColorAt(k, c.setRGB(.42, .41, .40)); a[k * 4] = .1 + .05 * hsh(i, 61); a[k * 4 + 1] = .1 + .05 * hsh(i, 62); a[k * 4 + 2] = .11; k++;
        if (tall && h > 82) { var tc = TOP[Math.floor(hsh(cl, 63) * 5)]; for (var s = -1; s <= 1; s++) pt(x + Math.cos(ro) * s * w * .45, y + h + 1.5, z - Math.sin(ro) * s * w * .45, 1.1, tc, 5); } }
      m.count = k; g.setAttribute('aR', new T.InstancedBufferAttribute(a, 4)); m.frustumCulled = false; m.name = 'real-city'; G.add(m);
    })();
    var FC = [[1, .82, .55], [1, .82, .55], [1, .62, .28], [.9, .97, 1], [.82, 1, .93], [1, .95, .85], [1, .30, .22], [.95, .35, .85], [.45, .7, 1]], n = phone ? 2200 : 9000;
    for (i = 0; i < n; i++) { // 먼 동네 덩어리마다 모여 있게
      var g = Math.floor(hsh(i, 21) * 70), ga = hsh(g, 31) * 6.283, gd = 760 + 1500 * Math.pow(hsh(g, 33), .8), sp = 60 + 130 * hsh(g, 35), u = Math.sqrt(-2 * Math.log(1e-4 + .9999 * hsh(i, 23))), v = hsh(i, 25) * 6.283, fx = 48 + Math.cos(ga) * gd + Math.cos(v) * u * sp, fz = -48 + Math.sin(ga) * gd + Math.sin(v) * u * sp; if (hsh(g, 37) > .5) { var gr = hsh(g, 39) * 3.14, al2 = (hsh(i, 27) - .5) * 5.5 * sp; if (i % 3) { fx = 48 + Math.cos(ga) * gd + Math.cos(gr) * al2 + (hsh(i, 28) - .5) * 14; fz = -48 + Math.sin(ga) * gd + Math.sin(gr) * al2 + (hsh(i, 29) - .5) * 14; } }
      if (Math.abs(fx - 48) < 700 && Math.abs(fz + 48) < 700) continue; var fy = farN(fx, fz); if (fy > 84) continue; var ci = hsh(i, 41), bg = hsh(i, 49) > .985, c = FC[Math.floor(Math.pow(ci, 1.5) * FC.length)]; pt(fx, fy + 3 + 13 * Math.pow(hsh(i, 43), 3), fz, .5 + hsh(i, 45) * .7 + (bg ? 1.8 : 0), c, bg ? 7 : 1.5 + 9 * Math.pow(hsh(i, 47), 6)); }

    // ---------- 점 불빛 그리기: 멀어도 한 점은 남게
    var P = [], Co = [], Sz = []; pts.forEach(function (q) { P.push(q[0], q[1], q[2]); Sz.push(q[3]); Co.push(q[4], q[5], q[6]); });
    var pg = new T.BufferGeometry(); pg.setAttribute('position', new T.Float32BufferAttribute(P, 3)); pg.setAttribute('aS', new T.Float32BufferAttribute(Sz, 1)); pg.setAttribute('aC', new T.Float32BufferAttribute(Co, 3));
    var U = { uPx: { value: 1000 }, uMin: { value: 2 } };
    var pm = new T.ShaderMaterial({ uniforms: U, transparent: true, depthWrite: false, blending: T.AdditiveBlending, toneMapped: false, vertexShader: 'attribute float aS; attribute vec3 aC; uniform float uPx,uMin; varying vec3 vC; void main(){ vec4 mv=modelViewMatrix*vec4(position,1.); float d=max(1.,-mv.z), s=aS*2.6*uPx/d, m=clamp(s,uMin,uMin*26.); vC=aC*min(1.,max(.13,s*s/(m*m)))*exp(-d*.00042); mv.xyz*=1.-min(.02,1.2/d); gl_Position=projectionMatrix*mv; gl_PointSize=m; }', fragmentShader: 'varying vec3 vC; void main(){ float d=length(gl_PointCoord-.5)*2.; float a=max(0.,exp(-d*d*4.5)-.012); gl_FragColor=vec4(vC*a,1.); }' });
    var pp = new T.Points(pg, pm); pp.frustumCulled = false; pp.renderOrder = 4; pp.name = 'real-lights'; G.add(pp);

    // ---------- 등주
    var pgm = new Geo(), pc = [.03, .032, .036]; poles.forEach(function (q) { pgm.box([q[0], q[2]], [1, 0], [0, 1], -.05, .05, -.05, .05, q[1], q[1] + q[3] - .1, pc); if (q[4] !== undefined) { var l = Math.hypot(q[4], q[5]), a = [q[4] / l, q[5] / l]; pgm.box([q[0], q[2]], a, [-a[1], a[0]], 0, l + .4, -.05, .05, q[1] + q[3] - .02, q[1] + q[3] + .06, pc); } else pgm.box([q[0], q[2]], [1, 0], [0, 1], -.16, .16, -.16, .16, q[1] + q[3] + .06, q[1] + q[3] + .12, pc); });
    G.add(new T.Mesh(pgm.mesh(K.detM, 'x', false).geometry, new T.MeshBasicMaterial({ vertexColors: true }))); G.children[G.children.length - 1].name = 'real-poles';

    // ---------- 빛 지도 굽기: rgb = 바닥에 닿는 빛, a = 땅 높이
    var F32 = new Float32Array(1), I32 = new Int32Array(F32.buffer);
    function half(v) { F32[0] = v; var b = I32[0], s = (b >> 16) & 0x8000, e = ((b >> 23) & 255) - 112; if (e <= 0) return s; if (e >= 31) return s | 0x7bff; return s | (e << 10) | ((b >> 13) & 1023); }
    function bake(R, min) {
      var d = R[4], nx = Math.round(R[2] / d), nz = Math.round(R[3] / d), A = new Float32Array(nx * nz * 3), H = new Uint16Array(nx * nz * 4), i, j, k;
      lamps.forEach(function (l) { var s = Math.max(l[2], min), q = l[2] * l[2] / (s * s), r = s * 2.7, i0 = Math.max(0, Math.floor((l[0] - r - R[0]) / d)), i1 = Math.min(nx - 1, Math.ceil((l[0] + r - R[0]) / d)), j0 = Math.max(0, Math.floor((l[1] - r - R[1]) / d)), j1 = Math.min(nz - 1, Math.ceil((l[1] + r - R[1]) / d)); for (j = j0; j <= j1; j++) for (i = i0; i <= i1; i++) { var dx = R[0] + (i + .5) * d - l[0], dz = R[1] + (j + .5) * d - l[1], w = q * Math.max(0, 1 / (1 + Math.pow((dx * dx + dz * dz) / (s * s), 1.6)) - .04); if (w <= 0) continue; k = (j * nx + i) * 3; A[k] += l[3] * w; A[k + 1] += l[4] * w; A[k + 2] += l[5] * w; } });
      for (j = 0; j < nz; j++) for (i = 0; i < nx; i++) { k = j * nx + i; H[k * 4] = half(A[k * 3]); H[k * 4 + 1] = half(A[k * 3 + 1]); H[k * 4 + 2] = half(A[k * 3 + 2]); H[k * 4 + 3] = half(hAt(R[0] + (i + .5) * d, R[1] + (j + .5) * d)); }
      var t = new T.DataTexture(H, nx, nz, T.RGBAFormat, T.HalfFloatType); t.minFilter = t.magFilter = T.LinearFilter; t.generateMipmaps = false; t.needsUpdate = true; return t;
    }
    return { group: G, inner: bake(IN, 1), outer: bake(OUT, phone ? 6 : 4.4), px: function (h, fov, dpr) { U.uPx.value = h / 2 / Math.tan(fov * Math.PI / 360); U.uMin.value = 1.5 * dpr; }, stats: { lamps: lamps.length, pts: pts.length, site: pick.length, alley: al.length } };
  } };
})();
