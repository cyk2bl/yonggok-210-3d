/* real_around.js — 실사 켬: 단지 둘레 동네와 1블럭 (real.js가 필요할 때만 불러 씁니다)
 * - 길·건물 자리·층수: 오픈스트리트맵(© OpenStreetMap contributors, ODbL). 층수가 없는 건물은 추정
 * - 1블럭: 공식 배치도와 동별 층수표를 보고 대략 세움. 모양은 같은 평형의 2블럭 동을 옮겨 씀
 * - 산 높이, 나무, 자동차, 창문은 분위기용
 * - 2블럭에 그림자가 닿을 자리의 건물은 그림자를 드리우지 않게 함 (일조 계산 모형에 없는 건물이라서)
 */
(function () {
  'use strict';
  window.REAL_AROUND = { build: function (K, F) {
    var T = K.T, patch = K.patch, L3 = K.L3, LA = K.LA, Geo = K.Geo, edges = K.edges, inP = K.inP, hsh = K.hsh, phone = K.phone, tw = F.town, H = new Int16Array(F.h), G = new T.Group(); G.name = 'real-around';
    var MN = 215, ML = 303, FN = 177, FL = 169, OF = MN * ML, pads = tw.pads.map(function (p) { var q = []; for (var i = 1; i < p.length; i += 2) q.push([p[i], p[i + 1]]); return { y: p[0], p: q }; });
    function bil(o, nx, nz, x0, z0, d, x, z) { var a = Math.max(0, Math.min(nx - 1.001, (x - x0) / d)), b = Math.max(0, Math.min(nz - 1.001, (z - z0) / d)), i = Math.floor(a), j = Math.floor(b), u = a - i, v = b - j, k = o + j * nx + i; return ((H[k] * (1 - u) + H[k + 1] * u) * (1 - v) + (H[k + nx] * (1 - u) + H[k + nx + 1] * u) * v) / 100; }
    function base(x, z) { if (x >= -150 && x <= 291 && z >= -165 && z <= 303) return K.heightIn(x, z); if (x > -264 && x < 378 && z > -552 && z < 354) return bil(0, MN, ML, -264, -552, 3, x, z); return bil(OF, FN, FL, -1008, -1056, 12, x, z); }
    function heightAt(x, z) { if (z < -117 && x > -90 && x < 110) for (var i = 0; i < pads.length; i++) if (inP(x, z, pads[i].p)) return pads[i].y; return base(x, z); }

    function farY(x, z) { var dx = x - 48, dz = z + 48, r = Math.hypot(dx, dz) || 1, c = dx / r, s = dz / r, k = Math.min(1055.5 / Math.max(1e-6, Math.abs(c)), 1007.5 / Math.max(1e-6, Math.abs(s))); if (r <= k) return base(x, z); var R = r - k, t = Math.atan2(s, c), w = Math.min(1, R / 400), m = Math.max(0, (R - 260) / 1500); if (t < 0) t += 6.28318; return base(48 + c * k, -48 + s * k) * (1 - w) + 40 * w + m * (105 + 90 * Math.sin(t * 3 + 1) + 52 * Math.sin(t * 7) + 26 * Math.sin(t * 17) + 12 * Math.sin(t * 41)); }
    var mo = null; function maskOut(x, z) { // 바깥 도로 그림의 아스팔트 정도 (0~1)
      if (!mo) mo = [[F.midm, -264, -552, 642, 906], [F.farm, -1008, -1056, 2112, 2016]].map(function (q) { var n = 1024, c = document.createElement('canvas'); c.width = c.height = n; var g = c.getContext('2d'); g.drawImage(q[0].image, 0, 0, n, n); return { d: g.getImageData(0, 0, n, n).data, q: q, n: n }; });
      for (var i = 0; i < 2; i++) { var o = mo[i], u = Math.floor((x - o.q[1]) / o.q[3] * o.n), v = Math.floor((z - o.q[2]) / o.q[4] * o.n); if (u >= 0 && v >= 0 && u < o.n && v < o.n) return o.d[(v * o.n + u) * 4] / 255; } return 0; }

    // ---------- 땅
    function land(o, nx, nz, x0, z0, d, keep, low, mat, name) {
      var P = new Float32Array(nx * nz * 3), N = new Float32Array(nx * nz * 3), I = [], k = 0, i, j, e = d * .6;
      for (j = 0; j < nz; j++) for (i = 0; i < nx; i++, k += 3) { var x = x0 + i * d, z = z0 + j * d, a = base(x - e, z) - base(x + e, z), b = base(x, z - e) - base(x, z + e), l = Math.hypot(a, 2 * e, b); P[k] = x; P[k + 1] = H[o + j * nx + i] / 100 - low(x, z); P[k + 2] = z; N[k] = a / l; N[k + 1] = 2 * e / l; N[k + 2] = b / l; }
      for (j = 0; j < nz - 1; j++) for (i = 0; i < nx - 1; i++) { if (!keep(x0 + i * d, z0 + j * d)) continue; var q = j * nx + i, r = q + 1, s = q + nx, t = s + 1; if (Math.abs(H[o + q] - H[o + t]) < Math.abs(H[o + r] - H[o + s])) I.push(q, s, t, q, t, r); else I.push(q, s, r, r, s, t); }
      var g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(P, 3)); g.setAttribute('normal', new T.BufferAttribute(N, 3)); g.setIndex(I); var m = new T.Mesh(g, mat); m.name = name; m.receiveShadow = true; G.add(m); return m;
    }
    var midM = K.landMat(F.mid, F.midm, [-264, -552, 642, 906]), farM = K.landMat(F.far, F.farm, [-1008, -1056, 2112, 2016]);
    land(0, MN, ML, -264, -552, 3, function (x, z) { return !(x >= -147 && x + 3 <= 288 && z >= -162 && z + 3 <= 300); }, function (x, z) { return x > -150 && x < 291 && z > -165 && z < 303 ? 1.2 : 0; }, midM, 'real-mid');
    land(OF, FN, FL, -1008, -1056, 12, function (x, z) { return !(x >= -240 && x + 12 <= 356 && z >= -528 && z + 12 <= 330); }, function () { return 0; }, farM, 'real-far');
    (function () { // 가운데 땅과 먼 땅 사이 틈 막기
      var P = [], N = [], I = [], add = function (x, z) { var y = heightAt(x, z); P.push(x, y, z, x, y - 7, z); N.push(0, 1, 0, 0, 1, 0); }, run = function (n, f) { var s = P.length / 3; for (var i = 0; i < n; i++) { var q = f(i); add(q[0], q[1]); if (i) I.push(s + i * 2 - 2, s + i * 2 - 1, s + i * 2, s + i * 2, s + i * 2 - 1, s + i * 2 + 1); } };
      run(MN, function (i) { return [-264 + i * 3, -551.9]; }); run(MN, function (i) { return [-264 + i * 3, 353.9]; }); run(ML, function (i) { return [-263.9, -552 + i * 3]; }); run(ML, function (i) { return [377.9, -552 + i * 3]; });
      var g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(N, 3)); g.setIndex(I); var M = K.landMat(F.mid, F.midm, [-264, -552, 642, 906]); M.side = T.DoubleSide; var m = new T.Mesh(g, M); m.name = 'real-skirt'; m.receiveShadow = true; G.add(m);
    })();
    (function () { // 먼 땅과 산 (안개 속)
      var N = 200, R = [0, 60, 160, 320, 560, 900, 1300, 1800], P = [], C = [], A = [], I = [], cx = 48, cz = -48, c1 = LA('#6d6a64'), c2 = LA('#5b4e34'), i, j;
      for (i = 0; i <= N; i++) { var t = i / N * 6.28318, c = Math.cos(t), s = Math.sin(t), k = Math.min(1055.5 / Math.max(1e-6, Math.abs(c)), 1007.5 / Math.max(1e-6, Math.abs(s))), eh = base(cx + c * k, cz + s * k);
        for (j = 0; j < R.length; j++) { var w = Math.min(1, R[j] / 400), m = Math.max(0, (R[j] - 260) / 1500), y = eh * (1 - w) + 40 * w + m * (105 + 90 * Math.sin(t * 3 + 1) + 52 * Math.sin(t * 7) + 26 * Math.sin(t * 17) + 12 * Math.sin(t * 41)), hl = Math.max(0, Math.min(1, (R[j] - 200) / 150)); P.push(cx + c * (k + R[j]), y - .3, cz + s * (k + R[j])); var q = hl > .3 ? c2 : c1; C.push(q[0], q[1], q[2]); A.push(hl); } }
      for (i = 0; i < N; i++) for (j = 0; j < R.length - 1; j++) { var a = i * R.length + j, b = a + R.length; I.push(a, b, a + 1, a + 1, b, b + 1); }
      var g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.setAttribute('color', new T.Float32BufferAttribute(C, 3)); g.setAttribute('aT', new T.Float32BufferAttribute(A, 1)); g.setIndex(I); g.computeVertexNormals(); var nn = g.attributes.normal, e = N * R.length; for (j = 0; j < R.length; j++) nn.setXYZ(e + j, nn.getX(j), nn.getY(j), nn.getZ(j)); K.hillM.side = T.DoubleSide; var h = new T.Mesh(g, K.hillM); h.name = 'real-mount'; G.add(h);
    })();
    // 1블럭 단지 바닥판과 옹벽
    var wallM = patch(new T.MeshStandardMaterial({ roughness: .92 }), 'wall', { vpars: 'varying vec2 vQ;', vmain: '\n vQ=uv;', fpars: 'varying vec2 vQ;', color: '{ vec2 w=max(fwidth(vQ)*.5,vec2(1e-4)); float r=floor(vQ.y/.5), j=max(pulse(vQ.y,.5,.035,w.y),pulse(vQ.x+mod(r,2.)*.5,1.,.035,w.x)); vec3 c=mix(' + L3('#a09a8e') + ',' + L3('#7f786d') + ',h21(vec2(floor(vQ.x+mod(r,2.)*.5),r))); diffuseColor.rgb=c*(1.-.4*j)*(.85+.3*vn(vWp.xz*.7+vWp.y)); }' });
    var wg = new Geo(); pads.forEach(function (d) {
      var g = new Geo(); g.poly(d.p, d.y, [1, 1, 1]); var m = g.mesh(midM, 'real-pad', false); G.add(m); var acc = 0;
      edges(d.p).forEach(function (e) { wg.quad([e.a[0], d.y - 16, e.a[1]], [e.b[0], d.y - 16, e.b[1]], [e.b[0], d.y, e.b[1]], [e.a[0], d.y, e.a[1]], [e.n[0], 0, e.n[1]], [1, 1, 1], [[acc, -16], [acc + e.L, -16], [acc + e.L, 0], [acc, 0]]); acc += e.L; }); });
    wallM.side = T.DoubleSide; G.add(wg.mesh(wallM, 'real-padwall', false));

    // ---------- 그림자: 2블럭에 닿을 건물은 그림자를 끔
    function depth() { var m = new T.MeshDepthMaterial({ depthPacking: T.RGBADepthPacking }); m.onBeforeCompile = function (s) { s.uniforms.uSun = K.U.uSun; s.vertexShader = 'attribute vec3 aC; uniform vec3 uSun;\n' + s.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\n{ float hl=max(length(uSun.xz),1e-3); vec2 d=-uSun.xz/hl, r=vec2(75.,50.)-aC.xy; float t=dot(r,d), q=abs(r.x*d.y-r.y*d.x), L=aC.z/max(.03,uSun.y/hl); if(t>0.&&q<175.&&t<L+175.) gl_Position=vec4(2.,2.,2.,1.); }'); }; m.customProgramCacheKey = function () { return 'real-aroundDepth'; }; return m; }
    var dpM = depth();
    function Wall() { this.g = new Geo(); this.E = []; this.F = []; this.C = []; }
    Wall.prototype.add = function (e, y0, y1, v0, ty, seed, h, tone, col, c) { var s = this; this.g.quad([e.a[0], y0, e.a[1]], [e.b[0], y0, e.b[1]], [e.b[0], y1, e.b[1]], [e.a[0], y1, e.a[1]], [e.n[0], 0, e.n[1]], col, [[0, y0 - v0], [e.L, y0 - v0], [e.L, y1 - v0], [0, y1 - v0]]); [0, e.L, e.L, 0, e.L, 0].forEach(function (u) { s.E.push(u, e.L, ty, seed); s.F.push(h, tone); s.C.push(c[0], c[1], c[2]); }); };
    Wall.prototype.mesh = function (m, name) { var o = this.g.mesh(m, name), g = o.geometry; g.setAttribute('aE', new T.Float32BufferAttribute(this.E, 4)); g.setAttribute('aF', new T.Float32BufferAttribute(this.F, 2)); g.setAttribute('aC', new T.Float32BufferAttribute(this.C, 3)); o.customDepthMaterial = dpM; o.frustumCulled = false; return o; };
    function cw(p) { return K.areaOf(p) > 0 ? p.slice().reverse() : p; }

    // ---------- 1블럭 10개 동
    (function () {
      var W = new Wall(), det = new Geo(), noc = new Geo(), roof = new Geo(), sol = new Geo(), WH = [1, 1, 1];
      tw.tw.forEach(function (q) {
        var dk = q[0], t0 = K.D.dongs[q[1]], dx = q[2], dz = q[3], use = q[6], b = q[3] < -999 ? 0 : 59, mv = function (f) { var a = []; for (var i = 0; i < f.length; i += 2) a.push(f[i] + dx, f[i + 1] + dz); return a; };
        var ws = use.map(function (i, j) { var w = t0.w[i]; return { p: mv(w.p), top: q[4][j], n: w.n, t: w.t, l: j + 1 }; }), my = t0.b + t0.ff + (Math.max.apply(null, t0.w.map(function (w) { return w.top; })) - 1) * 2.83, mt = Math.max.apply(null, q[4]), cz = 0; ws[0].p.forEach(function (v, i) { if (i % 2) cz += v / (ws[0].p.length / 2); }); b = cz > -300 ? 61 : 59;
        var d = { b: b, ff: 3.4, w: ws, cores: t0.cores.map(mv), ctop: t0.ctop.map(function (v) { return b + 3.4 + (mt - 1) * 2.83 + Math.max(1.5, Math.min(4, v - my)); }) };
        if (use.length < t0.w.length) { var keep = d.cores.map(function (c, i) { return i; }).filter(function (i) { var c = d.cores[i], x = 0, z = 0, n = c.length / 2; for (var k = 0; k < c.length; k += 2) { x += c[k] / n; z += c[k + 1] / n; } return ws.some(function (w) { for (var k = 0; k < w.p.length; k += 2) if (Math.hypot(w.p[k] - x, w.p[k + 1] - z) < 7) return true; return false; }); }); d.cores = keep.map(function (i) { return d.cores[i]; }); d.ctop = keep.map(function (i) { return d.ctop[i]; }); }
        var y2 = d.b + d.ff, map = K.dress(d, dk, det, noc, roof, sol, null), all = ws.map(function (w) { return { p: K.P2(w.p), top: y2 + (w.top - 1) * 2.83 + .25 }; }).concat(d.cores.map(function (c, i) { return { p: K.P2(c), top: d.ctop[i] }; })), cx = 0, cy = 0; all[0].p.forEach(function (v) { cx += v[0] / all[0].p.length; cy += v[1] / all[0].p.length; });
        all.forEach(function (o) { edges(o.p).forEach(function (e) { var r = map[K.ekey(e.a[0], e.a[1], e.b[0], e.b[1])]; if (!r) return; var ty = r.ty; if (ty === 3 && (dk === '101' || dk === '110')) ty = 4; var h = o.top - y2, C = [cx, cy, h + 4]; W.add(e, y2, o.top, y2, ty, r.sd, h, r.br, WH, C); W.add(e, d.b - 6, y2, y2, 0, r.sd, h, r.br, WH, C); }); });
      });
      // 정문 지붕, 데크 난간
      var wc = K.detC; det.box([24, -139], [.874, .486], [-.486, .874], 0, 31, -1.6, 1.6, 63.2, 64.2, wc.WH); [0, 14.5, 30.4].forEach(function (s) { det.box([24, -139], [.874, .486], [-.486, .874], s, s + .6, -1.2, 1.2, 52, 63.2, wc.WH); });
      pads.slice(0, 3).forEach(function (p) { edges(p.p).forEach(function (e) { noc.box(e.a, e.t, e.n, 0, e.L, -.12, 0, p.y - .05, p.y + 1.05, wc.GY); }); });
      var body = W.mesh(K.facM, 'real-b1'); G.add(body, det.mesh(K.detM, 'real-b1-det', false), noc.mesh(K.detM, 'real-b1-noc', false), roof.mesh(K.roofM, 'real-b1-roof', false), sol.mesh(K.solM, 'real-b1-sol', false));
    })();

    // ---------- 동네 건물
    var townM = patch(new T.MeshStandardMaterial({ vertexColors: true }), 'town2', { vpars: 'attribute vec4 aE; attribute vec2 aF; varying vec4 vE; varying vec2 vF; varying vec2 vQ;', vmain: '\n vE=aE; vF=aF; vQ=uv;', fpars: 'varying vec4 vE; varying vec2 vF; varying vec2 vQ; float gGl=0.; vec2 gId=vec2(0.);\n',
      color: '{ float u=vE.x,L=vE.y,ty=floor(vE.z+.5),v=vQ.y,wu=max(fwidth(vQ.x)*.5,1e-4),wv=max(fwidth(v)*.5,1e-4); float fh=ty<1.5?2.8:3.3, fl=floor(v/fh),fy=v-fl*fh; vec3 w=vColor; float win=0.,mu=0.; vec3 ac=vE.w<.25?' + L3('#8fa9bd') + ':vE.w<.5?' + L3('#a58f7a') + ':vE.w<.75?' + L3('#7f8c93') + ':' + L3('#9a7f73') + ';\n' +
        ' if(ty>.5){ float P=ty<1.5?3.4:ty<2.5?3.1:ty<3.5?1.6:4.4, n=max(1.,floor(L/P)), W=L/n; gId=vec2(fl,floor(u/W)+vE.w*77.); float x=mod(u,W); float a=ty<1.5?.28:ty<2.5?W*.5-.72:ty<3.5?.06:.3, b=ty<1.5?W-.28:ty<2.5?W*.5+.72:ty<3.5?W-.06:W-.3, y0=ty<1.5?.95:ty<2.5?1.:ty<3.5?.75:.95, y1=ty<1.5?2.5:ty<2.5?2.3:ty<3.5?2.75:2.75; if(ty>2.5&&ty<3.5&&fl<.5) y0=.15; win=bx(x,a,b,wu)*bx(fy,y0,y1,wv)*step(0.,v)*step(v,vF.x-.6); mu=win*pulse(x-a+.03,(b-a)*.5,.06,wu); if(ty<1.5) w=mix(w,w*.82,(1.-win)*step(fy,.95)*.55); }\n' +
        ' else { float bl=bx(u,L*.6,L*.88,wu); w=mix(w,ac,bl*.75*step(12.,vF.x)); }\n' +
        ' if(ty>.5&&ty<1.5) w=mix(w,ac,step(.84,fract(floor(u/max(1.,L/max(1.,floor(L/3.4))))*.31+vE.w))*.45*(1.-win)); if(vF.x>20.) w=mix(w,ac*.9,smoothstep(vF.x-6.,vF.x-5.8,v)*.5*(1.-win));\n' +
        ' vec3 gc=mix(' + L3('#353f46') + ',' + L3('#8b9296') + ',pow(h21(gId),2.2)); gGl=win*(1.-mu); w=mix(w,gc,win)*(1.-mu*.25); w*=.88+.14*vn(vec2(u*.5,v*.13)+vE.w*30.); w*=mix(.76,1.,smoothstep(-1.,5.,v)); diffuseColor.rgb=w; }',
      rough: 'roughnessFactor=mix(.86,.12,gGl);', metal: 'metalnessFactor=gGl*.15;', normal: '{ vec3 o=vec3(h21(gId+1.3)-.5,0.,h21(gId+4.1)-.5)*.05*gGl; normal=normalize(normal+(viewMatrix*vec4(o,0.)).xyz); }',
      emis: 'if(uNight>.5&&gGl>0.){ float shop=step(2.5,vE.z)*step(vE.z,3.5)*step(vQ.y,3.3); totalEmissiveRadiance+=wO(gId,vE.z<1.5?.22:shop>.5?.5:.15)*gGl*mix(.58,1.25,shop); }' });
    (function () {
      var W = new Wall(), det = new Geo(), roof = new Geo(), AW = ['#dcdad3', '#d6d3c9', '#cfd2d3', '#e0dcd0', '#d2cbbf'], LW = ['#c9c3b6', '#b0a798', '#a68d7c', '#95694f', '#8d6a5a', '#c5c4be', '#b4b8b9', '#bba88e', '#a3a09a'], CW = ['#c6c8c8', '#9ea3a6', '#b3aca2', '#d4d2cc', '#7f868b', '#a88f7c'], SW = ['#e0d8c4', '#d8cbb0', '#c98f66', '#dcdcd6'], LR = ['#4f7d64', '#4f7d64', '#5a8a70', '#8c8f8b', '#a3a39d', '#74493f', '#50708a', '#6f7775'], AR = ['#9aa3a6', '#4f8a6a', '#a8abab', '#8f9698'];
      tw.b.forEach(function (b, bi) {
        var lv = b[0], k = b[1], p = [], cx = 0, cz = 0, lo = 1e9, i, s = hsh(bi, 3), s2 = hsh(bi, 7); for (i = 2; i < b.length; i += 2) p.push([b[i] / 10, b[i + 1] / 10]); if (p.length < 3) return; p.forEach(function (q) { cx += q[0] / p.length; cz += q[1] / p.length; lo = Math.min(lo, heightAt(q[0], q[1])); });
        var A = Math.abs(K.areaOf(p)), big = k === 0 && (A > 500 || lv > 4), kin = bi === tw.b.length - 3, h = lv * (k === 1 ? 2.8 : 3.3) + (k === 1 ? 1.2 : .7), pal = kin ? ['#e9c95a'] : k === 1 ? AW : k === 2 ? SW : big ? CW : LW, col = LA(pal[Math.floor(s * pal.length)]), hiC = K.detC;
        edges(p).forEach(function (e) { var ty = k === 1 ? (e.L > 15 ? 1 : 0) : k === 2 ? (e.L > 7 ? 4 : 0) : big ? (e.L > 5 ? 3 : 0) : e.L > 4 ? 2 : 0; W.add(e, lo - 5, lo + h, lo, ty, s2, h, 0, col, [cx, cz, h]); if (e.L > 3) det.box(e.a, e.t, e.n, -.05, e.L + .05, -.25, .06, lo + h - .05, lo + h + (k === 1 ? .9 : .55), col.map(function (c) { return c * .92; })); });
        roof.poly(p, lo + h + .05, LA(kin ? '#4f8a9a' : k === 1 ? AR[Math.floor(s2 * 4)] : big ? '#8c8f8b' : k === 2 ? '#7f8f86' : LR[Math.floor(s2 * LR.length)]));
        var le = edges(p).sort(function (a, z) { return z.L - a.L; })[0]; if (!le) return; if (k === 1) { var n = Math.max(1, Math.round(le.L / 16)); for (i = 0; i < n; i++) { var sx = (i + .5) / n * le.L, o = [le.a[0] + le.t[0] * sx - le.n[0] * 5, le.a[1] + le.t[1] * sx - le.n[1] * 5]; if (inP(o[0], o[1], p)) det.box(o, le.t, le.n, -2.6, 2.6, -2.2, 2.2, lo + h, lo + h + 4.4, hiC.LG); } }
        else if (A > 70 && s > .25) { var o2 = [cx, cz]; if (inP(cx, cz, p)) { det.box(o2, le.t, le.n, -1.7, 1.5, -1.6, 1.4, lo + h, lo + h + 2.6, col); if (s2 > .5) det.box([cx + le.t[0] * 3, cz + le.t[1] * 3], le.t, le.n, -.8, .8, -.8, .8, lo + h, lo + h + 1.6, LA('#4f7f9c')); } }
      });
      G.add(W.mesh(townM, 'real-town'), det.mesh(K.detM, 'real-town-det', false), roof.mesh(K.roofM, 'real-town-roof', false));
    })();

    // ---------- 산과 동네 나무 (둥근 뭉치)
    var Tb = new Int16Array(F.t), sets = [], TC = ['#75522f', '#836638', '#5b6036', '#3d4a30', '#3a462e', '#7a4a30', '#6b663a'], TG = ['#4a6a30', '#547436', '#3f5e2c', '#3a4f2e', '#36492c', '#5c7a3a', '#4f7030'], M4 = new T.Matrix4(), Q = new T.Quaternion(), Y = new T.Vector3(0, 1, 0), V1 = new T.Vector3(), V2 = new T.Vector3(), cc = new T.Color();
    function blob(det) { var g = new T.IcosahedronGeometry(1, det), p = g.attributes.position, v = new T.Vector3(); for (var k = 0; k < p.count; k++) { v.fromBufferAttribute(p, k); var bn = .82 + .32 * hsh(Math.round(v.x * 9), Math.round(v.y * 9 + v.z * 31)); p.setXYZ(k, v.x * bn, v.y * bn * 1.15 + .8, v.z * bn); } g.computeVertexNormals(); return g; }
    (function () {
      var A = [], B2 = [], nh = tw.nh, i, n = Tb.length / 3; for (i = 0; i < n; i++) { if (phone && (i < nh ? i % 3 : i - nh > 900)) continue; var x = Tb[i * 3] / 10, z = Tb[i * 3 + 1] / 10, r = Tb[i * 3 + 2] / 100 * (phone && i < nh ? 1.5 : 1); (!phone && Math.hypot(x - 60, z + 130) < 430 ? A : B2).push([x, z, r, i]); }
      [[A, 1], [B2, phone ? 0 : 0]].forEach(function (q) { if (!q[0].length) return; var m = new T.InstancedMesh(blob(q[1]), K.blobM, q[0].length); q[0].forEach(function (o, i) { Q.setFromAxisAngle(Y, o[3] * 1.7); M4.compose(V1.set(o[0], heightAt(o[0], o[1]) - .2, o[1]), Q, V2.set(o[2], o[2] * (.95 + hsh(o[3], 1) * .5), o[2])); m.setMatrixAt(i, M4); m.setColorAt(i, cc.set(TC[o[3] % 7]).convertSRGBToLinear()); }); m.frustumCulled = false; m.name = 'real-woods'; m.receiveShadow = q[1] === 1; G.add(m); sets.push([m, q[0]]); });
    })();
    function season(g) { var W = new T.Color('#5d5144'); sets.forEach(function (s) { s[1].forEach(function (o, i) { var k = o[3] % 7; cc.set(TC[k]); if (g > 0) cc.lerp(new T.Color(TG[k]), g); else if (g < 0 && [2, 3, 4].indexOf(k) < 0) cc.lerp(W, .85); s[0].setColorAt(i, cc.convertSRGBToLinear()); }); s[0].instanceColor.needsUpdate = true; }); }

    // ---------- 자동차
    var cg = K.carGeo(), CC = ['#e9eaea', '#e9eaea', '#1f2226', '#8d9296', '#b9bdc0', '#2c3a52', '#6d1f22', '#d7d8d6'];
    function fleet(n, name, sh) { var m = new T.InstancedMesh(cg, K.carM, n); for (var i = 0; i < n; i++) m.setColorAt(i, cc.set(CC[Math.floor(hsh(i, 8) * CC.length)]).convertSRGBToLinear()); m.castShadow = sh; m.receiveShadow = true; m.frustumCulled = false; m.name = name; G.add(m); return m; }
    var pk = tw.lot.concat(phone ? tw.c.slice(0, 260) : tw.c), one = new T.Vector3(1, 1, 1), pm = fleet(pk.length, 'real-parked', true); pk.forEach(function (c, i) { Q.setFromAxisAngle(Y, c[2] + (hsh(i, 1) > .5 ? 3.1416 : 0)); M4.compose(V1.set(c[0], heightAt(c[0], c[1]) + .03, c[1]), Q, one); pm.setMatrixAt(i, M4); });
    var run = [], roads = tw.r.map(function (r) { var p = [], L = [0], i; for (i = 2; i < r.length; i += 2) p.push([r[i] / 10, r[i + 1] / 10]); for (i = 1; i < p.length; i++) L.push(L[i - 1] + Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1])); return { c: r[0], ow: r[1], p: p, L: L, len: L[L.length - 1] }; });
    roads.forEach(function (r, ri) { var n = Math.round(r.len / (phone ? 120 : 62)); for (var i = 0; i < n; i++) { var back = !r.ow && i % 2, big = r.c === 2; run.push({ r: r, s: (i + hsh(i, ri) * .7) / n * r.len, d: back ? -1 : 1, o: r.ow ? (hsh(i, 5) > .5 ? 1.6 : -1.6) : big && hsh(i, 5) > .5 ? 5 : 1.8, v: (big ? 13 : 9) * (.85 + hsh(i, ri + 9) * .3) }); } });
    var mv = fleet(run.length, 'real-traffic', false), lg = new Geo(), O = [0, 0], X = [1, 0], Z = [0, 1]; [-.62, .62].forEach(function (z) { lg.box(O, X, Z, 2.2, 2.26, z - .2, z + .2, .55, .75, [5, 4.4, 3.4]); lg.box(O, X, Z, -2.26, -2.2, z - .22, z + .22, .6, .78, [3, .12, .08]); }); lg.box(O, X, Z, 2.4, 10, -1.3, 1.3, .04, .05, [.10, .088, .06]);
    var lamp = new T.InstancedMesh(lg.mesh(K.detM, 'x', false).geometry, new T.MeshBasicMaterial({ vertexColors: true, toneMapped: false }), run.length); lamp.frustumCulled = false; lamp.name = 'real-headlight'; lamp.visible = false; G.add(lamp);
    function drive(dt) {
      run.forEach(function (c, i) { var r = c.r; c.s += c.v * dt * c.d; if (c.s > r.len) c.s -= r.len; else if (c.s < 0) c.s += r.len; var k = c.k || 1; while (k < r.L.length - 1 && r.L[k] < c.s) k++; while (k > 1 && r.L[k - 1] > c.s) k--; c.k = k; var a = r.p[k - 1], b = r.p[k], l = r.L[k] - r.L[k - 1] || 1, f = (c.s - r.L[k - 1]) / l, tx = (b[0] - a[0]) / l, tz = (b[1] - a[1]) / l, x = a[0] + (b[0] - a[0]) * f - tz * c.o * c.d, z = a[1] + (b[1] - a[1]) * f + tx * c.o * c.d, want = Math.atan2(-tz * c.d, tx * c.d); if (c.a === undefined) c.a = want; var da = want - c.a; da = Math.atan2(Math.sin(da), Math.cos(da)); c.a += da * Math.min(1, dt * 3 + (dt ? 0 : 1)); Q.setFromAxisAngle(Y, c.a); M4.compose(V1.set(x, heightAt(x, z) + .05, z), Q, one); mv.setMatrixAt(i, M4); lamp.setMatrixAt(i, M4); }); mv.instanceMatrix.needsUpdate = lamp.instanceMatrix.needsUpdate = true;
    }
    drive(0);
    return { group: G, heightAt: heightAt, farY: farY, maskOut: maskOut, town: tw, season: season, drive: drive, forest: tw.f, night: function (v) { lamp.visible = v; }, stats: { town: tw.b.length, cars: pk.length + run.length, blobs: sets.map(function (s) { return s[1].length; }) } };
  } };
})();
