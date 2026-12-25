/* The living sea chart. Everything on the dark parts of the page is drawn by water lines, like an engraved chart:
   a line gets thicker where the land is lit and rises over the mountains (heights: GEBCO 2023, coasts: Natural Earth).
   One WebGL canvas behind the page. It is placed in page coordinates and travels with the page, so the coasts never
   slip against the HTML while scrolling. No library. Without WebGL 2 the page shows a still picture (class "no-gl"). */
(() => {
'use strict';
const d = document, root = d.documentElement;
const quiet = matchMedia('(prefers-reduced-motion: reduce)').matches;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v)), mix = (a, b, t) => a + (b - a) * t, ease = t => t * t * (3 - 2 * t);

/* ------------------------------------------------------------------ animals: outlines that move
   Each draws itself with the head to the right, about 1 unit long, centred on 0,0. */
function curve(c, p, close) {                                  /* smooth line through points */
  const n = p.length, at = i => (close ? p[(i + n) % n] : p[clamp(i, 0, n - 1)]);
  c.moveTo(p[0][0], p[0][1]);
  for (let i = 0; i < (close ? n : n - 1); i++) {
    const a = at(i - 1), b = at(i), e = at(i + 1), f = at(i + 2);
    c.bezierCurveTo(b[0] + (e[0] - a[0]) / 6, b[1] + (e[1] - a[1]) / 6, e[0] - (f[0] - b[0]) / 6, e[1] - (f[1] - b[1]) / 6, e[0], e[1]);
  }
  if (close) c.closePath();
}
/* a clupeid of the Bay of Bengal, seen from the side; distances from the snout in body lengths */
const FISH = { len: 1.29,
  up: [[0, .006], [.045, -.036], [.12, -.078], [.25, -.122], [.4, -.142], [.56, -.13], [.72, -.094], [.87, -.054], [.98, -.038]],
  tail: [[1.05, -.066], [1.15, -.12], [1.29, -.178], [1.22, -.09], [1.135, -.004], [1.22, .09], [1.29, .184], [1.15, .122], [1.05, .066]],
  lo: [[.98, .038], [.87, .056], [.72, .102], [.56, .146], [.4, .16], [.25, .142], [.12, .09], [.045, .042]],
  fins: [[[.42, -.137], [.445, -.225], [.475, -.228], [.52, -.168], [.57, -.126]], [[.5, .15], [.545, .198], [.585, .19], [.58, .14]],
    [[.76, .088], [.79, .122], [.86, .092], [.95, .05]], [[.235, .13], [.3, .182], [.36, .186], [.33, .15]]] };
