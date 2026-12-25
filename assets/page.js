(function () {
  var d = document, root = d.documentElement;
  root.classList.add('js');
  var reduce = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);

  /* Nav highlight: mark the link of the section currently being read. */
  var links = [].slice.call(d.querySelectorAll('.nav-links a[href^="#"]'));
  var targets = links.map(function (a) { return d.getElementById(a.getAttribute('href').slice(1)); });
  var bar = d.querySelector('.nav-links');
  var active = -2, queued = false;
  function mark(i) {
    if (i === active) return;
    active = i;
    links.forEach(function (a, j) {
      if (j === i) a.setAttribute('aria-current', 'true'); else a.removeAttribute('aria-current');
    });
    var a = links[i];
    if (a && bar && bar.scrollWidth > bar.clientWidth + 1) {
      var br = bar.getBoundingClientRect(), ar = a.getBoundingClientRect();
      if (ar.left < br.left + 8 || ar.right > br.right - 30) {
        var x = bar.scrollLeft + (ar.left - br.left) - (br.width - ar.width) / 2;
        if (bar.scrollTo) bar.scrollTo({ left: x, behavior: reduce ? 'auto' : 'smooth' }); else bar.scrollLeft = x;
      }
    }
  }
  function spy() {
    queued = false;
    var line = window.innerHeight * 0.33, idx = -1;
    for (var i = 0; i < targets.length; i++) {
      if (targets[i] && targets[i].getBoundingClientRect().top <= line) idx = i;
    }
    var y = window.pageYOffset || root.scrollTop;
    if (y > 0 && window.innerHeight + y >= root.scrollHeight - 4) idx = targets.length - 1;
    mark(idx);
  }
  if (links.length) {
    window.addEventListener('scroll', function () {
      if (!queued) { queued = true; window.requestAnimationFrame(spy); }
    }, { passive: true });
    window.addEventListener('resize', spy);
    spy();
  }

  /* Image viewer: enhances links marked data-lb; without JS they open the image itself. */
  var lb = d.getElementById('lightbox');
  if (!lb || typeof lb.showModal !== 'function') return;
  var img = lb.querySelector('img'), cap = lb.querySelector('figcaption'), count = lb.querySelector('.lb-count');
  var prev = lb.querySelector('.lb-prev'), next = lb.querySelector('.lb-next');
  var group = [], pos = 0, opener = null;
  function show(i) {
    pos = (i + group.length) % group.length;
    var a = group[pos], thumb = a.querySelector('img');
    img.removeAttribute('src');
    if (a.getAttribute('data-w')) {
      img.setAttribute('width', a.getAttribute('data-w'));
      img.setAttribute('height', a.getAttribute('data-h'));
    }
    img.src = a.getAttribute('href');
    img.alt = thumb ? thumb.getAttribute('alt') : '';
    cap.textContent = a.getAttribute('data-caption') || '';
    var many = group.length > 1;
    prev.hidden = !many;
    next.hidden = !many;
    count.textContent = many ? (pos + 1) + ' / ' + group.length : '';
    if (many) { warm(pos + 1); warm(pos - 1); }
  }
  function warm(i) {
    var a = group[(i + group.length) % group.length];
    if (a) { var pre = new Image(); pre.src = a.getAttribute('href'); }
  }
  d.addEventListener('click', function (e) {
    var a = e.target && e.target.closest ? e.target.closest('a[data-lb]') : null;
    if (!a || e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    var seen = {}, href = a.getAttribute('href'), start = 0;
    group = [].slice.call(d.querySelectorAll('a[data-lb="' + a.getAttribute('data-lb') + '"]')).filter(function (x) {
      var h = x.getAttribute('href');
      if (seen[h]) return false;
      seen[h] = true;
      return true;
    });
    group.forEach(function (x, j) { if (x.getAttribute('href') === href) start = j; });
    opener = a;
    show(start);
    root.classList.add('lb-open');
    lb.showModal();
  });
  prev.addEventListener('click', function () { show(pos - 1); });
  next.addEventListener('click', function () { show(pos + 1); });
  lb.querySelector('.lb-close').addEventListener('click', function () { lb.close(); });
  lb.addEventListener('click', function (e) {
    if (e.target === lb || (e.target.classList && e.target.classList.contains('lb-stage'))) lb.close();
  });
  lb.addEventListener('keydown', function (e) {
    if (group.length < 2) return;
    if (e.key === 'ArrowLeft') { e.preventDefault(); show(pos - 1); }
    else if (e.key === 'ArrowRight') { e.preventDefault(); show(pos + 1); }
  });
  lb.addEventListener('close', function () {
    root.classList.remove('lb-open');
    img.removeAttribute('src');
    if (opener && opener.focus) opener.focus();
  });
})();
(function () {
  var doc = document, btn = doc.querySelector('.sound-btn');
  var AC = window.AudioContext || window.webkitAudioContext;
  if (!btn) return;
  if (!AC) { btn.hidden = true; return; }
  var ctx = null, master = null, bus = null, running = false, timer = null;
  function save(on) { try { localStorage.setItem('ocean-sound', on ? 'on' : 'off'); } catch (e) {} }
  function saved() { try { return localStorage.getItem('ocean-sound') === 'on'; } catch (e) { return false; } }
  function lfo(freq, depth, target) {
    var o = ctx.createOscillator(), g = ctx.createGain();
    o.frequency.value = freq; g.gain.value = depth; o.connect(g); g.connect(target); o.start();
  }
  function build() {
    ctx = new AC();
    master = ctx.createGain(); master.gain.value = 0; master.connect(ctx.destination);
    /* 8 s of brown noise per channel; the head is cross-faded with the samples that follow the
       tail, so the loop point is seamless (no click every 8 s). */
    var rate = ctx.sampleRate, len = rate * 8, fade = 8192;
    var buf = ctx.createBuffer(2, len, rate);
    for (var ch = 0; ch < 2; ch++) {
      var raw = new Float32Array(len + fade), last = 0, out = buf.getChannelData(ch);
      for (var i = 0; i < len + fade; i++) { last = (last + 0.02 * (Math.random() * 2 - 1)) / 1.02; raw[i] = last * 3.2; }
      for (var j = 0; j < len; j++) {
        out[j] = j < fade ? raw[j] * (j / fade) + raw[len + j] * (1 - j / fade) : raw[j];
      }
    }
    var src = ctx.createBufferSource(); src.buffer = buf; src.loop = true;
    var low = ctx.createBiquadFilter(); low.type = 'lowpass'; low.frequency.value = 300; low.Q.value = 0.7;
    var deep = ctx.createGain(); deep.gain.value = 0.85;
    src.connect(low); low.connect(deep); deep.connect(master);               /* deep muffled rumble */
    var band = ctx.createBiquadFilter(); band.type = 'bandpass'; band.frequency.value = 480; band.Q.value = 0.55;
    var wash = ctx.createGain(); wash.gain.value = 0.22;
    src.connect(band); band.connect(wash); wash.connect(master);             /* swell wash */
    lfo(0.07, 0.18, wash.gain);                                             /* slow waves of intensity */
    lfo(0.031, 160, band.frequency);                                        /* drifting colour */
    lfo(0.11, 0.22, deep.gain);                                             /* surge in the rumble */
    bus = ctx.createBiquadFilter(); bus.type = 'lowpass'; bus.frequency.value = 2400;
    var bg = ctx.createGain(); bg.gain.value = 0.55; bus.connect(bg); bg.connect(master);
    src.start();
  }
  function bubble(t) {                       /* rising sine chirp = a bubble */
    var o = ctx.createOscillator(), g = ctx.createGain();
    var f0 = 260 + Math.random() * 720, dur = 0.05 + Math.random() * 0.08, peak = 0.025 + Math.random() * 0.06;
    o.type = 'sine';
    o.frequency.setValueAtTime(f0, t);
    o.frequency.exponentialRampToValueAtTime(f0 * (1.7 + Math.random() * 1.5), t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g);
    if (ctx.createStereoPanner) { var p = ctx.createStereoPanner(); p.pan.value = Math.random() * 1.6 - 0.8; g.connect(p); p.connect(bus); }
    else { g.connect(bus); }
    o.start(t); o.stop(t + dur + 0.03);
  }
  function bubbles() {
    if (!running) return;
    var t = ctx.currentTime + 0.05, n = Math.random() < 0.3 ? 2 + Math.floor(Math.random() * 4) : 1;
    for (var i = 0; i < n; i++) bubble(t + i * (0.06 + Math.random() * 0.13));
    timer = setTimeout(bubbles, 700 + Math.random() * 2800);
  }
  function ramp(to, secs) {
    var t = ctx.currentTime;
    master.gain.cancelScheduledValues(t); master.gain.setValueAtTime(master.gain.value, t);
    master.gain.linearRampToValueAtTime(to, t + secs);
  }
  function show(on) {
    btn.classList.toggle('on', on); btn.classList.remove('armed');
    btn.setAttribute('aria-pressed', on ? 'true' : 'false');
    btn.setAttribute('aria-label', on ? 'Turn off underwater sound' : 'Play underwater ambient sound');
  }
  function start() {
    if (!ctx) build();
    if (ctx.state !== 'running') ctx.resume();
    running = true; ramp(0.55, 2.2); clearTimeout(timer); bubbles(); show(true);   /* ~-25 dBFS RMS: ambient, audible */
  }
  function stop() {
    running = false; clearTimeout(timer); show(false);
    if (ctx) { ramp(0, 0.8); setTimeout(function () { if (!running && ctx) ctx.suspend(); }, 900); }
  }
  btn.addEventListener('click', function () { if (running) { stop(); save(false); } else { start(); save(true); } });
  /* Remembered "on": sound may only start after a user gesture, so begin on the first one. */
  if (saved()) {
    btn.classList.add('armed');
    var first = function (e) {
      if (e.target && e.target.closest && e.target.closest('.sound-btn')) return;
      doc.removeEventListener('pointerdown', first, true); doc.removeEventListener('keydown', first, true);
      if (!running) start();
    };
    doc.addEventListener('pointerdown', first, true); doc.addEventListener('keydown', first, true);
  }
  doc.addEventListener('visibilitychange', function () {
    if (!ctx) return;
    if (doc.hidden) ctx.suspend(); else if (running) ctx.resume();
  });
})();
/* The switches in the sections: parts of the shrimp, salinity, life cycle, the two coasts, the photographs, who has to act.
   Without this script every text is still on the page. */
