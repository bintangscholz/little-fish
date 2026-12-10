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
  var joyEls = {
    left: {
      base: document.getElementById('joy-base-left'),
      knob: document.getElementById('joy-knob-left')
    },
    right: {
      base: document.getElementById('joy-base-right'),
      knob: document.getElementById('joy-knob-right')
    }
  };
  var banner = document.getElementById('level-banner');
  var bannerBig = document.getElementById('banner-big');
  var bannerSmall = document.getElementById('banner-small');
  var btnMute = document.getElementById('btn-mute');
  var btnDayNight = document.getElementById('btn-daynight');

  var ICON_SOUND_ON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M11 5 6.5 9H3v6h3.5L11 19z" fill="currentColor" stroke="none"/><path d="M15 9.5a4 4 0 0 1 0 5"/><path d="M17.5 7a7.5 7.5 0 0 1 0 10"/></svg>';
  var ICON_MOON = '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M20.6 14.2A8.8 8.8 0 1 1 9.8 3.4a7.2 7.2 0 1 0 10.8 10.8z"/></svg>';
  var ICON_SUN = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><circle cx="12" cy="12" r="4.2" fill="currentColor" stroke="none"/><path d="M12 2.5v2.6M12 18.9v2.6M2.5 12h2.6M18.9 12h2.6M5 5l1.8 1.8M17.2 17.2 19 19M19 5l-1.8 1.8M6.8 17.2 5 19"/></svg>';
  var ICON_SOUND_OFF = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M11 5 6.5 9H3v6h3.5L11 19z" fill="currentColor" stroke="none"/><path d="M15.5 9.5l5 5M20.5 9.5l-5 5"/></svg>';

  /* ================= Penyimpanan ================= */
  var store = {
    get: function (k, d) { try { var v = localStorage.getItem(k); return v === null ? d : v; } catch (e) { return d; } },
    set: function (k, v) { try { localStorage.setItem(k, v); } catch (e) {} }
  };
  var best = parseInt(store.get('littleFishHighScore', '0'), 10) || 0;
  var muted = store.get('littleFishMuted', '0') === '1';
  // Checkpoint level: level tertinggi yang pernah dicapai tersimpan, jadi
  // permainan berikutnya lanjut dari level itu, bukan ulang dari level 1.
  var savedLevel = parseInt(store.get('littleFishLevel', '1'), 10) || 1;
  if (savedLevel < 1) savedLevel = 1;
  if (savedLevel > 200) savedLevel = 200;
  var checkpointR = parseFloat(store.get('littleFishCheckpointR', ''));
  if (!(checkpointR >= 18)) checkpointR = Math.min(46, 18 + (savedLevel - 1) * 4);
  if (checkpointR > 58) checkpointR = 58;
  function saveCheckpoint() {
    store.set('littleFishLevel', String(savedLevel));
    store.set('littleFishCheckpointR', String(checkpointR));
  }

  /* Naik level dibuat jauh lebih pelan: dulu cuma 220 poin (2-3 kali
     makan langsung naik). Sekarang level awal butuh 500 poin dan tiap
     level berikutnya makin banyak, mentok 1350 poin per level, jadi
     tiap level terasa dimainkan dulu, tidak ngebut naik terus. */
  function levelCost(lvl) {
    return Math.min(1350, 500 + (lvl - 1) * 80);
  }
  function scoreForLevel(lvl) {
    var s = 0;
    for (var l = 1; l < lvl; l++) s += levelCost(l);
    return s;
  }
  // Skala skor berubah mengikuti biaya level baru, jadi skor terbaik
  // lama dinaikkan minimal setara titik awal checkpoint supaya rekor
  // tidak langsung pecah hanya karena mulai dari level tersimpan.
  if (best < scoreForLevel(savedLevel)) {
    best = scoreForLevel(savedLevel);
    store.set('littleFishHighScore', String(best));
  }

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
    quack: function () { tone(340, 0.14, 'sawtooth', 0.1, 190); tone(320, 0.16, 'sawtooth', 0.1, 170, 0.16); },
    bump: function () { tone(190, 0.18, 'triangle', 0.24, 95); tone(120, 0.22, 'sine', 0.18, 70, 0.02); },
    die: function () { tone(420, 0.7, 'sawtooth', 0.16, 70); tone(210, 0.8, 'triangle', 0.2, 55, 0.05); }
  };
  function renderMute() {
    btnMute.innerHTML = muted ? ICON_SOUND_OFF : ICON_SOUND_ON;
    btnMute.setAttribute('aria-label', muted ? 'Nyalakan suara' : 'Matikan suara');
  }
  renderMute();

  /* ================= Ukuran & dekorasi ================= */
  var W = 0, H = 0, sandH = 64, bgGrad = null;
  var seaweed = [], corals = [], rocks = [], shells = [], sparkles = [];
  var reducedMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  function rand(a, b) { return a + Math.random() * (b - a); }
  function pick(arr) { return arr[Math.floor(Math.random() * arr.length)]; }
  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function mixRgb(a, b, t) {
    return 'rgb(' + Math.round(a[0] + (b[0] - a[0]) * t) + ',' +
      Math.round(a[1] + (b[1] - a[1]) * t) + ',' +
      Math.round(a[2] + (b[2] - a[2]) * t) + ')';
  }
  function mixRgba(a, b, t, alpha) {
    return 'rgba(' + Math.round(a[0] + (b[0] - a[0]) * t) + ',' +
      Math.round(a[1] + (b[1] - a[1]) * t) + ',' +
      Math.round(a[2] + (b[2] - a[2]) * t) + ',' + alpha + ')';
  }

  function buildDecor() {
    seaweed = []; corals = []; rocks = []; shells = []; sparkles = [];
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
    for (var sp = 0; sp < 32; sp++) {
      sparkles.push({ x: rand(6, W - 6), y: rand(14, Math.max(80, H - sandH - 30)), r: rand(1.1, 2.6), phase: rand(0, Math.PI * 2) });
    }
  }

  function resize() {
    var prevW = W, prevH = H;
    var dpr = Math.min(window.devicePixelRatio || 1, dprCap());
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
    // Layar dilebarkan/diputar mendatar: posisi semua makhluk diskalakan
    // proporsional ke ukuran baru, jadi yang di kiri tetap di kiri, yang
    // di bawah tetap di bawah, dan tidak ada yang tertinggal di luar area.
    var floorY = Math.max(120, H - sandH - 26);
    if (prevW > 0 && prevH > 0 && (prevW !== W || prevH !== H) &&
        typeof fishes !== 'undefined' && fishes) {
      var sx = W / prevW, sy = H / prevH;
      var move = function (o, inside) {
        o.x = clamp(o.x * sx, inside ? 24 : -190, inside ? W - 24 : W + 190);
        o.y = clamp(o.y * sy, 64, floorY);
      };
      fishes.forEach(function (f) {
        f.x = clamp(f.x * sx, -190, W + 190);
        f.baseY = clamp(f.baseY * sy, 80, floorY);
        f.y = f.baseY;
      });
      ducks.forEach(function (d) { move(d, false); });
      creatures.forEach(function (c) {
        move(c, false);
        if (c.type === 'kepiting' || c.type === 'lobster') c.y = H - sandH - 24;
      });
      coins.forEach(function (c) { move(c, true); });
      pickups.forEach(function (p) { move(p, true); });
      particles.forEach(function (p) { move(p, true); });
      floaters.forEach(function (f) { move(f, true); });
      ambient.forEach(function (a) { move(a, true); });
      if (player.x) { player.x *= sx; player.y *= sy; }
      if (typeof joys !== 'undefined' && joys && (joys.left.active || joys.right.active)) endJoy(null);
    }
    player.x = clamp(player.x || W * 0.4, 40, Math.max(41, W - 40));
    player.y = clamp(player.y || H * 0.5, 64, floorY);
    if (typeof placeJoystick === 'function' && typeof joys !== 'undefined' && joys) placeJoystick();
  }

  /* ================= Keadaan permainan ================= */
  var state = 'menu'; // menu | playing | paused | dying | over
  var score = 0, level = 1, eaten = 0, elapsed = 0, surviveTick = 0;
  var nextLevelAt = levelCost(1);
  /* Penjaga performa: kalau frame terasa berat terus-menerus (misalnya
     di level atas saat banyak karakter varian tampil), kualitas gambar
     diturunkan bertahap (resolusi kanvas, filter warna varian, bayangan
     koin, jumlah partikel) supaya kontrol tetap responsif. Gameplay
     dan jumlah makhluk tidak berubah. */
  var perfLevel = 0; // 0 = penuh, 1 = sedang, 2 = ringan
  var frameMsEma = 16, perfCheckTimer = 0, slowChecks = 0;
  var bgGradCache = null, sandGradCache = null, bgGradKey = '';
  function dprCap() {
    return perfLevel === 0 ? 1.6 : (perfLevel === 1 ? 1.3 : 1);
  }
  function applyPerfDpr() {
    var dpr = Math.min(window.devicePixelRatio || 1, dprCap());
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    bgGradKey = '';
  }
  var fishes = [], coins = [], pickups = [], particles = [], floaters = [], ambient = [], ducks = [], creatures = [];
  var creatureDeck = [], lastCreatureKey = '';
  var spawnTimer = 0, coinTimer = 1.2, bubbleTimer = 3, duckTimer = 7, creatureTimer = 6;
  var sharkCooldown = 0;
  var hunterMode = false, sharksEaten = 0;
  var HUNTER_R = 34; // ukuran pemain untuk mulai bisa memburu hiu
  var shake = 0, dieTimer = 0, time = 0, newRecord = false;
  // Siklus siang-malam: air perlahan menggelap jadi malam lalu terang lagi.
  var nightAmount = 0, nightTarget = 0, phaseTimer = 20;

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

  // Karakter baru terbuka satu per satu tiap naik level: jenis dasar dari
  // level 2 sampai 12, lalu varian khusus untuk level-level berikutnya.
  var CREATURE_TYPES = [
    { type: 'ubur',     name: 'Ubur-ubur',  level: 2,  rMin: 16, rMax: 20, points: 45,  speed: 28, color: '#f9a8d4' },
    { type: 'gurita',   name: 'Gurita',     level: 3,  rMin: 20, rMax: 26, points: 90,  speed: 38, color: '#c084fc' },
    { type: 'kura',     name: 'Kura-kura',  level: 4,  rMin: 23, rMax: 29, points: 100, speed: 34, color: '#4ade80' },
    { type: 'kuda',     name: 'Kuda Laut',  level: 5,  rMin: 13, rMax: 16, points: 55,  speed: 28, color: '#fbbf24' },
    { type: 'kepiting', name: 'Kepiting',   level: 6,  rMin: 16, rMax: 20, points: 65,  speed: 32, color: '#f87171' },
    { type: 'cumi',     name: 'Cumi-cumi',  level: 7,  rMin: 18, rMax: 23, points: 80,  speed: 44, color: '#2dd4bf' },
    { type: 'pari',     name: 'Pari',       level: 8,  rMin: 25, rMax: 31, points: 120, speed: 40, color: '#93c5fd' },
    { type: 'bintang',  name: 'Bintang Laut', level: 9,  rMin: 15, rMax: 19, points: 70,  speed: 26, color: '#fb923c' },
    { type: 'buntal',   name: 'Ikan Buntal', level: 10, rMin: 18, rMax: 23, points: 95,  speed: 34, color: '#a3e635' },
    { type: 'belut',    name: 'Belut',      level: 11, rMin: 19, rMax: 24, points: 110, speed: 42, color: '#60a5fa' },
    { type: 'lobster',  name: 'Lobster',    level: 12, rMin: 20, rMax: 25, points: 130, speed: 32, color: '#dc2626' }
  ];
  // Sesudah semua jenis dasar terbuka (level 12), tiap level berikutnya
  // tetap memperkenalkan karakter baru berupa varian berwarna khusus dari
  // hewan-hewan itu: Emas, Pelangi, Perak, Neon, Kristal, lalu berlanjut
  // dengan nomor seri berikutnya. Kecepatannya sama, tidak makin ngebut.
  var CREATURE_VARIANTS = [
    { name: 'Emas',    color: '#facc15', label: '#fde047', bonus: 0,  filter: 'hue-rotate(38deg) saturate(1.5) brightness(1.12)' },
    { name: 'Pelangi', color: '#f472b6', label: '#f9a8d4', bonus: 10, filter: 'hue-rotate(140deg) saturate(1.7) brightness(1.08)' },
    { name: 'Perak',   color: '#e2e8f0', label: '#f1f5f9', bonus: 20, filter: 'saturate(0.15) brightness(1.28)' },
    { name: 'Neon',    color: '#22d3ee', label: '#67e8f9', bonus: 30, filter: 'hue-rotate(220deg) saturate(2) brightness(1.15)' },
    { name: 'Kristal', color: '#c4b5fd', label: '#ddd6fe', bonus: 40, filter: 'hue-rotate(290deg) saturate(0.75) brightness(1.32)' }
  ];
  function creatureDefForLevel(lvl) {
    if (lvl < 2) return null;
    if (lvl <= 12) return CREATURE_TYPES[lvl - 2];
    var idx = lvl - 13;
    var base = CREATURE_TYPES[idx % CREATURE_TYPES.length];
    var variant = CREATURE_VARIANTS[
      Math.floor(idx / CREATURE_TYPES.length) % CREATURE_VARIANTS.length
    ];
    var cycle = Math.floor(idx / (CREATURE_TYPES.length * CREATURE_VARIANTS.length));
    return {
      type: base.type,
      name: base.name + ' ' + variant.name + (cycle ? ' ' + (cycle + 1) : ''),
      level: lvl, rMin: base.rMin, rMax: base.rMax,
      points: base.points + 25 + variant.bonus + cycle * 15,
      speed: base.speed, color: variant.color, variant: variant
    };
  }
  function unlockedCreatures() {
    // Rotasi dibatasi 14 karakter terakhir yang terbuka: campurannya
    // tetap terasa, karakter lama makin jarang, dan kerja memilih
    // karakter tidak ikut membengkak di level yang sangat tinggi.
    var out = [];
    var first = Math.max(2, level - 13);
    for (var lvl = first; lvl <= level; lvl++) out.push(creatureDefForLevel(lvl));
    return out;
  }
  // Awal permainan sengaja santai (0,92x). Kecepatan baru terasa naik di
  // level tinggi, itu pun pelan-pelan saja: +2% per level, mentok 1,15x.
  function speedFactor() {
    return 0.92 + Math.min(0.23, Math.max(0, level - 1) * 0.02);
  }
  // Isi laut sekarang didominasi karakter khusus, bukan ikan biasa.
  // Jumlah totalnya tetap standar supaya ringan: makin banyak jenis yang
  // terbuka, makin banyak campuran yang bisa tampil bersamaan.
  function creatureCap() {
    var unlockedCount = Math.max(0, level - 1);
    var maxCap = W < 600 ? 4 : 5;
    return Math.min(maxCap, Math.max(2, 2 + Math.floor((unlockedCount - 1) / 2)));
  }

  // Ikan biasa dibuat sedikit saja. Begitu karakter khusus mulai terbuka,
  // ikan biasa tinggal 2-3 ekor sebagai selingan, bukan isi utama laut.
  function targetFishCount() {
    if (level <= 1) return W < 600 ? 4 : 5;
    if (level <= 3) return W < 600 ? 3 : 4;
    return W < 600 ? 2 : 3;
  }

  // Hiu paling banyak 1 ekor di mode biasa dan 2 ekor saat mode Pemburu
  // Hiu. Jeda kemunculannya diatur lewat sharkCooldown.
  function sharkCount() {
    return fishes.filter(function (f) { return f.isShark; }).length;
  }
  function sharkCap() {
    return hunterMode ? 2 : 1;
  }

  function spawnFish(anywhere) {
    var roll = Math.random();
    var r, kind;
    var bigChance = Math.min(0.14 + level * 0.015, 0.28);
    if (roll < 0.55) { kind = 'prey'; r = clamp(player.r * rand(0.42, 0.85), 8, 40); }
    else if (roll < 1 - bigChance) { kind = 'mid'; r = clamp(player.r * rand(0.95, 1.35), 13, 52); }
    else { kind = 'big'; r = clamp(player.r * rand(1.5, 2.3), 26, 62); }

    var fromLeft = Math.random() < 0.5;
    var speedBase = kind === 'prey' ? rand(38, 68) : (kind === 'mid' ? rand(32, 54) : rand(26, 44));
    var speed = speedBase * speedFactor();
    // Hiu ukurannya tetap (tidak ikut membesar tanpa batas), jadi ikan yang
    // sudah tumbuh besar akhirnya bisa berbalik memakan hiu.
    var isShark = kind === 'big' && sharkCount() < sharkCap() &&
      sharkCooldown <= 0 && Math.random() < (hunterMode ? 0.35 : 0.2);
    if (isShark) {
      r = rand(28, 40);
      sharkCooldown = hunterMode ? 6 : 11;
    }
    var style = isShark ? SHARK : pick(FISH_STYLES);
    fishes.push({
      x: anywhere ? rand(40, W - 40) : (fromLeft ? -r * 2.4 : W + r * 2.4),
      baseY: rand(96, Math.max(140, H - sandH - 46)),
      y: 0, r: r, kind: kind, style: style, isShark: isShark,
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

  function spawnShark(small, force) {
    if (sharkCount() >= sharkCap()) return false;
    if (!force && sharkCooldown > 0) return false;
    sharkCooldown = hunterMode ? 6 : 11;
    var fromLeft = Math.random() < 0.5;
    var r = small ? rand(27, 30) : rand(28, 40);
    fishes.push({
      x: fromLeft ? -r * 2.4 : W + r * 2.4,
      baseY: rand(120, Math.max(170, H - sandH - 60)),
      y: 0, r: r, kind: 'big', style: SHARK, isShark: true,
      vx: (fromLeft ? 1 : -1) * rand(34, 48) * speedFactor(),
      dir: fromLeft ? 1 : -1,
      phase: rand(0, Math.PI * 2),
      wobble: rand(6, 12), wobbleSpeed: rand(1.2, 2),
      tail: rand(0, 6)
    });
    fishes[fishes.length - 1].y = fishes[fishes.length - 1].baseY;
    return true;
  }

  // Bebek: kuning, badan bulat, lebih besar. Itik: putih-cokelat, leher
  // panjang, lebih kecil dan lincah. Keduanya berenang penuh di dalam air
  // dan memburu makhluk yang lebih kecil dari mereka.
  function spawnDuck(type, anywhere) {
    var isBebek = type === 'bebek';
    var fromLeft = Math.random() < 0.5;
    var r = isBebek ? rand(21, 25) : rand(14, 17);
    var maxDepth = Math.max(180, H - sandH - 70);
    ducks.push({
      type: type, name: isBebek ? 'Bebek' : 'Itik',
      x: anywhere ? rand(W * 0.15, W * 0.85) : (fromLeft ? -r * 2.2 : W + r * 2.2),
      y: rand(140, maxDepth), r: r,
      vx: (fromLeft ? 1 : -1) * (isBebek ? 70 : 86), vy: 0,
      dir: fromLeft ? 1 : -1,
      phase: rand(0, Math.PI * 2),
      huntCooldown: rand(0.6, 2), bubbleTimer: rand(0.2, 0.8), tilt: 0
    });
  }

  function creatureKey(def) {
    return def.level + ':' + def.name;
  }
  function shuffledCreatures(defs) {
    var out = defs.slice();
    for (var i = out.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1));
      var tmp = out[i]; out[i] = out[j]; out[j] = tmp;
    }
    return out;
  }
  // Pilih karakter bergiliran dari tumpukan acak berisi semua jenis yang
  // sudah terbuka. Tidak ada dua ekor sejenis bersamaan, dan jenis yang
  // terakhir muncul tidak langsung muncul lagi. Jadi lautnya selalu
  // campuran untuk dieksplorasi, bukan satu jenis terus.
  function nextCreatureDef() {
    var unlocked = unlockedCreatures();
    if (!unlocked.length) return null;
    var present = {};
    creatures.forEach(function (c) { present[c.level + ':' + c.name] = true; });
    var available = unlocked.filter(function (def) {
      return !present[creatureKey(def)];
    });
    if (!available.length) return null;
    var preferred = available.filter(function (def) {
      return creatureKey(def) !== lastCreatureKey;
    });
    var pool = preferred.length ? preferred : available;
    creatureDeck = creatureDeck.filter(function (def) {
      return pool.some(function (candidate) {
        return creatureKey(candidate) === creatureKey(def);
      });
    });
    if (!creatureDeck.length) creatureDeck = shuffledCreatures(pool);
    return creatureDeck.shift();
  }

  function spawnCreature(def, anywhere) {
    var fromLeft = Math.random() < 0.5;
    var r = rand(def.rMin, def.rMax);
    // Karena karakter khusus sekarang jadi mangsa utama, ukurannya dibuat
    // campuran: kebanyakan lebih kecil dari pemain, sebagian mirip, dan
    // sesekali lebih besar. Poinnya menyesuaikan ukuran yang muncul.
    var sizeRoll = Math.random();
    if (sizeRoll < 0.58) {
      r = Math.min(r, Math.max(def.rMin * 0.62, player.r * rand(0.52, 0.86)));
    } else if (sizeRoll > 0.82) {
      r = Math.max(r, Math.min(40, player.r * rand(1.12, 1.38)));
    }
    var baseR = (def.rMin + def.rMax) / 2;
    var points = Math.max(25, Math.round(def.points * clamp(r / baseR, 0.55, 1.15) / 5) * 5);
    lastCreatureKey = creatureKey(def);
    creatureDeck = creatureDeck.filter(function (candidate) {
      return creatureKey(candidate) !== lastCreatureKey;
    });
    var y;
    if (def.type === 'kepiting' || def.type === 'lobster') y = H - sandH - 24;
    else if (def.type === 'ubur' || def.type === 'kuda' || def.type === 'bintang') y = rand(150, Math.max(210, H - sandH - 110));
    else y = rand(140, Math.max(200, H - sandH - 80));
    var isNewest = def.level === level;
    creatures.push({
      type: def.type, name: def.name, points: points, color: def.color,
      level: def.level, life: isNewest ? rand(20, 28) : rand(16, 24), exiting: false,
      variant: def.variant || null,
      x: anywhere ? rand(W * 0.12, W * 0.88) : (fromLeft ? -r * 2.2 : W + r * 2.2),
      y: y, r: r, speed: def.speed * rand(0.85, 1.1),
      vx: (fromLeft ? 1 : -1) * def.speed, vy: 0,
      dir: fromLeft ? 1 : -1,
      phase: rand(0, Math.PI * 2), tilt: 0, bubbleTimer: rand(0.4, 1.4)
    });
  }

  // Jaga campuran karakter khusus tetap terisi, tetapi masuknya satu-satu
  // dengan jeda supaya tidak langsung ramai atau membuat permainan lag.
  function maintainCreatures(dt) {
    creatureTimer -= dt;
    if (creatureTimer > 0) return;
    if (creatures.length >= creatureCap()) {
      creatureTimer = 1.2;
      return;
    }
    var def = nextCreatureDef();
    if (!def) {
      creatureTimer = 2;
      return;
    }
    spawnCreature(def, false);
    creatureTimer = rand(1.7, 2.8);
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
    var room = (perfLevel === 2 ? 45 : 90) - particles.length;
    if (room <= 0) return;
    n = Math.min(n, room);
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
  // Dua joystick menetap di kiri bawah dan kanan bawah (layout landscape),
  // ukurannya agak lebih kecil supaya tidak menutupi area tengah. Seretan
  // di separuh kiri layar menggerakkan joystick kiri, separuh kanan
  // menggerakkan joystick kanan; keduanya bisa dipakai bersamaan.
  var joys = {
    left: { active: false, id: null, sx: 0, sy: 0, dx: 0, dy: 0 },
    right: { active: false, id: null, sx: 0, sy: 0, dx: 0, dy: 0 }
  };
  function joyHome(side) {
    return {
      x: side === 'left' ? 72 : Math.max(72, W - 72),
      y: Math.max(140, H - 72)
    };
  }
  function placeJoystick() {
    var coarse = window.matchMedia && window.matchMedia('(pointer: coarse)').matches;
    var anyActive = joys.left.active || joys.right.active;
    var show = state === 'playing' && (coarse || anyActive);
    ['left', 'right'].forEach(function (side) {
      var home = joyHome(side);
      var els = joyEls[side];
      els.base.style.left = home.x + 'px';
      els.base.style.top = home.y + 'px';
      if (!joys[side].active) {
        els.knob.style.left = home.x + 'px';
        els.knob.style.top = home.y + 'px';
      }
      els.base.classList.toggle('on', show);
      els.knob.classList.toggle('on', show);
    });
  }
  function joySideForPointer(id) {
    if (joys.left.active && joys.left.id === id) return 'left';
    if (joys.right.active && joys.right.id === id) return 'right';
    return null;
  }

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
    if (k === 'n') toggleDayNight();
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
    var side = p.x < W / 2 ? 'left' : 'right';
    var joy = joys[side];
    if (joy.active) return;
    joy.active = true; joy.id = e.pointerId;
    joy.sx = p.x; joy.sy = p.y; joy.dx = 0; joy.dy = 0;
    placeJoystick();
    try { canvas.setPointerCapture(e.pointerId); } catch (err) {}
    e.preventDefault();
  });
  canvas.addEventListener('pointermove', function (e) {
    var side = joySideForPointer(e.pointerId);
    if (!side) return;
    var joy = joys[side];
    var p = pointerPos(e);
    var dx = p.x - joy.sx, dy = p.y - joy.sy;
    var dist = Math.hypot(dx, dy), max = 42;
    if (dist > max) { dx = dx / dist * max; dy = dy / dist * max; }
    joy.dx = dx / max; joy.dy = dy / max;
    var home = joyHome(side);
    joyEls[side].knob.style.left = (home.x + dx) + 'px';
    joyEls[side].knob.style.top = (home.y + dy) + 'px';
    e.preventDefault();
  });
  function endJoy(e) {
    ['left', 'right'].forEach(function (side) {
      var joy = joys[side];
      if (e && joy.id !== e.pointerId) return;
      joy.active = false; joy.id = null; joy.dx = 0; joy.dy = 0;
    });
    placeJoystick();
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
    var jx = 0, jy = 0;
    ['left', 'right'].forEach(function (side) {
      if (joys[side].active) { jx += joys[side].dx; jy += joys[side].dy; }
    });
    var jm = Math.hypot(jx, jy);
    if (jm > 0.12) return { x: jx / jm, y: jy / jm, mag: Math.min(1, jm) };
    return { x: 0, y: 0, mag: 0 };
  }

  /* ================= Alur permainan ================= */
  var elMenuBest = document.getElementById('menu-best');
  var elMenuLevel = document.getElementById('menu-level');
  var elMenuLevelWrap = document.getElementById('menu-level-wrap');
  var elResetLevel = document.getElementById('btn-reset-level');
  var elPlayLabel = document.getElementById('play-label');
  var elAgainLabel = document.getElementById('again-label');
  // HUD hanya ditulis ke DOM kalau nilainya benar-benar berubah, supaya
  // tidak ada kerja layout/paint sia-sia di tengah permainan.
  var hudCache = {};
  function setHudText(el, key, val) {
    if (hudCache[key] !== val) { hudCache[key] = val; el.textContent = val; }
  }
  function updateHUD() {
    setHudText(elScore, 'score', score);
    setHudText(elBest, 'best', Math.max(best, score));
    setHudText(elLevel, 'level', level);
    var cost = levelCost(level);
    var pct = Math.round(clamp((score - (nextLevelAt - cost)) / cost, 0, 1) * 200) / 2;
    if (hudCache.growth !== pct) {
      hudCache.growth = pct;
      elGrowthFill.style.width = pct + '%';
    }
    setHudText(elGrowthNext, 'next', hunterMode ? 'Pemburu Hiu' : 'Level ' + (level + 1));
    setHudText(elMenuBest, 'menuBest', best);
    if (hudCache.savedLevel !== savedLevel) {
      hudCache.savedLevel = savedLevel;
      elMenuLevel.textContent = savedLevel;
      elMenuLevelWrap.hidden = savedLevel <= 1;
      elResetLevel.hidden = savedLevel <= 1;
      elPlayLabel.textContent = savedLevel > 1 ? 'Lanjut Level ' + savedLevel : 'Main';
      elAgainLabel.textContent = savedLevel > 1 ? 'Lanjut Level ' + savedLevel : 'Main Lagi';
    }
  }

  function resetWorld(fresh) {
    if (fresh) {
      savedLevel = 1; checkpointR = 18;
      saveCheckpoint();
    }
    // Lanjut dari checkpoint: mulai di awal level tersimpan dengan ukuran
    // ikan saat level itu pertama dicapai, bukan dari level 1.
    level = savedLevel;
    score = scoreForLevel(level);
    nextLevelAt = score + levelCost(level);
    eaten = 0; elapsed = 0; surviveTick = 0;
    fishes = []; coins = []; pickups = []; particles = []; floaters = []; ducks = []; creatures = [];
    creatureDeck = []; lastCreatureKey = '';
    spawnTimer = 1.4; coinTimer = 2; bubbleTimer = 5; duckTimer = 7; creatureTimer = 2.2;
    sharkCooldown = 8;
    player.r = checkpointR;
    hunterMode = player.r >= HUNTER_R; sharksEaten = 0;
    shake = 0; newRecord = false;
    player.x = W * 0.38; player.y = H * 0.48;
    player.vx = 0; player.vy = 0; player.dir = 1; player.angle = 0;
    player.invuln = 1.6; player.boost = 0; player.pulse = 0;
    // Awalnya sedikit dulu, sisanya masuk satu-satu lewat timer spawn.
    var initialFish = Math.max(1, targetFishCount() - 1 - (hunterMode ? 1 : 0));
    for (var i = 0; i < initialFish; i++) spawnFish(true);
    if (hunterMode) spawnShark(true, true);
    spawnDuck('bebek', true);
    var unlockedNow = unlockedCreatures();
    // Dua karakter khusus berbeda langsung tampil; campuran berikutnya
    // menyusul satu-satu dari tumpukan acak.
    var initialCreatures = Math.min(2, unlockedNow.length);
    for (var ci = 0; ci < initialCreatures; ci++) {
      var initialDef = nextCreatureDef();
      if (initialDef) spawnCreature(initialDef, true);
    }
    updateHUD();
  }

  function showOnly(el) {
    [menuEl, pauseEl, overEl].forEach(function (o) { o.hidden = (o !== el); });
    placeJoystick();
  }

  function startGame(fresh) {
    ensureAudio(); sfx.click();
    resetWorld(fresh === true);
    state = 'playing';
    showOnly(null);
    hud.hidden = false; growthBox.hidden = false;
    var isTouch = window.matchMedia && window.matchMedia('(pointer: coarse)').matches;
    elHint.textContent = isTouch ? 'Joystick kiri & kanan bawah: seret layar untuk berenang' : 'WASD / panah / seret mouse untuk berenang';
    elHint.hidden = false;
    elHint.classList.remove('faded');
    setTimeout(function () { elHint.classList.add('faded'); }, 3200);
    checkOrientation();
  }

  // Landscape saja: HP portrait = overlay putar + permainan terjeda.
  // Begitu mendatar, permainan yang terjeda karena portrait lanjut
  // sendiri. Jeda manual pemain tidak ikut dilanjutkan otomatis.
  var portraitPhoneMq = window.matchMedia
    ? window.matchMedia('(orientation: portrait) and (pointer: coarse) and (max-width: 1024px)')
    : null;
  var pausedByRotate = false;
  function isPortraitPhone() {
    return !!(portraitPhoneMq && portraitPhoneMq.matches);
  }
  function checkOrientation() {
    if (isPortraitPhone()) {
      if (state === 'playing') {
        pausedByRotate = true;
        state = 'paused'; endJoy(null);
        showOnly(pauseEl);
      }
    } else if (pausedByRotate && state === 'paused') {
      pausedByRotate = false;
      state = 'playing';
      showOnly(null);
    }
  }
  if (portraitPhoneMq) {
    if (portraitPhoneMq.addEventListener) portraitPhoneMq.addEventListener('change', checkOrientation);
    else if (portraitPhoneMq.addListener) portraitPhoneMq.addListener(checkOrientation);
  }

  function pauseGame() {
    if (state !== 'playing') return;
    pausedByRotate = false;
    state = 'paused'; endJoy(null);
    showOnly(pauseEl);
  }
  function resumeGame() {
    if (state !== 'paused' || isPortraitPhone()) return;
    pausedByRotate = false;
    ensureAudio(); sfx.click();
    state = 'playing';
    showOnly(null);
  }
  function toMenu() {
    sfx.click();
    pausedByRotate = false;
    state = 'menu'; endJoy(null);
    hud.hidden = true; growthBox.hidden = true; elHint.hidden = true;
    resetWorld();
    player.x = W * 0.5; player.y = H * 0.46; player.invuln = 0;
    showOnly(menuEl);
    updateHUD();
  }

  function gameOver(killer) {
    state = 'dying'; dieTimer = 0.85; shake = 14;
    document.getElementById('over-title').textContent =
      killer === 'hiu' ? 'Dimakan Hiu!' : 'Dimakan Ikan Besar!';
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
    while (score >= nextLevelAt) {
      level++;
      nextLevelAt += levelCost(level);
    }
    if (label) floater(x, y, label, color);
    if (level > oldLevel && state === 'playing') {
      if (level > savedLevel) {
        savedLevel = level;
        checkpointR = player.r;
        saveCheckpoint();
      }
      bannerBig.textContent = 'Level ' + level + '!';
      // Setiap naik level selalu ada karakter baru yang diperkenalkan.
      var newDef = creatureDefForLevel(level);
      if (newDef) {
        bannerSmall.textContent = 'Karakter baru: ' + newDef.name + '!';
        // Karakter yang sudah ada tetap tinggal supaya campurannya terasa.
        // Kalau tempatnya penuh, satu yang paling lama saja yang pergi
        // untuk memberi ruang bagi karakter baru.
        var activeCreatures = creatures.filter(function (c) { return !c.exiting; });
        if (activeCreatures.length >= creatureCap()) {
          var leaving = activeCreatures.slice().sort(function (a, b) {
            return a.life - b.life;
          })[0];
          if (leaving) {
            leaving.exiting = true;
            leaving.dir = leaving.x < W / 2 ? -1 : 1;
          }
        }
        creatureDeck = shuffledCreatures(unlockedCreatures().filter(function (def) {
          return def.level !== level;
        }));
        spawnCreature(newDef, false);
        creatureTimer = Math.max(creatureTimer, 2.2);
      } else {
        bannerSmall.textContent = 'Tersimpan! Kalau kalah, lanjut dari level ini.';
      }
      banner.classList.remove('show');
      void banner.offsetWidth;
      banner.classList.add('show');
      sfx.level();
      burst(player.x, player.y, '#fde047', 22, 170);
      spawnTimer = Math.max(spawnTimer, 1.2);
    }
    updateHUD();
  }

  // Ikan sudah cukup besar: berhenti mengejar koin, mulai memburu hiu.
  function checkHunter() {
    if (hunterMode || state !== 'playing' || player.r < HUNTER_R) return;
    hunterMode = true;
    coins.forEach(function (c) { burst(c.x, c.y, '#fde047', 8, 90); });
    coins = [];
    bannerBig.textContent = 'Pemburu Hiu!';
    bannerSmall.textContent = 'Kamu sudah besar, makan hiu untuk +150 poin!';
    banner.classList.remove('show');
    void banner.offsetWidth;
    banner.classList.add('show');
    sfx.level();
    burst(player.x, player.y, '#fde047', 26, 190);
    // Satu hiu dulu; hiu kedua baru boleh menyusul sesekali.
    if (sharkCount() === 0) spawnShark(true, true);
    else sharkCooldown = Math.max(sharkCooldown, 5);
  }

  function toggleMute() {
    muted = !muted;
    store.set('littleFishMuted', muted ? '1' : '0');
    renderMute();
    if (!muted) { ensureAudio(); sfx.click(); }
  }

  function renderDayNightBtn() {
    btnDayNight.innerHTML = nightTarget ? ICON_SUN : ICON_MOON;
    btnDayNight.setAttribute('aria-label', nightTarget ? 'Ganti jadi siang' : 'Ganti jadi malam');
  }
  function toggleDayNight() {
    ensureAudio(); sfx.click();
    nightTarget = nightTarget ? 0 : 1;
    phaseTimer = 24;
    renderDayNightBtn();
    if (state === 'playing') {
      floater(W / 2, 118, nightTarget ? 'Malam tiba' : 'Pagi datang', nightTarget ? '#c7d2fe' : '#fef08a');
    }
  }
  renderDayNightBtn();
  btnDayNight.addEventListener('click', toggleDayNight);

  // Layar Lebar: fullscreen + kunci mendatar (kalau HP/browser mendukung).
  // Posisinya menyesuaikan sendiri lewat resize(): HUD tetap di atas,
  // area main memenuhi lebar baru, makhluk bergeser proporsional.
  var wideLabel = document.getElementById('wide-label');
  var wideBtnHud = document.getElementById('btn-wide-hud');
  function renderWideBtn() {
    var wide = !!(document.fullscreenElement || document.webkitFullscreenElement);
    wideLabel.textContent = wide ? 'Keluar Layar Lebar' : 'Layar Lebar (Mendatar)';
    wideBtnHud.setAttribute('aria-label', wide ? 'Keluar layar lebar' : 'Layar lebar mendatar');
  }
  function wideFallbackNote() {
    wideLabel.textContent = 'Putar HP mendatar ya';
    if (state === 'playing') floater(W / 2, 118, 'Putar HP mendatar untuk layar lebar', '#fef08a');
    setTimeout(renderWideBtn, 2600);
  }
  function toggleWide() {
    ensureAudio(); sfx.click();
    if (document.fullscreenElement || document.webkitFullscreenElement) {
      if (screen.orientation && screen.orientation.unlock) {
        try { screen.orientation.unlock(); } catch (e) {}
      }
      var exit = document.exitFullscreen || document.webkitExitFullscreen;
      if (exit) { var p = exit.call(document); if (p && p.catch) p.catch(function () {}); }
      return;
    }
    var req = wrap.requestFullscreen || wrap.webkitRequestFullscreen;
    if (!req) { wideFallbackNote(); return; }
    var result;
    try { result = req.call(wrap); } catch (e) { wideFallbackNote(); return; }
    var lockLandscape = function () {
      if (screen.orientation && screen.orientation.lock) {
        var lp = screen.orientation.lock('landscape');
        if (lp && lp.catch) lp.catch(function () {});
      }
      setTimeout(resize, 150);
    };
    if (result && result.then) result.then(lockLandscape).catch(wideFallbackNote);
    else lockLandscape();
  }
  document.getElementById('btn-wide').addEventListener('click', toggleWide);
  document.getElementById('btn-wide-rotate').addEventListener('click', toggleWide);
  wideBtnHud.addEventListener('click', toggleWide);
  document.addEventListener('fullscreenchange', function () {
    renderWideBtn();
    setTimeout(resize, 120);
  });
  document.addEventListener('webkitfullscreenchange', function () {
    renderWideBtn();
    setTimeout(resize, 120);
  });
  renderWideBtn();
  document.getElementById('btn-play').addEventListener('click', function () { startGame(false); });
  document.getElementById('btn-reset-level').addEventListener('click', function () { startGame(true); });
  document.getElementById('btn-again').addEventListener('click', function () { startGame(false); });
  document.getElementById('btn-resume').addEventListener('click', resumeGame);
  document.getElementById('btn-pause').addEventListener('click', function () { ensureAudio(); sfx.click(); pauseGame(); });
  document.getElementById('btn-restart').addEventListener('click', function () { startGame(false); });
  document.getElementById('btn-pause-restart').addEventListener('click', function () { startGame(false); });
  document.getElementById('btn-pause-menu').addEventListener('click', toMenu);
  document.getElementById('btn-over-menu').addEventListener('click', toMenu);
  btnMute.addEventListener('click', toggleMute);
  document.addEventListener('visibilitychange', function () {
    if (document.hidden && state === 'playing') pauseGame();
  });

  /* ================= Update ================= */
  function update(dt) {
    time += dt;

    // Siang-malam berganti sendiri; tombol bulan bisa mempercepat gantinya.
    if (state !== 'paused') {
      phaseTimer -= dt;
      if (phaseTimer <= 0) {
        nightTarget = nightTarget ? 0 : 1;
        phaseTimer = 24;
        renderDayNightBtn();
        if (state === 'playing') {
          floater(W / 2, 118, nightTarget ? 'Malam tiba' : 'Pagi datang', nightTarget ? '#c7d2fe' : '#fef08a');
        }
      }
      var nightStep = dt / 3.2;
      if (nightAmount < nightTarget) nightAmount = Math.min(nightTarget, nightAmount + nightStep);
      else if (nightAmount > nightTarget) nightAmount = Math.max(nightTarget, nightAmount - nightStep);
    }

    if (state !== 'paused' && sharkCooldown > 0) sharkCooldown -= dt;

    // Gelembung latar
    if (ambient.length < (perfLevel === 2 ? 8 : 16) && Math.random() < dt * 3.5) {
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
      updateDucks(dt, false);
      updateCreatures(dt, false);
      if (dieTimer <= 0) showGameOver();
      return;
    }

    if (state === 'menu') {
      player.tail += dt * 7;
      player.y = H * 0.46 + Math.sin(time * 1.6) * 12;
      player.x = W * 0.5 + Math.sin(time * 0.5) * Math.min(60, W * 0.08);
      player.dir = Math.cos(time * 0.5) >= 0 ? 1 : -1;
      updateFishes(dt, false);
      updateDucks(dt, false);
      updateCreatures(dt, false);
      maintainDucks(dt);
      maintainCreatures(dt);
      if (fishes.length < targetFishCount() && Math.random() < dt * 0.4) spawnFish(false);
      return;
    }

    /* --- Sedang bermain --- */
    elapsed += dt;
    surviveTick += dt;
    // Poin bertahan hidup kecil saja (+1 tiap 2 detik) supaya naik
    // level terutama datang dari makan, bukan dari menunggu.
    if (surviveTick >= 2) {
      surviveTick -= 2;
      addScore(1, 0, 0, null);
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
    if (!player.mouth) {
      for (var qc = 0; qc < creatures.length; qc++) {
        var pc = creatures[qc];
        if (pc.r < player.r * 0.92 && Math.hypot(pc.x - player.x, pc.y - player.y) < player.r * 3.2) { player.mouth = 1; break; }
      }
    }
    if (!player.mouth) {
      for (var qd = 0; qd < ducks.length; qd++) {
        var pd = ducks[qd];
        if (pd.r < player.r * 0.92 && Math.hypot(pd.x - player.x, pd.y - player.y) < player.r * 3.2) { player.mouth = 1; break; }
      }
    }

    // Munculkan ikan / koin / gelembung
    spawnTimer -= dt;
    if (fishes.length < targetFishCount() && spawnTimer <= 0) {
      spawnFish(false);
      spawnTimer = rand(1.8, 2.7);
    }
    coinTimer -= dt;
    if (coinTimer <= 0) {
      if (hunterMode) {
        // Sudah besar: tidak ada koin lagi. Hiu tetap dibatasi maksimal
        // dua, dan yang kedua hanya sesekali menyusul.
        var sharksNow = sharkCount();
        if (sharksNow === 0 || (sharksNow === 1 && Math.random() < 0.3)) spawnShark();
      } else if (coins.length < 3) spawnCoin();
      coinTimer = rand(3.2, 5.2);
    }
    bubbleTimer -= dt;
    if (bubbleTimer <= 0) { if (pickups.length < 2) spawnBubblePickup(); bubbleTimer = rand(5, 8); }
    maintainDucks(dt);
    maintainCreatures(dt);

    updateFishes(dt, true);
    if (state === 'playing') updateDucks(dt, true);
    if (state === 'playing') updateCreatures(dt, true);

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

      if (collide && danger && f.isShark && level >= 2 && dist < 280 && dist > 1) {
        // Hanya hiu yang memburu pemain; ikan besar lain cuma lewat
        f.baseY += clamp(dy, -1, 1) * (10 + Math.min(level, 8) * 1.5) * dt;
        if (Math.sign(dx) === f.dir) f.x += Math.sign(dx) * 8 * dt;
      }
      if (collide && edible && dist < 130 && dist > 1) {
        // Mangsa kabur menjauh
        f.baseY += (f.y < player.y ? -1 : 1) * 32 * dt;
        f.x += (f.x < player.x ? -1 : 1) * 20 * dt;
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
          var pts = f.isShark ? 150 : Math.round(10 + f.r * 1.1);
          player.r = Math.min(58, player.r + f.r * 0.06 + 0.3);
          player.pulse = 1;
          burst(f.x, f.y, f.style.body, f.isShark ? 30 : 14, f.isShark ? 210 : 140);
          burst(f.x, f.y, '#ffffff', 6, 90);
          sfx.eat(f.r > 20);
          if (f.isShark) {
            sharksEaten++;
            shake = Math.max(shake, 7);
            sfx.level();
            addScore(pts, f.x, f.y - f.r - 8, '+150 HIU!', '#fde047');
          } else {
            addScore(pts, f.x, f.y - f.r - 8, '+' + pts, '#ffffff');
          }
          checkHunter();
        } else if (danger) {
          // Kalah hanya kalau benar-benar dimakan: mulut ikan yang lebih
          // besar (termasuk hiu) sampai ke badan pemain. Nabrak badan atau
          // ekornya cuma terpental, tidak mati.
          var mouthX = f.x + f.dir * f.r * 1.08;
          var mouthY = f.y + f.r * 0.12;
          var mouthDist = Math.hypot(player.x - mouthX, player.y - mouthY);
          var inFront = (player.x - f.x) * f.dir > 0;
          var eatenByMouth = mouthDist < player.r * 0.78 + f.r * 0.38 ||
            (inFront && dist < f.r * 0.45);
          if (eatenByMouth && player.invuln <= 0) {
            gameOver(f.isShark ? 'hiu' : 'ikan');
            return;
          }
          if (player.invuln <= 0) {
            var bnx = dist > 1 ? dx / dist : (player.x >= f.x ? 1 : -1);
            var bny = dist > 1 ? dy / dist : 0;
            player.vx = bnx * 260;
            player.vy = bny * 230;
            player.invuln = 1.1;
            shake = Math.max(shake, 5);
            burst(player.x, player.y, '#ffffff', 10, 110);
            floater(player.x, player.y - player.r - 12, 'Terpental!', '#fecaca');
            sfx.bump();
          } else {
            var bpush = (hitDist - dist) || 1;
            var bpx = dist > 1 ? -dx / dist : 1, bpy = dist > 1 ? -dy / dist : 0;
            f.x += bpx * bpush * 0.7; f.baseY += bpy * bpush * 0.7;
            player.x -= bpx * bpush * 0.3; player.y -= bpy * bpush * 0.3;
          }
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

  function maintainDucks(dt) {
    duckTimer -= dt;
    if (duckTimer > 0) return;
    duckTimer = 6;
    // Satu-satu saja masuknya, tidak bebek dan itik bersamaan.
    var types = ['bebek', 'itik'];
    for (var i = 0; i < types.length; i++) {
      var present = ducks.some(function (d) { return d.type === types[i]; });
      if (!present) { spawnDuck(types[i], false); break; }
    }
  }

  function updateDucks(dt, collide) {
    for (var i = ducks.length - 1; i >= 0; i--) {
      var d = ducks[i];
      if (d.huntCooldown > 0) d.huntCooldown -= dt;

      // Buru makhluk terdekat yang lebih kecil, termasuk karakter khusus;
      // kalau lagi jeda, berenang santai.
      var target = null, targetList = null;
      if (d.huntCooldown <= 0) {
        var bestDist = 460;
        fishes.forEach(function (f) {
          if (f.isShark || f.r >= d.r * 0.9) return;
          var dist = Math.hypot(f.x - d.x, f.y - d.y);
          if (dist < bestDist) { bestDist = dist; target = f; targetList = fishes; }
        });
        creatures.forEach(function (c) {
          if (c.exiting || c.r >= d.r * 0.9) return;
          var dist = Math.hypot(c.x - d.x, c.y - d.y);
          if (dist < bestDist) { bestDist = dist; target = c; targetList = creatures; }
        });
      }
      var speed = (d.type === 'bebek' ? 112 : 132) * speedFactor();
      var desiredVx, desiredVy;
      if (target) {
        var dx = target.x - d.x, dy = target.y - d.y;
        var distT = Math.hypot(dx, dy) || 1;
        desiredVx = dx / distT * speed;
        desiredVy = dy / distT * speed;
        if (distT < d.r * 0.78 + target.r * 0.45) {
          targetList.splice(targetList.indexOf(target), 1);
          if (targetList === creatures) creatureTimer = Math.min(creatureTimer, 1.6);
          burst(target.x, target.y, target.color || '#ffffff', 10, 100);
          floater(d.x, d.y - d.r - 10, 'Nyam!', '#fef08a');
          if (state === 'playing') sfx.quack();
          d.huntCooldown = rand(1.4, 2.8);
          desiredVx = d.dir * speed * 0.55;
          desiredVy = -36;
        }
      } else {
        desiredVx = d.dir * speed * 0.52;
        desiredVy = Math.sin(time * 1.25 + d.phase) * 46;
      }
      var blend = Math.min(1, dt * 2.4);
      d.vx += (desiredVx - d.vx) * blend;
      d.vy += (desiredVy - d.vy) * blend;
      d.x += d.vx * dt;
      d.y += d.vy * dt;
      var minY = 94, maxY = Math.max(minY + 10, H - sandH - 38);
      if (d.y < minY) { d.y = minY; d.vy = Math.abs(d.vy) * 0.6; }
      if (d.y > maxY) { d.y = maxY; d.vy = -Math.abs(d.vy) * 0.6; }
      if (Math.abs(d.vx) > 14) d.dir = d.vx > 0 ? 1 : -1;
      d.tilt += (clamp(d.vy / 240, -0.55, 0.55) * d.dir - d.tilt) * Math.min(1, dt * 6);

      // Gelembung napas dari paruh, tanda mereka benar-benar di dalam air.
      d.bubbleTimer -= dt;
      if (d.bubbleTimer <= 0) {
        d.bubbleTimer = rand(0.7, 1.4);
        ambient.push({
          x: d.x + d.dir * d.r * 1.25, y: d.y - d.r * 0.55,
          r: rand(2, 4.5), vy: rand(34, 62), phase: rand(0, 6)
        });
      }

      if ((d.vx > 0 && d.x - d.r * 2.6 > W) || (d.vx < 0 && d.x + d.r * 2.6 < 0)) {
        ducks.splice(i, 1);
        continue;
      }
      if (!collide || state !== 'playing') continue;

      var pdx = player.x - d.x, pdy = player.y - d.y;
      var pdist = Math.hypot(pdx, pdy);
      var hitDist = player.r * 0.82 + d.r * 0.78;
      if (pdist >= hitDist) continue;

      if (d.r < player.r * 0.92) {
        // Pemain sudah lebih besar: bebek/itik jadi mangsa.
        ducks.splice(i, 1);
        eaten++;
        var pts = d.type === 'bebek' ? 75 : 45;
        player.r = Math.min(58, player.r + d.r * 0.07 + 0.3);
        player.pulse = 1;
        burst(d.x, d.y, d.type === 'bebek' ? '#fde047' : '#ffffff', 20, 160);
        sfx.quack(); sfx.eat(true);
        addScore(pts, d.x, d.y - d.r - 10, '+' + pts + ' ' + d.name + '!', '#fef08a');
        checkHunter();
      } else if (d.r > player.r * 1.08 && player.invuln <= 0) {
        // Nabrak bebek/itik tidak pernah mati, sebesar apa pun mereka:
        // dipatuk sampai terpental saja. Yang bisa membuat kalah hanya
        // mulut ikan (termasuk hiu) yang lebih besar.
        player.vx = (pdx >= 0 ? 1 : -1) * 235;
        player.vy = (pdy >= 0 ? 1 : -1) * 185;
        player.invuln = 1.3;
        shake = Math.max(shake, 6);
        burst(player.x, player.y, '#ffffff', 10, 110);
        floater(player.x, player.y - player.r - 12, 'Dipatuk ' + d.name + '!', '#fecaca');
        sfx.quack();
        d.huntCooldown = 2;
      } else {
        var push = (hitDist - pdist) || 1;
        var nx = pdist > 1 ? -pdx / pdist : 1, ny = pdist > 1 ? -pdy / pdist : 0;
        d.x += nx * push * 0.6; d.y += ny * push * 0.6;
        player.x -= nx * push * 0.4; player.y -= ny * push * 0.4;
      }
    }
  }

  function updateCreatures(dt, collide) {
    for (var i = creatures.length - 1; i >= 0; i--) {
      var c = creatures[i];
      if (c.life > 0) c.life -= dt;
      if (c.life <= 0 && !c.exiting) {
        c.exiting = true;
        c.dir = c.x < W / 2 ? -1 : 1;
      }
      var sf = speedFactor();
      var pulse = 1;
      if (c.type === 'ubur') {
        // Melayang naik-turun sambil berdenyut.
        pulse = 0.75 + 0.45 * Math.max(0, Math.sin(time * 2.2 + c.phase));
        c.vy = Math.sin(time * 1.5 + c.phase) * 30;
      } else if (c.type === 'gurita') {
        // Menyembur pelan lalu meluncur.
        pulse = 0.65 + 0.6 * Math.pow(Math.max(0, Math.sin(time * 1.7 + c.phase)), 2);
        c.vy = Math.sin(time * 1.1 + c.phase) * 24;
      } else if (c.type === 'kuda') {
        c.vy = Math.sin(time * 2 + c.phase) * 34;
      } else if (c.type === 'cumi') {
        pulse = 0.7 + 0.55 * Math.pow(Math.max(0, Math.sin(time * 1.3 + c.phase)), 3);
        c.vy = Math.sin(time * 1.4 + c.phase) * 26;
      } else if (c.type === 'kepiting' || c.type === 'lobster') {
        // Jalan di dasar laut.
        var floorY = H - sandH - 24;
        c.vy = clamp((floorY - c.y) * 2.2, -60, 60);
      } else if (c.type === 'bintang') {
        // Melayang pelan sambil berputar kecil.
        c.vy = Math.sin(time * 1.1 + c.phase) * 22;
      } else if (c.type === 'buntal') {
        c.vy = Math.sin(time * 1.7 + c.phase) * 26;
      } else if (c.type === 'belut') {
        c.vy = Math.sin(time * 1.9 + c.phase) * 30;
      } else {
        // Kura-kura & pari meluncur tenang.
        c.vy = Math.sin(time * 0.9 + c.phase) * 18;
      }
      c.vx = c.dir * (c.exiting ? Math.max(c.speed, 58) : c.speed * pulse);
      c.x += c.vx * sf * dt;
      c.y += c.vy * sf * dt;
      if (c.exiting) {
        // Waktunya habis: berenang keluar layar, tidak menetap selamanya.
        if ((c.dir > 0 && c.x - c.r * 2.6 > W) || (c.dir < 0 && c.x + c.r * 2.6 < 0)) {
          creatures.splice(i, 1);
          continue;
        }
      } else {
        // Berbalik arah di tepi supaya karakter baru tetap kelihatan.
        if (c.x < c.r + 14) { c.x = c.r + 14; c.dir = 1; }
        if (c.x > W - c.r - 14) { c.x = W - c.r - 14; c.dir = -1; }
      }
      var minY = 100, maxY = Math.max(minY + 10, H - sandH - 30);
      c.y = clamp(c.y, minY, maxY);
      c.tilt += (clamp(c.vy / 260, -0.4, 0.4) * c.dir - c.tilt) * Math.min(1, dt * 5);

      c.bubbleTimer -= dt;
      if (c.bubbleTimer <= 0) {
        c.bubbleTimer = rand(1.2, 2.4);
        ambient.push({
          x: c.x + c.dir * c.r * 0.7, y: c.y - c.r * 0.5,
          r: rand(2, 4.5), vy: rand(30, 55), phase: rand(0, 6)
        });
      }

      if (!collide || state !== 'playing') continue;
      var pdx = player.x - c.x, pdy = player.y - c.y;
      var pdist = Math.hypot(pdx, pdy);
      var hitDist = player.r * 0.82 + c.r * (c.type === 'pari' ? 1.0 : (c.type === 'belut' ? 0.9 : 0.78));
      if (pdist >= hitDist) continue;

      if (c.r < player.r * 0.92) {
        // Pemain lebih besar: karakter ini jadi mangsa.
        creatures.splice(i, 1);
        eaten++;
        player.r = Math.min(58, player.r + c.r * 0.06 + 0.3);
        player.pulse = 1;
        burst(c.x, c.y, c.color, 20, 150);
        burst(c.x, c.y, '#ffffff', 6, 90);
        sfx.eat(c.r > 20);
        creatureTimer = Math.min(creatureTimer, 1.5);
        addScore(c.points, c.x, c.y - c.r - 10, '+' + c.points + ' ' + c.name + '!', '#fef08a');
        checkHunter();
      } else if (c.r > player.r * 1.08 && player.invuln <= 0) {
        // Lebih besar dari pemain: nabrak cuma terpental, tidak mati.
        var bnx = pdist > 1 ? pdx / pdist : 1;
        var bny = pdist > 1 ? pdy / pdist : 0;
        player.vx = bnx * 240;
        player.vy = bny * 210;
        player.invuln = 1.0;
        shake = Math.max(shake, 4);
        burst(player.x, player.y, '#ffffff', 8, 100);
        floater(player.x, player.y - player.r - 12, 'Terpental!', '#fecaca');
        sfx.bump();
      } else {
        var push = (hitDist - pdist) || 1;
        var nx = pdist > 1 ? -pdx / pdist : 1, ny = pdist > 1 ? -pdy / pdist : 0;
        c.x += nx * push * 0.6; c.y += ny * push * 0.6;
        player.x -= nx * push * 0.4; player.y -= ny * push * 0.4;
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
      ctx.fillStyle = opts.glowColor || '#ef4444';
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

  function drawDuck(d) {
    var isBebek = d.type === 'bebek';
    var r = d.r;
    var body = isBebek ? '#fde047' : '#fff7ed';
    var wing = isBebek ? '#facc15' : '#c98a4b';
    var head = isBebek ? '#fde047' : '#ffffff';
    var beak = isBebek ? '#f97316' : '#fb923c';
    var danger = state === 'playing' && d.r > player.r * 1.08;
    var edible = state === 'playing' && d.r < player.r * 0.92;

    ctx.save();
    ctx.translate(d.x, d.y);
    ctx.rotate(d.tilt);
    ctx.scale(d.dir, 1);

    if (danger || edible) {
      ctx.save();
      ctx.globalAlpha = 0.26 + Math.sin(time * 5) * 0.09;
      ctx.fillStyle = danger ? '#f59e0b' : '#4ade80';
      ctx.beginPath(); ctx.ellipse(0, 0, r * 1.55, r * 1.15, 0, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    }

    // Kaki mengayuh di bawah badan
    ctx.fillStyle = '#f97316';
    [-0.25, 0.3].forEach(function (off, idx) {
      var kick = Math.sin(time * 9 + d.phase + idx * Math.PI) * r * 0.22;
      ctx.beginPath();
      ctx.ellipse(r * off + kick, r * 0.82, r * 0.3, r * 0.13, kick * 0.02, 0, Math.PI * 2);
      ctx.fill();
    });

    // Ekor terangkat
    ctx.fillStyle = wing;
    ctx.beginPath();
    ctx.moveTo(-r * 0.95, -r * 0.1);
    ctx.quadraticCurveTo(-r * 1.45, -r * 0.75, -r * 1.25, -r * 0.95);
    ctx.quadraticCurveTo(-r * 0.95, -r * 0.55, -r * 0.7, -r * 0.35);
    ctx.closePath(); ctx.fill();

    // Leher itik lebih panjang dari bebek
    var headX = isBebek ? r * 0.82 : r * 1.02;
    var headY = isBebek ? -r * 0.78 : -r * 1.12;
    var headR = isBebek ? r * 0.52 : r * 0.46;
    ctx.strokeStyle = head;
    ctx.lineWidth = r * (isBebek ? 0.52 : 0.4);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(r * 0.55, -r * 0.25);
    ctx.quadraticCurveTo(r * 0.85, -r * 0.6, headX, headY + headR * 0.4);
    ctx.stroke();

    // Badan
    ctx.fillStyle = body;
    ctx.beginPath();
    ctx.ellipse(0, 0, r * 1.18, r * 0.78, -0.06, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.45)';
    ctx.beginPath();
    ctx.ellipse(r * 0.25, r * 0.42, r * 0.72, r * 0.34, -0.08, 0, Math.PI * 2);
    ctx.fill();

    // Sayap
    ctx.fillStyle = wing;
    ctx.beginPath();
    ctx.ellipse(-r * 0.18, -r * 0.05, r * 0.68, r * 0.4, -0.28 + Math.sin(time * 7 + d.phase) * 0.16, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.12)';
    ctx.lineWidth = Math.max(1.4, r * 0.06);
    ctx.beginPath();
    ctx.ellipse(-r * 0.18, -r * 0.02, r * 0.5, r * 0.26, -0.28, 0.2, Math.PI * 0.95);
    ctx.stroke();

    // Kepala + jambul bebek / topi cokelat itik
    ctx.fillStyle = head;
    ctx.beginPath(); ctx.arc(headX, headY, headR, 0, Math.PI * 2); ctx.fill();
    if (isBebek) {
      ctx.strokeStyle = '#facc15';
      ctx.lineWidth = r * 0.13;
      ctx.beginPath();
      ctx.moveTo(headX - headR * 0.2, headY - headR * 0.85);
      ctx.quadraticCurveTo(headX + headR * 0.1, headY - headR * 1.45, headX + headR * 0.55, headY - headR * 1.1);
      ctx.stroke();
    } else {
      ctx.fillStyle = '#b45309';
      ctx.beginPath();
      ctx.arc(headX - headR * 0.08, headY - headR * 0.32, headR * 0.78, Math.PI * 1.02, Math.PI * 1.98);
      ctx.closePath(); ctx.fill();
    }

    // Paruh
    ctx.fillStyle = beak;
    ctx.beginPath();
    ctx.ellipse(headX + headR * 0.95, headY + headR * 0.22, headR * 0.62, headR * 0.3, 0.08, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(154,52,18,0.55)';
    ctx.lineWidth = Math.max(1.2, r * 0.05);
    ctx.beginPath();
    ctx.moveTo(headX + headR * 0.45, headY + headR * 0.28);
    ctx.quadraticCurveTo(headX + headR * 0.95, headY + headR * 0.42, headX + headR * 1.5, headY + headR * 0.24);
    ctx.stroke();

    // Mata (galak kalau masih lebih besar dari pemain)
    var eyeX = headX + headR * 0.28, eyeY = headY - headR * 0.18;
    ctx.fillStyle = '#fff';
    ctx.beginPath(); ctx.arc(eyeX, eyeY, headR * 0.34, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#0c2d48';
    ctx.beginPath(); ctx.arc(eyeX + headR * 0.1, eyeY, headR * 0.18, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.beginPath(); ctx.arc(eyeX + headR * 0.16, eyeY - headR * 0.07, headR * 0.07, 0, Math.PI * 2); ctx.fill();
    if (danger) {
      ctx.strokeStyle = '#7f1d1d';
      ctx.lineWidth = Math.max(2, r * 0.09);
      ctx.beginPath();
      ctx.moveTo(eyeX - headR * 0.42, eyeY - headR * 0.55);
      ctx.lineTo(eyeX + headR * 0.4, eyeY - headR * 0.28);
      ctx.stroke();
    }
    ctx.fillStyle = 'rgba(253,164,175,0.8)';
    ctx.beginPath();
    ctx.ellipse(headX - headR * 0.15, headY + headR * 0.42, headR * 0.3, headR * 0.2, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Label nama biar jelas mana bebek, mana itik
    ctx.save();
    ctx.font = '900 11px ui-rounded, "Trebuchet MS", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.lineWidth = 3.5;
    ctx.strokeStyle = 'rgba(3,60,100,0.6)';
    var labelY = d.y - r * (isBebek ? 1.85 : 2.15);
    ctx.strokeText(d.name, d.x, labelY);
    ctx.fillStyle = '#fff';
    ctx.fillText(d.name, d.x, labelY);
    ctx.restore();
  }


  function drawCreature(c) {
    var r = c.r;
    var edible = state === 'playing' && c.r < player.r * 0.92;
    var bigger = state === 'playing' && c.r > player.r * 1.08;
    ctx.save();
    ctx.translate(c.x, c.y);

    if (edible || bigger || c.variant) {
      ctx.save();
      ctx.globalAlpha = (c.variant && !edible && !bigger ? 0.3 : 0.24) +
        Math.sin(time * 5 + c.phase) * 0.08;
      ctx.fillStyle = edible ? '#4ade80' : (bigger ? '#f59e0b' : c.variant.color);
      ctx.beginPath();
      ctx.ellipse(0, 0, r * (c.type === 'pari' ? 1.9 : 1.45), r * 1.2, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    if (c.variant) {
      // Kilau mengelilingi karakter varian biar langsung kelihatan spesial.
      ctx.save();
      ctx.fillStyle = c.variant.color;
      for (var vi = 0; vi < 5; vi++) {
        var va = time * 1.6 + c.phase + vi * (Math.PI * 2 / 5);
        ctx.globalAlpha = 0.55 + Math.sin(time * 4 + vi * 1.7) * 0.35;
        ctx.beginPath();
        ctx.arc(Math.cos(va) * r * 1.38, Math.sin(va) * r * 1.05, Math.max(2, r * 0.1), 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    ctx.rotate(c.type === 'ubur' || c.type === 'kuda' ? Math.sin(time * 1.6 + c.phase) * 0.08 : c.tilt);
    ctx.scale(c.dir, 1);
    // Filter warna varian itu mahal di HP (memaksa render terpisah tiap
    // karakter tiap frame), jadi hanya dipakai saat performa penuh.
    // Di mode ringan varian tetap dikenali dari aura + label warnanya.
    if (c.variant && perfLevel === 0) {
      try { ctx.filter = c.variant.filter; } catch (e) {}
    }
    ctx.lineCap = 'round';

    function eyes(ex, ey, er, gap) {
      [-gap, gap].forEach(function (off) {
        ctx.fillStyle = '#fff';
        ctx.beginPath(); ctx.arc(ex + off, ey, er, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#0c2d48';
        ctx.beginPath(); ctx.arc(ex + off + er * 0.25, ey, er * 0.55, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#fff';
        ctx.beginPath(); ctx.arc(ex + off + er * 0.45, ey - er * 0.25, er * 0.2, 0, Math.PI * 2); ctx.fill();
      });
    }
    function blush(bx, by, br) {
      ctx.fillStyle = 'rgba(253,164,175,0.85)';
      ctx.beginPath(); ctx.ellipse(bx, by, br, br * 0.7, 0, 0, Math.PI * 2); ctx.fill();
    }

    if (c.type === 'ubur') {
      var squash = 1 + Math.sin(time * 2.2 + c.phase) * 0.09;
      // Tentakel bergelombang
      ctx.strokeStyle = 'rgba(244,114,182,0.85)';
      for (var ti = -2; ti <= 2; ti++) {
        ctx.lineWidth = r * 0.16;
        ctx.beginPath();
        var tx = ti * r * 0.34;
        ctx.moveTo(tx, r * 0.32);
        ctx.bezierCurveTo(
          tx + Math.sin(time * 3 + c.phase + ti) * r * 0.22, r * 0.8,
          tx - Math.sin(time * 3 + c.phase + ti) * r * 0.22, r * 1.2,
          tx + Math.sin(time * 3.4 + c.phase + ti * 1.3) * r * 0.3, r * 1.62
        );
        ctx.stroke();
      }
      // Payung
      ctx.save();
      ctx.scale(squash, 2 - squash > 1.12 ? 1.12 : 2 - squash);
      ctx.fillStyle = 'rgba(249,168,212,0.92)';
      ctx.beginPath();
      ctx.arc(0, r * 0.3, r * 1.02, Math.PI, 0);
      ctx.quadraticCurveTo(r * 0.6, r * 0.52, 0, r * 0.42);
      ctx.quadraticCurveTo(-r * 0.6, r * 0.52, -r * 1.02, r * 0.3);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.4)';
      ctx.beginPath(); ctx.ellipse(-r * 0.36, -r * 0.34, r * 0.34, r * 0.2, -0.5, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = 'rgba(219,39,119,0.35)';
      [[0.34, -0.3, 0.16], [0.62, 0.02, 0.12], [-0.62, -0.02, 0.11]].forEach(function (sp) {
        ctx.beginPath(); ctx.arc(r * sp[0], r * sp[1], r * sp[2], 0, Math.PI * 2); ctx.fill();
      });
      ctx.restore();
      eyes(0, -r * 0.08, r * 0.17, r * 0.34);
      ctx.strokeStyle = '#9d174d'; ctx.lineWidth = Math.max(1.6, r * 0.08);
      ctx.beginPath(); ctx.arc(0, r * 0.1, r * 0.16, 0.15 * Math.PI, 0.85 * Math.PI); ctx.stroke();
      blush(-r * 0.62, r * 0.12, r * 0.17); blush(r * 0.62, r * 0.12, r * 0.17);
    } else if (c.type === 'gurita') {
      // Tentakel pendek di bawah kepala
      ctx.strokeStyle = '#a855f7';
      for (var gi = -2.5; gi <= 2.5; gi += 1) {
        ctx.lineWidth = r * 0.3;
        ctx.beginPath();
        var gx = gi * r * 0.3;
        ctx.moveTo(gx, r * 0.45);
        ctx.quadraticCurveTo(
          gx + Math.sin(time * 4 + c.phase + gi * 1.4) * r * 0.24, r * 0.95,
          gx + Math.sin(time * 4.4 + c.phase + gi) * r * 0.34, r * 1.28
        );
        ctx.stroke();
      }
      // Kepala bulat
      ctx.fillStyle = '#c084fc';
      ctx.beginPath();
      ctx.ellipse(0, -r * 0.18, r * 1.02, r * 0.92, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.35)';
      ctx.beginPath(); ctx.ellipse(-r * 0.38, -r * 0.62, r * 0.36, r * 0.2, -0.5, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = 'rgba(126,34,206,0.4)';
      [[0.55, -0.72, 0.15], [0.8, -0.3, 0.11], [-0.78, -0.34, 0.12]].forEach(function (sp) {
        ctx.beginPath(); ctx.arc(r * sp[0], r * sp[1], r * sp[2], 0, Math.PI * 2); ctx.fill();
      });
      eyes(0, -r * 0.18, r * 0.21, r * 0.38);
      ctx.fillStyle = '#7e22ce';
      ctx.beginPath(); ctx.ellipse(0, r * 0.24, r * 0.14, r * 0.18, 0, 0, Math.PI * 2); ctx.fill();
      blush(-r * 0.66, r * 0.16, r * 0.19); blush(r * 0.66, r * 0.16, r * 0.19);
    } else if (c.type === 'kura') {
      var flap = Math.sin(time * 3.4 + c.phase) * 0.4;
      // Sirip/kaki
      ctx.fillStyle = '#22c55e';
      [[-0.62, 0.62, 0.7 + flap], [0.55, 0.66, 0.7 - flap], [-0.7, -0.5, -0.7 - flap]].forEach(function (fp) {
        ctx.save();
        ctx.translate(r * fp[0], r * fp[1]);
        ctx.rotate(fp[2]);
        ctx.beginPath(); ctx.ellipse(r * 0.34, 0, r * 0.42, r * 0.2, 0, 0, Math.PI * 2); ctx.fill();
        ctx.restore();
      });
      // Kepala
      ctx.fillStyle = '#4ade80';
      ctx.beginPath(); ctx.arc(r * 1.18, -r * 0.12, r * 0.42, 0, Math.PI * 2); ctx.fill();
      eyes(r * 1.3, -r * 0.26, r * 0.13, 0.001);
      ctx.strokeStyle = '#166534'; ctx.lineWidth = Math.max(1.6, r * 0.07);
      ctx.beginPath(); ctx.arc(r * 1.34, r * 0.02, r * 0.16, 0.1 * Math.PI, 0.7 * Math.PI); ctx.stroke();
      blush(r * 1.08, r * 0.12, r * 0.14);
      // Cangkang
      ctx.fillStyle = '#15803d';
      ctx.beginPath(); ctx.ellipse(0, 0, r * 1.12, r * 0.8, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#22c55e';
      ctx.beginPath(); ctx.ellipse(-r * 0.05, -r * 0.08, r * 0.88, r * 0.58, 0, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = 'rgba(20,83,45,0.55)';
      ctx.lineWidth = Math.max(1.8, r * 0.08);
      [[-0.42, -0.22, 0.3], [0.28, -0.3, 0.26], [-0.05, 0.24, 0.3], [0.55, 0.18, 0.2]].forEach(function (cell) {
        ctx.beginPath(); ctx.arc(r * cell[0], r * cell[1], r * cell[2], 0, Math.PI * 2); ctx.stroke();
      });
      ctx.fillStyle = 'rgba(255,255,255,0.3)';
      ctx.beginPath(); ctx.ellipse(-r * 0.4, -r * 0.44, r * 0.36, r * 0.16, -0.4, 0, Math.PI * 2); ctx.fill();
    } else if (c.type === 'kuda') {
      // Ekor melingkar
      ctx.strokeStyle = '#f59e0b';
      ctx.lineWidth = r * 0.34;
      ctx.beginPath();
      ctx.moveTo(-r * 0.1, r * 0.9);
      ctx.bezierCurveTo(r * 0.75, r * 1.25, r * 0.95, r * 0.45, r * 0.35, r * 0.5);
      ctx.stroke();
      // Sirip punggung bergetar
      ctx.fillStyle = 'rgba(251,191,36,0.75)';
      ctx.save();
      ctx.translate(-r * 0.52, -r * 0.1);
      ctx.rotate(Math.sin(time * 14 + c.phase) * 0.35);
      ctx.beginPath(); ctx.ellipse(-r * 0.3, 0, r * 0.42, r * 0.24, -0.5, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
      // Badan melengkung
      ctx.strokeStyle = '#fbbf24';
      ctx.lineWidth = r * 0.78;
      ctx.beginPath();
      ctx.moveTo(r * 0.28, -r * 0.95);
      ctx.bezierCurveTo(-r * 0.45, -r * 0.45, -r * 0.4, r * 0.35, -r * 0.08, r * 0.95);
      ctx.stroke();
      // Perut bergaris
      ctx.strokeStyle = 'rgba(180,83,9,0.5)';
      ctx.lineWidth = Math.max(1.6, r * 0.1);
      [-0.45, -0.05, 0.35, 0.7].forEach(function (yy) {
        ctx.beginPath();
        ctx.moveTo(-r * 0.42, r * yy);
        ctx.quadraticCurveTo(r * 0.05, r * (yy + 0.14), r * 0.22, r * yy);
        ctx.stroke();
      });
      // Kepala + moncong tabung
      ctx.fillStyle = '#fbbf24';
      ctx.beginPath(); ctx.arc(r * 0.42, -r * 1.02, r * 0.44, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#f59e0b';
      ctx.lineWidth = r * 0.3;
      ctx.beginPath();
      ctx.moveTo(r * 0.72, -r * 0.94);
      ctx.lineTo(r * 1.28, -r * 0.86);
      ctx.stroke();
      // Mahkota kecil
      ctx.fillStyle = '#f59e0b';
      [-0.18, 0.05, 0.28].forEach(function (off) {
        ctx.beginPath();
        ctx.moveTo(r * (0.42 + off) - r * 0.1, -r * 1.36);
        ctx.lineTo(r * (0.42 + off), -r * 1.66);
        ctx.lineTo(r * (0.42 + off) + r * 0.1, -r * 1.36);
        ctx.closePath(); ctx.fill();
      });
      eyes(r * 0.52, -r * 1.12, r * 0.15, 0.001);
      blush(r * 0.3, -r * 0.78, r * 0.15);
    } else if (c.type === 'kepiting') {
      var step = Math.sin(time * 7 + c.phase);
      // Kaki
      ctx.strokeStyle = '#dc2626';
      ctx.lineWidth = r * 0.16;
      [-1, 1].forEach(function (side) {
        for (var li = 0; li < 3; li++) {
          var lx = side * r * (0.55 + li * 0.22);
          ctx.beginPath();
          ctx.moveTo(lx, r * 0.4);
          ctx.quadraticCurveTo(
            lx + side * r * 0.4, r * 0.55 + (li % 2 ? step : -step) * r * 0.1,
            lx + side * r * 0.55, r * 0.95
          );
          ctx.stroke();
        }
      });
      // Capit besar
      [-1, 1].forEach(function (side) {
        var wave = Math.sin(time * 3 + c.phase + side) * r * 0.1;
        ctx.strokeStyle = '#ef4444';
        ctx.lineWidth = r * 0.26;
        ctx.beginPath();
        ctx.moveTo(side * r * 0.8, -r * 0.1);
        ctx.quadraticCurveTo(side * r * 1.3, -r * 0.4, side * r * 1.42, -r * 0.72 + wave);
        ctx.stroke();
        ctx.fillStyle = '#f87171';
        ctx.beginPath(); ctx.arc(side * r * 1.46, -r * 0.84 + wave, r * 0.42, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.arc(side * r * 1.72, -r * 1.08 + wave, r * 0.26, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = 'rgba(127,29,29,0.55)';
        ctx.lineWidth = Math.max(1.6, r * 0.08);
        ctx.beginPath();
        ctx.moveTo(side * r * 1.5, -r * 0.84 + wave);
        ctx.lineTo(side * r * 1.92, -r * 0.92 + wave);
        ctx.stroke();
      });
      // Badan lebar
      ctx.fillStyle = '#ef4444';
      ctx.beginPath(); ctx.ellipse(0, 0, r * 1.12, r * 0.72, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.3)';
      ctx.beginPath(); ctx.ellipse(-r * 0.35, -r * 0.34, r * 0.42, r * 0.18, -0.35, 0, Math.PI * 2); ctx.fill();
      // Tangkai mata
      ctx.strokeStyle = '#b91c1c';
      ctx.lineWidth = r * 0.13;
      [-0.3, 0.3].forEach(function (off) {
        ctx.beginPath();
        ctx.moveTo(r * off, -r * 0.55);
        ctx.lineTo(r * off * 1.25, -r * 0.95);
        ctx.stroke();
      });
      eyes(0, -r * 1.02, r * 0.19, r * 0.38);
      ctx.strokeStyle = '#7f1d1d'; ctx.lineWidth = Math.max(1.6, r * 0.08);
      ctx.beginPath(); ctx.arc(0, r * 0.08, r * 0.24, 0.15 * Math.PI, 0.85 * Math.PI); ctx.stroke();
      blush(-r * 0.62, r * 0.14, r * 0.18); blush(r * 0.62, r * 0.14, r * 0.18);
    } else if (c.type === 'cumi') {
      // Tentakel menjuntai ke belakang
      ctx.strokeStyle = '#14b8a6';
      for (var si = -2; si <= 2; si++) {
        ctx.lineWidth = r * 0.17;
        ctx.beginPath();
        ctx.moveTo(-r * 0.55, si * r * 0.2);
        ctx.bezierCurveTo(
          -r * 1.05, si * r * 0.3 + Math.sin(time * 4 + c.phase + si) * r * 0.18,
          -r * 1.4, si * r * 0.36 - Math.sin(time * 4 + c.phase + si) * r * 0.18,
          -r * 1.72, si * r * 0.42 + Math.sin(time * 4.6 + c.phase + si * 1.2) * r * 0.22
        );
        ctx.stroke();
      }
      // Sirip di ujung mantel
      ctx.fillStyle = '#2dd4bf';
      [-1, 1].forEach(function (side) {
        ctx.beginPath();
        ctx.moveTo(r * 0.55, side * r * 0.3);
        ctx.quadraticCurveTo(r * 1.25, side * r * 0.95, r * 1.5, side * r * 0.55);
        ctx.quadraticCurveTo(r * 1.05, side * r * 0.28, r * 0.55, side * r * 0.3);
        ctx.fill();
      });
      // Mantel runcing ke depan
      ctx.fillStyle = '#5eead4';
      ctx.beginPath();
      ctx.moveTo(-r * 0.72, 0);
      ctx.quadraticCurveTo(-r * 0.2, -r * 0.72, r * 0.75, -r * 0.42);
      ctx.quadraticCurveTo(r * 1.5, -r * 0.1, r * 1.62, 0);
      ctx.quadraticCurveTo(r * 1.5, r * 0.1, r * 0.75, r * 0.42);
      ctx.quadraticCurveTo(-r * 0.2, r * 0.72, -r * 0.72, 0);
      ctx.fill();
      ctx.fillStyle = 'rgba(13,148,136,0.45)';
      [[0.15, -0.3, 0.14], [0.55, 0.18, 0.11], [-0.25, 0.22, 0.12]].forEach(function (sp) {
        ctx.beginPath(); ctx.arc(r * sp[0], r * sp[1], r * sp[2], 0, Math.PI * 2); ctx.fill();
      });
      eyes(-r * 0.28, -r * 0.12, r * 0.2, r * 0.001);
      ctx.strokeStyle = '#115e59'; ctx.lineWidth = Math.max(1.6, r * 0.08);
      ctx.beginPath(); ctx.arc(-r * 0.28, r * 0.18, r * 0.15, 0.15 * Math.PI, 0.85 * Math.PI); ctx.stroke();
      blush(-r * 0.55, r * 0.14, r * 0.16);
    } else if (c.type === 'bintang') {
      // Bintang laut oranye melayang sambil berputar pelan.
      ctx.save();
      ctx.rotate(Math.sin(time * 0.9 + c.phase) * 0.35);
      ctx.fillStyle = '#fb923c';
      ctx.strokeStyle = '#ea580c';
      ctx.lineWidth = Math.max(2, r * 0.1);
      ctx.lineJoin = 'round';
      ctx.beginPath();
      for (var bi = 0; bi < 10; bi++) {
        var ba = -Math.PI / 2 + bi * Math.PI / 5;
        var brad = bi % 2 === 0 ? r * 1.18 : r * 0.6;
        var bx = Math.cos(ba) * brad, by = Math.sin(ba) * brad;
        if (bi === 0) ctx.moveTo(bx, by); else ctx.lineTo(bx, by);
      }
      ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.fillStyle = 'rgba(255,237,213,0.85)';
      [[0, -0.78], [-0.72, -0.22], [0.72, -0.22], [-0.45, 0.62], [0.45, 0.62]].forEach(function (sp) {
        ctx.beginPath(); ctx.arc(r * sp[0], r * sp[1], r * 0.11, 0, Math.PI * 2); ctx.fill();
      });
      ctx.restore();
      eyes(0, -r * 0.12, r * 0.17, r * 0.3);
      ctx.strokeStyle = '#9a3412'; ctx.lineWidth = Math.max(1.6, r * 0.08);
      ctx.beginPath(); ctx.arc(0, r * 0.12, r * 0.17, 0.15 * Math.PI, 0.85 * Math.PI); ctx.stroke();
      blush(-r * 0.48, r * 0.14, r * 0.16); blush(r * 0.48, r * 0.14, r * 0.16);
    } else if (c.type === 'buntal') {
      // Ikan buntal hijau berduri pendek, badannya mengembang pelan.
      var puff = 1 + Math.sin(time * 2.4 + c.phase) * 0.05;
      ctx.save();
      ctx.scale(puff, puff);
      ctx.fillStyle = '#84cc16';
      for (var pi = 0; pi < 12; pi++) {
        var pa = pi * Math.PI / 6 + 0.26;
        var px = Math.cos(pa) * r * 0.94, py = Math.sin(pa) * r * 0.94;
        ctx.save();
        ctx.translate(px, py);
        ctx.rotate(pa);
        ctx.beginPath();
        ctx.moveTo(0, -r * 0.13);
        ctx.lineTo(r * 0.34, 0);
        ctx.lineTo(0, r * 0.13);
        ctx.closePath(); ctx.fill();
        ctx.restore();
      }
      ctx.fillStyle = '#a3e635';
      ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#ecfccb';
      ctx.beginPath(); ctx.ellipse(r * 0.12, r * 0.48, r * 0.68, r * 0.42, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = 'rgba(77,124,15,0.45)';
      [[-0.5, -0.42, 0.14], [-0.12, -0.68, 0.11], [0.42, -0.55, 0.12], [-0.68, 0.05, 0.1]].forEach(function (sp) {
        ctx.beginPath(); ctx.arc(r * sp[0], r * sp[1], r * sp[2], 0, Math.PI * 2); ctx.fill();
      });
      // Sirip samping mengepak
      ctx.fillStyle = 'rgba(132,204,22,0.85)';
      ctx.save();
      ctx.translate(-r * 0.25, r * 0.25);
      ctx.rotate(0.5 + Math.sin(time * 9 + c.phase) * 0.4);
      ctx.beginPath(); ctx.ellipse(0, r * 0.3, r * 0.18, r * 0.36, 0.3, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
      ctx.restore();
      eyes(r * 0.3, -r * 0.28, r * 0.18, r * 0.3);
      // Bibir mungil di depan
      ctx.strokeStyle = '#4d7c0f'; ctx.lineWidth = Math.max(2, r * 0.1);
      ctx.beginPath(); ctx.arc(r * 0.88, r * 0.16, r * 0.14, 0, Math.PI * 2); ctx.stroke();
      blush(r * 0.05, r * 0.12, r * 0.17);
    } else if (c.type === 'belut') {
      // Belut biru berenang meliuk-liuk.
      var wavePts = [];
      for (var wi = 0; wi < 6; wi++) {
        wavePts.push({
          x: r * (-1.75 + wi * 0.55),
          y: Math.sin(time * 5 + c.phase + wi * 1.15) * r * 0.24
        });
      }
      // Sirip punggung tipis mengikuti liukan badan
      ctx.strokeStyle = 'rgba(147,197,253,0.75)';
      ctx.lineWidth = r * 0.2;
      ctx.lineJoin = 'round';
      ctx.beginPath();
      wavePts.forEach(function (pt, idx) {
        if (idx === 0) ctx.moveTo(pt.x, pt.y - r * 0.3);
        else ctx.lineTo(pt.x, pt.y - r * 0.3);
      });
      ctx.stroke();
      // Badan panjang
      ctx.strokeStyle = '#3b82f6';
      ctx.lineWidth = r * 0.54;
      ctx.beginPath();
      wavePts.forEach(function (pt, idx) {
        if (idx === 0) ctx.moveTo(pt.x, pt.y);
        else ctx.lineTo(pt.x, pt.y);
      });
      ctx.stroke();
      ctx.strokeStyle = 'rgba(219,234,254,0.8)';
      ctx.lineWidth = r * 0.18;
      ctx.beginPath();
      wavePts.forEach(function (pt, idx) {
        if (idx === 0) ctx.moveTo(pt.x, pt.y + r * 0.16);
        else ctx.lineTo(pt.x, pt.y + r * 0.16);
      });
      ctx.stroke();
      // Kepala
      var headPt = wavePts[wavePts.length - 1];
      ctx.fillStyle = '#60a5fa';
      ctx.beginPath();
      ctx.ellipse(headPt.x + r * 0.18, headPt.y, r * 0.54, r * 0.4, 0, 0, Math.PI * 2);
      ctx.fill();
      eyes(headPt.x + r * 0.34, headPt.y - r * 0.16, r * 0.15, 0.001);
      ctx.strokeStyle = '#1e40af'; ctx.lineWidth = Math.max(1.6, r * 0.08);
      ctx.beginPath();
      ctx.arc(headPt.x + r * 0.48, headPt.y + r * 0.1, r * 0.17, 0.1 * Math.PI, 0.75 * Math.PI);
      ctx.stroke();
      blush(headPt.x + r * 0.05, headPt.y + r * 0.18, r * 0.14);
    } else if (c.type === 'lobster') {
      var stepL = Math.sin(time * 7 + c.phase);
      // Kaki kecil di bawah badan
      ctx.strokeStyle = '#b91c1c';
      ctx.lineWidth = r * 0.14;
      for (var li2 = 0; li2 < 3; li2++) {
        var lx2 = r * (-0.35 + li2 * 0.42);
        ctx.beginPath();
        ctx.moveTo(lx2, r * 0.42);
        ctx.quadraticCurveTo(lx2 + r * 0.18, r * 0.72, lx2 + r * 0.05 + (li2 % 2 ? stepL : -stepL) * r * 0.12, r * 0.95);
        ctx.stroke();
      }
      // Ekor bersegmen di belakang
      ctx.fillStyle = '#ef4444';
      for (var ti2 = 0; ti2 < 3; ti2++) {
        ctx.beginPath();
        ctx.ellipse(r * (-0.95 - ti2 * 0.34), r * (0.08 + ti2 * 0.1), r * (0.34 - ti2 * 0.05), r * (0.42 - ti2 * 0.06), 0.35, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.beginPath();
      ctx.ellipse(-r * 2.0, r * 0.42, r * 0.34, r * 0.2, 0.7, 0, Math.PI * 2);
      ctx.fill();
      // Antena panjang melengkung ke depan
      ctx.strokeStyle = '#991b1b';
      ctx.lineWidth = Math.max(1.8, r * 0.09);
      [-1, 1].forEach(function (side) {
        ctx.beginPath();
        ctx.moveTo(r * 0.95, -r * 0.3);
        ctx.bezierCurveTo(
          r * 1.6, -r * (0.75 + side * 0.18),
          r * 2.15, -r * (0.55 + side * 0.3) + Math.sin(time * 3 + c.phase + side) * r * 0.08,
          r * 2.5, -r * (0.25 + side * 0.34)
        );
        ctx.stroke();
      });
      // Badan utama
      ctx.fillStyle = '#dc2626';
      ctx.beginPath(); ctx.ellipse(0, 0, r * 1.08, r * 0.6, -0.08, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = 'rgba(127,29,29,0.5)';
      ctx.lineWidth = Math.max(1.6, r * 0.08);
      [-0.45, -0.05, 0.35].forEach(function (off) {
        ctx.beginPath();
        ctx.moveTo(r * off, -r * 0.52);
        ctx.quadraticCurveTo(r * (off + 0.14), 0, r * off, r * 0.52);
        ctx.stroke();
      });
      ctx.fillStyle = 'rgba(255,255,255,0.3)';
      ctx.beginPath(); ctx.ellipse(-r * 0.3, -r * 0.34, r * 0.42, r * 0.16, -0.3, 0, Math.PI * 2); ctx.fill();
      // Capit besar di depan
      [[1.32, -0.62, 0.46], [1.2, 0.42, 0.38]].forEach(function (claw, idx) {
        var waveC = Math.sin(time * 3.2 + c.phase + idx * 2) * r * 0.07;
        ctx.strokeStyle = '#b91c1c';
        ctx.lineWidth = r * 0.26;
        ctx.beginPath();
        ctx.moveTo(r * 0.8, r * (idx === 0 ? -0.25 : 0.3));
        ctx.quadraticCurveTo(r * 1.05, r * claw[1] * 0.7, r * claw[0], r * claw[1] + waveC);
        ctx.stroke();
        ctx.fillStyle = '#ef4444';
        ctx.beginPath(); ctx.arc(r * claw[0], r * claw[1] + waveC, r * claw[2], 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = 'rgba(127,29,29,0.6)';
        ctx.lineWidth = Math.max(1.8, r * 0.09);
        ctx.beginPath();
        ctx.moveTo(r * claw[0], r * claw[1] + waveC);
        ctx.lineTo(r * (claw[0] + claw[2] * 0.95), r * claw[1] + waveC - r * 0.08);
        ctx.stroke();
      });
      // Mata bertangkai + senyum
      ctx.strokeStyle = '#991b1b';
      ctx.lineWidth = r * 0.12;
      ctx.beginPath();
      ctx.moveTo(r * 0.78, -r * 0.42);
      ctx.lineTo(r * 0.92, -r * 0.78);
      ctx.stroke();
      eyes(r * 0.95, -r * 0.86, r * 0.17, 0.001);
      ctx.strokeStyle = '#7f1d1d'; ctx.lineWidth = Math.max(1.6, r * 0.08);
      ctx.beginPath(); ctx.arc(r * 0.82, r * 0.05, r * 0.18, 0.1 * Math.PI, 0.75 * Math.PI); ctx.stroke();
      blush(r * 0.55, r * 0.18, r * 0.15);
    } else if (c.type === 'pari') {
      var wing = Math.sin(time * 3 + c.phase) * r * 0.34;
      // Ekor panjang
      ctx.strokeStyle = '#60a5fa';
      ctx.lineWidth = r * 0.13;
      ctx.beginPath();
      ctx.moveTo(-r * 0.9, 0);
      ctx.bezierCurveTo(-r * 1.7, Math.sin(time * 2.4 + c.phase) * r * 0.3,
        -r * 2.3, -Math.sin(time * 2.4 + c.phase) * r * 0.3, -r * 2.9, Math.sin(time * 2 + c.phase) * r * 0.36);
      ctx.stroke();
      // Sayap lebar mengepak
      ctx.fillStyle = '#93c5fd';
      ctx.beginPath();
      ctx.moveTo(r * 1.25, 0);
      ctx.quadraticCurveTo(r * 0.35, -r * 1.25 - wing, -r * 0.55, -r * 1.55 - wing);
      ctx.quadraticCurveTo(-r * 0.95, -r * 0.55, -r * 1.05, 0);
      ctx.quadraticCurveTo(-r * 0.95, r * 0.55, -r * 0.55, r * 1.55 + wing);
      ctx.quadraticCurveTo(r * 0.35, r * 1.25 + wing, r * 1.25, 0);
      ctx.fill();
      ctx.fillStyle = '#bfdbfe';
      ctx.beginPath(); ctx.ellipse(r * 0.12, 0, r * 0.78, r * 0.5, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = 'rgba(37,99,235,0.4)';
      [[-0.25, -0.75, 0.13], [0.05, 0.8, 0.12], [-0.5, 0.45, 0.1], [0.3, -0.55, 0.1]].forEach(function (sp) {
        ctx.beginPath(); ctx.arc(r * sp[0], r * sp[1] + (sp[1] < 0 ? -wing * 0.4 : wing * 0.4), r * sp[2], 0, Math.PI * 2); ctx.fill();
      });
      eyes(r * 0.78, -r * 0.16, r * 0.15, r * 0.001);
      ctx.strokeStyle = '#1e40af'; ctx.lineWidth = Math.max(1.6, r * 0.07);
      ctx.beginPath(); ctx.arc(r * 0.92, r * 0.12, r * 0.18, 0.1 * Math.PI, 0.75 * Math.PI); ctx.stroke();
      blush(r * 0.6, r * 0.22, r * 0.15);
    }
    try { ctx.filter = 'none'; } catch (e) {}
    ctx.restore();

    // Label nama karakter
    ctx.save();
    ctx.font = '900 11px ui-rounded, "Trebuchet MS", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.lineWidth = 3.5;
    ctx.strokeStyle = 'rgba(3,60,100,0.6)';
    var labelY = c.y - r * (c.type === 'kuda' ? 2.0 : 1.55);
    ctx.strokeText(c.name, c.x, labelY);
    ctx.fillStyle = c.variant ? c.variant.label : '#fff';
    ctx.fillText(c.name, c.x, labelY);
    ctx.restore();
  }

  var DAY_STOPS = [[76, 195, 247], [14, 165, 233], [3, 105, 161], [7, 89, 133]];
  var NIGHT_STOPS = [[30, 58, 138], [23, 37, 84], [11, 30, 75], [5, 15, 46]];
  var STOP_POS = [0, 0.35, 0.75, 1];

  function drawBackground() {
    // Gradien latar & pasir di-cache dan hanya dibuat ulang saat fase
    // siang-malam berubah terasa atau ukuran layar berubah, bukan
    // dibuat baru di setiap frame.
    var gradKey = Math.round(nightAmount * 40) + ':' + H;
    if (gradKey !== bgGradKey) {
      bgGradKey = gradKey;
      bgGradCache = ctx.createLinearGradient(0, 0, 0, H);
      for (var gi = 0; gi < 4; gi++) {
        bgGradCache.addColorStop(STOP_POS[gi], mixRgb(DAY_STOPS[gi], NIGHT_STOPS[gi], nightAmount));
      }
      sandGradCache = ctx.createLinearGradient(0, H - sandH, 0, H);
      sandGradCache.addColorStop(0, mixRgb([253, 230, 138], [180, 130, 70], nightAmount));
      sandGradCache.addColorStop(1, mixRgb([245, 158, 11], [110, 72, 20], nightAmount));
    }
    ctx.fillStyle = bgGradCache;
    ctx.fillRect(0, 0, W, H);

    // Sinar matahari memudar saat malam, diganti cahaya bulan yang pucat.
    ctx.save();
    for (var i = 0; i < 5; i++) {
      var sway = reducedMotion ? 0 : Math.sin(time * 0.35 + i * 1.7) * 26;
      var x0 = (W / 5) * i + W * 0.04 + sway;
      if (nightAmount < 0.98) {
        ctx.globalAlpha = (reducedMotion ? 0.1 : 0.13) * (1 - nightAmount);
        ctx.fillStyle = '#fef9c3';
        ctx.beginPath();
        ctx.moveTo(x0, -10);
        ctx.lineTo(x0 + W * 0.07, -10);
        ctx.lineTo(x0 + W * 0.16, H * 0.72);
        ctx.lineTo(x0 + W * 0.02, H * 0.72);
        ctx.closePath(); ctx.fill();
      }
      if (nightAmount > 0.02) {
        ctx.globalAlpha = 0.09 * nightAmount;
        ctx.fillStyle = '#bfdbfe';
        ctx.beginPath();
        ctx.moveTo(x0 + W * 0.05, -10);
        ctx.lineTo(x0 + W * 0.1, -10);
        ctx.lineTo(x0 + W * 0.02, H * 0.66);
        ctx.lineTo(x0 - W * 0.04, H * 0.66);
        ctx.closePath(); ctx.fill();
      }
    }
    ctx.restore();

    // Siluet bukit jauh
    ctx.fillStyle = mixRgba([7, 89, 133], [2, 10, 36], nightAmount, 0.45);
    ctx.beginPath();
    ctx.moveTo(0, H - sandH);
    for (var hx = 0; hx <= W; hx += 40) {
      ctx.lineTo(hx, H - sandH - 26 - Math.sin(hx * 0.008 + 2) * 30 - Math.sin(hx * 0.02) * 12);
    }
    ctx.lineTo(W, H - sandH);
    ctx.closePath(); ctx.fill();

    // Pasir
    ctx.fillStyle = sandGradCache;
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
    ctx.shadowBlur = perfLevel === 0 ? 14 : 0;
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

  function drawNight() {
    if (nightAmount <= 0.01) return;
    ctx.save();
    // Bulan di pojok kanan atas
    var mx = W - 54, my = 54, mr = 23;
    ctx.globalAlpha = 0.22 * nightAmount;
    ctx.fillStyle = '#c7d2fe';
    ctx.beginPath(); ctx.arc(mx, my, mr * 1.8, 0, Math.PI * 2); ctx.fill();
    ctx.globalAlpha = nightAmount;
    ctx.fillStyle = '#e0e7ff';
    ctx.beginPath(); ctx.arc(mx, my, mr, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(148,163,184,0.55)';
    [[-7, -4, 5], [6, 6, 4], [9, -8, 3]].forEach(function (cr) {
      ctx.beginPath(); ctx.arc(mx + cr[0], my + cr[1], cr[2], 0, Math.PI * 2); ctx.fill();
    });
    // Plankton berkilau di dalam air malam
    sparkles.forEach(function (sp, spIdx) {
      if (perfLevel === 2 && spIdx % 2) return;
      var tw = reducedMotion ? 0.6 : 0.5 + 0.5 * Math.sin(time * 2.2 + sp.phase);
      ctx.globalAlpha = nightAmount * (0.18 + 0.55 * tw);
      ctx.fillStyle = sp.phase > 3.1 ? '#ffffff' : '#a5f3fc';
      ctx.beginPath(); ctx.arc(sp.x, sp.y, sp.r, 0, Math.PI * 2); ctx.fill();
    });
    ctx.restore();
  }

  function draw() {
    ctx.save();
    if (shake > 0) ctx.translate(rand(-shake, shake) * 0.5, rand(-shake, shake) * 0.5);
    drawBackground();
    if (nightAmount > 0.01) {
      ctx.fillStyle = 'rgba(2,6,38,' + (0.2 * nightAmount) + ')';
      ctx.fillRect(-30, -30, W + 60, H + 60);
    }
    drawNight();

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
      var edibleShark = f.isShark && state === 'playing' && f.r < player.r * 0.92;
      var near = Math.hypot(f.x - player.x, f.y - player.y) < 240;
      drawFish(f.x, f.y, f.r, f.dir, Math.sin(time * f.wobbleSpeed + f.phase) * 0.08 * f.dir,
        f.style, f.tail, {
          angry: f.r > player.r * 1.08,
          mouthOpen: danger && near,
          glow: (danger && near) || edibleShark,
          glowColor: edibleShark ? '#facc15' : '#ef4444',
          blush: f.r < player.r * 0.92 && !f.isShark
        });
      if (edibleShark) {
        ctx.save();
        ctx.font = '900 13px ui-rounded, "Trebuchet MS", system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.lineWidth = 4;
        ctx.strokeStyle = 'rgba(3,60,100,0.65)';
        ctx.strokeText('HIU +150', f.x, f.y - f.r - 12);
        ctx.fillStyle = '#fde047';
        ctx.fillText('HIU +150', f.x, f.y - f.r - 12);
        ctx.restore();
      }
    });

    creatures.forEach(drawCreature);
    ducks.forEach(drawDuck);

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
    var rawDt = (ts - lastTs) / 1000;
    var dt = Math.min(rawDt, 0.05);
    lastTs = ts;
    // Pantau beban frame asli. Kalau rata-ratanya berat (>24ms) selama
    // dua pemeriksaan beruntun, turunkan kualitas gambar satu tingkat
    // supaya permainan tetap responsif, terutama di level atas.
    if (rawDt > 0 && rawDt < 0.25) {
      frameMsEma += (rawDt * 1000 - frameMsEma) * 0.05;
      perfCheckTimer += rawDt;
      if (perfCheckTimer >= 2) {
        perfCheckTimer = 0;
        if (frameMsEma > 24 && perfLevel < 2) {
          slowChecks++;
          if (slowChecks >= 2) {
            perfLevel++;
            slowChecks = 0;
            applyPerfDpr();
          }
        } else {
          slowChecks = 0;
        }
      }
    }
    if (dt > 0) update(dt);
    draw();
  }

  window.addEventListener('resize', function () { resize(); checkOrientation(); });
  window.addEventListener('orientationchange', function () {
    setTimeout(function () { resize(); checkOrientation(); }, 120);
  });

  resize();
  resetWorld();
  player.x = W * 0.5; player.y = H * 0.46; player.invuln = 0;
  updateHUD();
  requestAnimationFrame(frame);
})();