function fish(c, t, beat) {
  /* seen from the side, a swimming fish gets shorter towards the tail each time the tail swings out */
  const N = 24, xs = [0];
  for (let i = 1; i <= N; i++) {
    const s = i / N, th = 1.05 * Math.pow(s, 2.4) * Math.sin(s * 4.4 - t * beat);
    xs.push(xs[i - 1] + Math.cos(th) / N);
  }
  const X = s => { const k = clamp(s / FISH.len, 0, 1) * N, i = Math.min(N - 1, k | 0); return .5 - xs[i] - (xs[i + 1] - xs[i]) * (k - i); };
  const q = l => l.map(p => [X(p[0]), p[1] / FISH.len]);
  c.beginPath(); curve(c, q([...FISH.up, ...FISH.tail, ...FISH.lo]), true);
  for (const p of FISH.fins) curve(c, q(p), true);
  c.fill();
}
const SHELL = [[.235, 0], [.222, .075], [.182, .142], [.108, .194], [.01, .214], [-.1, .2], [-.192, .16], [-.262, .1], [-.312, .034]];
const PADDLE = [[0, -.036], [.08, -.058], [.2, -.052], [.31, -.02], [.352, .012], [.3, .03], [.18, .044], [.06, .04], [-.01, .03]];
const RUDDER = [[0, -.032], [.07, -.046], [.15, -.034], [.178, .002], [.14, .034], [.06, .04], [0, .03]];
function turtle(c, t) {                                        /* olive ridley, seen from above */
  const u = (t * .3) % 1, s = u < .38 ? ease(u / .38) : 1 - ease((u - .38) / .62), h = .5 + .5 * Math.sin(t * 1.9 + 1);
  c.beginPath();
  const limb = (p, x, y, a, k, len) => {
    const co = Math.cos(a), si = Math.sin(a);
    curve(c, p.map(([u1, v]) => [x + u1 * len * co - v * si, k * (y + u1 * len * si + v * co)]), true);
  };
  for (const k of [1, -1]) {
    limb(PADDLE, .15, .15, mix(.86, 2.2, s), k, 1 - .3 * Math.sin(Math.PI * s));
    limb(RUDDER, -.232, .118, mix(2.35, 2.75, h), k, 1);
  }
  curve(c, [...SHELL, [-.325, 0], ...SHELL.slice(1).reverse().map(p => [p[0], -p[1]])], true);
  curve(c, [[.2, -.05], [.27, -.06], [.335, -.05], [.385, 0], [.335, .05], [.27, .06], [.2, .05]], true);
  c.fill('nonzero');
}
const paths = q => [...d.querySelectorAll(q)].map(e => ({ p: new Path2D(e.getAttribute('d')), at: (e.dataset.at || '0 0').split(' ').map(Number) }));
const BODY = paths('#shrimp-art .o,#shrimp-art .cr,#shrimp-art .far-o'), LIMB = paths('#shrimp-art .limb-o'), LEG = paths('#shrimp-art .leg-o');
function shrimp(c, t) {                                        /* the user's own shrimp, traced from the field photo */
  c.save(); c.scale(-1 / 1000, 1 / 1000); c.translate(-500, -267);
  BODY.forEach(b => c.fill(b.p)); LEG.forEach(b => c.fill(b.p));
  LIMB.forEach((b, i) => { const [x, y] = b.at; c.save(); c.translate(x, y); c.rotate(.26 * Math.sin(t * 6.4 + i * .8)); c.translate(-x, -y); c.fill(b.p); c.restore(); });
  c.lineWidth = 7; c.lineCap = 'round';
  for (const k of [0, 1]) {
    c.beginPath(); c.moveTo(105, 235);
    const y = k ? 60 : 420;
    c.bezierCurveTo(-60, 250 + (k ? -120 : 120), 60, y + 20 * Math.sin(t * .9 + k), 420, y + (k ? -40 : 60) + 26 * Math.sin(t * .8 + k * 2));
    c.stroke();
  }
  c.restore();
}
function school(c, t) {
  for (const [x, y, s, o] of [[.27, -.03, .36, 0], [-.06, -.2, .32, 1.7], [-.1, .13, .34, .8], [-.37, -.05, .29, 2.6], [-.36, .24, .27, 3.4], [.2, .27, .28, 4.4]]) {
    c.save(); c.translate(x + .012 * Math.sin(t * .7 + o * 2), y + .014 * Math.sin(t * .9 + o)); c.scale(s, s); fish(c, t + o, 5.6); c.restore();
  }
}
const DRAW = { school, turtle, shrimp, shad: (c, t) => fish(c, t, 4.2) };