(() => {
'use strict';
const d = document, $ = (s, e) => (e || d).querySelector(s), $$ = (s, e) => [...(e || d).querySelectorAll(s)];
const quiet = matchMedia('(prefers-reduced-motion: reduce)').matches, wide = matchMedia('(min-width: 1000px)');
const clamp = (v, a, b) => Math.min(b, Math.max(a, v)), mix = (a, b, t) => a + (b - a) * t, ease = t => t * t * (3 - 2 * t);
const NS = 'http://www.w3.org/2000/svg', hooks = window.SEA_HOOKS = window.SEA_HOOKS || [];
const press = (list, on) => list.forEach(b => b.setAttribute('aria-pressed', b === on));
const seen = (e, f) => { if (!e) return; if ('IntersectionObserver' in window) new IntersectionObserver(x => f(x[x.length - 1].isIntersecting), { rootMargin: '80px 0px' }).observe(e); else f(true); };

/* ------------------------------------------------------------------ one square metre of pond: the postlarvae swim about their places
   and dart away, tail first, from a finger. 1 unit = 1 mm. The start positions are read from the still drawing. */
const metre = $('.metre');
if (metre && !quiet) {
  const LEN = 58, TAU = 2 * Math.PI, rnd = (a, b) => a + Math.random() * (b - a);
  const tanks = $$('.tank', metre).map(box => {
    const c = d.createElement('canvas'), fry = [];
    for (const p of $$('.pl', box)) {
      const v = p.getAttribute('d').match(/-?\d+/g).map(Number), few = !p.classList.contains('more');
      for (let i = 0; i < v.length; i += 10) { const x = v[i] + v[i + 4] / 2, y = v[i + 1] + v[i + 5] / 2;
        fry.push({ few, hx: x, hy: y, x, y, vx: 0, vy: 0, a: Math.atan2(v[i + 5], v[i + 4]), b: 0, p: rnd(0, TAU), q: rnd(0, TAU), r: rnd(.2, .42), go: rnd(0, 7), beat: rnd(0, TAU), fear: 0 }); }
    }
    box.append(c);
    const t = { box, c, x: c.getContext('2d'), fry, m: null };
    const at = e => { const r = c.getBoundingClientRect(); return [(e.clientX - r.left) / r.width * 1000, (e.clientY - r.top) / r.height * 1000]; };
    const scare = (x, y, R, v) => { for (const f of fry) { const dx = f.x - x, dy = f.y - y, l = Math.hypot(dx, dy) || 1; if (l < R) { const s = v * (1 - l / R); f.vx += dx / l * s; f.vy += dy / l * s; f.fear = Math.min(1, f.fear + s / 420); } } };
    box.addEventListener('pointermove', e => { const [x, y] = at(e), w = t.m || [x, y]; scare(x, y, 150, Math.min(260, 40 + 2.2 * Math.hypot(x - w[0], y - w[1]))); t.m = [x, y]; }, { passive: true });
    box.addEventListener('pointerdown', e => scare(...at(e), 330, 900), { passive: true });
    box.addEventListener('pointerleave', () => { t.m = null; });
    return t;
  });
  const size = () => { for (const t of tanks) { const w = Math.round(t.box.clientWidth * .92251 * Math.min(devicePixelRatio || 1, 2)); if (w && t.c.width !== w) t.c.width = t.c.height = w; } };
  const move = (f, T, dt) => {
    f.go -= dt; f.fear *= Math.exp(-dt * 1.7);
    if (f.go < 0) { f.go = rnd(2.5, 9); f.vx += Math.cos(f.a) * 62; f.vy += Math.sin(f.a) * 62; }                /* now and then a short dart ahead */
    const tx = f.hx + 24 * Math.sin(T * f.r + f.p), ty = f.hy + 24 * Math.cos(T * f.r * .83 + f.q), k = 1.5 * (1 - .8 * f.fear);
    f.vx += ((tx - f.x) * k - f.vx * 2.1) * dt; f.vy += ((ty - f.y) * k - f.vy * 2.1) * dt;
    f.x += f.vx * dt; f.y += f.vy * dt;
    if (f.x < 30 || f.x > 970) { f.x = clamp(f.x, 30, 970); f.vx *= -.3; } if (f.y < 30 || f.y > 970) { f.y = clamp(f.y, 30, 970); f.vy *= -.3; }
    const v = Math.hypot(f.vx, f.vy), back = f.fear > .22, want = Math.atan2(f.vy, f.vx) + (back ? Math.PI : 0);
    const turn = v < 4 ? 0 : ((want - f.a + Math.PI) % TAU + TAU) % TAU - Math.PI, s = turn * (1 - Math.exp(-dt * (back ? 11 : 2.6)));
    f.a += s; f.beat += dt * (5 + v * .09);
    f.b = mix(f.b, clamp(-s / Math.max(dt, .01) * .16, -.5, .5) + .13 * Math.sin(f.beat), 1 - Math.exp(-dt * 9));
  };
  const show = t => {
    const g = t.x, k = t.c.width / 1000; g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, t.c.width, t.c.height); g.setTransform(k, 0, 0, k, 0, 0); g.lineCap = 'round';
    for (const few of [false, true]) {
      const body = new Path2D(), hair = new Path2D(), eyes = new Path2D();
      for (const f of t.fry) {
        if (f.few !== few) continue;
        const l = LEN * (1 - .26 * Math.min(1, f.fear)), dx = Math.cos(f.a), dy = Math.sin(f.a), o = f.b * l * .5, X = (u, v) => f.x + u * dx - v * dy, Y = (u, v) => f.y + u * dy + v * dx, h = l / 2;
        body.moveTo(X(-h, o), Y(-h, o)); body.quadraticCurveTo(X(l * .19, 15 - o * .3), Y(l * .19, 15 - o * .3), X(h, 0), Y(h, 0)); body.quadraticCurveTo(X(l * .19, -15 - o * .3), Y(l * .19, -15 - o * .3), X(-h, o), Y(-h, o));
        const w = 5 * Math.sin(f.beat * .7 + f.p);
        for (const s of [1, -1]) {
          hair.moveTo(X(h - 2, 0), Y(h - 2, 0)); hair.quadraticCurveTo(X(h + 13, 4 * s), Y(h + 13, 4 * s), X(h + 25, 13 * s + w), Y(h + 25, 13 * s + w));
          hair.moveTo(X(-h + 3, o), Y(-h + 3, o)); hair.lineTo(X(-h - 9, o * 1.25 + 6 * s), Y(-h - 9, o * 1.25 + 6 * s));
          const ex = X(h - 9, 6.4 * s), ey = Y(h - 9, 6.4 * s); eyes.moveTo(ex + 3.3, ey); eyes.arc(ex, ey, 3.3, 0, TAU);
        }
      }
      g.globalAlpha = few ? 1 : .78; g.fillStyle = g.strokeStyle = few ? '#F4F8FB' : '#7FB0CB'; g.fill(body); g.lineWidth = 3.1; g.globalAlpha *= .75; g.stroke(hair); g.globalAlpha = 1; g.fillStyle = '#061426'; g.fill(eyes);
    }
  };
  let on = false;
  size(); metre.classList.add('live'); tanks.forEach(show);
  addEventListener('resize', () => { size(); tanks.forEach(show); });
  if (d.fonts && d.fonts.ready) d.fonts.ready.then(() => { size(); tanks.forEach(show); });
  seen(metre, v => { on = v; if (v) size(); });
  hooks.push((T, dt) => { if (on && dt) for (const t of tanks) { for (const f of t.fry) move(f, T, dt); show(t); } });
}

/* ------------------------------------------------------------------ the plate: press a name or the animal itself */
const plate = $('.plate');
if (plate) {
  const names = $$('.name', plate);
  const img = $('.plate-in img', plate), lit = $('.lit', plate), cut = $('#cut path', plate);              /* the same picture once more, its ink turned coral, cut to the part */
  let now = 'walking';
  const light = () => { const a = $(`.area[data-of="${now}"]`, plate); lit.classList.toggle('on', !!a); if (a && img.complete && img.currentSrc) { lit.setAttribute('href', img.currentSrc); cut.setAttribute('d', a.getAttribute('d')); } };
  const show = id => { now = id; light(); $$('[data-of]', plate).forEach(e => e.classList.toggle('on', e.dataset.of === id)); names.forEach(b => b.classList.toggle('on', b.dataset.part === id)); press(names, names.find(b => b.dataset.part === id)); };
  names.forEach(b => b.addEventListener('click', () => show(b.dataset.part)));
  $$('.area', plate).forEach(a => a.addEventListener('click', () => show(a.dataset.of)));
  img.addEventListener('load', light); show(now);
}

/* ------------------------------------------------------------------ salinity: one marker through the shrimp and the two coasts */
const sal = $('.sal');
if (sal) {
  const put = $('.sal-in', sal), say = $('.sal-say', sal);
  const tell = () => {
    if (+put.value < .5) put.value = .5;
    const s = +put.value; sal.style.setProperty('--s', s / 40 * 100 + '%'); put.setAttribute('aria-valuetext', s + ' ppt');
    say.innerHTML = `At <b>${s}&nbsp;ppt</b> the shrimp ` + (s < 15 ? 'lives, but it grows best in saltier water. ' : s > 25 ? 'lives, but it grows best in less salty water. ' : 'grows best. ')
      + (s < 18 ? 'The surface water of Khulna and Satkhira passes through this salinity during the year.' : s <= 22 ? 'The surface water of Khulna and Satkhira can reach this salinity in the dry season.' : s >= 28 && s <= 34 ? 'This is the sea water of Cox’s Bazar.' : 'Neither of the two coasts usually has this water.');
  };
  put.addEventListener('input', tell); tell();
}

/* ------------------------------------------------------------------ life cycle: the sea floor folds into tanks and a pond
   The scene runs from one edge of the window to the other; x is counted in widths of the text column (0-1). */
const life = $('.life');
if (life) {
  const scene = $('.scene', life), box = $('.stages', life), GROUND = 104, POND = 138;
  const st = $$('.st', life).map(li => ({ art: $('.art', li), li, w: +li.dataset.wild, f: +li.dataset.farm, x: 0 }));
  const PITS = [[-.034, .137, 318, .002], [.158, .272, 318, .002], [.298, .711, 318, .002], [.734, 1.022, 314, .034]];      /* left, right, bottom, slope */
  const SEA = [[-.7, 412], [-.25, 405], [0, 398], [.18, 392], [.36, 376], [.52, 350], [.66, 314], [.78, 276], [.88, 240], [.94, 210], [.975, 150], [1, 84], [1.022, 40], [1.07, 28], [1.25, 22], [1.7, 18]];
  const wild = x => { x = clamp(x, -.7, 1.7); let i = 0; while (i < SEA.length - 2 && x > SEA[i + 1][0]) i++; const [a, b] = [SEA[i], SEA[i + 1]], t = (x - a[0]) / (b[0] - a[0]);
    const m = k => { const p = SEA[Math.max(0, k - 1)], q = SEA[Math.min(SEA.length - 1, k + 1)]; return (q[1] - p[1]) / (q[0] - p[0]); }, h = b[0] - a[0], t2 = t * t, t3 = t2 * t;
    return (2 * t3 - 3 * t2 + 1) * a[1] + (t3 - 2 * t2 + t) * h * m(i) + (3 * t2 - 2 * t3) * b[1] + (t3 - t2) * h * m(i + 1); };
  const farm = x => { for (const [a, b, y, s] of PITS) if (x >= a && x <= b) return mix(GROUND, y, clamp(Math.min(x - a, b - x) / s, 0, 1)); return GROUND; };
  const make = (n, a, p) => { const e = d.createElementNS(NS, n); for (const k in a) e.setAttribute(k, a[k]); p.append(e); return e; };
  const E = Object.fromEntries(['sea-fill', 'ground', 'bed', 'top', 'way', 'home'].map(n => [n, $('.' + n, scene)])), soil = $('#soil', scene);
  const strata = [8, 18, 30, 45, 63, 85].map((o, i) => [o, make('path', { opacity: (.62 - i * .095).toFixed(2) }, $('.strata', scene))]);
  const AIR = PITS.flatMap(([a, b, y], k) => Array.from({ length: k === 2 ? 11 : 4 }, (_, i) => ({ x: mix(a, b, (i + .7) / (k === 2 ? 11.4 : 4.4)), y: y - 6, e: make('circle', { r: 1.5 + (i * 7 % 3) * .7, class: 'bb', style: `animation-delay:-${(i * .83 + k * .4) % 2.6}s` }, $('.air', scene)) })));
  let m = 0, goal = 0, W = 0, L = 0, FULL = 0, H = 0, PTS = [], on = false, T = 30;
  const go = x => ease(clamp(m * 1.6 - clamp(x, 0, 1) * .6, 0, 1));    /* the change runs from the sea to the land */
  const smooth = p => { let s = `M${p[0][0].toFixed(1)} ${p[0][1].toFixed(1)}`; for (let i = 0; i < p.length - 1; i++) { const a = p[Math.max(0, i - 1)], b = p[i], c = p[i + 1], e = p[Math.min(p.length - 1, i + 2)]; s += `C${(b[0] + (c[0] - a[0]) / 6).toFixed(1)} ${(b[1] + (c[1] - a[1]) / 6).toFixed(1)} ${(c[0] - (e[0] - b[0]) / 6).toFixed(1)} ${(c[1] - (e[1] - b[1]) / 6).toFixed(1)} ${c[0].toFixed(1)} ${c[1].toFixed(1)}`; } return s; };
  const X = x => L + x * W;
  const poly = (f, o = 0) => 'M' + PTS.map(p => `${X(p[0]).toFixed(1)} ${(f(p) + o).toFixed(1)}`).join('L');
  const bed = p => mix(p[1], p[2], go(p[0]));
  const top = x => mix(46, POND, go(x)) + (quiet ? 0 : 2.2 * Math.sin(x * W * .021 + T * 1.1) + 1.1 * Math.sin(x * W * .047 - T * 1.5));
  function size() {
    if (!wide.matches) return;
    W = box.clientWidth; L = box.getBoundingClientRect().left; FULL = d.documentElement.clientWidth; H = life.offsetHeight + 96;
    scene.style.left = -L + 'px'; scene.setAttribute('width', FULL); scene.setAttribute('height', H); soil.setAttribute('y1', H - 180); soil.setAttribute('y2', H);
    const a = -L / W, z = (FULL - L) / W;
    PTS = [...Array.from({ length: 121 }, (_, i) => mix(a, z, i / 120)), ...PITS.flatMap(([p, q, , s]) => [p, p + s, q - s, q])].sort((p, q) => p - q).map(x => [x, wild(x), farm(x)]);
    st.forEach(s => { const r = s.li.getBoundingClientRect(); s.x = (r.left + r.width / 2 - L) / W; });
    $$('.tree', scene).forEach(t => { const x = +t.dataset.x; t.setAttribute('transform', `translate(${X(x).toFixed(1)} ${(wild(x) + 5).toFixed(1)})`); });
    $$('text', scene).forEach(t => t.setAttribute('x', X(+t.dataset.x).toFixed(1)));
    AIR.forEach(b => { b.e.setAttribute('cx', X(b.x).toFixed(1)); b.e.setAttribute('cy', b.y); });
  }
  function draw() {
    if (!wide.matches || !W) return;
    const a = -L / W, z = (FULL - L) / W, b = poly(bed), line = 'M' + Array.from({ length: 81 }, (_, i) => { const x = mix(a, z, i / 80); return `${X(x).toFixed(1)} ${top(x).toFixed(1)}`; }).join('L');
    E.bed.setAttribute('d', b); E.ground.setAttribute('d', b + `L${FULL} ${H}L0 ${H}Z`); strata.forEach(([o, e]) => e.setAttribute('d', poly(bed, o)));
    E.top.setAttribute('d', line); E['sea-fill'].setAttribute('d', line + `L${FULL} 424L0 424Z`);
    const c = st.map((s, i) => { const y = mix(s.w, s.f, go(s.x)) + (quiet ? 0 : 3 * Math.sin(T * .9 + i * 1.7)); s.art.style.transform = `translate(-50%,-50%) translateY(${y.toFixed(1)}px)`; return [X(s.x), y]; });
    E.way.setAttribute('d', smooth(c));
    E.home.setAttribute('d', smooth([[c[6][0] - 8, c[6][1] + 24], ...[.88, .74, .56, .36, .17].map(x => [X(x), wild(x) - 13]), [c[0][0] + 26, c[0][1] + 38]]));
  }
  const step = (t, dt) => { T = t; const was = m; if (m !== goal) m = quiet || !dt ? goal : goal > m ? Math.min(goal, m + dt / 1.25) : Math.max(goal, m - dt / 1.25); if (on || was !== m) draw(); };
  hooks.push(step);
  const both = $$('.switch button');
  both.forEach(b => b.addEventListener('click', () => { press(both, b); life.dataset.place = b.dataset.place; size(); goal = b.dataset.place === 'farm' ? 1 : 0; if (window.SEA && window.SEA.wake) window.SEA.wake(1600); if (quiet || !(window.SEA && window.SEA.alive && window.SEA.alive())) { m = goal; draw(); } }));
  const all = () => { size(); draw(); };
  addEventListener('resize', all); addEventListener('load', all); if (d.fonts && d.fonts.ready) d.fonts.ready.then(all); all();
  seen(life, v => { on = v; if (v) all(); });
}
/* ------------------------------------------------------------------ the two coasts */
const coast = $('.coast');
if (coast) {
  const both = $$('.shore', coast), say = $$('figcaption [data-of]', coast);
  const show = id => { coast.dataset.shore = id; both.forEach(b => b.setAttribute('aria-pressed', b.dataset.shore === id)); say.forEach(p => { p.hidden = p.dataset.of !== id; }); };
  both.forEach(b => b.addEventListener('click', () => show(coast.dataset.shore === b.dataset.shore ? '' : b.dataset.shore)));
  $('.coast-win', coast).addEventListener('click', e => { if (!e.target.closest('button') && coast.dataset.shore) show(''); });
  $$('.land', coast).forEach(l => l.addEventListener('click', e => { e.stopPropagation(); const id = l.classList.contains('land-sw') ? 'sw' : 'cox'; show(coast.dataset.shore === id ? '' : id); }));
}

/* ------------------------------------------------------------------ one crop: a strip that can be dragged; the line above shows how far it is */
const strip = $('.strip');
if (strip) {
  const tabs = $$('.phases ol button'), pics = $$('li', strip), run = $('.phases .run'), turn = $$('.turn button'), first = tabs.map((_, i) => pics.findIndex(p => +p.dataset.phase === i));
  const left = p => p.offsetLeft - pics[0].offsetLeft;
  const look = () => {
    const x = strip.scrollLeft, end = x + strip.clientWidth >= strip.scrollWidth - 4; let k = 0;
    first.forEach((f, i) => { if (left(pics[f]) <= x + strip.clientWidth * .3) k = i; }); if (end) k = tabs.length - 1;
    tabs.forEach((b, i) => { if (i === k) b.setAttribute('aria-current', 'true'); else b.removeAttribute('aria-current'); b.classList.toggle('past', i <= k); });
    run.style.setProperty('--p', clamp(x / Math.max(1, strip.scrollWidth - strip.clientWidth), 0, 1));
    turn[0].disabled = x < 4; turn[1].disabled = end;
  };
  strip.addEventListener('scroll', look, { passive: true }); addEventListener('resize', look); look();
  const move = x => strip.scrollTo({ left: x, behavior: quiet ? 'auto' : 'smooth' });
  tabs.forEach((b, i) => b.addEventListener('click', () => move(left(pics[first[i]]))));
  turn.forEach(b => b.addEventListener('click', () => {                /* one picture on, or one back */
    const x = strip.scrollLeft, at = pics.map(left), to = +b.dataset.turn > 0 ? at.find(v => v > x + 8) : at.reverse().find(v => v < x - 8);
    move(to === undefined ? (+b.dataset.turn > 0 ? strip.scrollWidth : 0) : to);
  }));
  let g = null;
  strip.addEventListener('pointerdown', e => { if (e.pointerType === 'mouse' && !e.button) g = { x: e.clientX, l: strip.scrollLeft, on: false }; });
  addEventListener('pointermove', e => { if (!g) return; const dx = e.clientX - g.x; if (!g.on && Math.abs(dx) > 6) { g.on = true; strip.classList.add('held'); } if (g.on) strip.scrollLeft = g.l - dx; });
  const drop = () => { if (!g) return; const was = g.on; g = null; if (was) setTimeout(() => strip.classList.remove('held'), 0); };
  addEventListener('pointerup', drop); addEventListener('blur', drop);
  strip.addEventListener('click', e => { if (strip.classList.contains('held')) { e.preventDefault(); e.stopPropagation(); } }, true);
  strip.addEventListener('dragstart', e => e.preventDefault());
}

/* ------------------------------------------------------------------ the systems move only while they are on the screen */
$$('.systems > li').forEach(li => seen(li, v => li.classList.toggle('live', v && !quiet)));

/* ------------------------------------------------------------------ who has to act */
const who = $('.who');
if (who) {
  const b = $$('button', who), li = $$('.themes li'), n = $('#who-n'), all = n.textContent;
  b.forEach(x => x.addEventListener('click', () => {
    press(b, x); const w = x.dataset.who; let k = 0;
    li.forEach(e => { const yes = !w || e.dataset.who.split(' ').includes(w); e.classList.toggle('off', !yes); e.classList.toggle('mine', !!w && yes); k += yes; });
    n.textContent = w ? `${x.textContent}: ${k} of ${li.length} recommendations.` : all;
  }));
}
})();
/* What moves on the page besides the sea: the shrimp that swims the route on the chart and then leads down the page along
   the coral thread, and the years on the chart. The page reads and works without any of it. */
