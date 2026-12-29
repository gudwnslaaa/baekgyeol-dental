/* 왜 백결: 세라믹 구슬이 유리 그릇에 떨어져 쌓임 (Matter.js + canvas 2D) */
(() => {
  const section = document.getElementById('why');
  const bowl = document.getElementById('bowl');
  const list = document.getElementById('why-list');
  if (!section || !bowl || !list) return;
  const canvas = bowl.querySelector('canvas');
  const cap = bowl.querySelector('.why-cap');
  const ctx = canvas.getContext('2d');
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const hoverable = matchMedia('(hover: hover) and (pointer: fine)').matches;
  const coarse = matchMedia('(pointer: coarse)').matches;
  const scriptSrc = document.currentScript && document.currentScript.src;

  /* 재질: 백자 3종, 유리 1, 먹 1, 청자 1 */
  const MATS = {
    baekja:  { light: '#ffffff', base: '#e4ecec', edge: '#9fb1b2', shade: 'rgba(22,40,44,.42)', text: '#43524f', hi: 'rgba(255,255,255,.75)', lo: 'rgba(24,40,40,.38)', noise: .32, rim: 'rgba(210,232,240,.55)' },
    baekja2: { light: '#ffffff', base: '#eef2f0', edge: '#a8b5b2', shade: 'rgba(28,40,40,.4)', text: '#465452', hi: 'rgba(255,255,255,.8)', lo: 'rgba(24,40,40,.36)', noise: .3, rim: 'rgba(214,234,240,.55)' },
    baekja3: { light: '#fbfefe', base: '#dbe5e5', edge: '#93a6a8', shade: 'rgba(20,38,44,.44)', text: '#3f4e4c', hi: 'rgba(255,255,255,.7)', lo: 'rgba(20,36,38,.4)', noise: .34, rim: 'rgba(205,228,238,.55)' },
    meok:    { light: '#6b7a76', base: '#2f3b39', edge: '#0f1615', shade: 'rgba(0,0,0,.55)', text: '#d9e2de', hi: 'rgba(255,255,255,.14)', lo: 'rgba(0,0,0,.65)', noise: .45, rim: 'rgba(150,175,200,.42)' },
    cheongja:{ light: '#d6e6de', base: '#8eaa9f', edge: '#465f57', shade: 'rgba(10,28,24,.48)', text: '#eef5f1', hi: 'rgba(255,255,255,.3)', lo: 'rgba(16,36,30,.55)', noise: .38, rim: 'rgba(200,230,225,.5)' },
    glass:   { text: '#f5f8ff', hi: 'rgba(255,255,255,.35)', lo: 'rgba(14,24,52,.5)' },
  };
  const ORDER = ['baekja', 'glass', 'meok', 'baekja2', 'baekja3', 'cheongja'];
  const SCALE = [1.15, 1, .9, 1.05, .85, .75];
  const DROPX = [-.42, .3, -.08, .5, -.55, .12];

  const items = [...list.querySelectorAll('li')];
  const marbles = items.map((li, i) => ({ li, i, mat: MATS[ORDER[i]], glass: ORDER[i] === 'glass', s: 1, hs: 1, body: null, in: false, t0: 0 }));
  function readText(m) {
    const b = m.li.querySelector('b'), l = m.li.querySelector('.l'), d = m.li.querySelector('.d');
    m.n = parseInt(b.textContent, 10) || 0;
    m.label = (l ? l.textContent : '').trim();
    m.capHead = b.textContent.trim() + (l ? l.textContent : '');
    m.capDesc = d ? d.textContent.trim() : '';
  }
  marbles.forEach(readText);

  let W = 0, H = 0, R = 0, cx = 0, cy = 0, base = 0, dpr = 1;
  let engine = null, M = null, walls = [];
  let back = null, front = null, shadowSpr = null, noisePat = null;
  const textCache = new Map();
  let visible = false, started = false, running = false, last = 0, acc = 0;
  let pointer = null, drag = null, hover = null, capFor = null, capUntil = 0;
  const serif = getComputedStyle(document.documentElement).getPropertyValue('--serif').trim() || 'serif';
  const sans = getComputedStyle(document.body).fontFamily || 'sans-serif';

  /* ---------- 크기 ---------- */
  function measure() {
    W = bowl.clientWidth; H = bowl.clientHeight;
    R = Math.min(W * .96, 1060) / 2; cx = W / 2; cy = H - R - 8;
    base = R * (W < 640 ? .25 : .215);
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
    marbles.forEach((m, i) => { m.r = base * SCALE[i]; });
    textCache.clear();
    buildStatic();
    marbles.forEach(m => { m.sprite = m.glass ? glassSprite(m.r) : marbleSprite(m.mat, m.r); m.gloss = glossSprite(m.r, m.glass); });
  }

  function mk(w, h) { const c = document.createElement('canvas'); c.width = Math.max(1, Math.ceil(w)); c.height = Math.max(1, Math.ceil(h)); return c; }

  function makeNoise() {
    const c = mk(96, 96), g = c.getContext('2d'), d = g.createImageData(96, 96);
    for (let i = 0; i < d.data.length; i += 4) { const v = 96 + Math.random() * 64 | 0; d.data[i] = d.data[i + 1] = d.data[i + 2] = v; d.data[i + 3] = 255; }
    g.putImageData(d, 0, 0);
    return c;
  }
  const noiseCanvas = makeNoise();

  /* 구슬 몸통: 그라데이션 + 도자기 노이즈 + 아래 그림자 + 가장자리 반사 */
  const K = 1.12; // 1.1배 확대를 위한 여유 해상도
  function spriteCanvas(r) { const s = (r + 3) * 2; const c = mk(s * dpr * K, s * dpr * K); const g = c.getContext('2d'); g.scale(dpr * K, dpr * K); g.translate(r + 3, r + 3); return [c, g]; }
  function marbleSprite(m, r) {
    const [c, g] = spriteCanvas(r);
    let gr = g.createRadialGradient(-r * .38, -r * .45, r * .04, -r * .12, -r * .12, r * 1.28);
    gr.addColorStop(0, m.light); gr.addColorStop(.42, m.base); gr.addColorStop(1, m.edge);
    g.beginPath(); g.arc(0, 0, r, 0, Math.PI * 2); g.fillStyle = gr; g.fill();
    g.save(); g.clip();
    const pat = g.createPattern(noiseCanvas, 'repeat');
    if (pat.setTransform) pat.setTransform(new DOMMatrix().scale(1 / (dpr * K)));
    g.globalCompositeOperation = 'soft-light'; g.globalAlpha = m.noise; g.fillStyle = pat; g.fillRect(-r, -r, r * 2, r * 2);
    g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1;
    gr = g.createRadialGradient(0, -r * .62, r * .45, 0, -r * .1, r * 1.75);
    gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(.5, 'rgba(0,0,0,0)'); gr.addColorStop(1, m.shade);
    g.fillStyle = gr; g.fillRect(-r, -r, r * 2, r * 2);
    g.lineCap = 'round';
    const rg = g.createLinearGradient(-r * .8, 0, r * .8, 0);
    rg.addColorStop(0, 'rgba(0,0,0,0)'); rg.addColorStop(.35, m.rim); rg.addColorStop(.6, m.rim); rg.addColorStop(1, 'rgba(0,0,0,0)');
    g.strokeStyle = rg; g.lineWidth = Math.max(1.2, r * .03);
    g.beginPath(); g.arc(0, 0, r - g.lineWidth * .9, Math.PI * .15, Math.PI * .85); g.stroke();
    g.strokeStyle = 'rgba(0,0,0,.16)'; g.lineWidth = 1; g.beginPath(); g.arc(0, 0, r - .5, 0, Math.PI * 2); g.stroke();
    g.restore();
    return c;
  }
  /* 유리 구슬: 뒤가 비치도록 반투명 막 + 굴절 빛 */
  function glassSprite(r) {
    const [c, g] = spriteCanvas(r);
    g.beginPath(); g.arc(0, 0, r, 0, Math.PI * 2); g.save(); g.clip();
    let gr = g.createRadialGradient(-r * .3, -r * .35, r * .1, 0, 0, r);
    gr.addColorStop(0, 'rgba(196,212,255,.18)'); gr.addColorStop(.62, 'rgba(147,171,234,.34)'); gr.addColorStop(.9, 'rgba(110,138,222,.62)'); gr.addColorStop(1, 'rgba(70,96,180,.85)');
    g.fillStyle = gr; g.fillRect(-r, -r, r * 2, r * 2);
    gr = g.createRadialGradient(r * .3, r * .45, 0, r * .3, r * .45, r * .55);
    gr.addColorStop(0, 'rgba(232,240,255,.75)'); gr.addColorStop(.35, 'rgba(200,216,255,.32)'); gr.addColorStop(1, 'rgba(200,216,255,0)');
    g.fillStyle = gr; g.fillRect(-r, -r, r * 2, r * 2);
    g.lineCap = 'round'; g.strokeStyle = 'rgba(230,238,255,.55)'; g.lineWidth = Math.max(1.2, r * .03);
    g.beginPath(); g.arc(0, 0, r - g.lineWidth, Math.PI * .15, Math.PI * .7); g.stroke();
    g.restore();
    g.strokeStyle = 'rgba(30,44,90,.45)'; g.lineWidth = 1.2; g.beginPath(); g.arc(0, 0, r - .6, 0, Math.PI * 2); g.stroke();
    return c;
  }
  /* 유약 광택: 위쪽 하이라이트 */
  function glossSprite(r, glass) {
    const [c, g] = spriteCanvas(r);
    g.beginPath(); g.arc(0, 0, r, 0, Math.PI * 2); g.clip();
    let gr = g.createLinearGradient(0, -r, 0, r * .2);
    gr.addColorStop(0, glass ? 'rgba(255,255,255,.26)' : 'rgba(255,255,255,.16)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.fillRect(-r, -r, r * 2, r * 2);
    g.save(); g.translate(-r * .36, -r * .46); g.rotate(-.6); g.scale(1, .62);
    gr = g.createRadialGradient(0, 0, 0, 0, 0, r * .42);
    gr.addColorStop(0, glass ? 'rgba(255,255,255,.95)' : 'rgba(255,255,255,.85)'); gr.addColorStop(.3, 'rgba(255,255,255,.32)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.beginPath(); g.arc(0, 0, r * .42, 0, Math.PI * 2); g.fill();
    g.restore();
    g.fillStyle = 'rgba(255,255,255,.92)'; g.beginPath(); g.ellipse(-r * .44, -r * .52, r * .085, r * .045, -.6, 0, Math.PI * 2); g.fill();
    return c;
  }
  /* 각인된 숫자와 설명 */
  function wrapLines(g, text, maxW) {
    const words = text.split(/\s+/).filter(Boolean), lines = [];
    let cur = '';
    for (const w of words) { const t = cur ? cur + ' ' + w : w; if (g.measureText(t).width <= maxW || !cur) cur = t; else { lines.push(cur); cur = w; } }
    if (cur) lines.push(cur);
    return lines.slice(0, 3);
  }
  function textSprite(m, value) {
    const key = m.i + ':' + value + ':' + m.label;
    if (textCache.has(key)) return textCache.get(key);
    const r = m.r, [c, g] = spriteCanvas(r), mat = m.mat;
    g.textAlign = 'center'; g.textBaseline = 'middle';
    const fs = W < 640 ? Math.max(9, Math.min(17, r * .165)) : Math.max(12, Math.min(17, r * .2));
    g.font = '500 ' + fs + 'px ' + sans;
    const lines = m.label ? wrapLines(g, m.label, r * 1.42) : [];
    const numSize = r * (lines.length > 1 ? .56 : .62);
    const numY = lines.length ? -r * (lines.length > 1 ? .2 : .14) : 0;
    const off = Math.max(.8, r * .014);
    const engrave = (draw) => {
      g.fillStyle = mat.hi; draw(0, off);
      g.fillStyle = mat.lo; draw(0, -off);
      g.fillStyle = mat.text; draw(0, 0);
    };
    g.font = '400 ' + numSize + 'px ' + serif;
    engrave((x, y) => g.fillText(String(value), x, numY + y));
    if (lines.length) {
      g.font = '500 ' + fs + 'px ' + sans;
      const lh = fs * 1.22, y0 = numY + numSize * .52 + fs * .7;
      lines.forEach((ln, k) => engrave((x, y) => g.fillText(ln, x, y0 + k * lh + y)));
    }
    textCache.set(key, c);
    return c;
  }

  /* 유리 그릇: 뒤쪽 층(바닥 빛, 안쪽 벽)과 앞쪽 층(테두리, 하이라이트) */
  function bowlPath(g, rad) { g.beginPath(); g.arc(cx, cy, rad, 0, Math.PI); g.closePath(); }
  function buildStatic() {
    const ry = R * .085;
    back = mk(W * dpr, H * dpr); let g = back.getContext('2d'); g.scale(dpr, dpr);
    // 바닥에 드리운 그릇 그림자 두 겹: 넓고 옅은 것(빛이 왼쪽 위라 오른쪽으로 치우침) + 닿는 곳의 짧고 진한 것
    let gr;
    const pool = (dx, rad, sy, a) => {
      g.save(); g.translate(cx + dx, cy + R + 3); g.scale(1, sy);
      gr = g.createRadialGradient(0, 0, 0, 0, 0, rad);
      gr.addColorStop(0, 'rgba(5,10,9,' + a + ')'); gr.addColorStop(1, 'rgba(5,10,9,0)');
      g.fillStyle = gr; g.beginPath(); g.arc(0, 0, rad, 0, Math.PI * 2); g.fill(); g.restore();
    };
    pool(R * .08, R * .74, .1, .42);
    pool(R * .015, R * .24, .07, .85);
    // 유리 몸통
    bowlPath(g, R);
    gr = g.createLinearGradient(0, cy - ry, 0, cy + R);
    gr.addColorStop(0, 'rgba(190,214,218,.03)'); gr.addColorStop(1, 'rgba(147,171,234,.085)');
    g.fillStyle = gr; g.fill();
    // 안쪽 바닥에 고인 빛
    g.save(); bowlPath(g, R - 2); g.clip();
    g.translate(cx, cy + R * .84); g.scale(1, .3);
    gr = g.createRadialGradient(0, 0, 0, 0, 0, R * .7);
    gr.addColorStop(0, 'rgba(160,184,244,.34)'); gr.addColorStop(.45, 'rgba(147,171,234,.12)'); gr.addColorStop(1, 'rgba(147,171,234,0)');
    g.fillStyle = gr; g.beginPath(); g.arc(0, 0, R * .7, 0, Math.PI * 2); g.fill(); g.restore();
    // 뒤쪽 입구 테두리와 안쪽 벽 두께
    g.strokeStyle = 'rgba(232,236,232,.14)'; g.lineWidth = 1;
    g.beginPath(); g.ellipse(cx, cy, R, ry, 0, Math.PI, Math.PI * 2); g.stroke();
    g.strokeStyle = 'rgba(232,236,232,.07)'; g.lineWidth = 1;
    g.beginPath(); g.arc(cx, cy, R - 6, 0, Math.PI); g.stroke();

    front = mk(W * dpr, H * dpr); g = front.getContext('2d'); g.scale(dpr, dpr);
    // 유리 겉면의 은은한 막
    bowlPath(g, R);
    gr = g.createLinearGradient(cx - R, cy, cx + R, cy + R);
    gr.addColorStop(0, 'rgba(255,255,255,.06)'); gr.addColorStop(.45, 'rgba(255,255,255,0)'); gr.addColorStop(1, 'rgba(255,255,255,.03)');
    g.fillStyle = gr; g.fill();
    // 바깥 테두리: 왼쪽이 밝게
    gr = g.createLinearGradient(cx - R, 0, cx + R, 0);
    gr.addColorStop(0, 'rgba(240,246,244,.6)'); gr.addColorStop(.5, 'rgba(240,246,244,.2)'); gr.addColorStop(1, 'rgba(240,246,244,.42)');
    g.strokeStyle = gr; g.lineWidth = 1.6; g.beginPath(); g.arc(cx, cy, R, 0, Math.PI); g.stroke();
    // 세로로 맺힌 하이라이트
    g.lineCap = 'round';
    const streak = (a0, a1, rad, w, a) => { g.strokeStyle = 'rgba(255,255,255,' + a + ')'; g.lineWidth = w; g.beginPath(); g.arc(cx, cy, rad, a0, a1, a0 > a1); g.stroke(); };
    streak(Math.PI * .86, Math.PI * .64, R - 10, Math.max(2.5, R * .012), .34);
    streak(Math.PI * .9, Math.PI * .84, R - 18, Math.max(1.5, R * .006), .22);
    streak(Math.PI * .14, Math.PI * .26, R - 9, Math.max(1.5, R * .007), .2);
    // 앞쪽 입구 테두리
    g.strokeStyle = 'rgba(240,246,244,.34)'; g.lineWidth = 1.3;
    g.beginPath(); g.ellipse(cx, cy, R, ry, 0, 0, Math.PI); g.stroke();
    g.strokeStyle = 'rgba(255,255,255,.55)'; g.lineWidth = 2;
    g.beginPath(); g.ellipse(cx, cy, R, ry, 0, Math.PI * .72, Math.PI * .94); g.stroke();

    // 구슬 바닥 그림자 스프라이트
    shadowSpr = mk(128, 128); g = shadowSpr.getContext('2d');
    gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    gr.addColorStop(0, 'rgba(5,10,9,1)'); gr.addColorStop(.55, 'rgba(5,10,9,.45)'); gr.addColorStop(1, 'rgba(5,10,9,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
  }

  /* ---------- 물리 ---------- */
  const ceil = () => Math.max(10, base * .15);
  function buildWalls() {
    const { Bodies, Composite } = M;
    if (walls.length) Composite.remove(engine.world, walls);
    walls = [];
    const t = Math.max(40, R * .25), N = 44, rr = R + t / 2, opt = { isStatic: true, friction: .06, restitution: .3 };
    for (let i = 0; i < N; i++) {
      const am = Math.PI * (i + .5) / N, len = 2 * rr * Math.sin(Math.PI / (2 * N)) * 1.3 + 2;
      walls.push(Bodies.rectangle(cx + Math.cos(am) * rr, cy + Math.sin(am) * rr, len, t, Object.assign({ angle: am + Math.PI / 2 }, opt)));
    }
    const top = ceil(); // 천장 = 그릇 칸의 위 끝 바로 아래. 던진 구슬이 제목 아래에서 잘려 보이지 않게 한다
    for (const s of [-1, 1]) walls.push(Bodies.rectangle(cx + s * rr, (top + cy) / 2, t, cy - top + 4, opt));
    walls.push(Bodies.rectangle(cx, top - t / 2, 2 * rr + t, t, opt));
    Composite.add(engine.world, walls);
  }
  function makeBodies() {
    const { Bodies } = M;
    marbles.forEach(m => {
      m.body = Bodies.circle(0, 0, m.r, { restitution: .42, friction: .07, frictionStatic: .3, frictionAir: .012, density: .0016, slop: .02 });
      m.body.plugin.m = m;
    });
  }
  function initPhysics() {
    M = window.Matter;
    const { Engine, Events, Body, Sleeping } = M;
    engine = Engine.create({ enableSleeping: true, positionIterations: 8, velocityIterations: 6 });
    engine.gravity.y = 1;
    buildWalls(); makeBodies();
    Events.on(engine, 'beforeUpdate', () => {
      for (const m of marbles) {
        if (!m.in) continue;
        const b = m.body;
        // 커서 근처 구슬은 살짝 밀려남
        if (pointer && pointer.mouse && !drag) {
          const dx = b.position.x - pointer.x, dy = b.position.y - pointer.y, d = Math.hypot(dx, dy), lim = m.r + 70;
          if (d < lim && d > m.r * .9) { const f = (1 - d / lim) * .00045 * b.mass; Sleeping.set(b, false); Body.applyForce(b, b.position, { x: dx / d * f, y: dy / d * f }); }
        }
        // 느려지면 숫자가 바로 서도록 천천히 되돌림
        if ((!drag || drag.m !== m) && b.speed < 1.6) {
          let a = b.angle % (Math.PI * 2); if (a > Math.PI) a -= Math.PI * 2; if (a < -Math.PI) a += Math.PI * 2;
          if (Math.abs(a) > .004) Body.setAngularVelocity(b, b.angularVelocity * .88 - a * .02);
        }
      }
    });
    Events.on(engine, 'afterUpdate', () => {
      const vmax = 26;
      for (const m of marbles) {
        if (!m.in) continue;
        const v = m.body.velocity, s = Math.hypot(v.x, v.y);
        if (s > vmax) Body.setVelocity(m.body, { x: v.x / s * vmax, y: v.y / s * vmax });
        // 빠르게 던져 천장·옆벽을 파고든 구슬은 칸 안으로 되돌린다 (가장자리에서 잘려 보이지 않게)
        const p = m.body.position, lo = m.r + 2, xl = cx - R + m.r, xr = cx + R - m.r;
        if (p.y < lo) { Body.setPosition(m.body, { x: p.x, y: lo }); if (m.body.velocity.y < 0) Body.setVelocity(m.body, { x: m.body.velocity.x, y: -m.body.velocity.y * .3 }); }
        if (p.x < xl || p.x > xr) { Body.setPosition(m.body, { x: Math.min(Math.max(p.x, xl), xr), y: m.body.position.y }); Body.setVelocity(m.body, { x: -m.body.velocity.x * .3, y: m.body.velocity.y }); }
      }
    });
  }
  function place(m, x, y) {
    const { Body, Composite } = M;
    Body.setPosition(m.body, { x, y }); Body.setAngle(m.body, 0);
    Body.setVelocity(m.body, { x: 0, y: 0 }); Body.setAngularVelocity(m.body, 0);
    if (!m.in) { Composite.add(engine.world, m.body); m.in = true; }
  }
  function drop(i) {
    const m = marbles[i];
    place(m, cx + DROPX[i] * R * .9, ceil() + m.r + 6);
    M.Body.setVelocity(m.body, { x: (Math.random() - .5) * 2, y: 3 });
    M.Body.setAngularVelocity(m.body, (Math.random() - .5) * .2);
    m.t0 = performance.now();
    wake();
  }
  function startDrops() {
    if (started) return;
    started = true;
    if (reduce) { settleNow(); return; }
    let i = 0;
    const next = () => { drop(i++); if (i < marbles.length) setTimeout(next, 280); };
    next();
  }
  /* 움직임 줄이기: 미리 계산해 쌓인 상태로 정지 */
  function settleNow() {
    marbles.forEach(m => { if (m.in) { M.Composite.remove(engine.world, m.body); m.in = false; } });
    marbles.forEach((m, i) => {
      place(m, cx + DROPX[i] * R * .9, ceil() + m.r + 6);
      M.Body.setVelocity(m.body, { x: 0, y: 3 });
      m.t0 = -1e9;
      for (let k = 0; k < 70; k++) M.Engine.update(engine, 1000 / 60);
    });
    for (let k = 0; k < 600; k++) M.Engine.update(engine, 1000 / 60);
    marbles.forEach(m => { M.Body.setAngle(m.body, 0); });
    render(performance.now());
  }

  /* ---------- 그리기 ---------- */
  const ease = t => 1 - Math.pow(1 - Math.min(Math.max(t, 0), 1), 3);
  /* 글자는 구슬이 굴러도 뒤집히지 않는다: 회전각 대신 최대 12도쯤의 기울기만 준다 */
  const tilt = a => Math.sin(a) * .21;
  let scratch = null;
  function drawSprite(spr, x, y, r, s, angle) {
    const half = (r + 3) * s;
    if (angle) { ctx.save(); ctx.translate(x, y); ctx.rotate(angle); ctx.drawImage(spr, -half, -half, half * 2, half * 2); ctx.restore(); }
    else ctx.drawImage(spr, x - half, y - half, half * 2, half * 2);
  }
  function drawGlassRefraction(x, y, r) {
    const sr = r * 1.4, sw = Math.ceil(sr * 2 * dpr);
    if (!scratch || scratch.width < sw) scratch = mk(sw, sw);
    const sg = scratch.getContext('2d');
    sg.clearRect(0, 0, scratch.width, scratch.height);
    const sx = (x - sr) * dpr, sy = (y - sr) * dpr;
    const x0 = Math.max(0, sx), y0 = Math.max(0, sy), x1 = Math.min(canvas.width, sx + sw), y1 = Math.min(canvas.height, sy + sw);
    if (x1 > x0 && y1 > y0) sg.drawImage(canvas, x0, y0, x1 - x0, y1 - y0, x0 - sx, y0 - sy, x1 - x0, y1 - y0);
    ctx.save();
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.clip();
    ctx.translate(x, y); ctx.scale(-1, -1);
    ctx.globalAlpha *= .9;
    ctx.drawImage(scratch, 0, 0, sw, sw, -r, -r, r * 2, r * 2);
    ctx.restore();
  }
  const countValue = (m, now) => now - m.t0 >= 900 ? m.n : Math.min(m.n, Math.floor(ease((now - m.t0) / 900) * (m.n + 1)));
  /* 구슬은 그릇 위 가장자리에서 잘린 채 들어오지 않고, 화면 안에서 옅게 나타나며 떨어진다 */
  const appear = (m, now) => Math.min(1, Math.max(0, (now - m.t0) / 260));
  function floorY(x) { const dx = x - cx, rr = R - 3; return Math.abs(dx) < rr ? cy + Math.sqrt(rr * rr - dx * dx) : null; }
  function render(now) {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    ctx.drawImage(back, 0, 0, W, H);
    const live = marbles.filter(m => m.in);
    // 바닥 그림자
    for (const m of live) {
      const p = m.body.position, fy = floorY(p.x);
      if (fy == null || p.y > fy) continue;
      const h = Math.max(0, fy - (p.y + m.r)), k = Math.max(0, 1 - h / (R * .9)) * appear(m, now);
      if (k <= 0) continue;
      const rx = m.r * (.8 + h / (R * 1.6)), ry = m.r * .17;
      // 넓고 옅은 그림자: 빛이 왼쪽 위에서 와 오른쪽으로 치우침
      ctx.globalAlpha = (m.glass ? .2 : .36) * k;
      ctx.drawImage(shadowSpr, p.x - rx * 1.05 + m.r * .16, fy - ry - 2, rx * 2.1, ry * 2);
      // 닿는 곳의 짧고 진한 그림자: 바닥에 가까울 때만
      const c = Math.max(0, 1 - h / (m.r * .5));
      if (c > 0) {
        ctx.globalAlpha = (m.glass ? .45 : .8) * c;
        ctx.drawImage(shadowSpr, p.x - m.r * .34 + m.r * .04, fy - m.r * .1, m.r * .68, m.r * .13);
      }
      if (m.glass) {
        ctx.globalAlpha = .3 * k; ctx.fillStyle = 'rgb(190,206,255)';
        ctx.beginPath(); ctx.ellipse(p.x + m.r * .12, fy - ry * .6, rx * .28, ry * .4, 0, 0, Math.PI * 2); ctx.fill();
      }
    }
    ctx.globalAlpha = 1;
    const order = live.slice().sort((a, b) => (a.glass - b.glass) || (a === hover) - (b === hover));
    for (const m of order) {
      const p = m.body.position, s = m.s, r = m.r;
      const value = countValue(m, now);
      const a = appear(m, now);
      if (a <= 0) continue;
      ctx.globalAlpha = a;
      if (m.glass) {
        if (s !== 1) { ctx.save(); ctx.translate(p.x, p.y); ctx.scale(s, s); ctx.translate(-p.x, -p.y); }
        // 유리 구슬에 비치는 뒤 풍경은 위아래가 뒤집히므로, 다른 구슬의 글자를 그리기 전에 비춘다
        drawGlassRefraction(p.x, p.y, r);
        ctx.globalAlpha = a;
        drawSprite(m.sprite, p.x, p.y, r, 1, 0);
        drawSprite(textSprite(m, value), p.x, p.y, r, 1, tilt(m.body.angle));
        drawSprite(m.gloss, p.x, p.y, r, 1, 0);
        if (s !== 1) ctx.restore();
      } else {
        drawSprite(m.sprite, p.x, p.y, r, s, 0);
      }
    }
    for (const m of order) {
      if (m.glass) continue;
      const a = appear(m, now);
      if (a <= 0) continue;
      const p = m.body.position;
      ctx.globalAlpha = a;
      drawSprite(textSprite(m, countValue(m, now)), p.x, p.y, m.r, m.s, tilt(m.body.angle));
      drawSprite(m.gloss, p.x, p.y, m.r, m.s, 0);
    }
    ctx.globalAlpha = 1;
    ctx.drawImage(front, 0, 0, W, H);
    placeCaption(now);
  }

  /* 한 줄 설명 */
  function placeCaption(now) {
    const m = drag ? null : (hover || (capFor && now < capUntil ? capFor : null));
    if (!m || !m.in) { if (cap.classList.contains('on')) cap.classList.remove('on'); return; }
    if (cap.dataset.i !== String(m.i)) {
      cap.dataset.i = m.i;
      cap.textContent = '';
      const b = document.createElement('b'); b.textContent = m.capHead; cap.append(b);
      if (m.capDesc) cap.append(' — ' + m.capDesc);
    }
    const p = m.body.position, cw = cap.offsetWidth, ch = cap.offsetHeight;
    let x = Math.min(Math.max(p.x - cw / 2, 8), W - cw - 8);
    let y = p.y + m.r * 1.1 + 12;
    if (y + ch > H - 4) y = p.y - m.r * 1.1 - 12 - ch;
    cap.style.transform = 'translate(' + x.toFixed(1) + 'px,' + y.toFixed(1) + 'px)';
    if (!cap.classList.contains('on')) cap.classList.add('on');
  }

  /* ---------- 반복 ---------- */
  function busy(now) {
    if (reduce) return false;
    if (drag || pointer) return true;
    if (capFor && now < capUntil) return true;
    if (started && marbles.some(m => !m.in)) return true;
    for (const m of marbles) {
      if (!m.in) continue;
      if (!m.body.isSleeping) return true;
      if (now - m.t0 < 950) return true;
      if (Math.abs(m.s - m.hs) > .002) return true;
    }
    return false;
  }
  function loop(now) {
    if (!visible) { running = false; return; }
    const dt = Math.min(now - last, 50); last = now;
    if (!reduce) {
      acc += dt;
      const step = 1000 / 120;
      let n = 0;
      while (acc >= step && n < 6) { M.Engine.update(engine, step); acc -= step; n++; }
      if (n === 6) acc = 0;
    }
    for (const m of marbles) { m.hs = m === hover && !reduce ? 1.1 : 1; m.s += (m.hs - m.s) * Math.min(1, dt / 90); }
    render(now);
    if (busy(now)) requestAnimationFrame(loop);
    else { running = false; if (!hover) cap.classList.remove('on'); }
  }
  function wake() {
    if (!engine || !visible || running) return;
    running = true; last = performance.now(); acc = 0;
    requestAnimationFrame(loop);
  }
  function wakeAll() { if (!engine) return; for (const m of marbles) if (m.in) M.Sleeping.set(m.body, false); wake(); }

  /* ---------- 입력 ---------- */
  function local(e) { const r = canvas.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; }
  function hit(pt, pad) {
    let best = null, bd = Infinity;
    for (const m of marbles) {
      if (!m.in) continue;
      const d = Math.hypot(m.body.position.x - pt.x, m.body.position.y - pt.y);
      if (d < m.r + (pad || 0) && d < bd) { best = m; bd = d; }
    }
    return best;
  }
  /* 잡아끄는 구슬이 그릇 칸 밖(제목 아래·옆)으로 나가 잘려 보이지 않게, 끄는 점을 그릇 안으로 묶는다 */
  function holdInside(pt) {
    const m = drag.m, b = m.body, pb = drag.c.pointB, c = Math.cos(b.angle), sn = Math.sin(b.angle);
    const ox = pb.x * c - pb.y * sn, oy = pb.x * sn + pb.y * c, lim = m.r + 3;
    let x = Math.min(Math.max(pt.x - ox, cx - R + lim), cx + R - lim), y = Math.max(pt.y - oy, lim);
    if (y > cy) { const dx = x - cx, dy = y - cy, d = Math.hypot(dx, dy), mx = R - lim; if (d > mx) { x = cx + dx / d * mx; y = cy + dy / d * mx; } }
    drag.c.pointA.x = x + ox; drag.c.pointA.y = y + oy;
  }
  canvas.addEventListener('pointermove', e => {
    if (!engine) return;
    const pt = local(e);
    if (e.pointerType === 'mouse') {
      pointer = { x: pt.x, y: pt.y, mouse: true };
      if (drag) holdInside(pt);
      const h = drag ? null : hit(pt);
      if (h !== hover) { hover = h; }
      bowl.classList.toggle('grab', !!h && !reduce);
      if (reduce) render(performance.now()); else wake();
    } else if (touch && touch.id === e.pointerId) {
      touch.last = pt; touch.lt = performance.now();
    }
  });
  canvas.addEventListener('pointerleave', e => {
    if (e.pointerType !== 'mouse' || drag) return;
    pointer = null; hover = null; bowl.classList.remove('grab');
    if (reduce) render(performance.now()); else wake();
  });
  canvas.addEventListener('pointerdown', e => {
    if (!engine || reduce) return;
    const pt = local(e);
    if (e.pointerType === 'mouse') {
      const m = hit(pt);
      if (!m) return;
      e.preventDefault();
      canvas.setPointerCapture(e.pointerId);
      const b = m.body;
      M.Sleeping.set(b, false);
      const c = M.Constraint.create({ pointA: { x: pt.x, y: pt.y }, bodyB: b, pointB: { x: pt.x - b.position.x, y: pt.y - b.position.y }, length: 0, stiffness: .16, damping: .08 });
      M.Composite.add(engine.world, c);
      drag = { m, c }; hover = null;
      bowl.classList.add('grabbing');
      wake();
    } else {
      touch = { id: e.pointerId, start: pt, last: pt, t: performance.now(), lt: performance.now() };
    }
  });
  let touch = null;
  function endDrag() {
    if (!drag) return;
    M.Composite.remove(engine.world, drag.c);
    drag = null; bowl.classList.remove('grabbing');
    wake();
  }
  canvas.addEventListener('pointerup', e => {
    if (e.pointerType === 'mouse') { endDrag(); return; }
    if (!touch || touch.id !== e.pointerId || !engine || reduce) { touch = null; return; }
    const t = touch; touch = null;
    const dx = t.last.x - t.start.x, dy = t.last.y - t.start.y, dt = Math.max(16, t.lt - t.t);
    const m = hit(t.start, 18) || hit(t.last, 18);
    const k = 16 / dt;
    if (m) {
      const b = m.body; M.Sleeping.set(b, false);
      if (Math.hypot(dx, dy) < 10) M.Body.setVelocity(b, { x: b.velocity.x + (Math.random() - .5) * 6, y: -Math.min(14, 7 + R * .015) });
      else M.Body.setVelocity(b, { x: dx * k * 1.4, y: dy * k * 1.4 - 2 });
      M.Body.setAngularVelocity(b, (Math.random() - .5) * .3);
      capFor = m; capUntil = performance.now() + 2600;
    } else {
      // 빈 곳을 톡: 근처 구슬을 밀어냄
      for (const n of marbles) {
        if (!n.in) continue;
        const ddx = n.body.position.x - t.start.x, ddy = n.body.position.y - t.start.y, d = Math.hypot(ddx, ddy), lim = n.r + 90;
        if (d < lim) { M.Sleeping.set(n.body, false); const f = (1 - d / lim) * 8; M.Body.setVelocity(n.body, { x: n.body.velocity.x + ddx / d * f, y: n.body.velocity.y + ddy / d * f - 2 }); }
      }
    }
    wakeAll();
  });
  canvas.addEventListener('pointercancel', e => { if (e.pointerType === 'mouse') endDrag(); touch = null; });

  /* 기기 기울기: iOS는 첫 터치 때 권한 요청 */
  let tiltBound = false;
  function onTilt(e) {
    if (e.gamma == null || !engine || reduce) return;
    const ang = (screen.orientation && screen.orientation.angle) || window.orientation || 0;
    const t = ang === 90 ? e.beta : (ang === -90 || ang === 270) ? -e.beta : ang === 180 ? -e.gamma : e.gamma;
    const gx = Math.max(-1, Math.min(1, t / 35)) * .9;
    if (Math.abs(gx - engine.gravity.x) > .04) { engine.gravity.x = gx; if (visible && started) wakeAll(); }
  }
  function bindTilt() { if (tiltBound) return; tiltBound = true; addEventListener('deviceorientation', onTilt); }
  if (coarse && !reduce && typeof DeviceOrientationEvent !== 'undefined') {
    bindTilt();
    // iOS 등 권한이 필요한 기기: 섹션을 처음 터치할 때 자연스럽게 요청
    if (typeof DeviceOrientationEvent.requestPermission === 'function') {
      const ask = () => {
        section.removeEventListener('touchend', ask);
        try { DeviceOrientationEvent.requestPermission().catch(() => {}); } catch (e) {}
      };
      section.addEventListener('touchend', ask);
    }
  }

  /* 언어 전환 시 글자 다시 그리기 */
  new MutationObserver(() => {
    marbles.forEach(readText); textCache.clear(); cap.dataset.i = '';
    if (engine) render(performance.now());
  }).observe(list, { subtree: true, childList: true, characterData: true });

  /* 화면에 보일 때만 계산 */
  let startIO = null;
  function boot() {
    initPhysics();
    if (!started && bowl.getBoundingClientRect().top < innerHeight * .75 && bowl.getBoundingClientRect().bottom > 0) startDrops();
    render(performance.now());
    wake();
  }
  measure();
  const io = new IntersectionObserver(es => {
    const e = es[es.length - 1];
    visible = e.isIntersecting;
    if (engine && visible) wake();
  }, { threshold: 0 });
  io.observe(bowl);
  startIO = new IntersectionObserver(es => {
    if (es[es.length - 1].isIntersecting && engine && !started) { startDrops(); wake(); }
  }, { threshold: .3 });
  startIO.observe(bowl);

  /* Matter.js는 섹션이 가까워질 때 불러옴 */
  let loading = false;
  function loadMatter() {
    if (loading) return; loading = true;
    if (window.Matter) { boot(); return; }
    const s = document.createElement('script');
    s.src = scriptSrc ? new URL('matter.min.js?v=20261220', scriptSrc).href : 'assets/js/matter.min.js';
    s.onload = () => { if (document.fonts && document.fonts.load) Promise.all([document.fonts.load('400 40px ' + serif, '0123456789'), document.fonts.load('500 14px ' + sans, '가')]).catch(() => {}).then(() => { textCache.clear(); boot(); }); else boot(); };
    s.onerror = () => { section.classList.add('nomatter'); };
    document.head.appendChild(s);
  }
  const nearIO = new IntersectionObserver(es => { if (es[es.length - 1].isIntersecting) { nearIO.disconnect(); loadMatter(); } }, { rootMargin: '700px 0px' });
  nearIO.observe(bowl);

  let rt = 0, lastW = W;
  addEventListener('resize', () => {
    clearTimeout(rt);
    rt = setTimeout(() => {
      if (bowl.clientWidth === lastW && bowl.clientHeight === H) return;
      const oldCx = cx, oldCy = cy, oldBase = base;
      measure(); lastW = W;
      if (!engine) return;
      const k = base / oldBase;
      buildWalls();
      for (const m of marbles) {
        M.Body.scale(m.body, k, k);
        if (m.in) M.Body.setPosition(m.body, { x: cx + (m.body.position.x - oldCx) * k, y: cy + (m.body.position.y - oldCy) * k });
      }
      if (reduce && started) settleNow(); else { render(performance.now()); wakeAll(); }
    }, 150);
  });

  /* 검수용: 구슬 위치(화면 좌표) */
  window.__whyMarbles = () => { const r = canvas.getBoundingClientRect(); return marbles.filter(m => m.in).map(m => ({ x: r.left + m.body.position.x, y: r.top + m.body.position.y, r: m.r, angle: m.body.angle, drawn: tilt(m.body.angle) })); };
})();