/* ------------------------------------------------------------------ the loop; page.js adds hooks (swimmer, thread) */
const chart = d.querySelector('.chart-in'), view = d.querySelector('.chart'), hooks = window.SEA_HOOKS = window.SEA_HOOKS || [];
const cv = d.querySelector('canvas.sea');
const gl = cv && chart && cv.getContext('webgl2', { alpha: false, antialias: false, depth: false, stencil: false, powerPreference: 'low-power' });
let T = 30, on = !d.hidden, last = 0, live = 0, used = 0, paint = null, layout = () => {}, slower = null, beat = 31, sum = 0, cnt = 0, bad = -1, weak = false, halt = false, rate = 31;
function step(dt) {
  T += dt;
  for (const h of hooks) h(T, dt);
  if (paint) paint(dt, scrollY);
}
function frame(now) {
  if (!on || halt) return;
  requestAnimationFrame(frame);
  const dt = now - last, idle = now - used > 60000;
  if (dt < (now < live && !weak ? 0 : idle ? 66 : rate)) return;          /* about 30 pictures a second, fewer when nobody moves */
  last = now;
  if (!idle) { sum += Math.min(dt, 400); cnt++; }
  if (sum > 1000) {                                              /* two slow seconds one after the other (the first after loading does not count) */
    beat = sum / cnt; sum = cnt = 0; bad = beat > rate + 15 ? bad + 1 : Math.min(bad + 1, 0);
    if (!window.SEA.fix && (bad > 1 || bad > 0 && beat > 140)) { bad = -1; if (slower) slower(beat); else if (beat > 100) halt = true; }   /* the drawing may stand still */
  }
  step(Math.min(dt, 70) / 1000);
}
function wake(ms) {
  used = performance.now(); live = Math.max(live, used + ms);
  if (quiet || halt) requestAnimationFrame(() => step(0));
}
function start() { if (quiet) { step(0); return; } last = performance.now(); sum = cnt = 0; bad = -1; requestAnimationFrame(frame); }
d.addEventListener('visibilitychange', () => { const v = !d.hidden; if (v && !on) { on = true; start(); } else if (!v) on = false; });
addEventListener('scroll', () => wake(300), { passive: true });
window.SEA = { quiet, wake, time: () => T, pan: 0, grow: quiet ? 1 : 0, alive: () => !halt };
if (!gl) { root.classList.add('no-gl'); start(); return; }

