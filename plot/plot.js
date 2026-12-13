/* plot: the hidden seventh room. Plant on the ground, watch it branch and flower,
   move (or tilt the phone) to make wind. Each flower rings once when it opens. */
(function () {
  var R = Room.mount({
    name: 'plot', hint: 'click the ground to plant · move to make wind · space plants at random',
    touchHint: 'tap to plant · tilt the phone for wind',
    actions: [
      { id: 'clear', label: 'clear', fn: function () { plants = []; } },
      { id: 'save', label: 'save', fn: function () { Room.postcard(R.canvas, 'plot'); } }
    ]
  });
  var ctx = R.ctx, S = R.stage;
  if (Room.useTilt) Room.useTilt();
  if (Room.onShake) Room.onShake(function () { plants = []; });

  var plants = [], t = 0, wind = 0, lastX = null, touched = false;
  var GROW = 4.5; /* seconds from seed to flower */

  /* the bar's hairline is the ground */
  function ground() { return S.playH; }

  function plant(x) {
    touched = true;
    if (plants.length >= 28) plants.shift();
    plants.push({
      x: Math.max(12, Math.min(S.w - 12, x)), born: t, seed: Math.random() * 1000,
      depth: 5 + ((Math.random() * 3) | 0), len: Math.max(22, Math.min(S.playH, S.w * 1.1) * Room.rand(0.075, 0.12)),
      spread: Room.rand(0.28, 0.62), shrink: Room.rand(0.68, 0.8), lean: Room.rand(-0.18, 0.18),
      kind: (Math.random() * 3) | 0, rang: false
    });
  }

  function rnd(p, id) { var n = Math.sin(p.seed * 91.7 + id * 12.9898) * 43758.5453; return n - Math.floor(n); }

  /* ---------- sound: one soft bell per flowering plant ---------- */
  var ac = null, out = null;
  function wake() {
    if (ac) { if (ac.state === 'suspended') ac.resume(); return; }
    var AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
    ac = new AC(); out = ac.createGain(); out.gain.value = 0.35; out.connect(ac.destination);
  }
  var SCALE = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21];
  function ring(x) {
    if (!ac || ac.state !== 'running') return;
    var deg = SCALE[Math.min(SCALE.length - 1, Math.floor(x / S.w * SCALE.length))];
    var f = 440 * Math.pow(2, (72 + deg - 69) / 12), now = ac.currentTime;
    [1, 2.76].forEach(function (m, j) {
      var o = ac.createOscillator(), g = ac.createGain();
      o.type = 'sine'; o.frequency.value = f * m;
      g.gain.setValueAtTime(0.0001, now);
      g.gain.exponentialRampToValueAtTime(j ? 0.05 : 0.16, now + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, now + (j ? 0.8 : 2.4));
      o.connect(g); g.connect(out); o.start(now); o.stop(now + 2.5);
    });
  }

  Room.pointer(R.canvas, {
    down: function (x) { wake(); plant(x); },
    move: function (x) { if (lastX != null) wind += (x - lastX) * 0.004; lastX = x; },
    leave: function () { lastX = null; }
  });
  window.addEventListener('keydown', function (e) {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.key === ' ') { wake(); plant(Room.rand(0.08, 0.92) * S.w); e.preventDefault(); }
    if ((e.key || '').toLowerCase() === 'c') plants = [];
  });

  setTimeout(function () {
    if (touched) return;
    plant(S.w * 0.3); plant(S.w * 0.52); plant(S.w * 0.71);
    plants.forEach(function (p) { p.rang = true; }); /* the starter plants stay quiet */
  }, 500);

  var ink, segs;
  function branch(p, x, y, ang, len, d, id, g) {
    var prog = Math.max(0, Math.min(1, g * p.depth - d));
    if (prog <= 0) return;
    var sway = (wind + Math.sin(t * 1.1 + p.seed + d * 0.7) * 0.05) * (d + 1) * 0.05;
    var a = ang + sway, L = len * prog;
    var x2 = x + Math.sin(a) * L, y2 = y - Math.cos(a) * L;
    ctx.lineWidth = Math.max(0.6, 1.5 - d * 0.16);
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x2, y2); ctx.stroke();
    segs++;
    if (d + 1 >= p.depth) {
      if (prog >= 1) {
        var r = 2.2 + rnd(p, id) * 2;
        ctx.beginPath(); ctx.arc(x2, y2, r, 0, 6.2832);
        if (p.kind === 0) ctx.fill(); else ctx.stroke();
        if (p.kind === 2 && rnd(p, id + 5) < 0.3) { ctx.beginPath(); ctx.arc(x2, y2, r * 2.1, 0, 6.2832); ctx.stroke(); }
      }
      return;
    }
    var n = rnd(p, id) < 0.25 ? 3 : 2;
    for (var k = 0; k < n; k++) {
      var off = n === 2 ? (k ? 1 : -1) : (k - 1);
      var na = a + off * p.spread * (0.7 + rnd(p, id * 3 + k + 1) * 0.6);
      var nl = len * p.shrink * (0.8 + rnd(p, id * 7 + k) * 0.4);
      branch(p, x2, y2, na, nl, d + 1, id * 3 + k + 1, g);
    }
  }

  Room.loop(function (dt) {
    t += dt;
    var target = Room.tilt.live ? Room.tilt.x * 0.9 : Math.sin(t * 0.25) * 0.15;
    wind += (target - wind) * 0.02;
    wind = Math.max(-1.6, Math.min(1.6, wind));

    var bg = Room.bgRGB(); ink = Room.inkRGB();
    ctx.fillStyle = Room.rgb(bg); ctx.fillRect(0, 0, S.w, S.h);
    var gy = ground();

    ctx.strokeStyle = Room.rgb(ink, 0.85); ctx.fillStyle = Room.rgb(ink, 0.85);
    ctx.lineCap = 'round';
    segs = 0;
    plants.forEach(function (p) {
      var g = Room.reduce ? 1 : Math.min(1, (t - p.born) / GROW);
      branch(p, p.x, gy, p.lean, p.len, 0, 0, g);
      if (g >= 1 && !p.rang) { p.rang = true; ring(p.x); }
    });

    if (!plants.length) {
      ctx.fillStyle = Room.rgb(ink, 0.32); ctx.font = '15px "Helvetica Neue", Helvetica, Arial, sans-serif';
      ctx.textAlign = 'center'; ctx.fillText(Room.coarse ? 'tap to plant' : 'plant something', S.w / 2, gy - 60);
    }
  });
})();
