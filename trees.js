// 조경 수목은 화면 표시용입니다. 미리 계산한 일조 데이터(sun_full.json·세대 판정)에는 나무 그림자가 반영되어 있지 않습니다.
// trees.js — low-poly trees for the 2BL site model. Positions read from G-016 지반층배치도 tree symbols (2팀장).
// Needs global THREE (r128) and window.SITE (published by index.html; 'site-ready' event).
(function(){
  'use strict';
  // [x(E), z(S), y(ground EL), symbol diameter m, kind] ; kind 0 = 소나무(spiky symbol), 1 = 낙엽 교목 군식(outline symbol),
  // 2 = 낙엽 가로수형 교목(shaded symbol), 3 = 대형 낙엽 녹음수(radial symbol). Species are not in G-016; forms are assumed. Pixel→world: x=-(v-1637.26)*0.17958, z=(u-1142.03)*0.17958.
  const T = [
    -30.6,-17,53.9,5,0,-29.8,60.8,53.9,4.8,0,-29.6,53.6,53.9,4.8,0,-29.5,-24.3,53.9,4.4,0,-29.4,-12.9,53.9,5,0,-29.2,57.1,53.9,5,0,-27.3,-21,53.9,4.6,0,-26.1,-15.8,53.9,5,0,-25.9,59.7,53.9,4.9,0,44,93.2,53.9,4.9,0,44.5,-5.1,53.9,5,0,45.1,86.7,53.9,4.8,0,45.4,-8.7,53.9,5,0,47.1,89.7,53.9,5,0,47.6,93.7,53.9,4.8,0,49.1,-4.4,53.9,5,0,49.7,12.3,53.9,4.7,0,50.5,91.2,53.9,4.9,0,52.1,9.6,53.9,5,0,53.2,-77.6,53.9,5,0,53.3,93.5,53.9,4.7,0,55.2,7.4,53.9,5,0,55.4,11.9,53.9,5,0,55.8,3.3,53.9,5,0,57,-80.5,53.9,5,0,57.3,-76.2,53.9,5,0,58.8,6.3,53.9,4.9,0,60.5,-80.7,53.9,4.8,0,61.7,131.4,49.9,4.9,0,62.9,-77.6,53.9,5,0,63.8,127.6,53.9,5,0,65.2,132.1,49,4.9,0,67.2,129,53.9,4.8,0,69.5,126.6,53.9,5,0,70.4,131.3,50.1,4.9,0,88.9,10.8,53.9,5,0,92.3,13.9,53.9,5,0,92.5,9.5,53.9,5,0,94.5,6.2,53.9,4.8,0,95.9,12.1,53.9,5,0,135.2,180.4,49,4.8,0,136.1,192.1,49,4.8,0,136.3,185.6,49,4.8,0,138.1,182.7,49,4.8,0,138.3,195.2,49,5,0,142.2,194,49,5,0,169.1,120.8,53.9,4.9,0,172.8,119.5,53.9,5,0,173.6,123.3,53.9,5,0,176.3,126.4,53.9,5,0,179.4,123.7,53.9,5,0,180.8,127.2,53.9,4.9,0,182.6,130.7,53.9,4.8,0,
    -15.4,180.7,49,3.1,1,-14.5,185.5,49,3.1,1,-14.1,188.8,49,3.1,1,-13.5,178.8,49,3.1,1,-12.6,183.5,49,3.1,1,-12.3,186.9,49,3.1,1,-12.2,190.8,49,3.1,1,-11.5,176.9,49,3.1,1,-11.4,168.4,49,3.1,1,-11.3,172.6,49,3.1,1,-10.6,181.6,49,3.1,1,-10.2,188.9,49,3.1,1,-9.5,174.8,49,3.1,1,-9.3,170.5,49,3.1,1,-8.8,179.7,49,3.1,1,-7.4,172.8,49,3.1,1,-6.7,177.6,49,3.1,1,-4.6,175.5,49,3.1,1,6.6,-20.9,53.9,3.1,1,8.6,-19,53.9,3.1,1,9.8,-24.1,53.9,3.1,1,10.4,-17.1,53.9,3.1,1,11.7,-26,53.9,3.1,1,11.8,-22.2,53.9,3.1,1,12.5,-15,53.9,3.1,1,13.6,-24,53.9,3.1,1,13.6,-20.3,53.9,3.1,1,14,20.3,53.9,3.1,1,14.1,24.6,53.9,3.1,1,14.3,-13.2,53.9,3.1,1,15.5,-28.8,53.9,3.1,1,15.5,-22.2,53.9,3.1,1,15.8,-18.2,53.9,3.1,1,16.1,18.2,53.9,3.1,1,16.2,22.5,53.9,3.1,1,16.4,26.8,53.9,3.1,1,16.5,-11,53.9,3.1,1,17.4,-26.8,53.9,3.1,1,17.6,-20,53.9,3.1,1,17.6,-16.3,53.9,3.1,1,18.4,20.4,53.9,3.1,1,18.5,24.8,53.9,3.4,1,18.6,-8.9,53.9,3.1,1,19.3,-25,53.9,3.1,1,19.5,-18.2,53.9,3.1,1,19.7,-14.3,53.9,3.1,1,20.2,14.1,53.9,3.1,1,20.6,-6.9,53.9,3.1,1,20.6,22.6,53.9,3.1,1,20.7,27,53.9,3.1,1,21.4,-22.9,53.9,3.1,1,21.6,-16.1,53.9,3.1,1,21.8,-12.2,53.9,3.1,1,22.2,12,53.9,3.1,1,22.4,16.3,53.9,3.1,1,22.9,24.9,53.9,3.1,1,22.9,29.3,53.9,3.4,1,24.3,10,53.9,3.1,1,24.5,14.3,53.9,3.1,1,24.6,18.6,53.9,3.1,1,25.1,27.1,53.9,3.1,1,25.2,31.5,53.9,3.1,1,25.4,35.8,53.9,3.1,1,26.4,7.9,53.9,3.4,1,26.5,12.2,53.9,3.1,1,26.7,16.5,53.9,3.1,1,26.9,20.8,53.9,3.1,1,27.3,29.4,53.9,3.1,1,27.4,33.8,53.9,3.1,1,28.6,10.1,53.9,3.1,1,28.8,14.5,53.9,3.1,1,29,18.8,53.9,3.1,1,29.1,23.1,53.9,3.1,1,29.6,31.6,53.9,3.1,1,30.8,12.4,53.9,3.4,1,31,16.7,53.9,3.4,1,31.2,21,53.9,3.1,1,31.4,25.3,53.9,3.1,1,33.1,14.6,53.9,3.1,1,33.3,18.9,53.9,3.1,1,33.4,23.3,53.9,3.1,1,35.3,16.9,53.9,3.4,1,35.5,21.2,53.9,3.1,1,37.6,19.1,53.9,3.1,1,101,134.2,50.3,3.1,1,103.1,132.1,53.7,3.1,1,105.1,130,53.9,3.1,1,107.2,128,53.9,3.1,1,109.3,125.9,53.9,3.1,1,111.4,123.8,53.9,3.1,1,111.5,128,53.9,3.1,1,113.5,121.7,53.9,3.4,1,113.5,126,53.9,3.1,1,115.5,119.6,53.9,3.1,1,115.6,123.8,53.9,3.4,1,117.3,139.4,49,3.1,1,117.7,117.5,53.9,3.1,1,117.7,121.7,53.9,3.1,1,119.4,137.3,49,3.1,1,119.8,119.7,53.9,3.1,1,121.4,135.2,49,3.1,1,123.6,133.2,53,3.1,1,125.7,131.1,53.9,3.1,1,127.7,129,53.9,3.1,1,
    -30.5,-21.2,53.9,3.1,2,-8.1,125.4,53.9,4.6,2,-6.1,112.4,53.9,3.4,2,-4.9,127,52.2,3.1,2,-3.8,114.7,53.9,3.4,2,-3.5,129.9,49,3.9,2,0.1,22,53.9,3.1,2,1,65.5,53.9,4.2,2,1.1,134.1,49,3.1,2,2.1,72.8,53.9,3.4,2,2.3,120.8,53.9,3.1,2,4.1,25.9,53.9,3.1,2,4.6,75.4,53.9,3.4,2,5.9,124.4,53.9,3.4,2,7.1,59.3,53.9,4.3,2,7.8,14.4,53.9,3.1,2,9.3,31.2,53.9,3.1,2,9.7,80.4,53.9,3.1,2,10,57.2,53.9,3.1,2,11.3,10.2,53.9,4.5,2,11.4,134.3,49,3.1,2,11.5,33.4,53.9,3.1,2,12.6,54.6,53.9,3.1,2,12.9,-75.1,53.9,3.4,2,14,7.4,53.9,4.6,2,14.3,86.4,53.9,4,2,17.1,5.1,53.9,3.1,2,17.6,-79.5,53.9,3.4,2,18.8,48.3,53.9,3.1,2,19.2,134.1,49,3.4,2,19.7,-81.9,53.9,3.1,2,19.9,41.8,53.9,3.4,2,21.7,-0.6,53.9,3.1,2,21.8,-47.4,53.9,3.1,2,22,-51.6,53.9,3.1,2,22,-48.3,53.9,3.4,2,22.7,134.1,49,3.1,2,25.2,-87.4,53.9,3.1,2,25.2,-86.3,53.9,3.4,2,26.8,146.6,49,4.1,2,27.4,137.5,49,3.1,2,28.9,99.6,53.9,3.4,2,29.7,125.2,53.9,3.1,2,30.1,-58.1,53.9,4.3,2,30.1,-25.9,53.9,4.2,2,30.1,-1.9,53.9,3.9,2,30.6,101.3,53.9,3.1,2,30.9,-8.2,53.9,3.1,2,30.9,2,53.9,3.1,2,31.2,-61.8,53.9,3.4,2,31.2,-52.1,53.9,3.4,2,31.2,-32.9,53.9,3.1,2,31.2,-29.5,53.9,3.4,2,31.2,-9.2,53.9,3.4,2,31.2,1.1,53.9,3.1,2,31.4,102,53.9,3.1,2,35.3,152.7,49,4.5,2,38.5,150.2,49,3.1,2,41.9,145.3,49,3.4,2,43.1,103.4,53.9,3.1,2,47.9,141.5,49,3.1,2,48.7,103.4,53.9,3.1,2,49.2,141.7,49,3.1,2,52.8,141.7,49,3.1,2,55.3,103.8,53.9,4.1,2,58.1,141.8,49,3.1,2,64.9,97.1,53.9,3.1,2,65.5,110.8,53.9,4.6,2,67.2,99.5,53.9,3.1,2,67.5,98.6,53.9,3.4,2,67.5,142,49,3.4,2,68.8,112.5,53.9,3.1,2,74.4,141.8,49,3.1,2,74.6,105.3,53.9,3.1,2,75.9,119.2,53.9,3.1,2,77.6,142.8,49,3.1,2,77.9,141.9,49,3.4,2,80,110.4,53.9,3.4,2,81.4,124.7,53.9,3.1,2,81.5,113.4,53.9,3.9,2,82.7,144.1,49,3.1,2,82.8,131.9,49.2,3.1,2,83.1,130.9,50.8,3.4,2,83.9,127,53.9,3.1,2,87.1,119.1,53.9,4.1,2,88,149.3,49,3.1,2,88.2,136.4,49,3.1,2,89.2,138.6,49,3.1,2,89.3,152.2,49,3.9,2,90.5,138.8,49,3.4,2,92.9,155.5,49,4.1,2,95.6,145.2,49,3.1,2,95.9,144.2,49,3.4,2,96.7,190.4,49,4.4,2,99.3,187.8,49,4.6,2,99.4,198,49,3.4,2,102.3,148.6,49,4.4,2,102.7,185.3,49,3.4,2,106.4,148.1,49,3.4,2,106.7,206.9,49,4.2,2,108.2,157.8,49,3.1,2,108.4,179.8,49,3.1,2,110.1,208.8,49,3.4,2,113.8,173.7,49,4.3,2,116.3,214.4,49,3.4,2,116.4,171.6,49,4.3,2,116.7,213.9,49,3.4,2,121.4,164.8,49,3.4,2,124.1,153.1,49,3.1,2,128.5,215.1,49,3.4,2,129.3,215.9,49,3.1,2,130.7,159.7,49,3.4,2,132.4,216.8,49,3.1,2,132.6,215.8,49,3.1,2,133.1,162.1,49,3.4,2,135.3,165.4,49,3.1,2,135.5,164.5,49,3.4,2,142.8,171.7,49,3.1,2,144.2,208.7,49,3.4,2,148,176.9,49,3.1,2,149.1,204.6,49,3.1,2,149.4,203.6,49,3.4,2,152.2,181.2,49,3.1,2,160.4,194.7,49,3.4,2,163.6,193.4,49,3.4,2,
    17.6,-59.7,53.9,9.6,3,37.7,43.6,53.9,9.7,3
  ];

  function init(SITE){
    if (!SITE || SITE.__trees) return; SITE.__trees = true;
    const THREE = SITE.THREE || window.THREE;
    const root = document.documentElement;
    const lin = hex => new THREE.Color(hex).convertSRGBToLinear();

    // ---------- ground height: same bilinear split as the page's terrain mesh, embedded EL as fallback
    let groundAt = null;
    try {
      const G = SITE.data && SITE.data.grid;
      if (G && G.h){
        const bin = atob(G.h), u8 = new Uint8Array(bin.length); for (let i=0;i<bin.length;i++) u8[i] = bin.charCodeAt(i);
        const GH = new Int16Array(u8.buffer);
        groundAt = (x, z)=>{
          const fj = (x - G.x0)/G.dx, fi = (z - G.z0)/G.dx, j = Math.floor(fj), i = Math.floor(fi);
          if (i < 0 || j < 0 || i >= G.nz-1 || j >= G.nx-1) return null;
          const tx = fj - j, tz = fi - i, h = (a,b)=> GH[a*G.nx+b]/10;
          const h00 = h(i,j), h01 = h(i,j+1), h10 = h(i+1,j), h11 = h(i+1,j+1);
          return tz >= tx ? h00 + tz*(h10-h00) + tx*(h11-h10) : h00 + tx*(h01-h00) + tz*(h11-h01);
        };
      }
    } catch(e){ groundAt = null; }

    // ---------- tiny geometry kit (no BufferGeometryUtils in the page)
    const M4 = THREE.Matrix4, V3 = THREE.Vector3, Q = THREE.Quaternion, E = THREE.Euler;
    const mtx = (p, r, s)=> new M4().compose(new V3(p[0],p[1],p[2]), new Q().setFromEuler(new E(r[0],r[1],r[2])), new V3(s[0],s[1],s[2]));
    function merge(parts){
      const pos = [];
      parts.forEach(([g, m])=>{ const n = g.index ? g.toNonIndexed() : g; n.applyMatrix4(m); pos.push(n.attributes.position.array); });
      const len = pos.reduce((s,a)=> s+a.length, 0), P = new Float32Array(len); let o = 0;
      pos.forEach(a=>{ P.set(a, o); o += a.length; });
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.computeVertexNormals();
      return g;
    }
    // a limb from point a to point b (unit-height tree space), radius r0 -> r1
    function limb(a, b, r0, r1, seg){
      const d = new V3(b[0]-a[0], b[1]-a[1], b[2]-a[2]), L = d.length();
      const g = new THREE.CylinderGeometry(r1, r0, L, seg||5, 1, true);
      const q = new Q().setFromUnitVectors(new V3(0,1,0), d.clone().normalize());
      return [g, new M4().compose(new V3(a[0]+d.x/2, a[1]+d.y/2, a[2]+d.z/2), q, new V3(1,1,1))];
    }
    let seed = 20261222;
    const rnd = ()=>{ seed = (seed + 0x6D2B79F5) | 0; let t = seed; t = Math.imul(t ^ t>>>15, t | 1); t ^= t + Math.imul(t ^ t>>>7, t | 61); return ((t ^ t>>>14) >>> 0) / 4294967296; };

    // Tree space: height 1 (y), crown diameter 1 (x,z). Instances scale by (D, H, D).
    // 소나무: bent reddish trunk + flat layered needle clumps
    function pine(v){
      const lean = v ? [0.10, 0.34, -0.05] : [-0.08, 0.38, 0.07], top = v ? [-0.02, 0.62, 0.06] : [0.05, 0.66, -0.04];
      const trunk = merge([limb([0,0,0], lean, 0.045, 0.034, 6), limb(lean, top, 0.034, 0.02, 6),
        limb([lean[0]*0.8, lean[1]*0.9, lean[2]*0.8], [lean[0]+0.22*(v?-1:1), 0.58, lean[2]+0.12], 0.018, 0.01, 4)]);
      // flat, layered needle pads (umbrella-like 소나무 crown), [x, y, z, radius, thickness]
      const cl = v ? [[ 0.00,0.92, 0.03,0.34,0.07],[-0.17,0.80,-0.09,0.27,0.06],[0.19,0.74,0.10,0.25,0.06],[0.05,0.66,-0.16,0.21,0.05],[0.10,1.00,-0.06,0.18,0.05]]
                   : [[-0.02,0.93,-0.02,0.36,0.07],[0.18,0.80,0.09,0.26,0.06],[-0.19,0.73,0.11,0.24,0.06],[-0.08,0.66,-0.17,0.20,0.05],[0.04,1.00,0.08,0.17,0.05]];
      const crown = merge(cl.map(([x,y,z,r,h], i)=> [new THREE.IcosahedronGeometry(1, 1), mtx([x,y,z],[0.08*(i%2?1:-1), i*1.3, 0.1*(i%3-1)],[r*1.45, h*1.25, r*1.3])]));
      return {wood:trunk, crown};
    }
    // 낙엽수 (동지 = 잎 없음): trunk, primary and secondary limbs, faint twig-mass shell.
    // v=0 upright vase form (outline-symbol groves), v=1 broader rounded form (shaded-symbol street trees, large feature trees)
    function bare(v){
      const R = v ? 0.40 : 0.30, Y = v ? 0.74 : 0.84, fork = v ? 0.36 : 0.40;
      const parts = [limb([0,0,0], [0,fork+0.06,0], 0.035, 0.026, 6)];
      const n = v ? 6 : 5;
      for (let i=0;i<n;i++){
        const a = (i/n)*Math.PI*2 + (v ? 0.4 : 0), y0 = fork - 0.04 + (i%3)*0.05;
        const ex = Math.cos(a)*R, ez = Math.sin(a)*R, ey = Y + ((i*37)%5)*0.035;
        const mid = [Math.cos(a)*R*0.5, (y0+ey)/2 + 0.02, Math.sin(a)*R*0.5];
        parts.push(limb([0,y0,0], mid, 0.02, 0.013, 4), limb(mid, [ex, ey, ez], 0.013, 0.004, 4));
        const a2 = a + 0.55;
        parts.push(limb(mid, [Math.cos(a2)*(R+0.06), ey - 0.12, Math.sin(a2)*(R+0.06)], 0.009, 0.003, 3));
      }
      parts.push(limb([0,fork+0.06,0], [0.02, 0.95, -0.02], 0.022, 0.006, 4));
      const shell = merge([[new THREE.IcosahedronGeometry(1, 1), mtx([0, v ? 0.66 : 0.70, 0],[0,v,0], v ? [0.52,0.27,0.52] : [0.42,0.31,0.42])]]);
      return {wood:merge(parts), shell};
    }

    // ---------- materials (theme-aware)
    const PAL = {
      light:{pine:'#2F5236', pineBark:'#8B5B3E', wood:'#6F6157', twig:'#7D6A5C', twigOp:0.42},
      dark: {pine:'#365D3D', pineBark:'#93654A', wood:'#7C6D62', twig:'#8A786A', twigOp:0.40}
    };
    const std = o=> new THREE.MeshStandardMaterial(Object.assign({roughness:0.95, metalness:0, flatShading:true}, o));
    const MAT = {
      pine: std({}), pineBark: std({}), wood: std({}),
      twig: std({transparent:true, depthWrite:false})
    };
    function isDark(){
      const v = getComputedStyle(root).getPropertyValue('--scene-bg').trim();
      if (!v) return root.getAttribute('data-theme') === 'dark';
      const c = new THREE.Color(v); return (0.2126*c.r + 0.7152*c.g + 0.0722*c.b) < 0.35;
    }
    function applyTheme(){
      const P = isDark() ? PAL.dark : PAL.light;
      MAT.pine.color.copy(lin(P.pine)); MAT.pineBark.color.copy(lin(P.pineBark)); MAT.wood.color.copy(lin(P.wood));
      MAT.twig.color.copy(lin(P.twig)); MAT.twig.opacity = P.twigOp;
      SITE.requestRender && SITE.requestRender();
    }

    // ---------- instances
    const group = new THREE.Group(); group.name = 'trees';
    const SH = {pine:[pine(0), pine(1)], bare:[bare(0), bare(1)]};
    const buckets = {};  // key -> [matrices, tints]
    const put = (key, m, tint)=>{ (buckets[key] = buckets[key] || {m:[], c:[]}); buckets[key].m.push(m); buckets[key].c.push(tint); };
    let placed = 0;
    for (let i=0;i<T.length;i+=5){
      const x = T[i], z = T[i+1], d = T[i+3], k = T[i+4];
      let y = groundAt ? groundAt(x, z) : null; if (y === null || !isFinite(y)) y = T[i+2];
      const r1 = rnd(), r2 = rnd(), r3 = rnd(), r4 = rnd();
      const rot = r1*Math.PI*2, s = 0.9 + r2*0.22;
      let D, H, key;
      if (k === 0){ D = d*1.05*s; H = Math.min(11, Math.max(6.5, 3.2 + d*1.35))*(0.9 + r3*0.2); key = 'pine' + (r4 < 0.5 ? 0 : 1); }
      else if (k === 1){ D = d*1.1*s; H = Math.min(9.5, Math.max(6, d*2.4))*(0.88 + r3*0.24); key = 'bare0'; }
      else if (k === 2){ D = d*1.1*s; H = Math.min(9, Math.max(6, d*2.2))*(0.88 + r3*0.24); key = 'bare1'; }
      else { D = d*1.05; H = 11.5 + r3*1.5; key = 'bare1'; }
      const m = mtx([x, y - 0.12, z], [0, rot, 0], [D, H, D]);
      put(key, m, 0.86 + rnd()*0.24); placed++;
    }
    const meshes = [];
    function inst(geo, mat, B, opt){
      const im = new THREE.InstancedMesh(geo, mat, B.m.length);
      const c = new THREE.Color();
      B.m.forEach((m, j)=>{ im.setMatrixAt(j, m); im.setColorAt(j, c.setRGB(B.c[j], B.c[j]*(opt.warm ? 0.98 : 1.0), B.c[j]*(opt.warm ? 0.95 : 1.0))); });
      im.instanceMatrix.needsUpdate = true; if (im.instanceColor) im.instanceColor.needsUpdate = true;
      im.castShadow = opt.cast !== false; im.receiveShadow = true;
      im.frustumCulled = false;          // instances spread over the site; base geometry is unit-sized
      im.userData.mat = mat; im.renderOrder = opt.order || 0;
      group.add(im); meshes.push(im); return im;
    }
    Object.keys(buckets).forEach(key=>{
      const B = buckets[key], v = +key.slice(-1);
      if (key.startsWith('pine')){ inst(SH.pine[v].wood, MAT.pineBark, B, {warm:true}); inst(SH.pine[v].crown, MAT.pine, B, {}); }
      else { inst(SH.bare[v].wood, MAT.wood, B, {warm:true}); inst(SH.bare[v].shell, MAT.twig, B, {cast:false, order:2}); }
    });

    // ---------- focus view (index.html 'site-focus'): trees dim like the buildings, shadows stay (1팀장 수정)
    const dimCache = new Map();
    function dimOf(m){
      const f = SITE.focus && SITE.focus.dimMaterial; if (!f) return m;
      if (!dimCache.has(m)) dimCache.set(m, f(m)); return dimCache.get(m);
    }
    function setIsolate(on){
      meshes.forEach(im=>{ im.material = on ? dimOf(im.userData.mat) : im.userData.mat; });
      if (!on){ dimCache.forEach(d=> d.dispose()); dimCache.clear(); }
      SITE.requestRender && SITE.requestRender();
    }

    (SITE.scene || group.parent).add(group);
    if (SITE.groups && !SITE.groups.trees) SITE.groups.trees = group;
    applyTheme();
    setIsolate(!!(SITE.focus && SITE.focus.active));
    window.addEventListener('site-focus', e=> setIsolate(!!(e.detail && e.detail.active)));
    const mq = window.matchMedia ? window.matchMedia('(prefers-color-scheme: dark)') : null;
    if (mq) (mq.addEventListener ? mq.addEventListener('change', applyTheme) : mq.addListener(applyTheme));
    new MutationObserver(applyTheme).observe(root, {attributes:true, attributeFilter:['data-theme', 'class']});
    window.__trees = {count: placed, group, setIsolate};
    SITE.requestRender && SITE.requestRender();
  }

  if (window.SITE) init(window.SITE);
  else window.addEventListener('site-ready', ()=> init(window.SITE), {once:true});
})();