/* ------------------------------------------------------------------ shader */
const VERT = `#version 300 es
void main(){vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2);gl_Position=vec4(p*2.-1.,0.,1.);}`;
const FRAG = `#version 300 es
precision highp float; precision highp int;
out vec4 o;
uniform vec2 uPx; uniform float uK,uT,uY,uDoc,uGap,uTop,uGrow;
uniform vec4 uMap,uView;
uniform sampler2D uTex,uAni;
uniform vec4 uCalm[10]; uniform int uNc;
uniform vec4 uRip[8];
uniform vec4 uB[4]; uniform int uNb;
uniform vec2 uS[2];
const vec3 GROUND=vec3(14.,42.,71.)/255.,DEEP=vec3(6.,20.,38.)/255.,UNDER=vec3(27.,68.,104.)/255.,SEAC=vec3(107.,163.,196.)/255.,LIGHT=vec3(244.,248.,251.)/255.,INK=vec3(18.,53.,91.)/255.;
float edge(float x,float s){return 15.*sin(x*.0047+s*2.1+uT*.24)+7.*sin(x*.0113-s*1.7-uT*.37)+2.6*sin(x*.0271+s+uT*.61);}
void main(){
  vec2 P=vec2(gl_FragCoord.x,uPx.y-gl_FragCoord.y)/uK; P.y+=uY;        /* page coordinates */
  float W=uPx.x/uK;

  /* rings from the pointer */
  float rp=0.;
  for(int i=0;i<8;i++){vec4 r=uRip[i];float a=uT-r.z;if(r.w>0.&&a>=0.&&a<3.4){float q=distance(P,r.xy),f=a*150.,e=(q-f)/(26.+a*22.);rp+=r.w*exp(-a*1.35)*exp(-e*e)*sin((q-f)*.15);}}

  /* the white sheets: where the sea ends, with a moving edge */
  float sea=1.,near=1e4,ew=0.,ink=0.;
  for(int i=0;i<2;i++){
    if(uS[i].y<=uS[i].x) continue;
    float k=float(i)*1.9, wt=edge(P.x,1.+k)+rp*4., wb=edge(P.x,4.+k)+rp*4.;
    float a=uS[i].x-62.+wt-P.y, b=P.y-uS[i].y-62.-wb;                  /* >0: in the sea above / below the sheet */
    float m=max(a,b);
    if(m>0.&&m<near){near=m;ew=a>b?wt:wb;}
    sea=min(sea,clamp(.5+m*uK,0.,1.));
    if(m<1.){                                                          /* on the paper, thinner and thinner lines follow the edge */
      float dl=max(-m,0.)+.6*sin(P.x*.02+uT*.3), r=1.19, z=4.7+max(dl,0.)*(r-1.), n=log(z/4.7)/log(r), g=(r-1.)/(z*log(r)*uK), x=fract(n)-.5;
      float w=max(.24*(1.-n/8.6),0.)*smoothstep(1.,26.,a>b?uS[i].x-P.y:P.y-uS[i].y), v=max(w,1.2*g);
      float c=(clamp((x+.5*v)/g+.5,0.,1.)-clamp((x-.5*v)/g+.5,0.,1.))*w/v;
      ink=max(ink,c*(.72-.06*n));
    }
  }
  vec3 paper=mix(vec3(1.),INK,ink);
  if(sea<=0.){o=vec4(paper,1.);return;}

  /* water */
  float sw=4.4*sin(P.x*.0058+P.y*.0088+uT*.27)+2.6*sin(P.x*.0131-P.y*.0117+1.3-uT*.36)+1.2*sin(P.x*.0297+P.y*.0041+uT*.55);
  sw=mix(sw,ew,exp(-near/130.));
  float gl=.5+.5*sin(P.x*.0043+1.7*sin(P.y*.0076+uT*.05)+P.y*.0049-uT*.11);
  float calm=1.,cw=13.*sin(P.y*.017+1.3*sin(P.x*.009)+uT*.13)+9.*sin(P.x*.021-P.y*.006-uT*.17);
  for(int i=0;i<10;i++){if(i>=uNc)break;vec2 q=abs(P-uCalm[i].xy)-uCalm[i].zw+40.;calm=min(calm,smoothstep(-6.,96.,length(max(q,0.))+min(max(q.x,q.y),0.)-40.+cw));}
  float dep=clamp(P.y/uDoc,0.,1.);
  vec3 g=mix(GROUND,DEEP,smoothstep(.04,.95,dep));
  g+=vec3(.018,.048,.068)*exp(-P.y/560.)*exp(-pow((P.x-W*.6)/(W*.62),2.));
  float beam=smoothstep(.35,1.,sin(P.x*.0061+P.y*.0034+1.2*sin(uT*.07)+uT*.045)*sin(P.x*.0143+P.y*.0052-uT*.06))*exp(-P.y/900.);
  float fade=smoothstep(10.,uTop,P.y);
  float w=(.055+.2*gl*gl)*fade*calm, al=mix(.95,.72,smoothstep(0.,.3,dep));
  vec3 lc=mix(SEAC,LIGHT,beam*.45);
  w*=1.+beam*.7;
  float lift=0.,land=0.,shore=0.,rim=0.;

  /* the chart: land rises out of the water, thin lines follow the coasts */
  vec2 u=(P-uMap.xy)/uMap.zw;
  if(P.y<uView.y&&min(u.x,u.y)>0.&&max(u.x,u.y)<1.){
    float v=clamp(u.y,.001,.999),fd=1.-smoothstep(uView.y-uView.z,uView.y,P.y+cw*.8),px=uMap.z/2360.;
    float tn=textureLod(uTex,vec2(u.x,v*.4),0.).r,ds=(textureLod(uTex,vec2(u.x,.4+v*.4),0.).r-.5)*48.*px;      /* tone; pixels from the coast, >0 on land */
    float rl=textureLod(uTex,vec2(clamp(u.x,.002,.998)*.5,.8+clamp(v,.004,.996)*.2),0.).r;
    land=smoothstep(-.7,.7,ds)*fd;
    float hd=mix(.3,1.,smoothstep(30.,120.,P.y)),lt=clamp((tn-.5)*2.,0.,1.),up=uGrow;
    w*=mix(1.,.62+1.5*clamp(tn*2.,0.,1.),.75*(1.-land));                 /* sea floor: ridges a little lighter */
    float sp=uGap*.94,q=-ds/sp,R=22.*px/sp,nr=fd*(1.-smoothstep(R*.62,R,q))*step(0.,q);
    w*=1.-nr*.92;
    float n=floor(q+.5);
    if(n>.5&&n<R*.94){float wd=.34*(1.-n/(R+1.));shore=clamp((.5*wd-abs(q-n))*sp*uK+.5,0.,1.)*min(wd*sp*uK,1.)*fd*mix(.25,1.,calm)*hd*up;}
    rim=smoothstep(1.35,.35,abs(ds-.4))*fd*mix(.1,1.,calm)*hd;
    float wl=mix(.07,.10+.80*pow(lt,1.15),up)*hd*mix(.3,1.,calm);
    lift=land*rl*uMap.z*.0135*up;
    w=mix(w,wl,land);lc=mix(lc,LIGHT,land);g=mix(g,UNDER,land*mix(.35,.94,calm)*mix(.45,1.,hd));al=mix(al,.98,land);
    sw=mix(sw,sw*.12,land);rp*=1.-land;
  }
  sw+=rp*5.;

  /* animals in the water: they lift the lines and thicken them */
  if(P.y>uView.y-90.) for(int i=0;i<4;i++){
    if(i>=uNb)break;
    vec4 b=uB[i];float s=abs(b.z);vec2 v=P-b.xy;
    if(max(abs(v.x),abs(v.y))<s*.72){
      float c=cos(b.w),n=sin(b.w);v=vec2(c*v.x+n*v.y,-n*v.x+c*v.y);if(b.z<0.)v.x=-v.x;
      vec2 k=v/s+.5;
      if(min(k.x,k.y)>.004&&max(k.x,k.y)<.996){
        vec2 a=vec2((float(i)+k.x)/4.,k.y);float below=smoothstep(uView.y-90.,uView.y+20.,P.y);
        float m=textureLod(uAni,a,.5).r*below,r=textureLod(uAni,a,3.4).r*below,hi=textureLod(uAni,a+vec2(0.,.05),3.6).r,lo=textureLod(uAni,a-vec2(0.,.05),3.6).r;
        lift+=r*min(10.,s*.026)*mix(.25,1.,calm);
        float wb=clamp(.17+.3*r*r+.75*max(hi-lo,0.),.1,.8);              /* light from above */
        w=mix(w,wb*mix(.1,1.,calm),m);lc=mix(lc,mix(SEAC,LIGHT,.5),m*calm);g=mix(g,mix(g,UNDER,.6),m*mix(.12,1.,calm));al=mix(al,.95,m*calm);
      }
    }
  }

  float ph=(P.y-sw+lift)/uGap,gr=max(length(vec2(dFdx(ph),dFdy(ph))),1e-4);gr=min(gr,2.6/(uGap*uK));
  float x=fract(ph)-.5,wv=max(w,1.1*gr);
  float cov=(clamp((x+.5*wv)/gr+.5,0.,1.)-clamp((x-.5*wv)/gr+.5,0.,1.))*w/wv;
  vec3 col=mix(g,lc,cov*al);
  col=mix(col,mix(SEAC,LIGHT,.25),shore*(1.-land)*.85);
  col=mix(col,LIGHT,rim*mix(.35,.9,uGrow));

  /* specks drifting in the light */
  vec2 z=P+vec2(9.*sin(uT*.11+P.y*.01),-uT*5.5),ce=floor(z/86.),f=fract(z/86.)*86.;
  float r1=fract(sin(dot(ce,vec2(127.1,311.7)))*43758.5453),r2=fract(r1*91.7),r3=fract(r1*57.3);
  col+=SEAC*.5*smoothstep(1.7*r3+.5,0.,distance(f,vec2(12.+62.*r1,12.+62.*r2)))*step(.45,r3)*calm*(1.-land)*(.5+.5*sin(uT*.8+r1*40.));

  o=vec4(mix(paper,col,sea),1.);
}`;

