// 월별 일조 계산 (Node). 웹 페이지와 같은 방법: 거실면 중앙(w.ap) 바닥+1.2m에서 해 쪽으로 광선, 08–16시 2분 간격.
// usage: node compute_months.js index.html scene.json out.json [variant]
//   scene.json: 페이지에서 내보낸 월드 좌표 삼각형(dong/outside/facility/ground만 가림 요소로 씀)
const fs = require('fs');
const [,, htmlPath, scenePath, outPath, variantArg] = process.argv;
const VARIANT = variantArg || 'face';   // face: 해가 거실면 뒤쪽이면 그늘 처리 + 양면 판정

// ---- D (세대 데이터)
const lines = fs.readFileSync(htmlPath, 'utf8').split('\n');
const D = JSON.parse(lines.find(l => l.startsWith('const D = ')).replace(/^const D = /, '').replace(/;\s*$/, ''));

// ---- triangles
const S = JSON.parse(fs.readFileSync(scenePath, 'utf8'));
const KEEP = new Set(['dong', 'outside', 'facility', 'ground']);
let tris = [];
for (const o of S.objs) {
  if (!KEEP.has(o.cat)) continue;
  const p = o.pos, n = p.length / 3, idx = o.idx || [...Array(n).keys()];
  for (let i = 0; i + 2 < idx.length; i += 3) {
    const a = idx[i] * 3, b = idx[i + 1] * 3, c = idx[i + 2] * 3;
    tris.push([p[a], p[a + 1], p[a + 2], p[b], p[b + 1], p[b + 2], p[c], p[c + 1], p[c + 2]]);
  }
}
const NT = tris.length;
const T = new Float64Array(NT * 9); tris.forEach((t, i) => T.set(t, i * 9)); tris = null;

// ---- BVH
const cen = new Float64Array(NT * 3), bmin = new Float64Array(NT * 3), bmax = new Float64Array(NT * 3);
for (let i = 0; i < NT; i++) for (let k = 0; k < 3; k++) {
  const a = T[i * 9 + k], b = T[i * 9 + 3 + k], c = T[i * 9 + 6 + k];
  bmin[i * 3 + k] = Math.min(a, b, c); bmax[i * 3 + k] = Math.max(a, b, c); cen[i * 3 + k] = (a + b + c) / 3;
}
const order = new Int32Array(NT).map((_, i) => i);
const nodes = [];   // {mn:[3], mx:[3], l, r, s, e}
function build(s, e) {
  const mn = [Infinity, Infinity, Infinity], mx = [-Infinity, -Infinity, -Infinity];
  for (let i = s; i < e; i++) { const t = order[i]; for (let k = 0; k < 3; k++) { mn[k] = Math.min(mn[k], bmin[t * 3 + k]); mx[k] = Math.max(mx[k], bmax[t * 3 + k]); } }
  const id = nodes.length; nodes.push({ mn, mx, l: -1, r: -1, s, e });
  if (e - s <= 6) return id;
  let ax = 0; const ext = [mx[0] - mn[0], mx[1] - mn[1], mx[2] - mn[2]]; if (ext[1] > ext[ax]) ax = 1; if (ext[2] > ext[ax]) ax = 2;
  const sub = Array.from(order.subarray(s, e)).sort((a, b) => cen[a * 3 + ax] - cen[b * 3 + ax]);
  order.set(sub, s); const m = (s + e) >> 1;
  nodes[id].l = build(s, m); nodes[id].r = build(m, e);
  return id;
}
build(0, NT);

function hitBox(nd, o, inv) {
  let t0 = 1e-6, t1 = Infinity;
  for (let k = 0; k < 3; k++) {
    let a = (nd.mn[k] - o[k]) * inv[k], b = (nd.mx[k] - o[k]) * inv[k];
    if (a > b) { const x = a; a = b; b = x; }
    if (a > t0) t0 = a; if (b < t1) t1 = b; if (t0 > t1) return false;
  }
  return true;
}
function hitTri(i, o, d) {   // Möller–Trumbore, both sides, t > 0.05
  const b = i * 9;
  const e1x = T[b + 3] - T[b], e1y = T[b + 4] - T[b + 1], e1z = T[b + 5] - T[b + 2];
  const e2x = T[b + 6] - T[b], e2y = T[b + 7] - T[b + 1], e2z = T[b + 8] - T[b + 2];
  const px = d[1] * e2z - d[2] * e2y, py = d[2] * e2x - d[0] * e2z, pz = d[0] * e2y - d[1] * e2x;
  const det = e1x * px + e1y * py + e1z * pz; if (Math.abs(det) < 1e-12) return false;
  const iv = 1 / det, tx = o[0] - T[b], ty = o[1] - T[b + 1], tz = o[2] - T[b + 2];
  const u = (tx * px + ty * py + tz * pz) * iv; if (u < 0 || u > 1) return false;
  const qx = ty * e1z - tz * e1y, qy = tz * e1x - tx * e1z, qz = tx * e1y - ty * e1x;
  const v = (d[0] * qx + d[1] * qy + d[2] * qz) * iv; if (v < 0 || u + v > 1) return false;
  const t = (e2x * qx + e2y * qy + e2z * qz) * iv; return t > 0.05;
}
function occluded(o, d) {
  const inv = [1 / d[0], 1 / d[1], 1 / d[2]], st = [0];
  while (st.length) {
    const nd = nodes[st.pop()]; if (!hitBox(nd, o, inv)) continue;
    if (nd.l < 0) { for (let i = nd.s; i < nd.e; i++) if (hitTri(order[i], o, d)) return true; }
    else st.push(nd.l, nd.r);
  }
  return false;
}

