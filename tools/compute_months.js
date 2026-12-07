// 세대별 일조 계산 (Node) — 진태양시 기준 (보고서와 같은 기준: 12:00 = 해가 정남).
// 웹 페이지와 같은 방법: 거실면 중앙(w.ap) 바닥+1.2m에서 해 쪽으로 광선, 08–16시(진태양시) 2분 간격.
// usage: node compute_months.js index.html scene.json months.json [--apply]
//   scene.json: 페이지에서 내보낸 월드 좌표 삼각형(dong/outside/facility/ground만 가림 요소로 씀)
//   --apply: index.html의 D(동지 세대값·창 위치 범위·동별 합계)를 새 값으로 바꿔 씀
const fs = require('fs');
const [,, htmlPath, scenePath, outPath, applyArg] = process.argv;
const APPLY = applyArg === '--apply';

// ---- D (세대 데이터)
const html = fs.readFileSync(htmlPath, 'utf8').split('\n');
const DI = html.findIndex(l => l.startsWith('const D = '));
const D = JSON.parse(html[DI].replace(/^const D = /, '').replace(/;\s*$/, ''));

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
const nodes = [];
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
function hitTri(i, o, d) {   // Möller–Trumbore, 양면, t > 0.05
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

// ---- sun (index.html sunPos와 같은 식). 진태양시 → 한국 시각: 그날 해가 정남에 오는 한국 시각 - 12:00 만큼 더함
const LAT = 36.80, LON = 127.15;
function sunKST(y, mo, da, minKST) {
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
function noonOffset(y, mo, da) {   // 분 단위: 해가 정남(방위 180°)에 오는 한국 시각 - 720
  let lo = 660, hi = 800;
  for (let i = 0; i < 50; i++) { const m = (lo + hi) / 2; if (sunKST(y, mo, da, m).az < 180) lo = m; else hi = m; }
  return (lo + hi) / 2 - 720;
}
function dirOf(p) { const r = Math.PI / 180; return [Math.sin(p.az * r) * Math.cos(p.alt * r), Math.sin(p.alt * r), -Math.cos(p.az * r) * Math.cos(p.alt * r)]; }

// 각 월 21일(12월은 동지 22일)
const DATES = [[2026, 0, 21], [2026, 1, 21], [2026, 2, 21], [2026, 3, 21], [2026, 4, 21], [2026, 5, 21], [2026, 6, 21], [2026, 7, 21], [2026, 8, 21], [2026, 9, 21], [2026, 10, 21], [2026, 11, 22]];
const OFF = DATES.map(([y, m, d]) => noonOffset(y, m, d));
const SUNS = DATES.map(([y, m, d], mi) => Array.from({ length: 240 }, (_, k) => { const p = sunKST(y, m, d, 480 + 2 * k + 1 + OFF[mi]); return { p, d: dirOf(p) }; }));
console.log('진태양시 보정(분):', OFF.map(x => x.toFixed(1)).join(' '));
const dz = SUNS[11][120].p; console.log('동지 12:01 방위', dz.az.toFixed(2), '고도', dz.alt.toFixed(2), '(보고서 12:00 = 정남 0°, 29.761°)');

function maskAt(mi, x, y, z, n) {
  const bits = new Uint8Array(240), o = [x, y, z];
  for (let k = 0; k < 240; k++) {
    const s = SUNS[mi][k]; if (s.p.alt <= 0) continue;
    if ((s.d[0] * n[0] + s.d[2] * n[1]) <= 0) continue;   // 해가 거실면 뒤쪽이면 그늘
    bits[k] = occluded(o, s.d) ? 0 : 1;
  }
  return bits;
}
function stats(bits) {
  let tot = 0, con = 0, run = 0;
  for (let k = 0; k < 240; k++) { if (bits[k]) tot += 2; if (k >= 30 && k < 210) { run = bits[k] ? run + 2 : 0; if (run > con) con = run; } }
  return { tot, con };
}
function toHex(bits) { let s = ''; for (let i = 0; i < 60; i++) s += ((bits[i * 4] << 3) | (bits[i * 4 + 1] << 2) | (bits[i * 4 + 2] << 1) | bits[i * 4 + 3]).toString(16); return s; }

// ---- 창 위치 범위(±1/3): 거실면(법선이 w.n과 0.64 넘게 같은 벽) 위, 중앙에서 면 폭의 -1/3 ~ +1/3을 5점
function front(w) {
  const p = w.p, n = p.length / 2, tx = -w.n[1], tz = w.n[0], E = [];
  let A = 0; for (let i = 0; i < n; i++) { const j = (i + 1) % n; A += p[2 * i] * p[2 * j + 1] - p[2 * j] * p[2 * i + 1]; }
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n, ax = p[2 * i], az = p[2 * i + 1], bx = p[2 * j], bz = p[2 * j + 1], dx = bx - ax, dzz = bz - az, L = Math.hypot(dx, dzz);
    if (L < 1e-6) continue; let nx = dzz / L, nz = -dx / L; if (A < 0) { nx = -nx; nz = -nz; }
    if (nx * w.n[0] + nz * w.n[1] > 0.64) E.push({ ax, az, bx, bz, ta: (ax - w.ap[0]) * tx + (az - w.ap[1]) * tz, tb: (bx - w.ap[0]) * tx + (bz - w.ap[1]) * tz });
  }
  return { E, tmin: Math.min(...E.map(e => Math.min(e.ta, e.tb))), tmax: Math.max(...E.map(e => Math.max(e.ta, e.tb))) };
}
function wallAt(w, F, tc) {
  let best = null;
  for (const e of F.E) {
    const lo = Math.min(e.ta, e.tb), hi = Math.max(e.ta, e.tb); if (tc < lo - 1e-6 || tc > hi + 1e-6 || hi - lo < 1e-6) continue;
    const s = (tc - e.ta) / (e.tb - e.ta), x = e.ax + s * (e.bx - e.ax), z = e.az + s * (e.bz - e.az);
    const np = (x - w.ap[0]) * w.n[0] + (z - w.ap[1]) * w.n[1]; if (!best || np > best.np) best = { x, z, np };
  }
  return best;
}

const out = { dates: DATES.map(([y, m, d]) => `${m + 1}.${d}`), offsets: OFF, units: {} };
const t0 = Date.now(); let nU = 0, chg = 0;
for (const [dk, d] of Object.entries(D.dongs)) {
  for (const w of d.w) {
    const F = front(w), W = F.tmax - F.tmin;
    for (const row of w.u) {
      const f = row[0], y = (f === 1 ? d.b : d.b + d.ff + (f - 2) * 2.83) + 1.2;
      const months = [];
      for (let mi = 0; mi < 12; mi++) months.push(toHex(maskAt(mi, w.ap[0], y, w.ap[1], w.n)));
      out.units[dk + '-' + (f * 100 + w.l)] = months;
      // 동지 세대값
      const bits = maskAt(11, w.ap[0], y, w.ap[1], w.n), s = stats(bits), ok = (s.con >= 120 || s.tot >= 240) ? 1 : 0;
      const R = [];
      for (let i = 0; i < 5; i++) {
        const tc = -W / 3 + (2 * W / 3) * i / 4;
        const p = Math.abs(tc) < 1e-9 ? { x: w.ap[0], z: w.ap[1] } : wallAt(w, F, tc);
        if (p) R.push(stats(maskAt(11, p.x, y, p.z, w.n)));
      }
      const tt = R.map(a => a.tot), cc = R.map(a => a.con);
      if (row[1] !== s.tot || row[2] !== s.con) chg++;
      row[1] = s.tot; row[2] = s.con; row[3] = ok; row[4] = toHex(bits);
      row[8] = Math.min(...tt); row[9] = Math.max(...tt); row[10] = Math.min(...cc); row[11] = Math.max(...cc);
      row[12] = R.some(a => a.con >= 120 || a.tot >= 240) ? 1 : 0;
      nU++;
    }
  }
}
let okAll = 0, okaAll = 0;
for (const [dk, dd] of Object.entries(D.dongs)) { let n = 0, ok = 0, oka = 0; for (const w of dd.w) for (const r of w.u) { n++; ok += r[3]; oka += r[12]; } Object.assign(D.sum[dk], { n, ok, oka }); okAll += ok; okaAll += oka; }
console.log('units', nU, '동지 값 바뀐 세대', chg, '판례 기준 확보', okAll, '창 위치 따라 최대', okaAll, 'sec', ((Date.now() - t0) / 1000).toFixed(1));
console.log('동별', Object.entries(D.sum).map(([k, v]) => k + ':' + v.ok + '/' + v.oka + '(23보고서 ' + v.r23[0] + ')').join(' '));
fs.writeFileSync(outPath, JSON.stringify(out));
if (APPLY) { html[DI] = 'const D = ' + JSON.stringify(D) + ';'; fs.writeFileSync(htmlPath, html.join('\n')); console.log('index.html D 갱신'); }
