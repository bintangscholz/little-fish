(function () {
  'use strict';

  /* ================= Elemen ================= */
  var wrap = document.getElementById('wrap');
  var canvas = document.getElementById('game');
  var ctx = canvas.getContext('2d');
  var hud = document.getElementById('hud');
  var growthBox = document.getElementById('growth');
  var elScore = document.getElementById('hud-score');
  var elBest = document.getElementById('hud-best');
  var elLevel = document.getElementById('hud-level');
  var elGrowthFill = document.getElementById('growth-fill');
  var elGrowthNext = document.getElementById('growth-next');
  var elHint = document.getElementById('hint');
  var menuEl = document.getElementById('menu');
  var pauseEl = document.getElementById('pause');
  var overEl = document.getElementById('over');
  var joyBase = document.getElementById('joy-base');
  var joyKnob = document.getElementById('joy-knob');
  var banner = document.getElementById('level-banner');
  var bannerBig = document.getElementById('banner-big');
  var btnMute = document.getElementById('btn-mute');

  var ICON_SOUND_ON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M11 5 6.5 9H3v6h3.5L11 19z" fill="currentColor" stroke="none"/><path d="M15 9.5a4 4 0 0 1 0 5"/><path d="M17.5 7a7.5 7.5 0 0 1 0 10"/></svg>';
  var ICON_SOUND_OFF = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M11 5 6.5 9H3v6h3.5L11 19z" fill="currentColor" stroke="none"/><path d="M15.5 9.5l5 5M20.5 9.5l-5 5"/></svg>';

  /* ================= Penyimpanan ================= */
  var store = {
    get: function (k, d) { try { var v = localStorage.getItem(k); return v === null ? d : v; } catch (e) { return d; } },
    set: function (k, v) { try { localStorage.setItem(k, v); } catch (e) {} }
  };
  var best = parseInt(store.get('littleFishHighScore', '0'), 10) || 0;
  var muted = store.get('littleFishMuted', '0') === '1';

  /* ================= Suara (WebAudio) ================= */
  var audioCtx = null, masterGain = null;
  function ensureAudio() {
    if (audioCtx) { if (audioCtx.state === 'suspended') audioCtx.resume(); return; }
    var AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    audioCtx = new AC();
    masterGain = audioCtx.createGain();
    masterGain.gain.value = 0.5;
    masterGain.connect(audioCtx.destination);
  }
  function tone(freq, dur, type, vol, slideTo, delay) {
    if (muted || !audioCtx) return;
    var t = audioCtx.currentTime + (delay || 0);
    var osc = audioCtx.createOscillator();
    var g = audioCtx.createGain();
    osc.type = type || 'sine';
    osc.frequency.setValueAtTime(freq, t);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(30, slideTo), t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol || 0.2, t + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(g); g.connect(masterGain);
    osc.start(t); osc.stop(t + dur + 0.05);
  }
  var sfx = {
    click: function () { tone(620, 0.09, 'triangle', 0.16, 880); },
    eat: function (big) { tone(big ? 340 : 480, 0.16, 'sine', 0.28, big ? 720 : 980); tone(920, 0.1, 'triangle', 0.1, 1300, 0.03); },
    coin: function () { tone(1180, 0.1, 'square', 0.07); tone(1560, 0.16, 'square', 0.07, null, 0.07); },
    bubble: function () { tone(700, 0.2, 'sine', 0.18, 1500); },
    level: function () { [523, 659, 784, 1046].forEach(function (f, i) { tone(f, 0.22, 'triangle', 0.2, null, i * 0.09); }); },
    die: function () { tone(420, 0.7, 'sawtooth', 0.16, 70); tone(210, 0.8, 'triangle', 0.2, 55, 0.05); }
  };
  function renderMute() {
    btnMute.innerHTML = muted ? ICON_SOUND_OFF : ICON_SOUND_ON;
    btnMute.setAttribute('aria-label', muted ? 'Nyalakan suara' : 'Matikan suara');
  }
  renderMute();

  /* ================= Ukuran & dekorasi ================= */
  var W = 0, H = 0, sandH = 64, bgGrad = null;
  var seaweed = [], corals = [], rocks = [], shells = [];
  var reducedMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  function rand(a, b) { return a + Math.random() * (b - a); }
  function pick(arr) { return arr[Math.floor(Math.random() * arr.length)]; }
  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }

  function buildDecor() {
    seaweed = []; corals = []; rocks = []; shells = [];
    var n = Math.max(6, Math.round(W / 90));
    for (var i = 0; i < n; i++) {
      seaweed.push({
        x: (i + rand(0.1, 0.9)) * (W / n),
        h: rand(46, 120), w: rand(7, 13),
        phase: rand(0, Math.PI * 2),
        color: pick(['#059669', '#10b981', '#047857', '#34d399'])
      });
    }
    var nc = Math.max(2, Math.round(W / 260));
    for (var j = 0; j < nc; j++) {
      corals.push({ x: rand(30, W - 30), s: rand(0.7, 1.25), color: pick(['#fb7185', '#f472b6', '#fb923c', '#c084fc']), phase: rand(0, 6) });
    }
    for (var k = 0; k < Math.max(3, W / 200); k++) {
      rocks.push({ x: rand(0, W), w: rand(34, 86), h: rand(14, 30), shade: pick(['#7d8fa3', '#64748b', '#94a3b8']) });
    }
    for (var m = 0; m < 14; m++) {
      shells.push({ x: rand(8, W - 8), y: rand(8, sandH - 10), r: rand(3, 6), color: pick(['#fda4af', '#fde68a', '#fff', '#fbcfe8']) });
    }
  }

  function resize() {
    var dpr = Math.min(window.devicePixelRatio || 1, 1.75);
    W = wrap.clientWidth; H = wrap.clientHeight;
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    sandH = clamp(H * 0.1, 46, 84);
    bgGrad = ctx.createLinearGradient(0, 0, 0, H);
    bgGrad.addColorStop(0, '#4cc3f7');
    bgGrad.addColorStop(0.35, '#0ea5e9');
    bgGrad.addColorStop(0.75, '#0369a1');
    bgGrad.addColorStop(1, '#075985');
    buildDecor();
    player.x = clamp(player.x || W * 0.4, 40, W - 40);
    player.y = clamp(player.y || H * 0.5, 90, H - sandH - 30);
  }

  /* ================= Keadaan permainan ================= */
  var state = 'menu'; // menu | playing | paused | dying | over
  var score = 0, level = 1, eaten = 0, elapsed = 0, surviveTick = 0;
  var fishes = [], coins = [], pickups = [], particles = [], floaters = [], ambient = [];
  var spawnTimer = 0, coinTimer = 1.2, bubbleTimer = 3;
  var shake = 0, dieTimer = 0, time = 0, newRecord = false;

  var player = {
    x: 0, y: 0, vx: 0, vy: 0, r: 18, dir: 1, angle: 0,
    tail: 0, invuln: 0, boost: 0, pulse: 0, mouth: 0
  };

  var FISH_STYLES = [
    { body: '#f472b6', fin: '#ec4899', belly: '#fce7f3', pattern: 'stripes', stripe: '#be185d' },
    { body: '#a78bfa', fin: '#8b5cf6', belly: '#ede9fe', pattern: 'spots', stripe: '#6d28d9' },
    { body: '#34d399', fin: '#059669', belly: '#d1fae5', pattern: 'stripes', stripe: '#065f46' },
    { body: '#facc15', fin: '#eab308', belly: '#fef9c3', pattern: 'plain', stripe: '#a16207' },
    { body: '#38bdf8', fin: '#0284c7', belly: '#e0f2fe', pattern: 'spots', stripe: '#075985' },
    { body: '#fb7185', fin: '#e11d48', belly: '#ffe4e6', pattern: 'plain', stripe: '#9f1239' },
    { body: '#2dd4bf', fin: '#0d9488', belly: '#ccfbf1', pattern: 'stripes', stripe: '#115e59' }
  ];
  var SHARK = { body: '#94a3b8', fin: '#64748b', belly: '#f1f5f9', pattern: 'shark', stripe: '#475569' };

  function targetFishCount() {
    var base = 9 + level * 2;
    if (W < 600) base -= 2;
    return Math.min(base, 22);
  }

  function spawnFish(anywhere) {
    var roll = Math.random();
    var r, kind;
    var bigChance = Math.min(0.16 + level * 0.02, 0.34);
    if (roll < 0.55) { kind = 'prey'; r = clamp(player.r * rand(0.42, 0.85), 8, 40); }
    else if (roll < 1 - bigChance) { kind = 'mid'; r = clamp(player.r * rand(0.95, 1.35), 13, 52); }
    else { kind = 'big'; r = clamp(player.r * rand(1.5, 2.3), 26, 62); }

    var fromLeft = Math.random() < 0.5;
    var speedBase = kind === 'prey' ? rand(55, 105) : (kind === 'mid' ? rand(45, 80) : rand(38, 66));
    var speed = speedBase * (1 + (level - 1) * 0.07);
    var style = (kind === 'big' && Math.random() < 0.45) ? SHARK : pick(FISH_STYLES);
    fishes.push({
      x: anywhere ? rand(40, W - 40) : (fromLeft ? -r * 2.4 : W + r * 2.4),
      baseY: rand(96, Math.max(140, H - sandH - 46)),
      y: 0, r: r, kind: kind, style: style,
      vx: (fromLeft ? 1 : -1) * speed,
      dir: fromLeft ? 1 : -1,
      phase: rand(0, Math.PI * 2),
      wobble: rand(6, 16),
      wobbleSpeed: rand(1.2, 2.4),
      tail: rand(0, 6)
    });
    var f = fishes[fishes.length - 1];
    f.y = f.baseY;
  }

  function spawnCoin() {
    coins.push({
      x: rand(50, W - 50), y: rand(110, Math.max(160, H - sandH - 60)),
      r: 13, phase: rand(0, 6), life: 9, spin: rand(0, 6)
    });
  }
  function spawnBubblePickup() {
    pickups.push({
      x: rand(50, W - 50), y: H - sandH - 16,
      r: 16, phase: rand(0, 6), vy: rand(26, 40), life: 12
    });
  }
  function burst(x, y, color, n, power) {
    for (var i = 0; i < n; i++) {
      var a = rand(0, Math.PI * 2), s = rand(30, power || 130);
      particles.push({
        x: x, y: y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 26,
        r: rand(2, 5.5), life: rand(0.4, 0.9), maxLife: 0.9, color: color
      });
    }
  }
  function floater(x, y, text, color) {
    floaters.push({ x: x, y: y, text: text, color: color || '#fff', life: 1 });
  }

  /* ================= Input ================= */
  var keys = {};
  var joy = { active: false, id: null, ox: 0, oy: 0, dx: 0, dy: 0 };

  window.addEventListener('keydown', function (e) {
    var k = e.key.toLowerCase();
    if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].indexOf(k) >= 0) e.preventDefault();
    keys[k] = true;
    if (k === ' ' || k === 'p' || k === 'escape') {
      if (state === 'playing') pauseGame();
      else if (state === 'paused') resumeGame();
    }
    if (k === 'enter') {
      if (state === 'menu' || state === 'over') startGame();
      else if (state === 'paused') resumeGame();
    }
    if (k === 'm') toggleMute();
  });
  window.addEventListener('keyup', function (e) { keys[e.key.toLowerCase()] = false; });

  function pointerPos(e) {
    var rect = wrap.getBoundingClientRect();
    return { x: e.clientX - rect.left, y: e.clientY - rect.top };
  }
  canvas.addEventListener('pointerdown', function (e) {
    ensureAudio();
    if (state !== 'playing') return;
    var p = pointerPos(e);
    joy.active = true; joy.id = e.pointerId;
    joy.ox = p.x; joy.oy = p.y; joy.dx = 0; joy.dy = 0;
    joyBase.style.left = p.x + 'px'; joyBase.style.top = p.y + 'px';
    joyKnob.style.left = p.x + 'px'; joyKnob.style.top = p.y + 'px';
    joyBase.classList.add('on'); joyKnob.classList.add('on');
    try { canvas.setPointerCapture(e.pointerId); } catch (err) {}
    e.preventDefault();
  });
  canvas.addEventListener('pointermove', function (e) {
    if (!joy.active || e.pointerId !== joy.id) return;
    var p = pointerPos(e);
    var dx = p.x - joy.ox, dy = p.y - joy.oy;
    var dist = Math.hypot(dx, dy), max = 52;
    if (dist > max) { dx = dx / dist * max; dy = dy / dist * max; }
    joy.dx = dx / max; joy.dy = dy / max;
    joyKnob.style.left = (joy.ox + dx) + 'px';
    joyKnob.style.top = (joy.oy + dy) + 'px';
    e.preventDefault();
  });
  function endJoy(e) {
    if (e && joy.id !== null && e.pointerId !== joy.id) return;
    joy.active = false; joy.id = null; joy.dx = 0; joy.dy = 0;
    joyBase.classList.remove('on'); joyKnob.classList.remove('on');
  }
  canvas.addEventListener('pointerup', endJoy);
  canvas.addEventListener('pointercancel', endJoy);

  function inputVector() {
    var x = 0, y = 0;
    if (keys['arrowleft'] || keys['a']) x -= 1;
    if (keys['arrowright'] || keys['d']) x += 1;
    if (keys['arrowup'] || keys['w']) y -= 1;
    if (keys['arrowdown'] || keys['s']) y += 1;
    if (x !== 0 || y !== 0) {
      var m = Math.hypot(x, y);
      return { x: x / m, y: y / m, mag: 1 };
    }
    if (joy.active) {
      var jm = Math.hypot(joy.dx, joy.dy);
      if (jm > 0.12) return { x: joy.dx / jm, y: joy.dy / jm, mag: Math.min(1, jm) };
    }
    return { x: 0, y: 0, mag: 0 };
  }

  /* ================= Alur permainan ================= */
  function updateHUD() {
    elScore.textContent = score;
    elBest.textContent = Math.max(best, score);
    elLevel.textContent = level;
    var inLevel = score % 220;
    elGrowthFill.style.width = (inLevel / 220 * 100) + '%';
    elGrowthNext.textContent = 'Level ' + (level + 1);
    document.getElementById('menu-best').textContent = best;
  }

  function resetWorld() {
    score = 0; level = 1; eaten = 0; elapsed = 0; surviveTick = 0;
    fishes = []; coins = []; pickups = []; particles = []; floaters = [];
    spawnTimer = 0; coinTimer = 1.4; bubbleTimer = 3.5;
    shake = 0; newRecord = false;
    player.x = W * 0.38; player.y = H * 0.48;
    player.vx = 0; player.vy = 0; player.r = 18; player.dir = 1; player.angle = 0;
    player.invuln = 1.6; player.boost = 0; player.pulse = 0;
    for (var i = 0; i < 8; i++) spawnFish(true);
    updateHUD();
  }

  function showOnly(el) {
    [menuEl, pauseEl, overEl].forEach(function (o) { o.hidden = (o !== el); });
  }

  function startGame() {
    ensureAudio(); sfx.click();
    resetWorld();
    state = 'playing';
    showOnly(null);
    hud.hidden = false; growthBox.hidden = false;
    var isTouch = window.matchMedia && window.matchMedia('(pointer: coarse)').matches;
    elHint.textContent = isTouch ? 'Seret layar untuk berenang' : 'WASD / panah / seret mouse untuk berenang';
    elHint.hidden = false;
    elHint.classList.remove('faded');
    setTimeout(function () { elHint.classList.add('faded'); }, 3200);
  }

  function pauseGame() {
    if (state !== 'playing') return;
    state = 'paused'; endJoy(null);
    showOnly(pauseEl);
  }
  function resumeGame() {
    if (state !== 'paused') return;
    ensureAudio(); sfx.click();
    state = 'playing';
    showOnly(null);
  }
  function toMenu() {
    sfx.click();
    state = 'menu'; endJoy(null);
    hud.hidden = true; growthBox.hidden = true; elHint.hidden = true;
    resetWorld();
    player.x = W * 0.5; player.y = H * 0.46; player.invuln = 0;
    showOnly(menuEl);
    updateHUD();
  }

  function gameOver() {
    state = 'dying'; dieTimer = 0.85; shake = 14;
    endJoy(null);
    sfx.die();
    burst(player.x, player.y, '#fdba74', 26, 190);
    burst(player.x, player.y, '#ffffff', 14, 130);
    if (score > best) {
      best = score; newRecord = true;
      store.set('littleFishHighScore', String(best));
    }
  }
  function showGameOver() {
    state = 'over';
    document.getElementById('over-score').textContent = score;
    document.getElementById('over-best').textContent = best;
    document.getElementById('over-level').textContent = level;
    document.getElementById('over-eaten').textContent = eaten;
    var m = Math.floor(elapsed / 60), s = Math.floor(elapsed % 60);
    document.getElementById('over-time').textContent = m + ':' + (s < 10 ? '0' : '') + s;
    document.getElementById('new-record').classList.toggle('on', newRecord);
    showOnly(overEl);
    updateHUD();
  }

  function addScore(n, x, y, label, color) {
    var oldLevel = level;
    score += n;
    level = Math.floor(score / 220) + 1;
    if (label) floater(x, y, label, color);
    if (level > oldLevel && state === 'playing') {
      bannerBig.textContent = 'Level ' + level + '!';
      banner.classList.remove('show');
      void banner.offsetWidth;
      banner.classList.add('show');
      sfx.level();
      burst(player.x, player.y, '#fde047', 22, 170);
      for (var i = 0; i < 3; i++) spawnFish(false);
    }
    updateHUD();
  }

  function toggleMute() {
    muted = !muted;
    store.set('littleFishMuted', muted ? '1' : '0');
    renderMute();
    if (!muted) { ensureAudio(); sfx.click(); }
  }

  document.getElementById('btn-play').addEventListener('click', startGame);
  document.getElementById('btn-again').addEventListener('click', startGame);
  document.getElementById('btn-resume').addEventListener('click', resumeGame);
  document.getElementById('btn-pause').addEventListener('click', function () { ensureAudio(); sfx.click(); pauseGame(); });
  document.getElementById('btn-restart').addEventListener('click', startGame);
  document.getElementById('btn-pause-restart').addEventListener('click', startGame);
  document.getElementById('btn-pause-menu').addEventListener('click', toMenu);
  document.getElementById('btn-over-menu').addEventListener('click', toMenu);
  btnMute.addEventListener('click', toggleMute);
  document.addEventListener('visibilitychange', function () {
    if (document.hidden && state === 'playing') pauseGame();
  });

  /* ================= Update ================= */
  function update(dt) {
    time += dt;

    // Gelembung latar
    if (ambient.length < 26 && Math.random() < dt * 6) {
      ambient.push({ x: rand(6, W - 6), y: H - sandH + rand(0, 20), r: rand(2, 7), vy: rand(22, 58), phase: rand(0, 6) });
    }
    for (var i = ambient.length - 1; i >= 0; i--) {
      var b = ambient[i];
      b.y -= b.vy * dt;
      b.x += Math.sin(time * 2 + b.phase) * 14 * dt;
      if (b.y < -12) ambient.splice(i, 1);
    }

    // Partikel & teks melayang selalu jalan
    for (var p = particles.length - 1; p >= 0; p--) {
      var pt = particles[p];
      pt.life -= dt;
      pt.x += pt.vx * dt; pt.y += pt.vy * dt;
      pt.vy -= 60 * dt; pt.vx *= (1 - 1.6 * dt);
      if (pt.life <= 0) particles.splice(p, 1);
    }
    for (var f = floaters.length - 1; f >= 0; f--) {
      floaters[f].life -= dt * 0.9;
      floaters[f].y -= 44 * dt;
      if (floaters[f].life <= 0) floaters.splice(f, 1);
    }
    if (shake > 0) shake = Math.max(0, shake - dt * 26);

    if (state === 'paused' || state === 'over') return;

    if (state === 'dying') {
      dieTimer -= dt;
      updateFishes(dt, false);
      if (dieTimer <= 0) showGameOver();
      return;
    }

    if (state === 'menu') {
      player.tail += dt * 7;
      player.y = H * 0.46 + Math.sin(time * 1.6) * 12;
      player.x = W * 0.5 + Math.sin(time * 0.5) * Math.min(60, W * 0.08);
      player.dir = Math.cos(time * 0.5) >= 0 ? 1 : -1;
      updateFishes(dt, false);
      if (fishes.length < 9 && Math.random() < dt * 1.5) spawnFish(false);
      return;
    }

    /* --- Sedang bermain --- */
    elapsed += dt;
    surviveTick += dt;
    if (surviveTick >= 1) {
      surviveTick -= 1;
      addScore(2, 0, 0, null);
    }
    if (player.invuln > 0) player.invuln -= dt;
    if (player.boost > 0) player.boost -= dt;
    if (player.pulse > 0) player.pulse -= dt * 4;

    // Gerakan pemain
    var iv = inputVector();
    var maxSpeed = (272 - (player.r - 18) * 1.5) * (player.boost > 0 ? 1.35 : 1);
    maxSpeed = clamp(maxSpeed, 205, 380);
    var accel = 1500;
    player.vx += iv.x * iv.mag * accel * dt;
    player.vy += iv.y * iv.mag * accel * dt;
    var damp = Math.pow(0.0018, dt); // gesekan air
    if (iv.mag === 0) { player.vx *= damp; player.vy *= damp; }
    var spd = Math.hypot(player.vx, player.vy);
    if (spd > maxSpeed) { player.vx = player.vx / spd * maxSpeed; player.vy = player.vy / spd * maxSpeed; spd = maxSpeed; }
    player.x += player.vx * dt;
    player.y += player.vy * dt;
    var minY = player.r + 58, maxY = H - sandH - player.r * 0.55;
    player.x = clamp(player.x, player.r * 0.9, W - player.r * 0.9);
    player.y = clamp(player.y, minY, Math.max(minY, maxY));
    if (Math.abs(player.vx) > 14) player.dir = player.vx > 0 ? 1 : -1;
    var targetAngle = clamp(player.vy / 340, -0.55, 0.55) * player.dir;
    player.angle += (targetAngle - player.angle) * Math.min(1, dt * 8);
    player.tail += dt * (6 + spd * 0.045);

    // Jejak gelembung saat ngebut
    if (spd > 190 && Math.random() < dt * 22) {
      ambient.push({ x: player.x - player.dir * player.r, y: player.y + rand(-6, 8), r: rand(2, 5), vy: rand(30, 60), phase: rand(0, 6) });
    }

    // Mulut terbuka kalau ada mangsa dekat
    player.mouth = 0;
    for (var q = 0; q < fishes.length; q++) {
      var pf = fishes[q];
      if (pf.r < player.r * 0.92 && Math.hypot(pf.x - player.x, pf.y - player.y) < player.r * 3.2) { player.mouth = 1; break; }
    }

    // Munculkan ikan / koin / gelembung
    spawnTimer -= dt;
    if (fishes.length < targetFishCount() && spawnTimer <= 0) {
      spawnFish(false);
      spawnTimer = Math.max(0.35, 1.1 - level * 0.08);
    }
    coinTimer -= dt;
    if (coinTimer <= 0) { if (coins.length < 5) spawnCoin(); coinTimer = rand(2.2, 4); }
    bubbleTimer -= dt;
    if (bubbleTimer <= 0) { if (pickups.length < 3) spawnBubblePickup(); bubbleTimer = rand(3.5, 6); }

    updateFishes(dt, true);

    // Koin
    for (var c = coins.length - 1; c >= 0; c--) {
      var coin = coins[c];
      coin.life -= dt; coin.spin += dt * 4;
      if (coin.life <= 0) { coins.splice(c, 1); continue; }
      if (Math.hypot(coin.x - player.x, coin.y - player.y) < player.r + coin.r + 4) {
        coins.splice(c, 1);
        burst(coin.x, coin.y, '#fde047', 12, 120);
        sfx.coin();
        addScore(25, coin.x, coin.y - 16, '+25', '#fde047');
      }
    }
    // Gelembung bonus: skor + dorongan kecepatan
    for (var u = pickups.length - 1; u >= 0; u--) {
      var pk = pickups[u];
      pk.life -= dt;
      pk.y -= pk.vy * dt;
      pk.x += Math.sin(time * 2.2 + pk.phase) * 22 * dt;
      if (pk.life <= 0 || pk.y < 70) { pickups.splice(u, 1); continue; }
      if (Math.hypot(pk.x - player.x, pk.y - player.y) < player.r + pk.r + 2) {
        pickups.splice(u, 1);
        player.boost = 2.2;
        burst(pk.x, pk.y, '#bae6fd', 14, 110);
        sfx.bubble();
        addScore(15, pk.x, pk.y - 18, '+15 Ngebut!', '#bae6fd');
      }
    }
  }

  function updateFishes(dt, collide) {
    for (var i = fishes.length - 1; i >= 0; i--) {
      var f = fishes[i];
      f.tail += dt * (5 + Math.abs(f.vx) * 0.05);
      f.x += f.vx * dt;

      var danger = f.r > player.r * 1.08;
      var edible = f.r < player.r * 0.92;
      var dx = player.x - f.x, dy = player.y - f.y;
      var dist = Math.hypot(dx, dy);

      if (collide && danger && level >= 2 && dist < 280 && dist > 1) {
        // Predator perlahan memburu pemain
        f.baseY += clamp(dy, -1, 1) * (16 + level * 3) * dt;
        if (Math.sign(dx) === f.dir) f.x += Math.sign(dx) * 14 * dt;
      }
      if (collide && edible && dist < 130 && dist > 1) {
        // Mangsa kabur menjauh
        f.baseY += (f.y < player.y ? -1 : 1) * 46 * dt;
        f.x += (f.x < player.x ? -1 : 1) * 30 * dt;
      }
      f.baseY = clamp(f.baseY, 84, Math.max(120, H - sandH - 34));
      f.y = f.baseY + Math.sin(time * f.wobbleSpeed + f.phase) * f.wobble;

      if ((f.vx > 0 && f.x - f.r * 2.6 > W) || (f.vx < 0 && f.x + f.r * 2.6 < 0)) {
        fishes.splice(i, 1);
        continue;
      }
      if (!collide || state !== 'playing') continue;

      var hitDist = player.r * 0.82 + f.r * 0.72;
      if (dist < hitDist) {
        if (edible) {
          fishes.splice(i, 1);
          eaten++;
          var pts = Math.round(10 + f.r * 1.1);
          player.r = Math.min(46, player.r + f.r * 0.045 + 0.25);
          player.pulse = 1;
          burst(f.x, f.y, f.style.body, 14, 140);
          burst(f.x, f.y, '#ffffff', 6, 90);
          sfx.eat(f.r > 20);
          addScore(pts, f.x, f.y - f.r - 8, '+' + pts, '#ffffff');
        } else if (danger) {
          if (player.invuln <= 0) { gameOver(); return; }
        } else {
          // Ukuran mirip: saling dorong, tidak ada yang dimakan
          var push = (hitDist - dist) || 1;
          var nx = dist > 1 ? -dx / dist : 1, ny = dist > 1 ? -dy / dist : 0;
          f.x += nx * push * 0.7; f.baseY += ny * push * 0.7;
          player.x -= nx * push * 0.3; player.y -= ny * push * 0.3;
        }
      }
    }
  }

  /* ================= Gambar ================= */
  function drawFish(x, y, r, dir, angle, style, tailPhase, opts) {
    opts = opts || {};
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    ctx.scale(dir, 1);
    var L = r * 1.18;      // setengah panjang badan
    var Bh = r * 0.78;     // setengah tinggi badan
    var wag = Math.sin(tailPhase) * r * 0.34;

    if (opts.glow) {
      ctx.save();
      ctx.globalAlpha = 0.3 + Math.sin(time * 5) * 0.1;
      ctx.fillStyle = '#ef4444';
      ctx.beginPath(); ctx.ellipse(0, 0, L * 1.25, Bh * 1.3, 0, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    }

    // Ekor
    ctx.fillStyle = style.fin;
    ctx.beginPath();
    ctx.moveTo(-L * 0.82, 0);
    ctx.quadraticCurveTo(-L * 1.35, -Bh * 0.95 + wag, -L * 1.5, -Bh * 1.05 + wag);
    ctx.quadraticCurveTo(-L * 1.18, wag * 0.5, -L * 1.5, Bh * 1.05 + wag);
    ctx.quadraticCurveTo(-L * 1.35, Bh * 0.95 + wag, -L * 0.82, 0);
    ctx.fill();

    // Sirip atas
    ctx.beginPath();
    ctx.moveTo(-L * 0.25, -Bh * 0.82);
    ctx.quadraticCurveTo(L * 0.05, -Bh * 1.45, L * 0.42, -Bh * 0.78);
    ctx.quadraticCurveTo(L * 0.05, -Bh * 0.6, -L * 0.25, -Bh * 0.82);
    ctx.fill();

    // Badan
    var bodyPath = new Path2D();
    bodyPath.moveTo(-L, 0);
    bodyPath.quadraticCurveTo(-L * 0.35, -Bh * 1.12, L * 0.45, -Bh * 0.92);
    bodyPath.quadraticCurveTo(L * 1.08, -Bh * 0.45, L * 1.12, 0);
    bodyPath.quadraticCurveTo(L * 1.08, Bh * 0.45, L * 0.45, Bh * 0.92);
    bodyPath.quadraticCurveTo(-L * 0.35, Bh * 1.12, -L, 0);
    ctx.fillStyle = style.body;
    ctx.fill(bodyPath);

    ctx.save();
    ctx.clip(bodyPath);
    // Perut
    ctx.fillStyle = style.belly;
    ctx.beginPath();
    ctx.ellipse(L * 0.18, Bh * 0.78, L * 0.85, Bh * 0.62, 0, 0, Math.PI * 2);
    ctx.fill();
    // Pola
    if (style.pattern === 'stripes') {
      ctx.strokeStyle = style.stripe;
      ctx.globalAlpha = 0.5;
      ctx.lineWidth = r * 0.24;
      ctx.lineCap = 'round';
      [-0.45, -0.05, 0.35].forEach(function (t) {
        ctx.beginPath();
        ctx.moveTo(L * t, -Bh);
        ctx.quadraticCurveTo(L * (t - 0.16), 0, L * t, Bh);
        ctx.stroke();
      });
      ctx.globalAlpha = 1;
    } else if (style.pattern === 'spots') {
      ctx.fillStyle = style.stripe;
      ctx.globalAlpha = 0.45;
      [[-0.5, -0.3, 0.2], [-0.12, 0.25, 0.16], [0.22, -0.42, 0.14], [-0.62, 0.35, 0.13]].forEach(function (s) {
        ctx.beginPath(); ctx.arc(L * s[0], Bh * s[1], r * s[2], 0, Math.PI * 2); ctx.fill();
      });
      ctx.globalAlpha = 1;
    }
    // Kilau punggung
    ctx.fillStyle = 'rgba(255,255,255,0.28)';
    ctx.beginPath();
    ctx.ellipse(L * 0.1, -Bh * 0.62, L * 0.62, Bh * 0.3, -0.12, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Sirip samping
    ctx.fillStyle = style.fin;
    ctx.save();
    ctx.translate(L * 0.08, Bh * 0.32);
    ctx.rotate(0.5 + Math.sin(tailPhase * 1.4) * 0.35);
    ctx.beginPath();
    ctx.ellipse(0, Bh * 0.34, r * 0.2, Bh * 0.42, 0.35, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Insang
    ctx.strokeStyle = 'rgba(0,0,0,0.14)';
    ctx.lineWidth = Math.max(1.6, r * 0.07);
    ctx.beginPath();
    ctx.arc(L * 0.52, 0, Bh * 0.72, -1.05, 1.05);
    ctx.stroke();

    // Mata
    var eyeX = L * 0.66, eyeY = -Bh * 0.28, eyeR = Math.max(3, r * 0.21);
    ctx.fillStyle = '#fff';
    ctx.beginPath(); ctx.arc(eyeX, eyeY, eyeR, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#0c2d48';
    var look = opts.angry ? eyeR * 0.3 : eyeR * 0.22;
    ctx.beginPath(); ctx.arc(eyeX + look, eyeY + (opts.angry ? eyeR * 0.15 : 0), eyeR * 0.55, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.beginPath(); ctx.arc(eyeX + look + eyeR * 0.2, eyeY - eyeR * 0.22, eyeR * 0.2, 0, Math.PI * 2); ctx.fill();
    if (opts.angry) {
      ctx.strokeStyle = '#7f1d1d';
      ctx.lineWidth = Math.max(2, r * 0.1);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(eyeX - eyeR * 1.15, eyeY - eyeR * 1.25);
      ctx.lineTo(eyeX + eyeR * 0.95, eyeY - eyeR * 0.55);
      ctx.stroke();
    }

    // Mulut
    if (opts.mouthOpen) {
      ctx.fillStyle = '#9a3412';
      ctx.beginPath();
      ctx.ellipse(L * 1.02, Bh * 0.22, r * 0.2, r * 0.26, 0, 0, Math.PI * 2);
      ctx.fill();
    } else if (style.pattern === 'shark') {
      ctx.fillStyle = '#fff';
      for (var tI = 0; tI < 4; tI++) {
        var tx = L * (0.72 + tI * 0.11);
        ctx.beginPath();
        ctx.moveTo(tx, Bh * 0.34);
        ctx.lineTo(tx + r * 0.07, Bh * 0.34);
        ctx.lineTo(tx + r * 0.035, Bh * 0.34 + r * 0.14);
        ctx.closePath(); ctx.fill();
      }
      ctx.strokeStyle = 'rgba(30,41,59,0.55)';
      ctx.lineWidth = Math.max(1.6, r * 0.06);
      ctx.beginPath();
      ctx.moveTo(L * 0.66, Bh * 0.34);
      ctx.quadraticCurveTo(L * 0.92, Bh * 0.44, L * 1.1, Bh * 0.28);
      ctx.stroke();
    } else {
      ctx.strokeStyle = 'rgba(0,0,0,0.35)';
      ctx.lineWidth = Math.max(1.6, r * 0.07);
      ctx.lineCap = 'round';
      ctx.beginPath();
      if (opts.angry) {
        ctx.moveTo(L * 0.86, Bh * 0.42);
        ctx.quadraticCurveTo(L * 1.0, Bh * 0.3, L * 1.1, Bh * 0.4);
      } else {
        ctx.moveTo(L * 0.84, Bh * 0.3);
        ctx.quadraticCurveTo(L * 0.98, Bh * 0.46, L * 1.1, Bh * 0.26);
      }
      ctx.stroke();
    }

    if (opts.blush) {
      ctx.fillStyle = 'rgba(253,164,175,0.8)';
      ctx.beginPath();
      ctx.ellipse(L * 0.5, Bh * 0.3, r * 0.17, r * 0.12, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  var PLAYER_STYLE = { body: '#fb923c', fin: '#ea580c', belly: '#ffedd5', pattern: 'stripes', stripe: '#c2410c' };

  function drawBackground() {
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, W, H);

    // Sinar matahari dari permukaan
    ctx.save();
    ctx.globalAlpha = reducedMotion ? 0.1 : 0.13;
    ctx.fillStyle = '#fef9c3';
    for (var i = 0; i < 5; i++) {
      var sway = reducedMotion ? 0 : Math.sin(time * 0.35 + i * 1.7) * 26;
      var x0 = (W / 5) * i + W * 0.04 + sway;
      ctx.beginPath();
      ctx.moveTo(x0, -10);
      ctx.lineTo(x0 + W * 0.07, -10);
      ctx.lineTo(x0 + W * 0.16, H * 0.72);
      ctx.lineTo(x0 + W * 0.02, H * 0.72);
      ctx.closePath(); ctx.fill();
    }
    ctx.restore();

    // Siluet bukit jauh
    ctx.fillStyle = 'rgba(7,89,133,0.45)';
    ctx.beginPath();
    ctx.moveTo(0, H - sandH);
    for (var hx = 0; hx <= W; hx += 40) {
      ctx.lineTo(hx, H - sandH - 26 - Math.sin(hx * 0.008 + 2) * 30 - Math.sin(hx * 0.02) * 12);
    }
    ctx.lineTo(W, H - sandH);
    ctx.closePath(); ctx.fill();

    // Pasir
    var sandGrad = ctx.createLinearGradient(0, H - sandH, 0, H);
    sandGrad.addColorStop(0, '#fde68a');
    sandGrad.addColorStop(1, '#f59e0b');
    ctx.fillStyle = sandGrad;
    ctx.beginPath();
    ctx.moveTo(0, H);
    ctx.lineTo(0, H - sandH + 8);
    for (var sx = 0; sx <= W; sx += 36) {
      ctx.lineTo(sx, H - sandH + 8 + Math.sin(sx * 0.016 + 1) * 7);
    }
    ctx.lineTo(W, H);
    ctx.closePath(); ctx.fill();

    // Kerang di pasir
    shells.forEach(function (sh) {
      ctx.fillStyle = sh.color;
      ctx.globalAlpha = 0.85;
      ctx.beginPath();
      ctx.arc(sh.x, H - sandH + sh.y + 8, sh.r, Math.PI, 0);
      ctx.fill();
    });
    ctx.globalAlpha = 1;

    // Batu
    rocks.forEach(function (rk) {
      ctx.fillStyle = rk.shade;
      ctx.beginPath();
      ctx.ellipse(rk.x, H - sandH + 12, rk.w / 2, rk.h / 2, 0, Math.PI, 0);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.18)';
      ctx.beginPath();
      ctx.ellipse(rk.x - rk.w * 0.14, H - sandH + 12 - rk.h * 0.28, rk.w * 0.22, rk.h * 0.2, -0.3, 0, Math.PI * 2);
      ctx.fill();
    });

    // Terumbu karang
    corals.forEach(function (co) {
      var baseY = H - sandH + 14;
      ctx.strokeStyle = co.color;
      ctx.lineCap = 'round';
      var branches = [[0, 44, 0], [-16, 32, -14], [16, 34, 14], [-8, 24, -22], [9, 26, 24]];
      branches.forEach(function (br, idx) {
        ctx.lineWidth = (idx === 0 ? 9 : 7) * co.s;
        ctx.beginPath();
        ctx.moveTo(co.x + br[0] * co.s * 0.4, baseY);
        ctx.quadraticCurveTo(
          co.x + br[0] * co.s * 0.7, baseY - br[1] * co.s * 0.6,
          co.x + br[2] * co.s, baseY - br[1] * co.s
        );
        ctx.stroke();
        ctx.fillStyle = co.color;
        ctx.beginPath();
        ctx.arc(co.x + br[2] * co.s, baseY - br[1] * co.s, 4.6 * co.s, 0, Math.PI * 2);
        ctx.fill();
      });
    });

    // Rumput laut
    seaweed.forEach(function (sw) {
      var baseY = H - sandH + 16;
      var bend = reducedMotion ? 6 : Math.sin(time * 1.3 + sw.phase) * 15;
      ctx.strokeStyle = sw.color;
      ctx.lineWidth = sw.w;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(sw.x, baseY);
      ctx.bezierCurveTo(
        sw.x + bend * 0.4, baseY - sw.h * 0.35,
        sw.x - bend * 0.5, baseY - sw.h * 0.7,
        sw.x + bend, baseY - sw.h
      );
      ctx.stroke();
      ctx.strokeStyle = 'rgba(255,255,255,0.25)';
      ctx.lineWidth = Math.max(2, sw.w * 0.32);
      ctx.beginPath();
      ctx.moveTo(sw.x - sw.w * 0.18, baseY - 4);
      ctx.bezierCurveTo(
        sw.x + bend * 0.4 - 2, baseY - sw.h * 0.35,
        sw.x - bend * 0.5 - 2, baseY - sw.h * 0.7,
        sw.x + bend - 2, baseY - sw.h + 4
      );
      ctx.stroke();
    });
  }

  function drawCoin(coin) {
    var bobY = Math.sin(time * 2.4 + coin.phase) * 5;
    var squash = Math.abs(Math.cos(coin.spin)) * 0.75 + 0.25;
    var blink = coin.life < 2 ? (Math.sin(time * 14) > 0 ? 1 : 0.35) : 1;
    ctx.save();
    ctx.translate(coin.x, coin.y + bobY);
    ctx.scale(squash, 1);
    ctx.globalAlpha = blink;
    ctx.shadowColor = 'rgba(250,204,21,0.8)';
    ctx.shadowBlur = 14;
    ctx.fillStyle = '#facc15';
    ctx.beginPath(); ctx.arc(0, 0, coin.r, 0, Math.PI * 2); ctx.fill();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = '#ca8a04';
    ctx.lineWidth = 2.6;
    ctx.beginPath(); ctx.arc(0, 0, coin.r - 1.4, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = '#a16207';
    ctx.beginPath();
    for (var i = 0; i < 10; i++) {
      var a = -Math.PI / 2 + i * Math.PI / 5;
      var rr = i % 2 === 0 ? coin.r * 0.55 : coin.r * 0.24;
      var px = Math.cos(a) * rr, py = Math.sin(a) * rr;
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.closePath(); ctx.fill();
    ctx.restore();
  }

  function drawPickup(pk) {
    ctx.save();
    ctx.translate(pk.x, pk.y);
    var pulse = 1 + Math.sin(time * 4 + pk.phase) * 0.07;
    ctx.scale(pulse, pulse);
    ctx.fillStyle = 'rgba(186,230,253,0.3)';
    ctx.strokeStyle = 'rgba(255,255,255,0.9)';
    ctx.lineWidth = 2.2;
    ctx.beginPath(); ctx.arc(0, 0, pk.r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.95)';
    ctx.lineWidth = 3;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(0, 0, pk.r * 0.68, Math.PI * 1.05, Math.PI * 1.55);
    ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.beginPath(); ctx.arc(pk.r * 0.34, pk.r * 0.4, 2.6, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }

  function draw() {
    ctx.save();
    if (shake > 0) ctx.translate(rand(-shake, shake) * 0.5, rand(-shake, shake) * 0.5);
    drawBackground();

    // Gelembung latar
    ambient.forEach(function (b) {
      ctx.strokeStyle = 'rgba(255,255,255,0.55)';
      ctx.lineWidth = 1.4;
      ctx.beginPath(); ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2); ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,0.7)';
      ctx.beginPath(); ctx.arc(b.x - b.r * 0.35, b.y - b.r * 0.35, Math.max(1, b.r * 0.24), 0, Math.PI * 2); ctx.fill();
    });

    coins.forEach(drawCoin);
    pickups.forEach(drawPickup);

    // Ikan lain (yang besar digambar belakangan agar menonjol)
    var sorted = fishes.slice().sort(function (a, b) { return a.r - b.r; });
    sorted.forEach(function (f) {
      var danger = f.r > player.r * 1.08 && state === 'playing';
      var near = Math.hypot(f.x - player.x, f.y - player.y) < 240;
      drawFish(f.x, f.y, f.r, f.dir, Math.sin(time * f.wobbleSpeed + f.phase) * 0.08 * f.dir,
        f.style, f.tail, { angry: f.r > player.r * 1.08, glow: danger && near, blush: f.r < player.r * 0.92 });
    });

    // Pemain
    if (state !== 'dying' && state !== 'over') {
      var blinkOff = player.invuln > 0 && state === 'playing' && Math.sin(time * 18) > 0.25;
      if (!blinkOff) {
        var pr = player.r * (1 + Math.max(0, player.pulse) * 0.14);
        if (player.boost > 0) {
          ctx.save();
          ctx.globalAlpha = 0.35;
          ctx.fillStyle = '#7dd3fc';
          ctx.beginPath();
          ctx.ellipse(player.x - player.dir * pr * 1.5, player.y, pr * 1.1, pr * 0.55, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
        drawFish(player.x, player.y, pr, player.dir, player.angle, PLAYER_STYLE, player.tail,
          { blush: true, mouthOpen: player.mouth > 0 });
      }
    }

    // Partikel
    particles.forEach(function (pt) {
      ctx.globalAlpha = clamp(pt.life / pt.maxLife, 0, 1);
      ctx.fillStyle = pt.color;
      ctx.beginPath(); ctx.arc(pt.x, pt.y, pt.r, 0, Math.PI * 2); ctx.fill();
    });
    ctx.globalAlpha = 1;

    // Teks skor melayang
    floaters.forEach(function (fl) {
      ctx.save();
      ctx.globalAlpha = clamp(fl.life, 0, 1);
      ctx.font = '900 19px ui-rounded, "Trebuchet MS", system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.lineWidth = 4;
      ctx.strokeStyle = 'rgba(3,60,100,0.65)';
      ctx.strokeText(fl.text, fl.x, fl.y);
      ctx.fillStyle = fl.color;
      ctx.fillText(fl.text, fl.x, fl.y);
      ctx.restore();
    });

    ctx.restore();
  }

  /* ================= Loop utama ================= */
  var lastTs = 0;
  function frame(ts) {
    requestAnimationFrame(frame);
    if (!lastTs) lastTs = ts;
    var dt = Math.min((ts - lastTs) / 1000, 0.05);
    lastTs = ts;
    if (dt > 0) update(dt);
    draw();
  }

  window.addEventListener('resize', resize);
  window.addEventListener('orientationchange', function () { setTimeout(resize, 120); });

  resize();
  resetWorld();
  player.x = W * 0.5; player.y = H * 0.46; player.invuln = 0;
  updateHUD();
  requestAnimationFrame(frame);
})();
