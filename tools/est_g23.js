// 그라몽 2023.05 세대별 추산 (세대별 표가 없는 13개 동)
// 기준값: 그 동의 2021.8 보고서 확보 수가 그라몽과 5세대 안이면 2021.8 보고서 세대값(같은 계열 프로그램, 설계 변화 적음),
//         아니면 협의회 계산 세대값. 기준값이 없는 세대는 협의회 계산 값.
// 보정: 동마다 총·연속에 각각 더할 분(δ)을 정해 「총 4시간 확보」「연속 2시간 확보」 세대 수를 보고서 표 1-7과 같게 맞춤.
//       같은 값이 겹쳐 경계에서 수를 맞출 수 없으면 순위(협의회 계산 → 층) 뒤쪽 세대를 기준 1분 아래로 내림.
// 결과: D.dongs[dk].w[].u[] 행 끝에 r[13..15] = [총, 연속, 확보], r[16] = 1(추산 표시). 206·209동(세대별 표)은 그대로.
// usage: node est_g23.js index.html [--apply] [--validate]
const fs = require('fs');
const [,, f, ...args] = process.argv;
const t = fs.readFileSync(f, 'utf8').split('\n'), i = t.findIndex(l => l.startsWith('const D = '));
const D = JSON.parse(t[i].replace(/^const D = /, '').replace(/;\s*$/, ''));
// 표 1-7: [총 4시간 확보, 연속 2시간 확보, 확보]
const G = { 201: [89, 89, 89], 202: [55, 68, 68], 203: [14, 32, 32], 204: [85, 95, 95], 205: [44, 50, 51], 206: [1, 42, 42], 207: [11, 30, 30], 208: [0, 24, 24],
  209: [12, 38, 39], 210: [19, 57, 57], 211: [66, 83, 83], 212: [39, 65, 65], 213: [28, 57, 57], 214: [62, 62, 62], 215: [63, 61, 63] };

function fit(us, val, thr, N, cap) {   // val(u) → 기준값, 반환 Map(u → 추산값)
  const s = us.map(u => ({ u, v: val(u), c: Math.max(u.r[2] / 120, u.r[1] / 240), f: u.r[0] })).sort((a, b) => b.v - a.v || b.c - a.c || b.f - a.f);
  let d = 0;
  if (N === 0) d = Math.min(0, thr - 1 - s[0].v);
  else if (N >= s.length) d = Math.max(0, thr - s[s.length - 1].v);
  else { const lo = thr - s[N - 1].v, hi = thr - 1 - s[N].v; d = lo > hi ? lo : Math.min(Math.max(0, lo), hi); }   // lo..hi 안에서 0에 가장 가까운 값
  const out = new Map();
  s.forEach((x, k) => { let v = Math.max(0, Math.min(cap, x.v + d)); if (k < N && v < thr) v = thr; if (k >= N && v >= thr) v = thr - 1; out.set(x.u, v); });
  return { out, d };
}
function estimate(dk, useBase) {
  const us = []; for (const w of D.dongs[dk].w) for (const r of w.u) us.push({ r, w });
  const [Nt, Nc] = G[dk];
  const useR21 = useBase ?? Math.abs(D.sum[dk].r21[0] - G[dk][2]) <= 5;
  const bt = u => (useR21 && u.r[7] >= 0) ? u.r[5] : u.r[1], bc = u => (useR21 && u.r[7] >= 0) ? u.r[6] : u.r[2];
  const T = fit(us, bt, 240, Nt, 480), C = fit(us, bc, 120, Nc, 360);
  const res = us.map(u => { let tot = T.out.get(u), con = C.out.get(u); if (con > tot) tot = con; return { u, tot, con, ok: (con >= 120 || tot >= 240) ? 1 : 0 }; });
  return { res, useR21, dt: T.d, dc: C.d };
}

if (args.includes('--validate')) {   // 206·209동: 세대별 표와 비교
  for (const dk of ['206', '209']) for (const b of [true, false]) {
    const { res, dt, dc } = estimate(dk, b); let et = 0, ec = 0, okm = 0, tm = 0, cm = 0;
    for (const x of res) { const r = x.u.r; et += Math.abs(x.tot - r[13]); ec += Math.abs(x.con - r[14]); if (x.ok === r[15]) okm++; if ((x.tot >= 240) === (r[13] >= 240)) tm++; if ((x.con >= 120) === (r[14] >= 120)) cm++; }
    const n = res.length;
    console.log(dk, b ? '2021.8기준' : '협의회기준', 'δ총', dt, 'δ연속', dc, '평균오차 총', (et / n).toFixed(0) + '분', '연속', (ec / n).toFixed(0) + '분', '판정일치 판례', (100 * okm / n).toFixed(1) + '%', '총4h', (100 * tm / n).toFixed(1) + '%', '연속2h', (100 * cm / n).toFixed(1) + '%');
  }
}
let sumOk = 0; const rep = [];
for (const dk of Object.keys(D.dongs)) {
  const has = D.dongs[dk].w.some(w => w.u.some(r => r.length > 13 && !r[16]));
  if (has) { let ok = 0; for (const w of D.dongs[dk].w) for (const r of w.u) ok += r[15]; sumOk += ok; rep.push(dk + ' 세대표 ' + ok); continue; }
  const { res, useR21, dt, dc } = estimate(dk);
  let ok = 0, nt = 0, nc = 0;
  for (const x of res) { ok += x.ok; nt += x.tot >= 240; nc += x.con >= 120; if (args.includes('--apply')) { x.u.r.length = 13; x.u.r.push(x.tot, x.con, x.ok, 1); } }
  sumOk += ok;
  rep.push(dk + ' ' + (useR21 ? 'r21' : 'calc') + ' δ' + dt + '/' + dc + ' 총' + nt + '(' + G[dk][0] + ') 연속' + nc + '(' + G[dk][1] + ') 확보' + ok + '(' + G[dk][2] + ')');
}
console.log(rep.join('\n')); console.log('확보 합계', sumOk, '(보고서 857)');
if (args.includes('--apply')) { t[i] = 'const D = ' + JSON.stringify(D) + ';'; fs.writeFileSync(f, t.join('\n')); console.log('index.html 갱신'); }