function program() {
  const p = gl.createProgram();
  for (const [t, s] of [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, FRAG]]) { const h = gl.createShader(t); gl.shaderSource(h, s); gl.compileShader(h); gl.attachShader(p, h); }
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS) && !gl.isContextLost()) {
    console.warn('sea:', gl.getProgramInfoLog(p), ...gl.getAttachedShaders(p).map(h => gl.getShaderInfoLog(h)));
    return null;
  }
  return p;
}
let prog = program();
if (!prog) { root.classList.add('no-gl'); start(); return; }
let U = {}, tex, ani, ready = false, seenAni = false;
function setup() {
  gl.useProgram(prog); gl.bindVertexArray(gl.createVertexArray());
  U = {}; for (const n of ['uPx', 'uK', 'uT', 'uY', 'uDoc', 'uGap', 'uTop', 'uGrow', 'uMap', 'uView', 'uTex', 'uAni', 'uCalm', 'uNc', 'uRip', 'uB', 'uNb', 'uS']) U[n] = gl.getUniformLocation(prog, n);
  gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
  const make = (unit, min) => { const t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, min); return t; };
  tex = make(0, gl.LINEAR); gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, 1, 1, 0, gl.RED, gl.UNSIGNED_BYTE, new Uint8Array([0]));
  ani = make(1, gl.LINEAR_MIPMAP_LINEAR); seenAni = false;
  gl.uniform1i(U.uTex, 0); gl.uniform1i(U.uAni, 1);
}
setup();

