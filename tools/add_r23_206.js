// 그라몽 2023.5 일조장해보고서 (그림 1-7) "206-1,2,3"의 일조시간표 → D 206동 세대값 r[13..15] = [총, 연속, 확보]
// 보고서 열1 = 페이지 3라인, 열2 = 2라인, 열3 = 1라인 (209동과 같은 순서). 보고서 행 1~24 = 페이지 2~25층 순서.
// 분 단위 반올림 (209동과 같음). usage: node add_r23_206.js index.html
const fs = require('fs');
const f = process.argv[2], t = fs.readFileSync(f, 'utf8').split('\n'), i = t.findIndex(l => l.startsWith('const D = '));
const D = JSON.parse(t[i].replace(/^const D = /, '').replace(/;\s*$/, ''));
const m = s => { const [h, mi, se] = s.split(':').map(Number); return Math.round(h * 60 + mi + se / 60); };
const rep = {   // 행 → [총, 연속, 확보]
  1: {}, 2: {}, 3: {} };
// 열1 → 3라인
const c1 = ['1:12:14 0:45:22', '1:12:14 0:45:22', '1:19:31 0:45:22', '1:39:15 0:45:22', '1:54:35 0:53:13', '2:14:36 1:12:45'];
for (let r = 1; r <= 24; r++) { const s = r <= 6 ? c1[r - 1] : (r === 24 ? '2:32:41 2:14:21' : '2:28:06 2:14:21'); const [a, b] = s.split(' ').map(m); rep[3][r] = [a, b, r >= 7 ? 1 : 0]; }
// 열2 → 2라인
const c2 = ['0:19:07 0:09:31', '0:19:07 0:09:31', '0:24:12 0:09:31', '0:32:55 0:13:48', '0:38:35 0:19:28', '0:38:35 0:19:28', '0:44:20 0:23:09', '1:03:33 0:32:45', '1:23:00 0:37:54', '1:45:42 0:39:16'];
for (let r = 1; r <= 24; r++) { const s = r <= 10 ? c2[r - 1] : '1:55:08 1:05:49'; const [a, b] = s.split(' ').map(m); rep[2][r] = [a, b, 0]; }
// 열3 → 1라인
for (let r = 1; r <= 24; r++) { const s = r === 24 ? '4:08:57 2:23:46' : '3:23:46 2:23:46'; const [a, b] = s.split(' ').map(m); rep[1][r] = [a, b, 1]; }
let n = 0, ok = 0;
for (const w of D.dongs['206'].w) {
  const fl = w.u.map(r => r[0]).sort((a, b) => a - b);
  if (fl.length !== 24) throw new Error('206 L' + w.l + ' floors ' + fl.length);
  for (const row of w.u) { const k = fl.indexOf(row[0]) + 1; const v = rep[w.l][k]; row.length = 13; row.push(...v); n++; ok += v[2]; }
}
t[i] = 'const D = ' + JSON.stringify(D) + ';'; fs.writeFileSync(f, t.join('\n'));
console.log('206 세대', n, '그라몽 확보', ok, '(보고서 표 1-7: 42)');