(() => {
'use strict';
const d = document, root = d.documentElement, $ = (s, e) => (e || d).querySelector(s), $$ = (s, e) => [...(e || d).querySelectorAll(s)];
const quiet = matchMedia('(prefers-reduced-motion: reduce)').matches, wide = matchMedia('(min-width: 1000px)');
const clamp = (v, a, b) => Math.min(b, Math.max(a, v)), mix = (a, b, t) => a + (b - a) * t, ease = t => t * t * (3 - 2 * t);
const NS = 'http://www.w3.org/2000/svg';
const make = (n, a) => { const e = d.createElementNS(NS, n); for (const k in a) e.setAttribute(k, a[k]); return e; };
const SEA = window.SEA || {}, hooks = window.SEA_HOOKS = window.SEA_HOOKS || [];

/* ------------------------------------------------------------------ water in the buttons: thin lines that swell until they fill it */
let lines = '';
for (let y = 3; y < 74; y += 6.4) lines += `M-60 ${y.toFixed(1)}q11 -3 22 0${'t22 0'.repeat(26)}`;
for (const b of $$('.btn')) {
  const s = make('svg', { class: 'water', 'aria-hidden': 'true', focusable: 'false' });
  s.append(make('path', { d: lines })); b.prepend(s);
}

/* ------------------------------------------------------------------ header and menu */
const bar = $('.bar');
const head = () => bar.classList.toggle('solid', scrollY > 30);
addEventListener('scroll', head, { passive: true }); head();
const menu = $('#menu'), open = $('.menu-btn');
if (menu && open && menu.showModal) {
  open.addEventListener('click', () => {
    const now = $('.nav-links [aria-current]');
    $$('a[href^="#"]', menu).forEach(a => a.toggleAttribute('data-now', !!now && a.hash === now.hash));
    menu.showModal(); root.classList.add('menu-open');
  });
  menu.addEventListener('click', e => { if (e.target === menu || e.target.closest('a,.menu-close')) menu.close(); });
  menu.addEventListener('close', () => root.classList.remove('menu-open'));
}

/* ------------------------------------------------------------------ copy the citation */
for (const b of $$('[data-copy]')) {
  if (!navigator.clipboard) { b.hidden = true; continue; }
  const label = $('span:not(.node)', b), say = label.textContent;
  b.addEventListener('click', async () => {
    try { await navigator.clipboard.writeText($(b.dataset.copy).textContent.replace(/\s+/g, ' ').trim()); label.textContent = 'Copied'; } catch (e) { label.textContent = 'Select and copy it'; }
    setTimeout(() => { label.textContent = say; }, 2200);
  });
}

/* ------------------------------------------------------------------ the chart: route, places, stories */
const hero = $('.hero'), view = $('.chart'), chart = $('.chart-in'), route = $('.route'), story = $('.story');
const stops = $$('.stops li').map(li => ({ li, b: $('.stop', li), t: +li.dataset.t, id: li.dataset.id, tale: $('.tale', li) }));
const LEN = route.getTotalLength(), HOME = stops.length - 1;                 /* the last place is Bangladesh */
const CV = { x: 0, y: 0, k: .5, w: 0 };                              /* the chart on the page: origin, pixels per unit, width of its window */
let picked = -1;
route.style.strokeDasharray = `${LEN} ${LEN}`;
const draw = s => { route.style.strokeDashoffset = LEN * (1 - s); };

function tell(i, focus) {                                              /* open the story of a place, or close it (-1) */
  if (i === picked) i = -1;
  picked = i;
  stops.forEach((s, j) => { s.b.setAttribute('aria-expanded', j === i); s.li.classList.toggle('now', j === i); });
  if (i < 0) { story.classList.remove('open'); if (SEA.layout) SEA.layout(); return; }
  const s = stops[i];
  $('.when', story).textContent = s.b.textContent.trim().replace(/\s+/g, ' ').replace(/^(\d{4}) /, '$1, ');
  $('.what', story).innerHTML = s.tale.innerHTML;
  $('.next', story).hidden = i === HOME;
  story.classList.add('open'); place();
  if (focus) s.b.focus({ preventScroll: true });
  if (SEA.wake) SEA.wake(4000);
}
function place() {                                                   /* the card stands beside its place; on a phone it stands under the chart */
  if (picked < 0) return;
  const s = stops[picked];
  if (!wide.matches) { story.style.left = story.style.top = ''; return; }
  const [dx, dy] = s.li.dataset.card.split(' ').map(Number), x = CV.x + parseFloat(s.li.dataset.x) * CV.k, y = CV.y + parseFloat(s.li.dataset.y) * CV.k;
  const w = story.offsetWidth, h = story.offsetHeight;
  story.style.left = clamp(x + (dx < 0 ? dx - w : dx), 12, hero.clientWidth - w - 12) + 'px';
  story.style.top = clamp(y + (dy < 0 ? dy - h : dy), 74, hero.clientHeight - h - 10) + 'px';
}
stops.forEach((s, i) => s.b.addEventListener('click', () => tell(i)));
$('.next', story).addEventListener('click', () => tell(picked + 1, wide.matches));
$('.shut', story).addEventListener('click', () => { const i = picked; tell(-1); if (i >= 0) stops[i].b.focus({ preventScroll: true }); });
d.addEventListener('keydown', e => { if (e.key === 'Escape' && picked >= 0 && !$('dialog[open]')) { const i = picked; tell(-1); stops[i].b.focus({ preventScroll: true }); } });

/* ------------------------------------------------------------------ the thread: from Bangladesh down the page, drawn as far as the reader has come */
const box = d.createElement('div'), line = make('svg', {}), shrimp = $('.swimmer');
box.className = 'thread'; box.setAttribute('aria-hidden', 'true'); box.append(line); d.body.append(box);
const limbs = $$('.limb-o', shrimp).map(e => ({ e, at: e.dataset.at })), legs = $$('.leg-o', shrimp).map(e => ({ e, at: e.dataset.at }));
let track = null, nums = [], Y0 = 0, Y1 = 0, tip = 0;                    /* track: points of the thread, top to bottom */
function measure() {
  const top = scrollY, t = chart.style.transform; chart.style.transform = 'none';
  const r = chart.getBoundingClientRect(), v = view.getBoundingClientRect(); chart.style.transform = t;
  CV.x = r.left; CV.y = r.top + top; CV.k = r.width / 2360; CV.w = v.width; CV.pan0 = v.width - r.width;
  const on = wide.matches; box.hidden = !on; track = null;
  nums = $$('.num').map(e => ({ e, y: e.getBoundingClientRect().top + top + e.offsetHeight / 2 }));
  if (!on) { nums.forEach(n => n.e.classList.add('done')); return; }
  const h = stops[HOME].li, bx = CV.x + h.dataset.x * CV.k, by = CV.y + h.dataset.y * CV.k;
  const rail = $('.rail-ref').getBoundingClientRect().left + parseFloat(getComputedStyle($('.rail-ref')).paddingLeft) - 48, hb = hero.getBoundingClientRect().bottom + top;
  const marks = $$('[data-node]').filter(e => e.offsetParent).map(e => { const q = e.getBoundingClientRect(), one = parseFloat(getComputedStyle(e).lineHeight) || q.height; return { e, y: q.top + top + Math.min(q.height, one) / 2 }; });
  Y0 = by; Y1 = marks[marks.length - 1].y;
  const N = hb + 70, H = N - by;                                      /* through the Bay of Bengal to the left edge, then down */
  let p = `M${bx.toFixed(1)} 0C${(bx - 10 * CV.k).toFixed(1)} ${(H * .3).toFixed(1)} ${(rail - 34).toFixed(1)} ${(H * .62).toFixed(1)} ${rail.toFixed(1)} ${H.toFixed(1)}`, y = N, side = 1, dots = '';
  for (const s of marks) {
    if (s.y <= y) continue;
    const n = Math.max(1, Math.round((s.y - y) / 460)), hh = (s.y - y) / n, A = Math.min(9, hh / 16);
    for (let i = 0; i < n; i++) {
      p += `C${(rail + side * A * 1.33).toFixed(1)} ${(y + hh * .36 - by).toFixed(1)} ${(rail + side * A * 1.33).toFixed(1)} ${(y + hh * .64 - by).toFixed(1)} ${rail.toFixed(1)} ${(y + hh - by).toFixed(1)}`;
      y += hh; side = -side;
    }
    dots += `<circle cx="${rail.toFixed(1)}" cy="${(s.y - by).toFixed(1)}" ${s.e.dataset.node ? 'class="open" r="8"' : `r="${s === marks[marks.length - 1] ? 9 : 7}"`}/>`;      /* an open ring: the results are still to come */
  }
  line.innerHTML = `<path d="${p}"/>`;
  const e = line.firstChild, len = e.getTotalLength(), n = Math.min(900, Math.ceil(len / 14));
  track = Array.from({ length: n + 1 }, (_, i) => { const q = e.getPointAtLength(len * i / n); return [q.x, q.y + by]; });
  let far = Math.max(bx, rail), rays = '';                             /* the thread splits into three branches, one for each aim */
  const rings = $$('[data-branch]').filter(e => e.offsetParent).map(e => { const q = e.getBoundingClientRect(); return [q.left + 8.5, q.top + top + 13.5 - by]; });
  for (const [x, yy] of rings) {
    const y0 = rings[0][1] - 134, x0 = onThread(y0 + by)[0], x1 = onThread(y0 + 40 + by)[0]; far = Math.max(far, x);
    rays += `M${x0.toFixed(1)} ${y0.toFixed(1)}C${(x1 + (x1 - x0) * .8).toFixed(1)} ${(y0 + 76).toFixed(1)} ${(x - Math.min(120, (x - rail) * .5)).toFixed(1)} ${(yy - 84).toFixed(1)} ${x.toFixed(1)} ${(yy - 8.5).toFixed(1)}`;
  }
  const w = Math.ceil(far + 20);
  line.setAttribute('width', w); line.setAttribute('height', Math.ceil(Y1 - Y0 + 20));
  line.innerHTML = `<path d="${p}"/>${rays ? `<path d="${rays}"/>` : ''}${dots}`;
  box.style.width = w + 'px'; box.style.top = Y0 + 'px';
}
function onThread(y) {                                                /* point and direction of the thread at a height of the page */
  let a = 0, b = track.length - 1;
  while (b - a > 1) { const m = (a + b) >> 1; track[m][1] <= y ? a = m : b = m; }
  const p = track[a], q = track[b], t = clamp((y - p[1]) / ((q[1] - p[1]) || 1), 0, 1);
  return [mix(p[0], q[0], t), clamp(y, track[0][1], track[track.length - 1][1]), Math.atan2(q[1] - p[1], q[0] - p[0])];
}
const reading = () => { const end = scrollY + innerHeight >= d.body.offsetHeight - 6; return clamp(end ? Y1 : scrollY + innerHeight * .62, Y0, Y1); };
function show() {
  box.style.height = Math.max(0, tip - Y0 + (tip >= Y1 - 1 ? 14 : 0)) + 'px';
  for (const n of nums) n.e.classList.toggle('done', tip >= n.y);
}

/* ------------------------------------------------------------------ the shrimp
   One coordinate for the whole way: 0-1 on the route over the chart, beyond 1 on the thread (1 + pixels below Bangladesh). */
const LEGS = [1.7, 2.1, 1.7, 1.0], WAIT = .26;                            /* seconds between the places on the first journey */
const swim = { at: 0, x: 0, y: 0, rot: 0, face: 1, beat: 0, v: 0, seen: false };
let trip = quiet || scrollY > innerHeight * .8 ? null : { t: -1.1 }, pan = null, hand = null, reached = trip ? -1 : HOME;
const legAt = t => {                                                   /* where the shrimp is t seconds after the start */
  for (let i = 0; i < LEGS.length; i++) { if (t < LEGS[i]) return mix(stops[i].t, stops[i + 1].t, ease(clamp(t / LEGS[i], 0, 1))); t -= LEGS[i]; if (t < WAIT) return stops[i + 1].t; t -= WAIT; }
  return 1;
};
function mark(s) {                                                    /* places light up when the shrimp has been there */
  let n = -1; stops.forEach((q, i) => { if (s >= q.t - .004) n = i; });
  if (n > reached) { reached = n; stops.forEach((q, i) => q.li.classList.toggle('seen', i <= n)); if (n === HOME) root.classList.add('arrived'); }
}
function pointAt(s) {
  if (s <= 1 || !track) {
    const l = clamp(s, 0, 1) * LEN, p = route.getPointAtLength(l), a = route.getPointAtLength(Math.max(0, l - 8)), b = route.getPointAtLength(Math.min(LEN, l + 8));
    return [CV.x + SEA.pan * 1 + p.x * CV.k, CV.y + p.y * CV.k, Math.atan2(b.y - a.y, b.x - a.x), p.x];
  }
  return onThread(Y0 + s - 1);
}
function pose(T, dt) {
  if (!CV.w) return;
  const on = !!track, was = swim.at;
  let want;
  if (trip) {                                                        /* the first journey */
    trip.t += dt;
    want = trip.t <= 0 ? 0 : legAt(trip.t);
    if (scrollY > innerHeight * .55 && on || want >= 1) { trip = null; want = Math.max(want, swim.at); }
    swim.at = want; draw(Math.min(1, want)); mark(want);
  }
  if (!trip) {
    if (reached < HOME) { mark(1); draw(1); }
    if (on) { const w = reading(); tip = !dt ? w : Math.abs(w - tip) < .6 ? w : tip ? mix(tip, w, 1 - Math.exp(-dt * 8)) : Math.max(Y0, w - 260); show(); }
    /* a pressed place calls the shrimp back; it stops beside the place, not on top of it */
    const called = picked >= 0 && scrollY < hero.offsetHeight * .7;
    want = called && picked < HOME ? stops[picked].t + 36 / (LEN * CV.k) : called && on ? 39 : on ? 1 + Math.min(tip, Y1 - 50) - Y0 : .966;      /* at the end it rests above the last dot */
    if (!dt) swim.at = want;
    else {
      const px = v => (v <= 1 ? v * LEN * CV.k : LEN * CV.k + v - 1), un = p => (p <= LEN * CV.k ? p / (LEN * CV.k) : 1 + p - LEN * CV.k);
      const a = px(swim.at), b = px(want), far = Math.abs(b - a), lim = (want <= 1 || swim.at <= 1 ? 1500 : 1e6) * dt;
      swim.at = un(far < .5 ? b : a + clamp((b - a) * (1 - Math.exp(-dt * 6)), -lim, lim));
    }
  }
  const p = pointAt(swim.at), sgn = Math.sign((swim.at <= 1 ? swim.at * LEN * CV.k : LEN * CV.k + swim.at) - (was <= 1 ? was * LEN * CV.k : LEN * CV.k + was));
  const speed = dt ? Math.hypot(p[0] - swim.x, p[1] - swim.y) / dt : 0; swim.v = mix(swim.v, Math.min(speed, 900), dt ? 1 - Math.exp(-dt * 5) : 1);
  if (speed > 6 || !swim.seen) swim.dir = sgn < 0 ? p[2] + Math.PI : p[2];
  const a = swim.dir, right = Math.cos(a) > .28, to = right ? a : a - Math.PI;
  const turn = ((to - swim.rot + Math.PI) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI) - Math.PI, face = right ? -1 : 1;
  if (!dt || !swim.seen) { swim.rot = to; swim.face = face; } else { swim.rot += turn * (1 - Math.exp(-dt * 7)); swim.face = mix(swim.face, face, 1 - Math.exp(-dt * 9)); }
  swim.seen = true; swim.x = p[0]; swim.y = p[1];
  const idle = 1 - clamp(swim.v / 60, 0, 1), bob = quiet ? 0 : idle * 2.6 * Math.sin(T * 1.7);
  shrimp.style.transform = `translate(${p[0].toFixed(1)}px,${(p[1] + bob).toFixed(1)}px) rotate(${(swim.rot + (quiet ? 0 : .05 * Math.sin(T * 2.1))).toFixed(3)}rad) scaleX(${(Math.abs(swim.face) < .12 ? .12 * Math.sign(swim.face || 1) : swim.face).toFixed(3)})`;
  swim.beat += dt * (5 + swim.v * .045);
  limbs.forEach((l, i) => l.e.setAttribute('transform', `rotate(${((8 + swim.v * .03) * Math.sin(swim.beat + i * .85)).toFixed(1)} ${l.at})`));
  legs.forEach((l, i) => l.e.setAttribute('transform', `rotate(${(2 * Math.sin(T * .9 + i * 1.4)).toFixed(1)} ${l.at})`));

  if (!wide.matches) {                                                /* on a phone the chart moves under the shrimp */
    const x = p[3] === undefined ? stops[HOME].li.dataset.x * 1 : p[3], to2 = clamp(hand !== null ? hand : CV.w * .5 - x * CV.k, CV.pan0, 0);
    pan = pan === null || !dt ? to2 : mix(pan, to2, 1 - Math.exp(-dt * (hand !== null ? 22 : 5)));
    SEA.pan = pan; chart.style.transform = `translateX(${pan.toFixed(1)}px)`;
  } else if (SEA.pan) { SEA.pan = 0; chart.style.transform = ''; pan = null; }
}
hooks.push(pose);

/* drag the chart on a phone */
let grab = null;
view.addEventListener('pointerdown', e => { if (!wide.matches && !trip) grab = { x: e.clientX, y: e.clientY, p: SEA.pan, on: false }; });
view.addEventListener('pointermove', e => { if (!grab) return; const dx = e.clientX - grab.x; if (grab.on || Math.abs(dx) > 8 && Math.abs(dx) > Math.abs(e.clientY - grab.y)) { grab.on = true; hand = clamp(grab.p + dx, CV.pan0, 0); if (SEA.wake) SEA.wake(600); } });
for (const n of ['pointerup', 'pointercancel', 'pointerleave']) view.addEventListener(n, () => { grab = null; });
stops.forEach(s => s.b.addEventListener('click', () => { hand = null; }));
$('.next', story).addEventListener('click', () => { hand = null; });

const all = () => { measure(); place(); if (quiet || SEA.alive && !SEA.alive()) pose(30, 0); };
let wait = 0; addEventListener('resize', () => { cancelAnimationFrame(wait); wait = requestAnimationFrame(() => { hand = null; all(); }); });
addEventListener('load', all); if (d.fonts && d.fonts.ready) d.fonts.ready.then(all);
if ('ResizeObserver' in window) { let was = 0; new ResizeObserver(() => { const h = d.body.offsetHeight; if (Math.abs(h - was) > 1) { was = h; all(); } }).observe(d.body); }
SEA.pan = SEA.pan || 0;
if (!trip) { stops.forEach(q => q.li.classList.add('seen')); root.classList.add('arrived'); draw(1); swim.at = 1; } else draw(0);
box.style.height = 0;
measure();
window.PAGE = { tell, swim, measure, trip: () => trip, info: () => ({ tip, Y0, Y1, at: swim.at, reached }) };
})();
