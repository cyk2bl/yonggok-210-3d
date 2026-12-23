/* real.js — 2BL 실사 화면 (three r128 전역 THREE, window.SITE 훅)
 * 건물 크기·세대·해 위치는 기존 모형을 그대로 쓰고, 재질·지형·나무·하늘·빛 계산만 실사로 바꿉니다.
 * - 바닥: 토목도면 계획고(1.5 m 격자)와 조경·토목도면 도로·인도·녹지·차선으로 구운 그림 (tex/real)
 * - 외벽: 드론 영상·사진에서 본 색과 구성을 참고해 셰이더와 입체 부재로 표현 (창 위치는 세대 평면과 정확히 같지 않음)
 * - 멈추면 해·하늘빛을 여러 번 겹쳐 그려 부드러운 그림자와 간접광을 만듭니다
 * - 옥탑·옥상 난간·바깥 추정 건물은 2블럭에 그림자를 드리우지 않습니다 (일조 계산 모형과 같게)
 * - 화면은 버튼 하나로 바뀜: 실사 끔(2블럭만, 주변은 안 보여도 그림자는 유지) → 실사 켬(real_around.js의 주변까지) → 야간 경관조명 → 드론샷(2블럭 둘레)
 */
(function () {
  'use strict';
  var qs = new URLSearchParams(location.search);
  function start(S) {
    if (!S || !S.scene || S.__real) return; S.__real = true;
    var T = S.THREE, scene = S.scene, camera = S.camera, renderer = S.renderer, D = S.data, gl = renderer.getContext();
    var phone = (window.matchMedia && matchMedia('(pointer:coarse)').matches) || renderer.capabilities.maxTextureSize < 8192 || qs.has('phone');
    var REAL = window.REAL = { on: false, ready: false, n: 0, phone: phone, err: null }, dead = qs.get('real') === '0', around = qs.has('around'), AR = null, busy = '', night = false, month = 11, want = false;
    var okGL = renderer.capabilities.isWebGL2 && !!renderer.extensions.get('EXT_color_buffer_float');
    var FR = phone ? 48 : 128, SM = phone ? 2048 : 4096, SKM = phone ? 1024 : 2048;

    // ---------- 공통 유니폼과 재질 덧대기
    var U = { uEnvD: { value: 1 }, uHaze: { value: new T.Color(.7, .77, .85) }, uHazeD: { value: .00040 }, uSun: { value: new T.Vector3(0, 1, 0) }, uNight: { value: 0 }, uGreen: { value: 0 }, uWet: { value: 0 }, uSkyL: { value: 1 }, uCut: { value: new T.Vector4(0, 0, 0, 0) }, uJ: { value: 0 }, uSolo: { value: 0 }, uLamp: { value: 0 }, tNi: { value: null }, tNo: { value: null }, tNs: { value: null } };
    var LM_CHUNK = T.ShaderChunk.lights_fragment_maps.replace('iblIrradiance += getLightProbeIndirectIrradiance', 'iblIrradiance += uEnvD * getLightProbeIndirectIrradiance');
    var COMMON = 'uniform float uEnvD, uHazeD, uNight, uGreen, uJ, uSolo, uLamp; uniform vec3 uHaze, uSun; uniform vec4 uCut; uniform sampler2D tNi, tNo, tNs;\n' +
      'float h11(float p){ p=fract(p*.1031); p*=p+33.33; p*=p+p; return fract(p); }\n' +
      'float h21(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }\n' +
      'float vn(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y); }\n' +
      'float bx(float x,float a,float b,float w){ return clamp((min(x+w,b)-max(x-w,a))/(2.*w),0.,1.); }\n' +
      // 밤: 빛 지도(rgb=바닥에 닿는 등불, a=땅 높이)와 단지 안쪽 여부, 이웃 창 불빛
      'float nOwn=0.; vec4 nL(vec2 p){ vec2 a=(p-vec2(-150.,-165.))/vec2(441.,468.); vec4 n=vec4(0.); if(a.x>.002&&a.x<.998&&a.y>.002&&a.y<.998){ nOwn=smoothstep(.88,1.,texture2D(tNs,a).r); n=texture2D(tNi,a); } else { nOwn=0.; n=texture2D(tNo,(p-vec2(-1008.,-1056.))/vec2(2112.,2016.)); } return n; }\n' +
      'vec3 nE(vec3 dc,vec3 wp,float fall){ if(uLamp<.5) return vec3(0.); vec4 n=nL(wp.xz); float h=max(0.,wp.y-n.a-1.4); return dc*(n.rgb*exp(-h/fall)*.52+nOwn*vec3(.036,.0315,.0275)*(.75+.95*exp(-h/22.))); }\n' +
      'vec3 wO(vec2 id,float p){ id=floor(id*16.+.5)*.173; if(h21(id+2.)<1.-p) return vec3(0.); float c=h21(id+6.); return (c<.60?vec3(.90,1.,.86):c<.84?vec3(.76,.90,1.):vec3(1.,.76,.44))*(.22+.95*pow(h21(id+9.),1.7)); }\n' +
      'float pI(float t,float k){ return floor(t)*k+min(fract(t),k); }\n' +
      'float pulse(float x,float p,float d,float w){ float a=(x-w)/p,b=(x+w)/p,k=d/p; return clamp((pI(b,k)-pI(a,k))/(b-a),0.,1.); }\n';
    function patch(m, key, opt) {
      opt = opt || {};
      m.onBeforeCompile = function (s) {
        Object.keys(U).forEach(function (k) { s.uniforms[k] = U[k]; }); if (opt.uniforms) Object.keys(opt.uniforms).forEach(function (k) { s.uniforms[k] = opt.uniforms[k]; });
        s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWp;' + (opt.vpars || '')).replace('#include <fog_vertex>', '#include <fog_vertex>\n{ vec4 wq = vec4(transformed,1.);\n#ifdef USE_INSTANCING\n wq = instanceMatrix*wq;\n#endif\n vWp = (modelMatrix*wq).xyz; }' + (opt.vmain || '')); if (opt.vbeg) s.vertexShader = s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n' + opt.vbeg);
        var f = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vWp;\n' + COMMON + (opt.fpars || '')).replace('#include <lights_fragment_maps>', LM_CHUNK)
          .replace('#include <fog_fragment>', '#include <fog_fragment>\n{ float dz=length(cameraPosition-vWp); float hz=1.-exp(-pow(dz*uHazeD,1.35)); gl_FragColor.rgb=mix(gl_FragColor.rgb,uHaze,hz); }');
        // 세대 포커스: 카메라와 고른 세대 사이를 가리는 것만 비쳐 보이게, 나머지는 살짝 흐리게
        if (key !== 'ground' && key !== 'hill') f = f.replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\n if(uCut.w>0.){ vec3 ca=uCut.xyz-cameraPosition; float cl=length(ca); ca/=cl; vec3 cp=vWp-cameraPosition; float ct=dot(cp,ca), cr=length(cp-ca*ct), ra=30.*mix(.25,1.,clamp(ct/cl,0.,1.)); float ck=(1.-smoothstep(ra*.65,ra,cr))*(1.-smoothstep(cl-uCut.w-6.,cl-uCut.w,ct)); if(h21(gl_FragCoord.xy+vec2(uJ*17.3,uJ*5.9))<ck*.93) discard; }');
        f = f.replace('#include <fog_fragment>', '#include <fog_fragment>\n if(uCut.w>0.) gl_FragColor.rgb=mix(gl_FragColor.rgb,vec3(dot(gl_FragColor.rgb,vec3(.2126,.7152,.0722))),.45)*.78;');
        var sp = key === 'leaf' ? .1 : key === 'wood' || key === 'blob' ? .25 : key === 'ground' || key === 'hill' ? .45 : 0; if (sp) f = f.replace('#include <aomap_fragment>', '#include <aomap_fragment>\n reflectedLight.directSpecular*=' + sp.toFixed(2) + '; reflectedLight.indirectSpecular*=' + sp.toFixed(2) + ';'); // 역광에서 잎이 하얗게 뜨지 않게
        if (key === 'leaf') f = f.replace('#include <map_fragment>', '#include <map_fragment>\n{ vec2 lq=fwidth(vUv)*' + (opt.size || 256) + '.; float lod=max(0.,log2(max(lq.x,lq.y))); diffuseColor.a*=1.+lod*.32; }')
          .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\n normal=normalize(vNormal); geometryNormal=normal;')
          .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n{ vec3 vd=normalize(cameraPosition-vWp); float bk=pow(clamp(dot(-vd,uSun),0.,1.),3.); diffuseColor.rgb*=1.+bk*.6; }');
        if (opt.map) f = f.replace('#include <map_fragment>', opt.map); if (opt.color) f = f.replace('#include <color_fragment>', opt.color);
        if (opt.rough) f = f.replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n' + opt.rough); if (opt.metal) f = f.replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\n' + opt.metal);
        if (opt.normal) f = f.replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n' + opt.normal); if (opt.emis) f = f.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n' + opt.emis);
        if (key !== 'ground' && key !== 'hill') f = f.replace('#include <lights_physical_fragment>', 'if(uNight>.5){ vec3 ne=nE(diffuseColor.rgb,vWp,' + (key === 'leaf' || key === 'wood' ? '4.5' : '3.2') + ')' + (key === 'roof' || key === 'sol' ? '*.45' : '') + ';' + (key === 'leaf' || key === 'blob' ? ' ne=mix(vec3(dot(ne,vec3(.35,.55,.1)))*vec3(.95,1.,.62),ne,.42)*1.3;' : '') + ' totalEmissiveRadiance+=ne; diffuseColor.rgb*=mix(.42,.8,nOwn); }\n#include <lights_physical_fragment>');
        s.fragmentShader = f;
      };
      m.customProgramCacheKey = function () { return 'real-' + key; }; m.userData.real = true; return m;
    }
    function L3(h) { var c = new T.Color(h).convertSRGBToLinear(); return 'vec3(' + c.r.toFixed(4) + ',' + c.g.toFixed(4) + ',' + c.b.toFixed(4) + ')'; }
    function LA(h) { var c = new T.Color(h).convertSRGBToLinear(); return [c.r, c.g, c.b]; }
    var tints = '#if defined(USE_COLOR)\n float tk = 1.-step(2.94, dot(vColor,vec3(1.))); vec3 tv = vColor;\n#else\n float tk=0.; vec3 tv=vec3(1.);\n#endif\n';

    // ---------- 외벽 셰이더: aE = (변 위 거리, 변 길이, 종류, 난수), aF = (맨 위 높이, 색 조)
    var FAC = {
      vpars: 'attribute vec4 aE; attribute vec2 aF; varying vec4 vE; varying vec2 vF; varying vec2 vQ;', vmain: '\n vE=aE; vF=aF; vQ=uv;',
      fpars: 'varying vec4 vE; varying vec2 vF; varying vec2 vQ; float gGl=0., gFr=0.; vec2 gId=vec2(0.), gWi=vec2(0.); vec3 gW=vec3(0.);\n',
      map: '', color: tints +
        '{ float u=vE.x,L=vE.y,ty=floor(vE.z+.5),v=vQ.y; float wu=max(fwidth(vQ.x)*.5,1e-4),wv=max(fwidth(v)*.5,1e-4);\n' +
        ' float fl=floor(v/2.83+1e-4), fy=v-fl*2.83; float base=1.-smoothstep(5.66-wv,5.66+wv,v);\n' +
        ' vec3 white=' + L3('#d8d9d7') + ', gray=' + L3('#7d848b') + ', dark=' + L3('#3d434a') + ', brown=' + L3('#86655b') + ', stone=' + L3('#776d65') + ', fr=' + L3('#2c3136') + ';\n' +
        ' vec3 w=white; float win=0., mul=0.; float rail=0.;\n' +
        ' if(ty>.5&&ty<2.5){ w = vF.y>.5 ? brown : dark; if(ty>1.5 && vF.y<.5) w=mix(gray,dark,.55); float x=u,W=L;\n' +
        '  if(ty<1.5){ if(L>4.4){ float sp=L*.6; if(vE.w>.5) sp=L*.4; if(u<sp){W=sp;}else{x=u-sp;W=L-sp;gId.y=1.;} } }\n' +
        '  else { float n=max(1.,floor(L/2.7)); W=L/n; gId.y=floor(u/W); x=u-gId.y*W; }\n' +
        '  bool big=ty<1.5&&W>2.9; float a=ty<1.5?.3:W*.5-.68, b=ty<1.5?W-.3:W*.5+.68, y0=big?.3:.92, y1=big?2.46:2.3;\n' +
        '  win=bx(x,a,b,wu)*bx(fy,y0,y1,wv); float n=big?3.:2., pw=(b-a)/n; float e=.045;\n' +
        '  mul=win*clamp(1.-(1.-pulse(x-a+e,pw,2.*e,wu))*bx(fy,y0+e,y1-e,wv)*(big?1.-bx(fy,y0+.62,y0+.67,wv):1.),0.,1.);\n' +
        '  gWi=vec2(fl,gId.y+floor(vE.w*997.+.31)); gW=vec3((x-a)/(b-a),(fy-y0)/(y1-y0),big?1.:0.); gId=vec2(fl,gId.y*7.+floor((x-a)/pw)+vE.w*91.); float ln=pulse(fy+.03,2.83,.06,wv); w*=1.-.16*ln*(1.-win);\n' +
        '  if(big){ float lv=bx(fy,2.5,2.8,wv); w=mix(w,w*.8,lv*.5); } }\n' +
        ' else if(ty>2.5&&ty<3.5){ float g=pulse(u-.3,.46,.13,wu)*bx(u,.7,L*.86,wu); w=mix(white,gray*.62,g*.9); }\n' +
        ' else if(ty>3.5){ w=dark*.82; w=mix(w,gray*1.15,pulse(u,1.35,.06,wu)); }\n' +
        ' else { w=mix(white,gray,step(.5,vF.y)*.75); }\n' +
        ' vec3 st=stone*(1.-.22*pulse(v,.62,.03,wv)); if(ty>2.5&&ty<3.5) st*=1.-.45*pulse(u-.3,.46,.13,wu)*bx(u,.7,L*.86,wu); if(ty>3.5) st=dark*.7; w=mix(w,st,base);\n' +
        ' w*=.96+.07*vn(vWp.xz*.35+vWp.y*.21)-.05*vn(vec2(u*2.3+vE.w*40.,v*.10));\n' +
        ' float r=h21(gId+floor(vF.x*3.)), r2=h21(gId*1.7+3.1); vec3 gc=mix(' + L3('#1a2526') + ',' + L3('#2a3434') + ',r); if(r>.8) gc=mix(gc,' + L3('#77746b') + ',.5*step(fy,2.46)*step(1.5-r2*1.6,fy)); if(ty<1.5&&fy<1.1) gc*=.82;\n' +
        ' w=mix(w,mix(dot(w,vec3(.33))*tv*.4+tv*.72,tv,.4),tk*.86); gc=mix(gc,tv*.42,tk*.62); fr=mix(fr,tv*.25,tk*.5);\n' +
        ' float gl=win*(1.-mul); gGl=gl; gFr=mul; vec3 c=w*(1.-win)+fr*mul+gc*gl; diffuseColor.rgb=c; }',
      rough: 'roughnessFactor=mix(.78,.07,gGl); roughnessFactor=mix(roughnessFactor,.45,gFr);', metal: 'metalnessFactor=gGl*.34;',
      normal: '{ vec3 o=vec3(h21(gId+1.3)-.5,(h21(gId+7.7)-.5)*.7,h21(gId+4.1)-.5)*.034*gGl; normal=normalize(normal+(viewMatrix*vec4(o,0.)).xyz); }',
      // 밤 창: 우리 단지는 점등식처럼 거의 다 켜짐(연노랑, 드물게 푸른빛). 가까이서는 천장등·문·난간살이 보임. 1블럭은 이웃처럼 드문드문
      emis: 'if(uNight>.5&&gGl>0.){ if(vWp.z<-100.) totalEmissiveRadiance+=wO(gId,.20)*gGl*.5; else { float rw=h21(gWi*1.31+floor(vF.x)), rv=h21(gWi*2.17+5.), rc=h21(gWi*.73+9.), nr=1.-smoothstep(.08,.30,fwidth(vQ.y)); float li=rw<.035?.07:.78+.36*rv; vec3 lc=rc<.06?vec3(.58,.83,1.):mix(vec3(1.,.83,.31),vec3(1.,.87,.46),rv); if(vQ.y<0.){ lc=vec3(1.,.93,.80); li=rw<.62?1.25:.15; }\n' +
        ' float s=.74+.38*smoothstep(0.,1.,gW.y), lx=.25+.5*fract(rc*7.), dx=fract(rv*5.3)*.7; s+=nr*1.5*bx(gW.x,lx-.10,lx+.10,.015)*bx(gW.y,.86,.93,.012); s*=1.-nr*.34*bx(gW.x,dx,dx+.17,.01)*step(gW.y,.74); if(gW.z>.5&&vQ.y>0.) s*=1.-.9*pulse(vE.x,.13,.026,max(fwidth(vE.x)*.5,1e-4))*step(gW.y,.43); totalEmissiveRadiance+=lc*li*s*gGl*.72; } }'
    };
    var facM = patch(new T.MeshStandardMaterial({ vertexColors: true }), 'fac', FAC);
    // 바깥 아파트
    var ctxM = patch(new T.MeshStandardMaterial({}), 'ctx', { vpars: FAC.vpars, vmain: FAC.vmain, fpars: FAC.fpars, map: '',
      color: '{ float u=vE.x,L=vE.y,ty=floor(vE.z+.5),v=vQ.y,wu=max(fwidth(vQ.x)*.5,1e-4),wv=max(fwidth(v)*.5,1e-4); float fl=floor(v/2.8),fy=v-fl*2.8; vec3 white=' + L3('#d9d8d2') + '; vec3 w=white;\n' +
        ' if(ty>.5){ float n=max(1.,floor(L/3.4)),W=L/n; gId=vec2(fl,floor(u/W)+vE.w*77.); float x=mod(u,W); float win=ty<1.5?bx(x,.28,W-.28,wu)*bx(fy,.95,2.5,wv):bx(x,W*.5-.8,W*.5+.8,wu)*bx(fy,.95,2.25,wv); float mu=win*pulse(x-.28+.03,(W-.56)*.5,.06,wu); gGl=win*(1.-mu); w=mix(w,' + L3('#b3b5b3') + ',(1.-win)*step(fy,.95)*.5); vec3 gc=mix(' + L3('#39434a') + ',' + L3('#8b9296') + ',pow(h21(gId),2.)); w=mix(w,gc,win)*(1.-mu*.25); w=mix(w,' + L3('#a9b6c2') + ',step(.86,fract(floor(u/W)*.31+vE.w))*.35*(1.-win)); }\n' +
        ' else { float bl=bx(u,L*.62,L*.86,wu); w=mix(w,mix(' + L3('#9fbbd3') + ',' + L3('#8fa0ab') + ',step(.5,vF.y)),bl*.8); }\n' +
        ' w*=.9+.12*vn(vec2(u*.5,v*.13)+vE.w*30.); w*=mix(.8,1.,smoothstep(0.,6.,v)); diffuseColor.rgb=w; }',
      rough: 'roughnessFactor=mix(.85,.12,gGl);', metal: 'metalnessFactor=gGl*.15;', normal: '{ vec3 o=vec3(h21(gId+1.3)-.5,0.,h21(gId+4.1)-.5)*.05*gGl; normal=normalize(normal+(viewMatrix*vec4(o,0.)).xyz); }',
      emis: 'if(uNight>.5&&gGl>0.) totalEmissiveRadiance+=wO(gId,.20)*gGl*.5;' });
    var detM = patch(new T.MeshStandardMaterial({ vertexColors: true, roughness: .62 }), 'det', { color: '#include <color_fragment>\n diffuseColor.rgb*=.95+.08*vn(vWp.xz*.8+vWp.y*.3);' });
    var roofM = patch(new T.MeshStandardMaterial({ vertexColors: true, roughness: .85 }), 'roof', { color: '{ float n=vn(vWp.xz*.7)*.5+vn(vWp.xz*2.9)*.3+vn(vWp.xz*.13)*.2; vec3 rc=vColor*(.8+.3*n); float g=max(pulse(vWp.x+vWp.z,6.4,.05,max(fwidth(vWp.x+vWp.z)*.5,1e-4)),pulse(vWp.x-vWp.z,6.4,.05,max(fwidth(vWp.x-vWp.z)*.5,1e-4))); diffuseColor.rgb=rc*(1.-.12*g); }' });
    var solM = patch(new T.MeshStandardMaterial({ roughness: .16, metalness: .4 }), 'sol', { vpars: 'varying vec2 vQ;', vmain: '\n vQ=uv;', fpars: 'varying vec2 vQ;', color: '{ vec2 w=max(fwidth(vQ)*.5,vec2(1e-4)); float a=max(pulse(vQ.x,1.05,.04,w.x),pulse(vQ.y,1.72,.05,w.y)); float c=max(pulse(vQ.x,.175,.008,w.x),pulse(vQ.y,.172,.008,w.y)); vec3 k=mix(' + L3('#1b2740') + ',' + L3('#3d4a63') + ',c*.6); diffuseColor.rgb=mix(k,' + L3('#c4c8cc') + ',a); }' });
    var carM = patch(new T.MeshStandardMaterial({ vertexColors: true, roughness: .32, metalness: .15 }), 'car', {});
    var hillM = patch(new T.MeshStandardMaterial({ vertexColors: true, roughness: 1 }), 'hill', { vbeg: 'if(uNight>.5) transformed.y=mix(transformed.y,40.+(transformed.y-40.)*.36,aT);', vpars: 'uniform float uNight; attribute float aT; varying float vT;', vmain: '\n vT=aT;', fpars: 'varying float vT;', color: '#include <color_fragment>\n { float n=vn(vWp.xz*.05)*.5+vn(vWp.xz*.19)*.3+vn(vWp.xz*.6)*.2; float bd=9.,bh=0.; vec2 q0=vWp.xz/5.2, qi=floor(q0); for(int a=-1;a<=1;a++) for(int b=-1;b<=1;b++){ vec2 g=qi+vec2(float(a),float(b)); vec2 o=g+.5+(vec2(h21(g),h21(g+7.3))-.5)*.8-q0; float d=dot(o,o)*(.7+.6*h21(g+3.1)); if(d<bd){ bd=d; bh=h21(g*1.37+11.); } } vec3 hc=bh<.28?' + L3('#6b4c2c') + ':bh<.48?' + L3('#77602f') + ':bh<.56?' + L3('#6e4029') + ':bh<.82?' + L3('#37432b') + ':' + L3('#565a33') + '; hc=mix(hc,bh<.6?' + L3('#46642c') + ':' + L3('#36502a') + ',max(0.,uGreen)); if(uGreen<-.1&&(bh<.56||bh>=.82)) hc=' + L3('#5d5144') + '; hc*=mix(1.25,.28,clamp(bd*1.5,0.,1.))*(.75+.5*n); vec2 p=vWp.xz-vec2(70.,69.); p=vec2(p.x*.86782+p.y*.49688,-p.x*.49688+p.y*.86782); vec2 cl=floor(p/vec2(58.,44.)), f=p-cl*vec2(58.,44.); vec2 w=max(fwidth(p)*.5,vec2(1e-3)); float mj=max(step(.5,1.-min(1.,abs(mod(cl.x,5.)))),0.); float rd=max(bx(f.x,0.,6.,w.x),bx(f.y,0.,6.,w.y)); vec3 lot=mix(' + L3('#6f6b63') + ',' + L3('#66633f') + ',h21(cl)*.8)*(.7+.6*n); vec3 tc=mix(lot,' + L3('#55585b') + '*(.9+.2*n),rd); diffuseColor.rgb=mix(tc,hc,smoothstep(.05,.3,vT)); }' });
    var townM = patch(new T.MeshStandardMaterial({ roughness: .85 }), 'town', { vpars: 'attribute vec4 aR; varying vec4 vR; varying vec3 vL; varying vec3 vS;', vmain: '\n vR=aR; vL=position; vS=normal;\n#ifdef USE_INSTANCING\n vL*=vec3(length(instanceMatrix[0].xyz),length(instanceMatrix[1].xyz),length(instanceMatrix[2].xyz));\n#endif\n', fpars: 'varying vec4 vR; varying vec3 vL; varying vec3 vS; float gW=0.; vec2 gI=vec2(0.);', emis: 'if(uNight>.5&&gW>0.) totalEmissiveRadiance+=wO(gI+floor(vR.xy*97.)+vS.xz*7.,.13)*gW*.5;', color: '#include <color_fragment>\n { float u=abs(vS.x)>.5?vL.z:vL.x, v=vL.y-1.5; vec2 w=max(fwidth(vec2(u,v))*.5,vec2(1e-3)); float wi=pulse(u+20.6,2.9,1.7,w.x)*pulse(v-.9+30.,3.,1.4,w.y)*step(.0,v); if(vS.y<.5){ gW=wi; gI=vec2(floor((u+20.6)/2.9),floor((v+29.1)/3.)); } vec3 c=mix(diffuseColor.rgb,' + L3('#4a5358') + ',wi*.8)*mix(.72,1.,smoothstep(0.,7.,v)); if(vS.y>.5) c=vR.rgb*(.8+.35*vn(vWp.xz*.6)); diffuseColor.rgb=c; }' });
    var blobM = patch(new T.MeshStandardMaterial({ roughness: 1 }), 'blob', { color: '#include <color_fragment>\n diffuseColor.rgb*=(.45+1.1*vn(vWp.xz*1.1+vWp.y*.9))*(.7+.5*vn(vWp.xz*3.7+vWp.y*2.9));', normal: '{ vec3 o=vec3(vn(vWp.xz*1.9+vWp.y)-.5,vn(vWp.xz*1.7-vWp.y*1.3+9.)-.5,vn(vWp.zx*2.1+vWp.y*.8+4.)-.5)*1.5; normal=normalize(normal+(viewMatrix*vec4(o,0.)).xyz); }' });

    // ---------- 지형
    var loader = new T.TextureLoader(), B = 'tex/real/', HX = { x0: -150, z0: -165, d: 1.5, nx: 295, nz: 313 }, HA = null;
    function heightAt(x, z) { var a = Math.max(0, Math.min(HX.nx - 1.001, (x - HX.x0) / HX.d)), b = Math.max(0, Math.min(HX.nz - 1.001, (z - HX.z0) / HX.d)), i = Math.floor(a), j = Math.floor(b), u = a - i, v = b - j, k = j * HX.nx + i; return ((HA[k] * (1 - u) + HA[k + 1] * u) * (1 - v) + (HA[k + HX.nx] * (1 - u) + HA[k + HX.nx + 1] * u) * v) / 100; }
    var gTex = { value: null }, mTex = { value: null }, sTex = U.tNs;
    function landMat(tG, tM, rc, inner) { // rc = 그림이 덮는 자리 [x0, z0, 폭, 길이]
    var groundM = patch(new T.MeshStandardMaterial({ roughness: .95 }), 'ground', { uniforms: { tG: inner ? tG : { value: tG }, tM: inner ? tM : { value: tM }, tS: sTex, uR: { value: new T.Vector4(rc[0], rc[1], rc[2], rc[3]) }, uIn: { value: inner ? 1 : 0 } }, vpars: 'varying vec3 vNw;', vmain: '\n vNw=normal;',
      fpars: 'uniform sampler2D tG,tM,tS; uniform vec4 uR; uniform float uIn; varying vec3 vNw; float gR=.95, gA=1., gP=0., gV=0.; vec3 gN=vec3(0.);\n', map: '',
      color: '{ vec2 q=(vWp.xz-uR.xy)/uR.zw; if(uIn>.5) gA=texture2D(tS,q).r; if(uSolo>.5&&gA<.012) discard; vec3 a=mapTexelToLinear_g(texture2D(tG,q)); vec3 m=texture2D(tM,q).rgb; float dist=length(cameraPosition-vWp), nr=1.-smoothstep(60.,240.,dist), vr=1.-smoothstep(18.,70.,dist);\n' +
        ' float n1=vn(vWp.xz*1.7), n2=vn(vWp.xz*6.3), n3=vn(vWp.xz*23.), n4=vn(vWp.xz*61.); vec2 w=max(fwidth(vWp.xz)*.5,vec2(1e-4));\n' +
        // 아스팔트
        ' float as=1.+(n3-.5)*.22*nr+(n4-.5)*.38*vr+(n1-.5)*.08;\n' +
        // 블록 포장
        ' vec2 bp=vec2(vWp.x+vWp.z,vWp.x-vWp.z)*.7071; vec2 bw=max(fwidth(bp)*.5,vec2(1e-4)); float ro=floor(bp.y/.2); float jn=max(pulse(bp.y,.2,.012,bw.y),pulse(bp.x+mod(ro,2.)*.2,.4,.012,bw.x)); float bid=h21(vec2(floor((bp.x+mod(ro,2.)*.2)/.4),ro)); float pv=1.+((bid-.5)*.34-jn*.4)*vr+(n1-.5)*.10+(n2-.5)*.08*nr;\n' +
        // 풀·흙
        ' float gs=1.+(n2-.5)*.45*nr+(n3-.5)*.6*nr+(n4-.5)*.7*vr+(n1-.5)*.25; float gm=m.g/(m.r+m.g+m.b+.001); vec3 gcol=mix(vec3(dot(a,vec3(.3,.6,.1))),a,.78)*vec3(.95,.92,.96)*gs; float lu=dot(gcol,vec3(.3,.6,.1)); gcol=mix(gcol,lu*vec3(.72,1.32,.34),max(0.,uGreen)*.78); gcol=mix(gcol,lu*vec3(1.24,1.0,.66),max(0.,-uGreen)*1.6);\n' +
        ' float s=max(.001,m.r+m.g+m.b); vec3 c=(a*as*m.r+gcol*m.g+a*pv*m.b)/s; c=mix(a,c,min(1.,s));\n' +
        // 가파른 곳 = 석축
        ' vec3 nw=normalize(vNw); float sg=(1.-smoothstep(.90,.965,nw.y))*m.b; c=mix(c,mix(mix(' + L3('#6d6238') + ',' + L3('#5a4a30') + ',n2),mix(' + L3('#56702f') + ',' + L3('#3d5626') + ',n2),max(0.,uGreen)*.9)*(.7+.6*n3),sg); float st=1.-smoothstep(.62,.76,nw.y); if(st>0.){ vec2 t=normalize(vec2(-nw.z,nw.x)+1e-5); float uu=dot(vWp.xz,t), vv=vWp.y, r2=floor(vv/.42); vec2 ww=vec2(max(fwidth(uu)*.5,1e-4),max(fwidth(vv)*.5,1e-4)); float j2=max(pulse(vv,.42,.03,ww.y),pulse(uu+mod(r2,2.)*.45,.9,.03,ww.x)); float id=h21(vec2(floor((uu+mod(r2,2.)*.45)/.9),r2)); vec3 sc=mix(' + L3('#8f8a80') + ',' + L3('#6d675e') + ',id)*(.86+.3*n3)*(1.-.5*j2); c=mix(c,sc,st*(1.-m.g*.75)); }\n' +
        ' gR=mix(.96,.88,m.r); float e=.06; gN=vec3(vn((vWp.xz+vec2(e,0.))*23.)-n3,0.,vn((vWp.xz+vec2(0.,e))*23.)-n3)*mix(.10,.42,gm)*nr; gP=m.r/s; gV=clamp(max(gm*1.15,sg*(1.-st)),0.,1.); diffuseColor.rgb=c; }', emis: 'if(uNight>.5&&uLamp>.5){ vec4 nq=nL(vWp.xz); vec3 dc=diffuseColor.rgb; dc=mix(dc,dot(dc,vec3(.3,.6,.1))*vec3(1.,1.02,.60)*.55,gV); totalEmissiveRadiance+=(dc*.95+.035*gP)*nq.rgb; diffuseColor.rgb*=.4; }',
      rough: 'roughnessFactor=gR;', normal: 'normal=normalize(normal-(viewMatrix*vec4(gN,0.)).xyz);' });
    groundM.onBeforeCompile = (function (f) { return function (s) { f(s); s.fragmentShader = s.fragmentShader.replace('uniform sampler2D tG,tM', 'vec3 mapTexelToLinear_g(vec4 t){ return pow(t.rgb,vec3(2.2)); }\n uniform sampler2D tG,tM').replace('#include <dithering_fragment>', '#include <dithering_fragment>\n if(uSolo>.5) gl_FragColor.rgb=mix(uNight>.5?vec3(.010,.013,.024):uHaze,gl_FragColor.rgb,gA);'); }; })(groundM.onBeforeCompile);
    return groundM; }
    var groundM = landMat(gTex, mTex, [-150, -165, 441, 468], true);
    function buildGround(G) {
      var nx = HX.nx, nz = HX.nz, st = 1, P = new Float32Array(nx * nz * 3), I = new Uint32Array((nx - 1) * (nz - 1) * 6), k = 0, i, j;
      for (j = 0; j < nz; j++) for (i = 0; i < nx; i++) { P[k++] = HX.x0 + i * HX.d; P[k++] = HA[j * nx + i] / 100; P[k++] = HX.z0 + j * HX.d; }
      for (k = 0, j = 0; j < nz - 1; j++) for (i = 0; i < nx - 1; i++) { var a = j * nx + i, b = a + 1, c = a + nx, d = c + 1; if (Math.abs(HA[a] - HA[d]) < Math.abs(HA[b] - HA[c])) { I[k++] = a; I[k++] = c; I[k++] = d; I[k++] = a; I[k++] = d; I[k++] = b; } else { I[k++] = a; I[k++] = c; I[k++] = b; I[k++] = b; I[k++] = c; I[k++] = d; } }
      var g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(P, 3)); g.setIndex(new T.BufferAttribute(I, 1)); g.computeVertexNormals();
      var m = new T.Mesh(g, groundM); m.receiveShadow = true; m.castShadow = true; m.name = 'real-ground'; G.add(m);
    }

    // ---------- 입체 부재
    function Geo() { this.p = []; this.n = []; this.c = []; this.u = []; }
    Geo.prototype.quad = function (a, b, c, d, n, col, uv) { var q = [a, b, c, a, c, d], t = uv ? [uv[0], uv[1], uv[2], uv[0], uv[2], uv[3]] : null; for (var i = 0; i < 6; i++) { this.p.push(q[i][0], q[i][1], q[i][2]); this.n.push(n[0], n[1], n[2]); this.c.push(col[0], col[1], col[2]); this.u.push(t ? t[i][0] : 0, t ? t[i][1] : 0); } };
    // 원점 o(x,z), 축 a(단위), b(단위): a방향 a0~a1, b방향 b0~b1, 높이 y0~y1
    Geo.prototype.box = function (o, a, b, a0, a1, b0, b1, y0, y1, col) {
      var f = function (s, t, y) { return [o[0] + a[0] * s + b[0] * t, y, o[1] + a[1] * s + b[1] * t]; }, flip = a[0] * b[1] - a[1] * b[0] < 0, S1 = this;
      function q(p0, p1, p2, p3, n) { if (flip) S1.quad(p0, p3, p2, p1, n, col); else S1.quad(p0, p1, p2, p3, n, col); }
      q(f(a0, b0, y0), f(a0, b0, y1), f(a1, b0, y1), f(a1, b0, y0), [-b[0], 0, -b[1]]); q(f(a1, b1, y0), f(a1, b1, y1), f(a0, b1, y1), f(a0, b1, y0), [b[0], 0, b[1]]);
      q(f(a0, b1, y0), f(a0, b1, y1), f(a0, b0, y1), f(a0, b0, y0), [-a[0], 0, -a[1]]); q(f(a1, b0, y0), f(a1, b0, y1), f(a1, b1, y1), f(a1, b1, y0), [a[0], 0, a[1]]);
      q(f(a0, b0, y1), f(a0, b1, y1), f(a1, b1, y1), f(a1, b0, y1), [0, 1, 0]); q(f(a0, b1, y0), f(a0, b0, y0), f(a1, b0, y0), f(a1, b1, y0), [0, -1, 0]);
    };
    Geo.prototype.poly = function (poly, y, col) { var pts = poly.map(function (p) { return new T.Vector2(p[0], p[1]); }), S1 = this; T.ShapeUtils.triangulateShape(pts, []).forEach(function (t) { var a = poly[t[0]], b = poly[t[1]], c = poly[t[2]], k = (b[1] - a[1]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[1] - a[1]); if (k < 0) { var z = b; b = c; c = z; } [a, b, c].forEach(function (p) { S1.p.push(p[0], y, p[1]); S1.n.push(0, 1, 0); S1.c.push(col[0], col[1], col[2]); S1.u.push(p[0], p[1]); }); }); };
    Geo.prototype.mesh = function (m, name, cast) { var g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(this.n, 3)); g.setAttribute('color', new T.Float32BufferAttribute(this.c, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(this.u, 2)); var o = new T.Mesh(g, m); o.name = name; o.castShadow = cast !== false; o.receiveShadow = true; return o; };
    function P2(f) { var a = []; for (var i = 0; i + 1 < f.length; i += 2) a.push([f[i], f[i + 1]]); return a; }
    function areaOf(p) { var s = 0; for (var i = 0; i < p.length; i++) { var a = p[i], b = p[(i + 1) % p.length]; s += a[0] * b[1] - b[0] * a[1]; } return s / 2; }
    function edges(poly) { var s = Math.sign(areaOf(poly)) || 1, out = []; for (var i = 0; i < poly.length; i++) { var a = poly[i], b = poly[(i + 1) % poly.length], L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (L < .05) continue; out.push({ a: a, b: b, L: L, t: [(b[0] - a[0]) / L, (b[1] - a[1]) / L], n: [s * (b[1] - a[1]) / L, -s * (b[0] - a[0]) / L] }); } return out; }
    function inP(x, z, p) { var c = false; for (var i = 0, j = p.length - 1; i < p.length; j = i++) if ((p[i][1] > z) !== (p[j][1] > z) && x < (p[j][0] - p[i][0]) * (z - p[i][1]) / (p[j][1] - p[i][1]) + p[i][0]) c = !c; return c; }
    function ekey(x0, z0, x1, z1) { var a = Math.round(x0 * 20) + ',' + Math.round(z0 * 20), b = Math.round(x1 * 20) + ',' + Math.round(z1 * 20); return a < b ? a + '|' + b : b + '|' + a; }
    function hsh(x, z) { var s = Math.sin(x * 12.9898 + z * 78.233) * 43758.5453; return s - Math.floor(s); }

    var signs = [];  // 간판 붙은 옆벽 = 짙은 회색
    scene.traverse(function (o) { if (o.isMesh && o.userData && o.userData.sign) signs.push({ p: o.position, n: [Math.sin(o.rotation.y), Math.cos(o.rotation.y)], m: o }); });
    function classify(poly, w, others, dk, wi) {
      return edges(poly).map(function (e) {
        var mx = (e.a[0] + e.b[0]) / 2, mz = (e.a[1] + e.b[1]) / 2, d = e.n[0] * w.n[0] + e.n[1] * w.n[1], ty = 0, hid = others.some(function (q) { return inP(mx + e.n[0] * .6, mz + e.n[1] * .6, q); }), near = others.some(function (q) { return inP(mx + e.n[0] * 4, mz + e.n[1] * 4, q); });
        if (!hid) { if (d > .8 && e.L >= 1.9) ty = 1; else if (d < -.8 && e.L >= 2) ty = 2; else if (Math.abs(d) < .35 && e.L >= 2.8) ty = near ? 0 : 3; }
        if ((ty === 3 || (ty === 0 && !hid && e.L >= 2)) && signs.some(function (s) { return s.n[0] * e.n[0] + s.n[1] * e.n[1] > .8 && Math.abs((s.p.x - mx) * e.n[0] + (s.p.z - mz) * e.n[1]) < 2.2 && Math.abs((s.p.x - mx) * e.t[0] + (s.p.z - mz) * e.t[1]) < e.L / 2 + 1; })) ty = 4;
        var br = ty === 2 ? (wi % 3 === 1 ? 1 : 0) : ty === 1 ? (wi === 2 && hsh(+dk, 3) > .55 ? 1 : 0) : (near ? 1 : 0);
        return { e: e, ty: ty, br: br, hid: hid, sd: hsh(mx, mz) };
      });
    }
    function facAttr(src, map, y2of) { // 원래 메시의 벽 사각형마다 변 길이·종류를 붙임
      var g = src.geometry, P = g.attributes.position.array, N = g.attributes.normal.array, n = P.length / 3, E = new Float32Array(n * 4), F = new Float32Array(n * 2);
      for (var i = 0; i + 5 < n; i += 6) {
        if (Math.abs(N[i * 3 + 1]) > .5) { i -= 3; continue; }
        var x0 = P[i * 3], z0 = P[i * 3 + 2], x1 = P[i * 3 + 3], z1 = P[i * 3 + 5], r = map[ekey(x0, z0, x1, z1)]; if (!r) continue;
        for (var k = 0; k < 6; k++) { var v = i + k, x = P[v * 3], z = P[v * 3 + 2]; E[v * 4] = Math.hypot(x - r.e.a[0], z - r.e.a[1]); E[v * 4 + 1] = r.e.L; E[v * 4 + 2] = r.ty; E[v * 4 + 3] = r.sd; F[v * 2] = r.top; F[v * 2 + 1] = r.br; }
      }
      var h = new T.BufferGeometry(); ['position', 'normal', 'uv', 'color'].forEach(function (a) { h.setAttribute(a, g.attributes[a]); }); h.setAttribute('aE', new T.BufferAttribute(E, 4)); h.setAttribute('aF', new T.BufferAttribute(F, 2)); g.groups.forEach(function (q) { h.addGroup(q.start, q.count, q.materialIndex); }); return h;
    }
    var gB = new T.Group(), gO = new T.Group(), gG = new T.Group(), gCrown = new T.Group(); gB.name = 'real-buildings'; gO.name = 'real-outside'; gG.name = 'real-land'; gCrown.name = 'real-crown';
    var WH = LA('#d8d9d7'), LG = LA('#cfd3d6'), CH = LA('#3c4249'), DK = LA('#2b3036'), ST = LA('#756b63'), GN = LA('#2f8a66'), RF = LA('#babfc1'), GY = LA('#a4aaae');
    function dress(d, dk, det, noc, roof, sol, c) {
        var map = {}, y2 = d.b + d.ff, polys = d.w.map(function (w) { return P2(w.p); }), cores = d.cores.map(P2), all = polys.concat(cores), best = -1, bw = 0;
        d.w.forEach(function (w, wi) {
          var poly = polys[wi], top = d.b + d.ff + (w.top - 1) * 2.83 + .25, cl = classify(poly, w, all.filter(function (q, i) { return i !== wi; }), dk, wi), y4 = y2 + 5.66;
          cl.forEach(function (r) {
            r.top = top - y2; map[ekey(r.e.a[0], r.e.a[1], r.e.b[0], r.e.b[1])] = r; var e = r.e;
            det.box(e.a, e.t, e.n, -.02, e.L + .02, -.4, .0, d.b - 7, d.b + .35, ST);           // 바닥 아래 기단
            if (r.ty === 1 && !r.br) {                                                    // 흰 세로 기둥과 가로 띠
              var xs = [0, e.L]; if (e.L > 4.4) xs.splice(1, 0, r.sd > .5 ? e.L * .4 : e.L * .6);
              xs.forEach(function (x, i) { var a = i === 0 ? 0 : i === xs.length - 1 ? x - .42 : x - .21; det.box(e.a, e.t, e.n, a, a + .42, 0, .34, y4, top + .9, WH); });
              for (var y = top + .55, q = 0; y > y4 + 2; y -= 2.83 * 7, q++) det.box(e.a, e.t, e.n, 0, e.L, 0, .3, y - .5, y, WH); det.box(e.a, e.t, e.n, 0, e.L, 0, .3, y4, y4 + .4, WH);
            } else if (r.ty === 1) det.box(e.a, e.t, e.n, 0, e.L, 0, .16, y4 - .2, y4 + .1, ST);
            if (!r.hid) { // 난간벽
              det.box(e.a, e.t, e.n, -.02, e.L + .02, -.24, .02, top - .02, top + .95, r.ty === 4 ? CH : WH); noc.box(e.a, e.t, e.n, 0, e.L, -.14, -.09, top + 1.32, top + 1.38, GY); for (var s = .4; s < e.L; s += 2.2) noc.box(e.a, e.t, e.n, s, s + .05, -.14, -.09, top + .95, top + 1.32, GY);
            }
          });
          roof.poly(poly, top + .06, RF); var A = Math.abs(areaOf(poly)); if (!(c && c.wing === wi) && A > bw) { bw = A; best = wi; }
        });
        cores.forEach(function (p, ci) {
          var top = d.ctop[ci]; edges(p).forEach(function (e) { var mx = (e.a[0] + e.b[0]) / 2, mz = (e.a[1] + e.b[1]) / 2, hid = polys.some(function (q) { return inP(mx + e.n[0] * .5, mz + e.n[1] * .5, q); }); map[ekey(e.a[0], e.a[1], e.b[0], e.b[1])] = { e: e, ty: hid ? 0 : e.L > 2.4 ? 2 : 0, br: hid ? 1 : 0, sd: .3, top: top - y2 }; });
          roof.poly(p, top + .05, RF); var A = Math.abs(areaOf(p)), cx = 0, cz = 0; p.forEach(function (q) { cx += q[0] / p.length; cz += q[1] / p.length; });
          var n = d.w[0].n, t = [-n[1], n[0]], h = Math.min(4.4, Math.sqrt(A) * .34), o = [cx, cz]; if (A > 25) { noc.box(o, t, n, -h, h, -h * .8, h * .8, top, top + 4.3, WH); noc.box(o, t, n, -h * .55, h * .5, -h * .6, h * .55, top + 4.3, top + 6.2, WH); noc.box(o, t, n, -h * .3, h * .1, h * .55, h * .57, top + 4.9, top + 5.5, DK); noc.box(o, t, n, h * .2, h * .6, h * .8, h * .82, top + .2, top + 2.3, CH); }
        });
        if (best >= 0 && bw > 60) { // 태양광
          var w = d.w[best], pp = polys[best], c0 = [0, 0]; pp.forEach(function (q) { c0[0] += q[0] / pp.length; c0[1] += q[1] / pp.length; }); var nn = w.n[1] > 0 ? w.n : [-w.n[0], -w.n[1]], tt = [-nn[1], nn[0]], tp = d.b + d.ff + (w.top - 1) * 2.83 + .3, wd = Math.min(4.2, Math.sqrt(bw) * .4);
          for (var k = -1; k <= 1; k++) { var bz = k * 2.55, y0 = tp + .55, y1 = tp + 1.45, f = function (s, b, y) { return [c0[0] + tt[0] * s + nn[0] * b, y, c0[1] + tt[1] * s + nn[1] * b]; }; var a = f(-wd, bz + 1, y0), b = f(wd, bz + 1, y0), c3 = f(wd, bz - 1, y1), e = f(-wd, bz - 1, y1); var nr = new T.Vector3(nn[0] * .41, .91, nn[1] * .41); var fl = new T.Vector3().subVectors(new T.Vector3().fromArray(b), new T.Vector3().fromArray(a)).cross(new T.Vector3().subVectors(new T.Vector3().fromArray(c3), new T.Vector3().fromArray(a))).y > 0; var uv = [[0, 0], [2 * wd, 0], [2 * wd, 2.2], [0, 2.2]]; if (fl) sol.quad(a, b, c3, e, [nr.x, nr.y, nr.z], [1, 1, 1], uv); else sol.quad(a, e, c3, b, [nr.x, nr.y, nr.z], [1, 1, 1], [uv[0], uv[3], uv[2], uv[1]]);
            noc.box(c0, tt, nn, -wd, -wd + .08, bz - .95, bz - .87, tp, y1, GY); noc.box(c0, tt, nn, wd - .08, wd, bz - .95, bz - .87, tp, y1, GY); }
        }
        return map;
    }
    var GATES = [[[86.2, 212], [62.3, 213.2], 43.4], [[180.9, 130], [179.9, 156.3], 43.8], [[-27.4, 66.7], [-44.1, 84.6], 50.6]];
    function buildDongs() {
      var det = new Geo(), noc = new Geo(), roof = new Geo(), sol = new Geo(), crown = {}; (S.nightLights ? S.nightLights.info() : []).forEach(function (c) { crown[c.dong] = c; });
      Object.keys(D.dongs).forEach(function (dk) {
        var d = D.dongs[dk], map = dress(d, dk, det, noc, roof, sol, crown[dk]);
        var src = S.groups.dongs[dk].children[0], g = facAttr(src, map); var m = new T.Mesh(g, [facM, facM, roofM, facM, pilM]); m.name = 'real-dong-' + dk; m.castShadow = m.receiveShadow = true; gB.add(m);
        // 옥상 루버 (승인 위치도 8개 동)
        if (crown[dk]) { var i0 = crown[dk], cg = new Geo(), ax = i0.axis, vx = [-ax[1], ax[0]], o2 = i0.center, L = i0.Lc / 2, W = i0.Wc / 2, yb = i0.roof, H = 4.4, x;
          cg.box(o2, ax, vx, -L, L, -W, -W + .3, yb + H - .5, yb + H, DK); cg.box(o2, ax, vx, -L, L, W - .3, W, yb + H - .5, yb + H, DK); cg.box(o2, ax, vx, -L, -L + .3, -W, W, yb + H - .5, yb + H, DK); cg.box(o2, ax, vx, L - .3, L, -W, W, yb + H - .5, yb + H, DK);
          for (x = -L; x < L; x += .42) { cg.box(o2, ax, vx, x, x + .1, -W + .02, -W + .22, yb, yb + H - .5, DK); cg.box(o2, ax, vx, x, x + .1, W - .22, W - .02, yb, yb + H - .5, DK); } for (x = -W; x < W; x += .42) { cg.box(o2, ax, vx, -L + .02, -L + .22, x, x + .1, yb, yb + H - .5, DK); cg.box(o2, ax, vx, L - .22, L - .02, x, x + .1, yb, yb + H - .5, DK); } for (x = -L + .6; x < L; x += .7) cg.box(o2, ax, vx, x, x + .1, -W, W, yb + H - .36, yb + H - .06, DK);
          for (x = 1; x < cg.u.length; x += 2) cg.u[x] = (cg.p[(x - 1) / 2 * 3 + 1] - yb) / H; gCrown.add(cg.mesh(crownM, 'real-crown-' + dk, false)); }
      });
      gB.add(det.mesh(detM, 'real-fins'), noc.mesh(detM, 'real-rooftop', false), roof.mesh(roofM, 'real-roof', false), sol.mesh(solM, 'real-solar', false));
      // 부대시설
      var fg = new Geo(); D.fac.forEach(function (f) { var p = P2(f.p), top = f.b + f.h; edges(p).forEach(function (e) { fg.box(e.a, e.t, e.n, -.02, e.L + .02, -.3, 0, f.b - 6, f.b + .5, ST); fg.box(e.a, e.t, e.n, -.35, e.L + .35, -.4, .45, top - .75, top + .1, WH); var n = Math.max(1, Math.round(e.L / 3.2)); for (var i = 0; i <= n; i++) fg.box(e.a, e.t, e.n, Math.max(0, Math.min(e.L - .3, i / n * e.L - .15)), Math.max(.3, Math.min(e.L, i / n * e.L + .15)), -.2, .1, f.b, top - .7, CH); }); fg.poly(p, top + .12, RF); });
      gB.add(fg.mesh(detM, 'real-fac'));
      var fs = S.groups.facilities.children[0], fm = new T.Mesh(fs.geometry, [glassM, roofM]); fm.castShadow = fm.receiveShadow = true; fm.name = 'real-fac-body'; gB.add(fm);
      // 문주 3곳 (시설물 배치도의 차단기·문주 자리)
      GATES.forEach(function (q) { var L = Math.hypot(q[1][0] - q[0][0], q[1][1] - q[0][1]), a = [(q[1][0] - q[0][0]) / L, (q[1][1] - q[0][1]) / L], b = [-a[1], a[0]], g = new Geo(); g.box(q[0], a, b, -.5, L + .5, -1.6, 1.6, q[2] + 4.9, q[2] + 5.9, [.095, .092, .09]); g.box(q[0], a, b, -.3, .5, -1.3, 1.3, q[2] - 1, q[2] + 4.9, [.33, .31, .29]); g.box(q[0], a, b, L - .5, L + .3, -1.3, 1.3, q[2] - 1, q[2] + 4.9, [.33, .31, .29]); g.box(q[0], a, b, 0, L, -1.4, 1.4, q[2] + 4.84, q[2] + 4.9, CH); gB.add(g.mesh(detM, 'real-gate')); });
    }
    var pilM = patch(new T.MeshStandardMaterial({ roughness: .8 }), 'pil', { color: 'diffuseColor.rgb=' + L3('#5d5650') + '*(.9+.16*vn(vWp.xz*1.3+vWp.y));' });
    var crownM = patch(new T.MeshStandardMaterial({ vertexColors: true, roughness: .62 }), 'crown', { vpars: 'varying vec2 vQ;', vmain: '\n vQ=uv;', fpars: 'varying vec2 vQ;', color: '#include <color_fragment>\n diffuseColor.rgb*=.95+.08*vn(vWp.xz*.8+vWp.y*.3);', emis: 'if(uNight>.5) totalEmissiveRadiance+=vec3(1.,.43,.13)*(.10+.72*pow(clamp(vQ.y,0.,1.),1.6))*(.85+.3*vn(vWp.xz*1.3));' });
    var glassM = patch(new T.MeshStandardMaterial({ roughness: .1, metalness: .3 }), 'facg', { vpars: 'varying vec2 vQ;', vmain: '\n vQ=uv;', fpars: 'varying vec2 vQ;', color: '{ vec2 w=max(fwidth(vQ)*.5,vec2(1e-4)); float m=max(pulse(vQ.x,1.1,.06,w.x),bx(vQ.y,2.5,2.58,w.y)); diffuseColor.rgb=mix(' + L3('#223034') + ',' + L3('#3a4046') + ',m); }', emis: 'if(uNight>.5){ float k=h21(vec2(floor(vQ.x/3.3),7.)); totalEmissiveRadiance+=mix(vec3(1.,.80,.52),vec3(1.,.93,.80),k)*(k<.3?.10:.34+.4*k)*bx(vQ.y,.1,3.4,max(fwidth(vQ.y)*.5,1e-4))*(1.-.7*pulse(vQ.x,1.1,.06,max(fwidth(vQ.x)*.5,1e-4))); }' });
    function buildOutside(ext) {
      var src = S.groups.outside.children[0], map = {}, det = new Geo(), roof = new Geo();
      function one(poly, b, h, west, seed) { edges(poly).forEach(function (e) { map[ekey(e.a[0], e.a[1], e.b[0], e.b[1])] = { e: e, ty: e.L > 15 ? 1 : e.L > 9 ? 0 : e.L > 4 ? 0 : 0, br: west ? 0 : 1, sd: seed, top: h }; if (e.L > 3) det.box(e.a, e.t, e.n, -.05, e.L + .05, -.3, .05, b + h, b + h + 1, LG); det.box(e.a, e.t, e.n, 0, e.L, -.3, .01, b - 6, b + .1, ST); });
        roof.poly(poly, b + h + .1, west ? GN : LA('#9aa3a6')); var c = [0, 0]; poly.forEach(function (q) { c[0] += q[0] / poly.length; c[1] += q[1] / poly.length; }); var le = edges(poly).sort(function (a, z) { return z.L - a.L; })[0], n = Math.max(1, Math.round(le.L / 16)); for (var i = 0; i < n; i++) { var s = (i + .5) / n * le.L, o = [le.a[0] + le.t[0] * s - le.n[0] * 5, le.a[1] + le.t[1] * s - le.n[1] * 5]; if (inP(o[0], o[1], poly)) { det.box(o, le.t, le.n, -2.6, 2.6, -2.2, 2.2, b + h, b + h + 4.6, LG); det.box(o, le.t, le.n, -2.9, 2.9, -2.5, 2.5, b + h + 4.6, b + h + 4.9, west ? GN : GY); } } }
      D.out.forEach(function (o, i) { one(P2(o.p), o.b, o.h, o.p[0] < 40, hsh(i, 2)); });
      var m = new T.Mesh(facAttr(src, map), [ctxM, hideM]); m.name = 'real-out'; m.castShadow = m.receiveShadow = true; gO.add(m);
      // 도면에만 있는 이웃 건물 (층수 추정 → 그림자 없음)
      var g = new Geo(), E = [], F = []; map = {}; ext.forEach(function (o, i) { var p = P2(o.p), c = [0, 0]; p.forEach(function (q) { c[0] += q[0] / p.length; c[1] += q[1] / p.length; }); var lo = 1e9; p.forEach(function (q) { lo = Math.min(lo, heightAt(q[0], q[1])); }); if (c[0] < -150 || c[0] > 291 || c[1] < -165 || c[1] > 303) lo = heightAt(Math.max(-149, Math.min(290, c[0])), Math.max(-164, Math.min(302, c[1]))); var b = lo, h = o.f * (o.f > 6 ? 2.8 : 3.6), sd = hsh(i, 9), acc = 0; one(p, b, h, c[0] < 40 && o.f > 6, sd); if (areaOf(p) > 0) p.reverse(); edges(p).forEach(function (e) { g.quad([e.a[0], b, e.a[1]], [e.b[0], b, e.b[1]], [e.b[0], b + h, e.b[1]], [e.a[0], b + h, e.a[1]], [e.n[0], 0, e.n[1]], [1, 1, 1], [[acc, 0], [acc + e.L, 0], [acc + e.L, h], [acc, h]]); [0, e.L, e.L, 0, e.L, 0].forEach(function (u) { E.push(u, e.L, e.L > 15 ? 1 : e.L > 7 && o.f < 6 ? 1 : 0, sd); F.push(h, c[0] < 40 ? 0 : 1); }); acc += e.L; }); });
      if (ext.length) { var em = g.mesh(ctxD, 'real-ext', false); em.geometry.setAttribute('aE', new T.Float32BufferAttribute(E, 4)); em.geometry.setAttribute('aF', new T.Float32BufferAttribute(F, 2)); gO.add(em); }
      gO.add(det.mesh(detM, 'real-out-det', false), roof.mesh(roofM, 'real-out-roof', false));
    }
    var hideM = new T.MeshBasicMaterial({ colorWrite: false, depthWrite: false }), ctxD = ctxM.clone(); ctxD.onBeforeCompile = ctxM.onBeforeCompile; ctxD.customProgramCacheKey = ctxM.customProgramCacheKey; ctxD.side = T.DoubleSide;

    // ---------- 자동차 (이웃 단지 주차장, 분위기용)
    var cG = null; function carGeo() { if (cG) return cG;
      var g = new Geo(), o = [0, 0], a = [1, 0], b = [0, 1], W1 = [1, 1, 1], K = [.03, .035, .04], TR = [.02, .02, .02];
      g.box(o, a, b, -2.2, 2.2, -.9, .9, .32, .82, W1); g.box(o, a, b, -1.35, 1.0, -.8, .8, .82, 1.4, K); g.box(o, a, b, -1.2, .8, -.74, .74, 1.4, 1.46, W1); [[-1.4, -.92], [-1.4, .72], [1.35, -.92], [1.35, .72]].forEach(function (q) { g.box([q[0], 0], a, b, -.32, .32, q[1], q[1] + .2, 0, .62, TR); }); return cG = g.mesh(carM, 'x').geometry; }
    function buildCars(maskAt) {
      var L = [], cols = ['#e9eaea', '#e9eaea', '#1f2226', '#8d9296', '#b9bdc0', '#2c3a52', '#6d1f22', '#d7d8d6'], r = 0;
      D.out.forEach(function (q) { edges(P2(q.p)).forEach(function (e) { if (e.L < 15) return; for (var k = 0; k < 2; k++) for (var s = 1.6; s < e.L - 1; s += 2.6) { r++; if (hsh(r, 5) > .62) continue; var off = k ? 17 : 8.5, x = e.a[0] + e.t[0] * s + e.n[0] * off, z = e.a[1] + e.t[1] * s + e.n[1] * off; if (maskAt(x, z) < .8 || maskAt(x + e.n[0] * 2.5, z + e.n[1] * 2.5) < .8 || maskAt(x - e.n[0] * 2.5, z - e.n[1] * 2.5) < .8) continue; if ((x + 45) * (x + 45) < 150 || L.some(function (c) { return Math.hypot(c[0] - x, c[1] - z) < 2.4; })) continue; L.push([x, z, Math.atan2(-e.n[1], e.n[0]) + (hsh(r, 1) > .5 ? 3.1416 : 0), hsh(r, 8)]); } }); });
      if (!L.length) return; var m = new T.InstancedMesh(carGeo(), carM, L.length), M4 = new T.Matrix4(), q = new T.Quaternion(), Y = new T.Vector3(0, 1, 0), c = new T.Color(); L.forEach(function (l, i) { q.setFromAxisAngle(Y, l[2]); M4.compose(new T.Vector3(l[0], heightAt(l[0], l[1]) + .02, l[1]), q, new T.Vector3(1, 1, 1)); m.setMatrixAt(i, M4); m.setColorAt(i, c.set(cols[Math.floor(l[3] * cols.length)]).convertSRGBToLinear()); }); m.castShadow = m.receiveShadow = true; m.frustumCulled = false; m.name = 'real-cars'; gO.add(m); REAL.cars = L.length;
    }

    // ---------- 하늘과 빛
    var skyU = { uSun: U.uSun, uNight: U.uNight, uHaze: U.uHaze, uEnv: { value: 0 }, uUp: { value: new T.Color(.16, .33, .62) } };
    var skyM = new T.ShaderMaterial({ uniforms: skyU, side: T.BackSide, depthWrite: false, depthTest: true, toneMapped: false,
      vertexShader: 'varying vec3 vd; void main(){ vd=position; vec4 p=projectionMatrix*mat4(mat3(viewMatrix))*vec4(position,1.); gl_Position=p.xyww; gl_Position.z*=.99999; }',
      fragmentShader: 'varying vec3 vd; uniform vec3 uSun,uHaze,uUp; uniform float uNight,uEnv;\n float h(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); } float n2(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); } float fb(vec2 p){ float a=0.,w=.5; for(int i=0;i<5;i++){ a+=w*n2(p); p=p*2.03+7.1; w*=.5; } return a; }\n' +
        'void main(){ vec3 d=normalize(vd); float y=max(d.y,0.); vec3 c=mix(uHaze,uUp,1.-exp(-y*3.4)); float s=max(dot(d,uSun),0.); c+=vec3(1.,.82,.6)*(pow(s,18.)*.16+pow(s,220.)*.5)*(1.-uNight)*smoothstep(-.06,.02,d.y);\n' +
        ' if(uNight<.5){ vec2 q=d.xz/(y+.12)*1.15; float cl=smoothstep(.53,.86,fb(q+vec2(3.1,1.7)))*smoothstep(.02,.22,y); c=mix(c,vec3(1.02,1.03,1.05)*.92,cl*.5); if(uEnv<.5) c+=vec3(1.,.93,.8)*smoothstep(.99990,.99996,s)*30.; } else { float az=atan(d.z,d.x), gl=.45+.55*n2(vec2(az*2.2+9.,1.)); c=mix(vec3(.0042,.0076,.0145),vec3(.0014,.0029,.0072),smoothstep(0.,.5,y)); c+=vec3(.0105,.0092,.0072)*gl*exp(-y*16.)+vec3(.0018,.0026,.0036)*exp(-y*4.); c*=1.-.22*fb(d.xz/(y+.25)*1.4+3.)*smoothstep(.0,.3,y); c+=vec3(.9,.95,1.)*step(.9988,h(floor(d.xz/(d.y+.3)*260.)))*.022*smoothstep(.2,.5,y); }\n' +
        ' if(d.y<0.){ vec3 g=mix(uHaze*.62,vec3(.17,.155,.13),smoothstep(0.,-.12,d.y)); c=mix(c,uNight>.5?vec3(.01):g,smoothstep(.0,-.015,d.y)*uEnv); } gl_FragColor=vec4(c,1.);\n#include <encodings_fragment>\n }' });
    var dome = new T.Mesh(new T.SphereGeometry(10, 48, 32), skyM); dome.frustumCulled = false; dome.renderOrder = -1000; dome.name = 'real-sky';
    var envS = new T.Scene(), envDome = new T.Mesh(dome.geometry, skyM); envS.add(envDome); var pm = new T.PMREMGenerator(renderer), envRT = null, envKey = '';
    function env() { var k = night ? 'n' : U.uSun.value.x.toFixed(1) + U.uSun.value.y.toFixed(1) + U.uSun.value.z.toFixed(1); if (k === envKey && envRT) return; envKey = k; skyU.uEnv.value = 1; var old = envRT; envRT = pm.fromScene(envS, 0, 1, 100); skyU.uEnv.value = 0; scene.environment = envRT.texture; if (old) old.dispose(); }
    var skyL = new T.DirectionalLight(0xffffff, 0); skyL.castShadow = true; skyL.shadow.mapSize.set(SKM, SKM); skyL.shadow.bias = -.0006; skyL.shadow.normalBias = .5; skyL.name = 'real-skylight';
    var bounce = new T.HemisphereLight(0x2c343c, 0x85796a, 0); bounce.name = 'real-bounce';
    var gR = new T.Group(); gR.name = 'real'; gR.add(gG, gB, gO, gCrown, dome); gR.visible = false;

    // ---------- 겹쳐 그리기
    var HF = T.HalfFloatType, FL = T.FloatType, RT = null, quad = new T.Mesh(new T.PlaneGeometry(2, 2)), qS = new T.Scene(), qC = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1); quad.frustumCulled = false; qS.add(quad);
    var VS = 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }';
    function un() { return { a: { value: null }, b: { value: null }, k: { value: 0 }, e: { value: 1 }, px: { value: new T.Vector2() } }; }
    var addM = new T.ShaderMaterial({ uniforms: un(), vertexShader: VS, fragmentShader: 'uniform sampler2D a,b; uniform float k; varying vec2 vUv; void main(){ gl_FragColor=vec4(mix(texture2D(a,vUv).rgb,clamp(texture2D(b,vUv).rgb,0.,9.),k),1.); }', depthTest: false, depthWrite: false, toneMapped: false });
    var outM = new T.ShaderMaterial({ uniforms: un(), vertexShader: VS, depthTest: false, depthWrite: false, toneMapped: false, fragmentShader: 'uniform sampler2D a,b,g1,g2; uniform float k,e,gk; uniform vec2 px; varying vec2 vUv;\n vec3 fit(vec3 v){ vec3 a=v*(v+.0245786)-.000090537; vec3 b=v*(.983729*v+.4329510)+.238081; return a/b; }\n vec3 aces(vec3 c){ const mat3 A=mat3(.59719,.07600,.02840,.35458,.90834,.13383,.04823,.01566,.83777); const mat3 B=mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602); return clamp(B*fit(A*(c/.6)),0.,1.); }\n vec3 rd(vec2 u){ return mix(texture2D(a,u).rgb,texture2D(b,u).rgb,k); }\n void main(){ vec3 c=rd(vUv); if(k>.6){ vec3 bl=(rd(vUv+vec2(px.x,0.))+rd(vUv-vec2(px.x,0.))+rd(vUv+vec2(0.,px.y))+rd(vUv-vec2(0.,px.y)))*.25; c=max(vec3(0.),c+(c-bl)*.32*k); } if(gk>0.) c+=gk*(texture2D(g1,vUv).rgb*.18+texture2D(g2,vUv).rgb*.15); vec2 d=vUv-.5; c*=(1.-dot(d,d)*.22)*e; c=aces(c); float l=dot(c,vec3(.3,.59,.11)); c=clamp(mix(vec3(l),c,1.14),0.,1.); c=mix(c*12.92,1.055*pow(max(c,vec3(1e-5)),vec3(.41666))-.055,step(.0031308,c)); c+=(fract(sin(dot(gl_FragCoord.xy,vec2(12.98,78.23)))*43758.5)-.5)/255.; gl_FragColor=vec4(c,1.); }' });
    // 밤 불빛 번짐: 밝은 곳만 줄여서 흐린 뒤 더함
    ['g1', 'g2'].forEach(function (k) { outM.uniforms[k] = { value: null }; }); outM.uniforms.gk = { value: 0 };
    var hotM = new T.ShaderMaterial({ uniforms: un(), vertexShader: VS, depthTest: false, depthWrite: false, toneMapped: false, fragmentShader: 'uniform sampler2D a,b; uniform float k; uniform vec2 px; varying vec2 vUv; vec3 t(vec2 o){ vec3 c=min(mix(texture2D(a,vUv+o*px).rgb,texture2D(b,vUv+o*px).rgb,k),vec3(5.)); float m=max(c.r,max(c.g,c.b)); return c*smoothstep(.35,1.1,m); } void main(){ gl_FragColor=vec4((t(vec2(-1.,-1.))+t(vec2(1.,-1.))+t(vec2(-1.,1.))+t(vec2(1.,1.)))*.25,1.); }' });
    var blurM = new T.ShaderMaterial({ uniforms: un(), vertexShader: VS, depthTest: false, depthWrite: false, toneMapped: false, fragmentShader: 'uniform sampler2D a; uniform vec2 px; varying vec2 vUv; void main(){ vec3 c=texture2D(a,vUv).rgb*.227; c+=(texture2D(a,vUv+px*1.385).rgb+texture2D(a,vUv-px*1.385).rgb)*.316; c+=(texture2D(a,vUv+px*3.231).rgb+texture2D(a,vUv-px*3.231).rgb)*.0705; gl_FragColor=vec4(c,1.); }' });
    function blur(s, d, x, y) { blurM.uniforms.a.value = s.texture; blurM.uniforms.px.value.set(x / s.width, y / s.height); pass(blurM, d); }
    function glow() { var g = RT.g; if (!g) g = RT.g = [0, 0, 0, 0].map(function () { return mk(HF, false, false); }); var w = Math.max(8, RT.w >> 2), h = Math.max(8, RT.h >> 2); if (g[0].width !== w || g[0].height !== h) { g[0].setSize(w, h); g[1].setSize(w, h); g[2].setSize(Math.max(4, w >> 2), Math.max(4, h >> 2)); g[3].setSize(Math.max(4, w >> 2), Math.max(4, h >> 2)); }
      var u = hotM.uniforms, o = outM.uniforms; u.a.value = o.a.value; u.b.value = o.b.value; u.k.value = o.k.value; u.px.value.set(1 / RT.w, 1 / RT.h); pass(hotM, g[0]); blur(g[0], g[1], 1, 0); blur(g[1], g[0], 0, 1); blur(g[0], g[2], 2, 0); blur(g[2], g[3], 0, 1); blur(g[3], g[2], 1.6, 0); blur(g[2], g[3], 0, 1.6); o.g1.value = g[0].texture; o.g2.value = g[3].texture; o.gk.value = 1; }
    function mk(type, ms, depth) { var o = { type: type, format: T.RGBAFormat, minFilter: T.LinearFilter, magFilter: T.LinearFilter, depthBuffer: depth, stencilBuffer: depth, generateMipmaps: false }, r = ms ? new T.WebGLMultisampleRenderTarget(4, 4, o) : new T.WebGLRenderTarget(4, 4, o); if (ms) r.samples = 4; return r; }
    function good(r) { renderer.setRenderTarget(r); var k = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE; renderer.setRenderTarget(null); return k; }
    function setupRT() {
      if (!okGL) return false; var flin = !!renderer.extensions.get('OES_texture_float_linear'); RT = { live: mk(HF, true, true), one: mk(HF, false, true), acc: [mk(flin && !phone ? FL : HF, false, false), mk(flin && !phone ? FL : HF, false, false)], w: 0, h: 0 };
      if (!good(RT.live)) RT.live = mk(HF, false, true); return good(RT.live) && good(RT.one) && good(RT.acc[0]);
    }
    var sz = new T.Vector2(); function fitRT() { renderer.getDrawingBufferSize(sz); if (RT.w !== sz.x || RT.h !== sz.y) { RT.w = sz.x; RT.h = sz.y; [RT.live, RT.one, RT.acc[0], RT.acc[1]].forEach(function (r) { r.setSize(sz.x, sz.y); }); REAL.n = 0; outM.uniforms.px.value.set(1 / sz.x, 1 / sz.y); } }
    function pass(m, t) { quad.material = m; renderer.setRenderTarget(t); renderer.render(qS, qC); renderer.setRenderTarget(null); }
    function hal(i, b) { var f = 1, r = 0; while (i > 0) { f /= b; r += f * (i % b); i = Math.floor(i / b); } return r; }
    var sun = S.lights.sun, sd = new T.Vector3(), d1 = new T.Vector3(), u1 = new T.Vector3(), u2 = new T.Vector3(), cen = new T.Vector3(), ext = 250, still = 0, alt = 30, shKey = '', skyC = new T.Color(), sunI = 0, skyI = 1, EXP = 1;
    function light() { // 해 높이에 따른 빛깔과 세기
      var s = S.getSun(); alt = s.alt; sd.copy(s.dir).normalize(); U.uSun.value.copy(sd); var a = Math.max(0, Math.min(1, alt / 32)), up = Math.max(0, Math.min(1, (alt + 1) / 5));
      sunI = 2.4 * up * (.45 + .55 * Math.pow(a, .6)); sun.color.setRGB(1, .80 + .145 * Math.pow(a, .7), .55 + .33 * Math.pow(a, .7)); skyI = .40 + .22 * a; skyC.setRGB(.84 + .05 * (1 - a), .92, 1.04); U.uHaze.value.setRGB(.60 + .12 * (1 - a), .68, .77 - .13 * (1 - a)).multiplyScalar(.82 * (.62 + .38 * a)); if (night) U.uHaze.value.setRGB(.0085, .0095, .0125); skyU.uUp.value.setRGB(.115, .265, .56).multiplyScalar(.7 + .3 * a); U.uNight.value = night ? 1 : 0; EXP = night ? 1.45 : .77 + .24 * (1 - a);
    }
    var jx = 0, jz = 0; function aim(l, dir, e) { l.target.position.copy(cen); l.target.position.x += jx; l.target.position.z += jz; l.position.copy(l.target.position).addScaledVector(dir, 700); l.target.updateMatrixWorld(); var c = l.shadow.camera, v = Math.min(e, e * Math.abs(dir.y) + 115 * Math.sqrt(1 - dir.y * dir.y)); if (c.right !== e || Math.abs(c.top - v) > .5) { c.left = -e; c.right = e; c.bottom = -v; c.top = v; c.near = 60; c.far = 1500; c.updateProjectionMatrix(); } }
    function frameShadow() { if (fly.on) { cen.set(45, 60, 20); ext = 520; return; } var A = REAL.around(), dist = camera.position.distanceTo(S.controls.target); cen.copy(S.controls.target); cen.x = Math.max(-60, Math.min(200, cen.x)); cen.z = Math.max(A ? -460 : -90, Math.min(240, cen.z)); cen.y = Math.max(45, Math.min(90, cen.y)); ext = Math.max(75, Math.min(A ? 660 : 290, dist * (A ? .85 : .62))); if (ext > 230) { var cq = Math.min(1, (ext - 230) / (A ? 400 : 60)), cz = A ? -70 : 72; cen.x += ((A ? 20 : 72) - cen.x) * cq; cen.z += (cz - cen.z) * cq; } ext = Math.round(ext / 5) * 5; var tx = ext / 512; cen.x = Math.round(cen.x / tx) * tx; cen.z = Math.round(cen.z / tx) * tx; }
    var outM0 = null; function visible() { var A = REAL.around(), h = !A; if (AR) { AR.group.visible = A; AR.night(night); } if (plants) plants.farGroup.visible = A; U.uSolo.value = h ? 1 : 0; if (night && AR && !NL) lampsOn(); U.uLamp.value = NL ? 1 : 0; if (NL) { NL.group.visible = night && A; if (night) NL.px(RT.h, camera.fov, renderer.getPixelRatio()); } gO.children.forEach(function (o) { if (o.name === 'real-out') { outM0 = outM0 || o.material; o.material = h ? [hideM, hideM] : outM0; } else o.visible = !h; }); // 숨겨도 그림자는 그대로
      U.uJ.value = 0; U.uCut.value.w = 0; gCrown.visible = true; if (night) signs.forEach(function (s) { s.m.material.emissiveIntensity = 2.4; }); var nw = scene.getObjectByName('night-windows'); if (nw) nw.visible = false; if (S.groups.trees) S.groups.trees.visible = false; skyL.visible = bounce.visible = !night; }
    var NL = null; function lampsOn() { // 밤 불빛은 처음 켤 때 한 번 만듦
      var t1 = performance.now(); try { NL = window.REAL_NIGHT.build({ T: T, D: D, Geo: Geo, P2: P2, edges: edges, inP: inP, hsh: hsh, phone: phone, detM: detM, gates: GATES, trees: pdata.trees, maskAt: maskAt, maskOut: AR.maskOut, farY: AR.farY, siteDist: siteDist, townM: townM }, AR, AR.town); U.tNi.value = NL.inner; U.tNo.value = NL.outer; gR.add(NL.group); REAL.NL = NL; REAL.msN = Math.round(performance.now() - t1); } catch (e) { console.error('[real]', e); NL = { group: new T.Group(), px: function () {} }; }
    }
    function nightTune(k) { var g = scene.getObjectByName('night-landscape-lights'); if (!g) return; g.traverse(function (o) { if (o.isDirectionalLight || o.isHemisphereLight) { if (o.userData.i0 === undefined) o.userData.i0 = o.intensity; o.intensity = o.userData.i0 * (k ? .4 : 1); } else if (o.isPointLight) o.visible = !k; else if (o.isMesh && o.material.isMeshBasicMaterial && o.material.transparent && !o.material.vertexColors) { var u0 = o.material.userData; if (u0.o0 === undefined) u0.o0 = o.material.opacity; o.material.opacity = u0.o0 * (k ? .55 : 1); } else if (o.isSprite) { if (o.material.userData.o0 === undefined) o.material.userData.o0 = o.material.opacity; o.material.opacity = o.material.userData.o0 * (k ? .12 : 1); } }); } // 밝은 곳이 번지지 않게 실사에서만 낮춤
    function quick() {
      jx = jz = 0; light(); frameShadow(); visible(); env(); var k = [sd.x.toFixed(3), sd.y.toFixed(3), cen.x.toFixed(1), cen.y.toFixed(1), cen.z.toFixed(1), ext, sun.castShadow, U.uSolo.value, night, REAL.sv | 0].join();
      if (!night) { aim(sun, sd, ext); sun.intensity = sunI; d1.set(.22, 1, .34).normalize(); aim(skyL, d1, ext); skyL.color.copy(skyC); skyL.intensity = skyI * .95; bounce.intensity = .34; U.uEnvD.value = .55; }
      else U.uEnvD.value = .6;
      if (k !== shKey) { renderer.shadowMap.needsUpdate = true; shKey = k; }
      renderer.setRenderTarget(RT.live); renderer.render(scene, camera); renderer.setRenderTarget(null); REAL.n = 0; still = 0; present();
    }
    function accum() {
      var i = REAL.n + 1; U.uJ.value = i; if (!night) {
        jx = (hal(i, 11) - .5) * ext / 260; jz = (hal(i, 13) - .5) * ext / 260;
        u1.set(0, 1, 0).cross(sd).normalize(); u2.crossVectors(sd, u1); var ra = Math.sqrt(hal(i, 2)) * .0062, an = hal(i, 3) * 6.28318; d1.copy(sd).addScaledVector(u1, Math.cos(an) * ra).addScaledVector(u2, Math.sin(an) * ra).normalize(); aim(sun, d1, ext); sun.intensity = sunI;
        var z = .06 + .94 * hal(i, 5), ph = hal(i, 7) * 6.28318, s = Math.sqrt(1 - z * z); d1.set(Math.cos(ph) * s, z, Math.sin(ph) * s); aim(skyL, d1, ext); skyL.color.copy(skyC).multiplyScalar(1); skyL.intensity = skyI * 2.05 * (1.25 - .45 * z); bounce.intensity = .26; U.uEnvD.value = .10; renderer.shadowMap.needsUpdate = true; shKey = '';
      }
      var vw = camera.view && camera.view.enabled ? Object.assign({}, camera.view) : null, fw = vw ? vw.fullWidth : RT.w, fh = vw ? vw.fullHeight : RT.h, px1 = (vw ? vw.width : RT.w) / RT.w * 1.3; // 세대 포커스가 화면을 옮겨 둔 만큼은 그대로 두고 흔듦
      camera.setViewOffset(fw, fh, (vw ? vw.offsetX : 0) + (hal(i, 2) - .5) * px1, (vw ? vw.offsetY : 0) + (hal(i, 3) - .5) * px1, vw ? vw.width : RT.w, vw ? vw.height : RT.h); renderer.setRenderTarget(RT.one); renderer.render(scene, camera); renderer.setRenderTarget(null);
      if (vw) camera.setViewOffset(vw.fullWidth, vw.fullHeight, vw.offsetX, vw.offsetY, vw.width, vw.height); else camera.clearViewOffset();
      addM.uniforms.a.value = RT.acc[0].texture; addM.uniforms.b.value = RT.one.texture; addM.uniforms.k.value = 1 / i; pass(addM, RT.acc[1]); RT.acc.reverse(); REAL.n = i;
    }
    function present() { var o = outM.uniforms; o.a.value = RT.live.texture; o.b.value = RT.acc[0].texture; o.k.value = REAL.n ? Math.min(1, Math.pow(REAL.n / (phone ? 16 : 24), 1.4)) : 0; o.e.value = EXP; if (night) glow(); else o.gk.value = 0; pass(outM, null); note(); }
    var lastP = -1; function note() { if (busy) return; var p = REAL.n && REAL.n < FR ? Math.round(REAL.n / FR * 10) * 10 : 0; if (p === lastP || !nEl) return; lastP = p; nEl.textContent = p ? '실사로 다듬는 중 ' + p + '%' : ''; nEl.hidden = !p; }

    // ---------- 켜고 끄기
    var saved = null, old = [];
    function originals(v) { old.forEach(function (o) { o.visible = v; }); }
    function enable() {
      if (REAL.on || !REAL.ready) return; REAL.on = true; saved = { env: scene.environment, auto: renderer.shadowMap.autoUpdate, type: renderer.shadowMap.type, col: sun.color.clone(), sc: { l: sun.shadow.camera.left, r: sun.shadow.camera.right, t: sun.shadow.camera.top, b: sun.shadow.camera.bottom, n: sun.shadow.camera.near, f: sun.shadow.camera.far }, bias: sun.shadow.bias, nb: sun.shadow.normalBias, hemi: S.lights.hemi.visible };
      old = [S.groups.ground, S.groups.facilities, S.groups.outside]; Object.keys(S.groups.dongs).forEach(function (k) { old.push(S.groups.dongs[k]); }); if (S.groups.trees) old.push(S.groups.trees); originals(false); gR.visible = true; scene.add(skyL, skyL.target, bounce); S.lights.hemi.visible = false; renderer.shadowMap.autoUpdate = false; S.controls.maxPolarAngle = Math.PI * .62; sun.shadow.bias = -.0005; sun.shadow.normalBias = .28;
      signs.forEach(function (s) { s.m.material.color.set(0xeef0f2); s.m.material.metalness = 0; }); if (night) nightTune(true); shKey = ''; envKey = ''; document.documentElement.classList.add('real-on'); ui(); S.requestRender();
    }
    function disable() {
      if (!REAL.on) return; REAL.on = false; originals(true); gR.visible = false; scene.remove(skyL, skyL.target, bounce); if (!night) S.lights.hemi.visible = saved.hemi; scene.environment = saved.env; S.controls.maxPolarAngle = Math.PI * .49; renderer.shadowMap.autoUpdate = saved.auto; renderer.shadowMap.needsUpdate = true; sun.color.copy(saved.col); var c = sun.shadow.camera, q = saved.sc; c.left = q.l; c.right = q.r; c.top = q.t; c.bottom = q.b; c.near = q.n; c.far = q.f; c.updateProjectionMatrix(); sun.shadow.bias = saved.bias; sun.shadow.normalBias = saved.nb; sun.target.position.set(72, 52, 78); var nw = scene.getObjectByName('night-windows'); if (nw) nw.visible = true; nightTune(false);
      signs.forEach(function (s) { s.m.material.color.setHex(night ? 0x8A9099 : 0x3E4654); s.m.material.metalness = .35; }); document.documentElement.classList.remove('real-on'); if (nEl) nEl.hidden = true; ui(); S.setMinute(S.getMinute()); S.requestRender();
    }
    function sync() { var on = !dead && REAL.ready; if (on) enable(); else disable(); window.dispatchEvent(new CustomEvent('site-around', { detail: { on: on && REAL.around(), real: on } })); shKey = ''; S.requestRender(); }
    REAL.active = function () { return REAL.on; };
    function ground() { var p = camera.position, c = Math.abs(p.x - 70.5) < 219 && Math.abs(p.z - 69) < 233, h = (AR ? AR.heightAt(p.x, p.z) : c ? heightAt(p.x, p.z) : 48) + 1.6; if (p.y < h) { p.y = h; camera.lookAt(S.controls.target); return true; } return false; } // 땅속으로 내려가지 않게
    REAL.step = function (dirty) { fitRT(); if (!fly.on) ground(); camera.updateMatrixWorld(); if (dirty) { quick(); return; } if (++still < 5 || REAL.n >= FR) return; var t0 = performance.now(), k = 0; do { accum(); k++; } while (k < 3 && REAL.n < FR && performance.now() - t0 < 7); present(); };
    REAL.full = function (n) { fitRT(); ground(); camera.updateMatrixWorld(); quick(); for (var i = 0; i < (n || 48); i++) accum(); present(); };
    REAL.set = function (v) { dead = !v; sync(); ui(); }; REAL.ok = function () { return !dead && !REAL.err; };
    var plants = null; function applySeason() { if (!plants) return; var r = plants.setSeason('month', month); U.uGreen.value = r.green; if (AR) AR.season(r.green); REAL.sv = (REAL.sv | 0) + 1; ui(); S.requestRender(); }

    // ---------- 드론 영상 (2블럭 둘레를 한 바퀴, 늘 단지 가운데를 봄)
    var FP = [[[-196, 182, 304], [56, 66, 80]], [[-40, 140, 356], [58, 74, 84]], [[118, 120, 348], [58, 76, 88]], [[262, 158, 262], [60, 72, 80]], [[322, 184, 92], [58, 66, 78]], [[262, 206, -92], [58, 62, 76]], [[72, 220, -186], [58, 60, 78]], [[-134, 208, -118], [58, 62, 80]], [[-240, 188, 74], [56, 64, 80]]];
    var pC = new T.CatmullRomCurve3(FP.map(function (q) { return new T.Vector3().fromArray(q[0]); }), true, 'centripetal'), tC = new T.CatmullRomCurve3(FP.map(function (q) { return new T.Vector3().fromArray(q[1]); }), true, 'centripetal'), FT = 96, fly = { on: false, u: 0, last: 0, k: 1, p0: new T.Vector3(), t0: new T.Vector3(), ms: 0, n: 0 }, pr0 = 0, fp = new T.Vector3(), ft = new T.Vector3(), seen = true;
    pC.arcLengthDivisions = 600;
    function scale(k) { if (!pr0) pr0 = renderer.getPixelRatio(); renderer.setPixelRatio(pr0 * k); var el = renderer.domElement.parentNode; renderer.setSize(el.clientWidth, el.clientHeight, false); REAL.scale = k; }
    function flyStart() { want = false; if (!around || !AR || !REAL.on || fly.on || (S.roomOpen && S.roomOpen())) return; fly.on = true; fly.last = 0; fly.k = 0; fly.ms = fly.n = 0; fly.p0.copy(camera.position); fly.t0.copy(S.controls.target); S.controls.autoRotate = false; // 지금 자리에서 가장 가까운 길목부터
      var best = 1e9; for (var i = 0; i < 96; i++) { var d = pC.getPointAt(i / 96, fp).distanceTo(camera.position); if (d < best) { best = d; fly.u = i / 96; } } pr0 = renderer.getPixelRatio(); if (REAL.scale0) scale(REAL.scale0); ui(); S.requestRender(); }
    function flyStop(home) { want = false; if (!fly.on) return; fly.on = false; if (pr0) { scale(1); pr0 = 0; } shKey = ''; ui(); S.requestRender(); if (home && S.goHome) S.goHome(); } // home: 버튼으로 끄면 우리 단지 가운데로
    REAL.flying = function () { return fly.on; }; REAL.flyStart = flyStart; REAL.flyStop = flyStop; REAL.flyAt = function (u) { fly.u = u; fly.k = 1; };
    REAL.flyStep = function (now) {
      if (!seen) { fly.last = 0; return; } var dt = fly.last ? Math.min(.1, (now - fly.last) / 1000) : 0, raw = fly.last ? now - fly.last : 0; fly.last = now; fly.u = (fly.u + dt / FT) % 1; if (fly.k < 1) fly.k = Math.min(1, fly.k + dt / 3.2);
      pC.getPointAt(fly.u, fp); tC.getPoint(pC.getUtoTmapping(fly.u), ft); if (camera.aspect < 1.1) fp.sub(ft).multiplyScalar(1 + (1.1 - Math.max(.7, camera.aspect)) * .85).add(ft); var e = fly.k * fly.k * (3 - 2 * fly.k); if (fly.k < 1) { fp.lerpVectors(fly.p0, fp, e); ft.lerpVectors(fly.t0, ft, e); }
      camera.position.copy(fp); S.controls.target.copy(ft); camera.lookAt(ft); if (AR) AR.drive(dt); S.requestRender();
      // 느린 기기는 해상도를 낮춰 끊기지 않게 (낮춰도 빨라지지 않으면 원래 화질로, 그래도 느리면 먼 나무와 잔부품을 뺌)
      if (raw && raw < 500) { fly.ms += raw; if (++fly.n >= 24) { var m = fly.ms / fly.n, k = REAL.scale || 1; REAL.fps = Math.round(1000 / m); if (AR && !AR.lite && m > 60 && (fly.done || k <= .5)) { AR.lite = true; AR.trees.visible = false; AR.group.children.forEach(function (o) { if (/det|noc|parked/.test(o.name)) o.visible = false; }); } if (fly.pm && !fly.done) { if (m > fly.pm * .9) { fly.done = true; REAL.scale0 = fly.pk; scale(fly.pk); } fly.pm = 0; } else if (m > 42 && k > .5 && !fly.done) { fly.pm = m; fly.pk = k; REAL.scale0 = Math.max(.5, k * .8); scale(REAL.scale0); } fly.ms = fly.n = 0; } }
    };
    ['pointerdown', 'wheel', 'touchstart'].forEach(function (n) { renderer.domElement.addEventListener(n, function () { flyStop(); }, { capture: true, passive: true }); });
    window.addEventListener('keydown', function (e) { if (e.key === 'Escape') flyStop(true); });
    if (window.IntersectionObserver) new IntersectionObserver(function (x) { seen = x[x.length - 1].isIntersecting; if (seen && fly.on) S.requestRender(); }).observe(renderer.domElement);

    // ---------- 버튼 하나로 화면 바꾸기 + 전체 화면
    var nEl = null, box = null, bGo = null, bCol = null, bFull = null, vp = renderer.domElement.parentNode, root = document.documentElement;
    var STEPS = [['실사 끔', '우리 단지만'], ['실사 켬', '주변까지'], ['야간 경관조명', '불 켠 저녁'], ['드론샷', '2블럭 한 바퀴']], COLS = [['live', '실시간 햇빛'], ['calc', '협의회 계산'], ['rep', '보고서 2021.8'], ['g23', '그라몽 2023.05']];
    function colNow() { var m = S.getMode ? S.getMode() : 'live'; for (var i = 0; i < 4; i++) if (COLS[i][0] === m) return i; return 0; }
    function colNext() { if (!S.setMode) return; if (night) { if (REAL.err || dead) setNight(false); else goStep(1); } S.setMode(COLS[(colNow() + 1) % 4][0]); ui(); S.requestRender(); }   // 밤에는 색이 보이지 않으므로 낮으로 바꿔서 보여 줌
    window.addEventListener('site-mode', function () { ui(); });
    function stepNow() { return fly.on || want ? 3 : night ? 2 : around ? 1 : 0; }
    function setNight(v) { if (S.nightLights && night !== v) S.nightLights.set(v); }
    function setAround(v) { // 주변 동네 자료는 처음 켤 때만 받음
      v = !!v; if (v === around) return; around = v; if (v && !AR) loadAround().then(function () { sync(); if (want) flyStart(); S.requestRender(); }); else sync();
    }
    function goStep(i) { var was = stepNow(); i = ((i % 4) + 4) % 4; if (REAL.err || dead) { setNight(!night); ui(); return; } if (i !== 3) flyStop(was === 3); setNight(i === 2); setAround(i > 0); if (i === 3) { want = true; if (AR) flyStart(); } ui(); S.requestRender(); }
    REAL.setAround = function (v) { setAround(v); ui(); }; REAL.around = function () { return around && !!AR; }; REAL.goStep = goStep; REAL.stepNow = stepNow;
    function fullOn() { return root.classList.contains('full'); }
    function setFull(v) { root.classList.toggle('full', v); ui(); window.dispatchEvent(new CustomEvent('site-full', { detail: { on: v } })); }
    function fsEl() { return document.fullscreenElement || document.webkitFullscreenElement; }
    function toggleFull() { // 아이폰처럼 전체 화면 기능이 없는 기기는 창을 가득 채우는 것으로 대신함
      if (fullOn()) { if (fsEl()) (document.exitFullscreen || document.webkitExitFullscreen).call(document); setFull(false); return; }
      setFull(true); var f = vp.requestFullscreen || vp.webkitRequestFullscreen; if (f) try { var p = f.call(vp); if (p && p.catch) p.catch(function () { /* 창 가득으로 유지 */ }); } catch (e) { /* 창 가득으로 유지 */ }
    }
    ['fullscreenchange', 'webkitfullscreenchange'].forEach(function (n) { document.addEventListener(n, function () { if (!fsEl() && fullOn()) setFull(false); }); });
    window.addEventListener('keydown', function (e) { if (e.key === 'Escape' && fullOn() && !fsEl() && !(S.roomOpen && S.roomOpen())) setFull(false); });
    function ui() {
      var cp = document.querySelector('.nlx p[aria-live]'); if (cp && !cp.__r && !REAL.err && !dead) { cp.__r = 1; cp.textContent = phone ? '옥상 조명 = 승인본 8개동 · 창·길 불빛은 점등식 모습 보고 어림' : '옥상 조명: 2026.03 승인본 8개동 · 3000K · LED 234개 (크기 추정) · 창과 길 불빛은 점등식 모습을 보고 어림'; }
      if (!box) {
        var css = document.createElement('style'); css.textContent = (phone ? '.nlx p[aria-live]{max-width:100%;word-break:keep-all}' : '') + '.nlx>button{display:none!important}.nlx .rlx{display:flex;gap:6px;justify-content:flex-end;align-items:stretch}.nlx .rlx button{min-height:44px;padding:5px 12px;border-radius:8px;gap:9px}.rlx .go{min-width:142px;justify-content:space-between;text-align:left}.rlx .go b{display:block;font-size:14px;line-height:1.2;white-space:nowrap}.rlx .go small{display:block;font-size:11.5px;font-weight:500;opacity:.78;margin-top:1px}.rlx .dots{display:grid;grid-template-columns:repeat(2,6px);gap:4px}.nlx .rlx .dots i{width:6px;height:6px;border-radius:50%;background:currentColor;opacity:.25;box-shadow:none}.nlx .rlx .dots i.on{opacity:1}.nlx .rlx .go[data-s="1"]{background:#2b4a63;border-color:#2b4a63;color:#fff}.nlx .rlx .go[data-s="2"]{background:#1B2233;border-color:#7A5A2E;color:#FFE2B8}.nlx .rlx .go[data-s="3"]{background:#a84c19;border-color:#a84c19;color:#fff}.nlx .rlx .fs{background:color-mix(in srgb,var(--panel,#fff) 90%,transparent);color:var(--ink,#16202B);border-color:var(--line,#D3DAE2)}.nlx .rlx .col{background:color-mix(in srgb,var(--panel,#fff) 90%,transparent);color:var(--ink,#16202B);border-color:var(--line,#D3DAE2)}.nlx .rlx .col[data-c]:not([data-c="0"]){background:#1f6b46;border-color:#1f6b46;color:#fff}.rlx .fs svg{width:17px;height:17px;flex:none}.rnote{position:absolute;left:10px;bottom:10px;margin:0;z-index:3;pointer-events:none;font-size:11.5px;padding:4px 9px;border-radius:5px;background:rgba(255,255,255,.86);color:#3a4654}.rnote[hidden]{display:none}.rlx [hidden]{display:none!important}:root.real-on .sfade{display:none}:root.cap .rlx,:root.cap .rnote,:root.isolating .rlx .go,:root.isolating .rnote,:root.isolating .nlx p{display:none!important}@container (max-width:790px){.nlx .rlx button{padding:5px 10px;gap:8px}.rlx .go{min-width:0}.nlx .rlx .fs{flex:none;flex-direction:column;justify-content:center;gap:3px;font-size:10px;padding:4px 7px}}@container (max-width:430px){.nlx{left:10px;right:10px;max-width:none;justify-items:stretch}.nlx .rlx{gap:5px}.nlx .rlx button{padding:5px 8px;gap:4px}.nlx .rlx .go{flex:1 1 0;min-width:0}.rlx .go b{font-size:13px;white-space:nowrap}.rlx .go small{font-size:11px;white-space:nowrap}.nlx .rlx .fs{gap:3px;padding:4px 7px}}'; document.head.appendChild(css);
        var host = document.querySelector('.nlx'); if (!host) { host = document.createElement('div'); host.className = 'nlx'; host.style.cssText = 'position:absolute;top:10px;right:10px;z-index:4;display:grid;justify-items:end;gap:4px'; vp.appendChild(host); }
        box = document.createElement('div'); box.className = 'rlx'; bGo = document.createElement('button'); bGo.type = 'button'; bGo.className = 'go'; bGo.addEventListener('click', function () { goStep(stepNow() + 1); });
        bCol = document.createElement('button'); bCol.type = 'button'; bCol.className = 'go col'; bCol.addEventListener('click', colNext);
        bFull = document.createElement('button'); bFull.type = 'button'; bFull.className = 'fs'; bFull.addEventListener('click', toggleFull);
        box.appendChild(bGo); box.appendChild(bCol); box.appendChild(bFull); nEl = document.createElement('p'); nEl.className = 'rnote'; nEl.hidden = true; host.insertBefore(box, host.firstChild); vp.appendChild(nEl);
      }
      var i = stepNow(), bad = REAL.err || dead, s = bad ? [night ? '야간 경관조명' : '낮 화면', night ? '누르면 낮으로' : '누르면 야간 조명'] : STEPS[i], h = '<span><b>' + s[0] + '</b><small>' + s[1] + '</small></span>' + (bad ? '' : '<span class="dots" aria-hidden="true">' + [0, 1, 3, 2].map(function (k) { return '<i' + (k === i ? ' class="on"' : '') + '></i>'; }).join('') + '</span>');
      if (bGo.__h !== h) { bGo.innerHTML = h; bGo.__h = h; } bGo.setAttribute('data-s', bad ? (night ? 2 : 0) : i); bGo.title = bad ? REAL.err || '' : '누를 때마다 바뀝니다: 실사 끔 → 실사 켬 → 야간 경관조명 → 드론샷'; bGo.setAttribute('aria-label', bad ? s.join(', ') : '지금 ' + s[0] + '. 누르면 ' + STEPS[(i + 1) % 4][0] + '(으)로 바뀝니다');
      var c = colNow(), ch = '<span><b>세대 색 표시</b><small>' + COLS[c][1] + '</small></span><span class="dots" aria-hidden="true">' + [0, 1, 3, 2].map(function (k) { return '<i' + (k === c ? ' class="on"' : '') + '></i>'; }).join('') + '</span>'; bCol.hidden = !S.setMode; if (bCol.__h !== ch) { bCol.innerHTML = ch; bCol.__h = ch; } bCol.setAttribute('data-c', c); bCol.title = '누를 때마다 바뀝니다: 실시간 햇빛 → 협의회 계산 → 보고서 2021.8 → 그라몽 2023.05'; bCol.setAttribute('aria-label', '세대 색 표시, 지금 ' + COLS[c][1] + '. 누르면 ' + COLS[(c + 1) % 4][1] + '(으)로 바뀝니다');
      var f = fullOn(), g = '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="' + (f ? 'M8 3v5H3M12 3v5h5M8 17v-5H3M12 17v-5h5' : 'M3 8V3h5M17 8V3h-5M3 12v5h5M17 12v5h-5') + '"/></svg>' + (f ? '닫기' : '전체 화면'); if (bFull.__h !== g) { bFull.innerHTML = g; bFull.__h = g; } bFull.setAttribute('aria-pressed', String(f)); bFull.setAttribute('aria-label', f ? '전체 화면 닫기' : '전체 화면');
      if (nEl && (REAL.err || busy)) { nEl.textContent = REAL.err ? '실사 화면을 쓸 수 없는 기기입니다' : busy; nEl.hidden = false; lastP = -1; } else if (nEl && nEl.textContent === '주변 동네 불러오는 중') { nEl.hidden = true; nEl.textContent = ''; }
    }
    window.addEventListener('site-room', function (e) { if (e.detail && e.detail.active) flyStop(); ui(); }); window.addEventListener('site-night', function (e) { night = !!(e.detail && e.detail.active); root.classList.toggle('is-night', night); envKey = ''; shKey = ''; if (REAL.on) { signs.forEach(function (s) { s.m.material.color.set(0xeef0f2); }); if (night) nightTune(true); } ui(); S.requestRender(); });
    window.addEventListener('site-month', function (e) { var d = e.detail; month = typeof d === 'number' ? d : d && d.month !== undefined ? d.month : month; applySeason(); });
    renderer.domElement.addEventListener('webglcontextlost', function (e) { e.preventDefault(); });
    ui();

    // ---------- 준비
    function img(u) { return new Promise(function (ok, no) { loader.load(B + u, ok, undefined, function () { no(new Error(u)); }); }); }
    function get(u, k) { return fetch(B + u).then(function (r) { if (!r.ok) throw new Error(u + ' ' + r.status); return r[k](); }); }
    function tune(t) { t.flipY = false; t.wrapS = t.wrapT = T.ClampToEdgeWrapping; t.anisotropy = Math.min(phone ? 4 : 16, renderer.capabilities.getMaxAnisotropy()); t.needsUpdate = true; return t; }
    if (!okGL || !setupRT()) { REAL.err = '이 기기는 실사 화면에 필요한 그래픽 기능이 없어 기존 화면으로 보여 드립니다.'; ui(); tellPage(); return; }
    var t0 = performance.now(), maskAt = null, loading = null; function tellPage() { window.dispatchEvent(new CustomEvent('site-real', { detail: { ready: REAL.ready, err: REAL.err } })); }
    function siteFade() { // 실사 끔: 단지 경계에서 멀어질수록 바닥을 지움
      var W = 148, Hh = 157, a = new Uint8Array(W * Hh * 4), p = P2(D.site), E = edges(p); for (var j = 0; j < Hh; j++) for (var i = 0; i < W; i++) { var x = -150 + (i + .5) / W * 441, z = -165 + (j + .5) / Hh * 468, d = siteDist(x, z, p, E), v = Math.max(0, Math.min(1, 1 - (d - 5) / 30)); v = v * v * (3 - 2 * v); a[(j * W + i) * 4] = v * 255; a[(j * W + i) * 4 + 3] = 255; }
      var t = new T.DataTexture(a, W, Hh, T.RGBAFormat); t.minFilter = t.magFilter = T.LinearFilter; t.needsUpdate = true; return t;
    }
    function siteDist(x, z, p, E) { if (inP(x, z, p)) return 0; var b = 1e9; E.forEach(function (e) { var s = Math.max(0, Math.min(e.L, (x - e.a[0]) * e.t[0] + (z - e.a[1]) * e.t[1])); b = Math.min(b, Math.hypot(x - e.a[0] - e.t[0] * s, z - e.a[1] - e.t[1] * s)); }); return b; }
    function js(u) { return new Promise(function (ok, no) { var s = document.createElement('script'); s.src = u + '?v=1223n'; s.onload = ok; s.onerror = function () { no(new Error(u)); }; document.head.appendChild(s); }); }
    var pdata = null; function loadAround() {
      if (loading) return loading; busy = '주변 동네 불러오는 중'; ui();
      return loading = Promise.all([base, get('town.json', 'json'), get('town_t.bin', 'arrayBuffer'), get('out_h.bin', 'arrayBuffer'), img('mid.jpg'), img('mid_m.jpg'), img('far.jpg'), img('far_m.jpg'), window.REAL_AROUND ? 0 : js('real_around.js'), window.REAL_NIGHT ? 0 : js('real_night.js')]).then(function (a) {
        var t1 = performance.now(); a.slice(4, 8).forEach(tune);
        AR = window.REAL_AROUND.build({ T: T, patch: patch, L3: L3, LA: LA, Geo: Geo, P2: P2, edges: edges, areaOf: areaOf, inP: inP, ekey: ekey, hsh: hsh, U: U, D: D, phone: phone, heightIn: heightAt, landMat: landMat, dress: dress, facM: facM, detM: detM, roofM: roofM, solM: solM, carM: carM, blobM: blobM, hillM: hillM, carGeo: carGeo, detC: { WH: WH, GY: GY, LG: LG } }, { town: a[1], t: a[2], h: a[3], mid: a[4], midm: a[5], far: a[6], farm: a[7] });
        AR.trees = new T.Group(); plants.add(AR.forest, AR.trees, AR.heightAt); AR.group.add(AR.trees); gR.add(AR.group); REAL.AR = AR; REAL.heightAt = AR.heightAt; busy = ''; REAL.msA = Math.round(performance.now() - t1); applySeason(); ui(); window.dispatchEvent(new CustomEvent('site-real', { detail: { around: true } }));
      }).catch(function (e) { console.error('[real]', e); busy = ''; loading = null; around = want = false; ui(); if (nEl) { nEl.textContent = '주변 동네를 불러오지 못했습니다. 다시 눌러 주세요.'; nEl.hidden = false; } sync(); });
    }
    var base = Promise.all([get('ground_h.bin', 'arrayBuffer'), get('plants.json', 'json'), img(phone ? 'ground_2k.jpg' : 'ground_4k.jpg'), img('mask.jpg')]).then(function (a) {
      HA = new Int16Array(a[0]); tune(a[2]); tune(a[3]); gTex.value = a[2]; mTex.value = a[3]; sTex.value = siteFade();
      var c = document.createElement('canvas'); c.width = c.height = 512; var x = c.getContext('2d'); x.drawImage(a[3].image, 0, 0, 512, 512); var md = x.getImageData(0, 0, 512, 512).data; pdata = a[1]; maskAt = function (px, pz, ch) { var i = Math.floor((px + 150) / 441 * 512), j = Math.floor((pz + 165) / 468 * 512); return i < 0 || j < 0 || i > 511 || j > 511 ? 0 : md[(j * 512 + i) * 4 + (ch | 0)] / 255; };
      buildGround(gG); buildDongs(); buildOutside(a[1].ext || []); buildCars(maskAt); var sp = P2(D.site), se = edges(sp);
      plants = window.REAL_PLANTS.build({ T: T, patch: patch, heightAt: heightAt, data: a[1], phone: phone, far: function (x, z) { return siteDist(x, z, sp, se) > 17; } }); gG.add(plants.group, plants.farGroup); scene.add(gR); REAL.plants = plants; REAL.heightAt = heightAt; REAL.ready = true; REAL.ms = Math.round(performance.now() - t0); applySeason(); sync(); ui(); tellPage();
    }); base.catch(function (e) { REAL.err = '실사 자료를 불러오지 못해 기존 화면으로 보여 드립니다. (' + e.message + ')'; console.error('[real]', e); ui(); tellPage(); S.requestRender(); });
    if (around) { around = false; setAround(true); ui(); }
  }
  if (window.SITE) start(window.SITE); else window.addEventListener('site-ready', function () { start(window.SITE); }, { once: true });
})();