/* light, shade, coasts and heights of the chart */
const pic = new Image();
function sendArt() {
  gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, gl.RED, gl.UNSIGNED_BYTE, pic); ready = true;
}
pic.onload = () => { try { sendArt(); root.classList.add('sea-on'); } catch (e) { paint = null; root.classList.add('no-gl'); } wake(3000); };
pic.onerror = () => root.classList.add('no-gl');
pic.src = window.SEA_ART || cv.dataset.art;                       /* it comes as a script, so the page also works from a folder */

/* ------------------------------------------------------------------ layout: where things are on the page */
const sheets = [...d.querySelectorAll('.sheet')], calmEls = [...d.querySelectorAll('[data-calm],[data-calm-narrow]')];
const box = { w: 0, h: 0, ch: 0, doc: 1, map: [0, 0, 1, 1], view: [0, 1], sheets: [], calm: [] };
let scale = 1, K = 1, M = 110;
layout = () => {
  const y = scrollY;
  box.w = root.clientWidth; box.h = innerHeight; box.doc = d.body.offsetHeight; M = box.w < 700 ? 90 : 110;
  box.ch = Math.min(box.h + 2 * M, box.doc);
  const r = e => { const b = e.getBoundingClientRect(); return [b.left, b.top + y, b.width, b.height]; };
  const t = chart.style.transform; chart.style.transform = 'none'; box.map = r(chart);
  const v = r(view); box.view = [v[1], v[1] + v[3]];
  box.sheets = sheets.map(e => { const b = r(e); return [b[1], b[1] + b[3]]; });
  box.calm = calmEls.filter(e => (e.dataset.calm !== undefined || box.w < 1000) && (e.offsetParent !== null || e.getClientRects().length)).map(e => { const b = r(e), m = +(e.dataset.calm || e.dataset.calmNarrow) || 0; return [b[0] + b[2] / 2, b[1] + b[3] / 2, b[2] / 2 + m, b[3] / 2 + m, e.closest('.chart-in') ? 1 : 0]; });
  chart.style.transform = t;
  size(); wake(400);
};
function size() {
  let k = Math.min(devicePixelRatio || 1, box.w < 700 ? 2.25 : 2) * scale;
  const cap = box.w < 700 ? 1.6e6 : 3.1e6, n = box.w * box.ch * k * k;
  if (n > cap) k *= Math.sqrt(cap / n);
  const w = Math.round(box.w * k), h = Math.round(box.ch * k);
  if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
  cv.style.height = box.ch + 'px';
  K = w / box.w;
}
slower = ms => {                                                 /* too much for this device: fewer pixels, then fewer pictures, then the still one */
  weak = true;
  if (scale > .5) { scale = Math.max(.5, scale * clamp(Math.sqrt(27 / ms), .55, .85)); size(); }
  else if (rate < 80) rate = 80;
  else if (ms > 130) { paint = slower = null; root.classList.add('no-gl'); }
};