// ---- sun (index.html sunPos와 같은 식)
const LAT = 36.80, LON = 127.15;
function sunPos(y, mo, da, minKST) {
  const t = Date.UTC(y, mo, da, 0, 0, 0) + (minKST - 540) * 60000;
  const d = t / 86400000 + 2440587.5 - 2451545.0, rad = Math.PI / 180;
  const g = (357.529 + 0.98560028 * d) * rad, q = 280.459 + 0.98564736 * d;
  const L = (q + 1.915 * Math.sin(g) + 0.020 * Math.sin(2 * g)) * rad, e = (23.439 - 0.00000036 * d) * rad;
  const ra = Math.atan2(Math.cos(e) * Math.sin(L), Math.cos(L)), dec = Math.asin(Math.sin(e) * Math.sin(L));
  const gmst = (18.697374558 + 24.06570982441908 * d) % 24;
  const ha = ((gmst * 15 + LON) * rad - ra), lat = LAT * rad;
  const alt = Math.asin(Math.sin(lat) * Math.sin(dec) + Math.cos(lat) * Math.cos(dec) * Math.cos(ha));
  let az = Math.atan2(-Math.sin(ha), Math.tan(dec) * Math.cos(lat) - Math.sin(lat) * Math.cos(ha));
  az = (az / rad + 360) % 360; return { az, alt: alt / rad };
}
function dirOf(p) { const r = Math.PI / 180; return [Math.sin(p.az * r) * Math.cos(p.alt * r), Math.sin(p.alt * r), -Math.cos(p.az * r) * Math.cos(p.alt * r)]; }

// 각 월 21일(12월은 동지 22일)
const DATES = [[2026, 0, 21], [2026, 1, 21], [2026, 2, 21], [2026, 3, 21], [2026, 4, 21], [2026, 5, 21], [2026, 6, 21], [2026, 7, 21], [2026, 8, 21], [2026, 9, 21], [2026, 10, 21], [2026, 11, 22]];
const SUNS = DATES.map(([y, m, d]) => Array.from({ length: 240 }, (_, k) => { const p = sunPos(y, m, d, 480 + 2 * k + 1); return { p, d: dirOf(p) }; }));

function stats(bits) {
  let tot = 0, con = 0, run = 0;
  for (let k = 0; k < 240; k++) { if (bits[k]) tot += 2; if (k >= 30 && k < 210) { run = bits[k] ? run + 2 : 0; if (run > con) con = run; } }
  return { tot, con };
}
function toHex(bits) { let s = ''; for (let i = 0; i < 60; i++) s += ((bits[i * 4] << 3) | (bits[i * 4 + 1] << 2) | (bits[i * 4 + 2] << 1) | bits[i * 4 + 3]).toString(16); return s; }

const out = { dates: DATES.map(([y, m, d]) => `${m + 1}.${d}`), units: {} };
let same = 0, diff = 0, nU = 0; const diffs = [];
const t0 = Date.now();
for (const [dk, d] of Object.entries(D.dongs)) {
  for (const w of d.w) {
    for (const row of w.u) {
      const f = row[0], y = (f === 1 ? d.b : d.b + d.ff + (f - 2) * 2.83) + 1.2;
      const o = [w.ap[0], y, w.ap[1]];
      const months = [];
      for (let mi = 0; mi < 12; mi++) {
        const bits = new Uint8Array(240);
        for (let k = 0; k < 240; k++) {
          const s = SUNS[mi][k]; if (s.p.alt <= 0) continue;
          if (VARIANT === 'face' && (s.d[0] * w.n[0] + s.d[2] * w.n[1]) <= 0) continue;
          bits[k] = occluded(o, s.d) ? 0 : 1;
        }
        months.push(toHex(bits));
        if (mi === 11) { const h = toHex(bits); let nd = 0; for (let i = 0; i < 60; i++) if (h[i] !== row[4][i]) nd++; if (nd === 0) same++; else { diff++; if (diffs.length < 15) diffs.push([dk, f * 100 + w.l, nd, stats(bits), row[1], row[2]]); } }
      }
      out.units[dk + '-' + (f * 100 + w.l)] = months;
      nU++;
    }
  }
}
console.log('tris', NT, 'units', nU, 'dec same', same, 'diff', diff, 'sec', ((Date.now() - t0) / 1000).toFixed(1));
console.log(JSON.stringify(diffs));
fs.writeFileSync(outPath, JSON.stringify(out));