/* ------------------------------------------------------------------ who swims where (below the chart) */
const CELL = 176, NB = 4, ac = d.createElement('canvas'); ac.width = CELL * NB; ac.height = CELL;
const ax = ac.getContext('2d', { willReadFrequently: true });
const small = innerWidth < 700;
const crew = [
  { kind: 'school', size: small ? 250 : 430, v: 21, y: .30, x: .12, dir: 1, sway: .05 },
  { kind: 'turtle', size: small ? 170 : 290, v: 12, y: .84, x: .66, dir: -1, sway: .16 },
  { kind: 'shrimp', size: small ? 170 : 250, v: 15, y: 1.16, x: .3, dir: -1, sway: .06 },
  { kind: 'shad', size: small ? 150 : 240, v: 30, y: 1.42, x: .85, dir: -1, sway: .05 },
];
crew.forEach((a, i) => { a.px = a.x * innerWidth; a.t = i * 7.3; a.fear = 0; });
const beasts = new Float32Array(4 * NB), mouse = { x: -1e4, y: -1e4 };
function swim(dt, y0) {
  const span = box.h * 1.5 + 200;
  crew.forEach((a, i) => {
    const fast = 1 + a.fear * 3.2; a.fear *= Math.exp(-dt * .9); a.t += dt * (1 + a.fear * 1.4);
    a.px += a.dir * a.v * fast * dt * (a.kind === 'turtle' ? .6 + .9 * (((a.t * .3) % 1) < .45) : 1);
    const m = a.size * .62;
    if (a.px > box.w + m) a.px = -m; if (a.px < -m) a.px = box.w + m;
    let y = a.y * box.h + 14 * Math.sin(a.t * .23 + i) - y0 * .42;
    y = ((y + a.size * .6) % span + span) % span - a.size * .6;
    if (Math.hypot(mouse.x - a.px, mouse.y - y) < a.size * .42) a.fear = Math.min(1, a.fear + dt * 6);
    beasts.set([a.px, y + y0, a.dir * a.size, a.dir * a.sway * Math.sin(a.t * .31 + i * 2)], i * 4);
    ax.save(); ax.beginPath(); ax.rect(i * CELL, 0, CELL, CELL); ax.clip(); ax.fillStyle = '#000'; ax.fillRect(i * CELL, 0, CELL, CELL);
    ax.translate((i + .5) * CELL, CELL / 2); ax.scale(CELL * .9, CELL * .9); ax.fillStyle = ax.strokeStyle = '#fff'; DRAW[a.kind](ax, a.t); ax.restore();
  });
}
function sendAnimals() {
  gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, ani);
  if (seenAni) gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RED, gl.UNSIGNED_BYTE, ac);
  else { gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, gl.RED, gl.UNSIGNED_BYTE, ac); seenAni = true; }
  gl.generateMipmap(gl.TEXTURE_2D);
}

/* ------------------------------------------------------------------ pointer: rings on the water */
const rip = new Float32Array(32); let ri = 0, lx = 0, ly = 0, lt = 0;
function ring(x, y, s) { rip.set([x, y + scrollY, T, s], ri * 4); ri = (ri + 1) % 8; wake(2600); }
if (!quiet) {
  addEventListener('pointermove', e => {
    mouse.x = e.clientX; mouse.y = e.clientY;
    if (Math.hypot(e.clientX - lx, e.clientY - ly) > 64 && e.timeStamp - lt > 110) { lx = e.clientX; ly = e.clientY; lt = e.timeStamp; ring(lx, ly, .55); }
  }, { passive: true });
  addEventListener('pointerdown', e => ring(e.clientX, e.clientY, 1.5), { passive: true });
  root.addEventListener('pointerleave', () => { mouse.x = mouse.y = -1e4; });
}

/* ------------------------------------------------------------------ one picture */
const NC = 10, calm = new Float32Array(4 * NC), sh = new Float32Array(4);
let hold = false;                                                /* true while the page shows nothing but paper */
paint = (dt, y) => {
  hold = box.sheets.some(s => s[0] <= y - 130 && s[1] >= y + box.h + 130);
  if (hold || gl.isContextLost()) return;
  if (ready && window.SEA.grow < 1) window.SEA.grow = Math.min(1, window.SEA.grow + dt / 1.7);
  const dpr = devicePixelRatio || 1, top = Math.round(clamp(y - M, 0, Math.max(0, box.doc - box.ch)) * dpr) / dpr;
  if (y + box.h > box.view[1] - 200) { swim(dt, y); sendAnimals(); }
  cv.style.transform = `translate3d(0,${top}px,0)`;
  gl.viewport(0, 0, cv.width, cv.height);
  gl.uniform2f(U.uPx, cv.width, cv.height); gl.uniform1f(U.uK, K); gl.uniform1f(U.uT, T); gl.uniform1f(U.uY, top); gl.uniform1f(U.uDoc, box.doc);
  gl.uniform1f(U.uGap, box.w < 700 ? 3.5 : clamp(box.map[2] * .0031, 3.9, 5.6)); gl.uniform1f(U.uTop, Math.min(300, box.h * .4));
  gl.uniform4f(U.uMap, ready ? box.map[0] + window.SEA.pan : -1e5, box.map[1], box.map[2], box.map[3]);
  gl.uniform4f(U.uView, box.view[0], box.view[1], box.w < 1000 ? 46 : 120, 0); gl.uniform1f(U.uGrow, ease(window.SEA.grow));
  let n = 0; for (const c of box.calm) if (n < NC && c[1] + c[3] > top - 70 && c[1] - c[3] < top + box.ch + 70) { calm.set(c.slice(0, 4), 4 * n); if (c[4]) calm[4 * n] += window.SEA.pan; n++; }
  gl.uniform4fv(U.uCalm, calm); gl.uniform1i(U.uNc, n);
  gl.uniform4fv(U.uRip, rip); gl.uniform4fv(U.uB, beasts); gl.uniform1i(U.uNb, seenAni ? NB : 0);
  sh.fill(0); n = 0; for (const s of box.sheets) if (n < 2 && s[1] > top - 140 && s[0] < top + box.ch + 140) sh.set(s, 2 * n++);
  gl.uniform2fv(U.uS, sh);
  gl.drawArrays(gl.TRIANGLES, 0, 3);
};
addEventListener('resize', layout);
addEventListener('load', layout);
if (d.fonts && d.fonts.ready) d.fonts.ready.then(layout);
if ('ResizeObserver' in window) new ResizeObserver(() => { if (Math.abs(d.body.offsetHeight - box.doc) > 1) layout(); }).observe(d.body);
cv.addEventListener('webglcontextlost', e => e.preventDefault());
cv.addEventListener('webglcontextrestored', () => { prog = program(); if (!prog) return; setup(); if (ready) sendArt(); wake(300); });
Object.assign(window.SEA, { ring, layout: () => layout(), box, crew, mouse, info: () => ({ scale: +scale.toFixed(2), K: +K.toFixed(2), w: cv.width, h: cv.height, beat: +beat.toFixed(1), rate, weak, halt, hold }) });
layout(); start();
})();
