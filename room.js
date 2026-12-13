/* Shared room chrome: site header, full-bleed stage canvas, bottom bar, helpers.
   Needs sky.js loaded first. Every room is: Room.mount({...}) then draw into the stage. */
(function (global) {
  var HOME = 'https://deeeen.xyz/';

  function h(html) {
    var t = document.createElement('template');
    t.innerHTML = html.trim();
    return t.content.firstChild;
  }

  function parseColor(s) {
    s = (s || '').trim();
    var m = /^#([0-9a-f]{6})$/i.exec(s);
    if (m) { var n = parseInt(m[1], 16); return [n >> 16 & 255, n >> 8 & 255, n & 255]; }
    m = /^#([0-9a-f]{3})$/i.exec(s);
    if (m) return m[1].split('').map(function (c) { return parseInt(c + c, 16); });
    m = s.match(/\d+/g);
    return m ? m.slice(0, 3).map(Number) : [250, 250, 247];
  }

  var cbs = [];
  var stage = { canvas: null, ctx: null, w: 0, h: 0, dpr: 1, playH: 0 };

  function resize() {
    var c = stage.canvas;
    stage.dpr = Math.min(global.devicePixelRatio || 1, 2);
    stage.w = c.clientWidth;
    stage.h = c.clientHeight;
    var bh = stage.bar ? stage.bar.offsetHeight : 44;
    stage.barH = bh;
    stage.playH = Math.max(120, stage.h - bh);
    c.width = Math.round(stage.w * stage.dpr);
    c.height = Math.round(stage.h * stage.dpr);
    stage.ctx.setTransform(stage.dpr, 0, 0, stage.dpr, 0, 0);
    cbs.forEach(function (fn) { fn(stage); });
  }

  var Room = {
    stage: stage,
    reduce: global.matchMedia('(prefers-reduced-motion: reduce)').matches,

    inkRGB: function () { return Sky.ink().split(',').map(function (n) { return parseFloat(n); }); },
    bgRGB: function () { return parseColor(Sky.bg()); },
    mix: function (a, b, t) {
      return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
    },
    rgb: function (c, a) {
      return a == null
        ? 'rgb(' + (c[0] | 0) + ',' + (c[1] | 0) + ',' + (c[2] | 0) + ')'
        : 'rgba(' + (c[0] | 0) + ',' + (c[1] | 0) + ',' + (c[2] | 0) + ',' + a + ')';
    },

    onResize: function (fn) { cbs.push(fn); },

    /* ---------- the lobby remembers which rooms you've been in ---------- */
    VISITED_KEY: 'playground-visited',
    visited: function () {
      try { var v = JSON.parse(localStorage.getItem(Room.VISITED_KEY) || '[]'); return Array.isArray(v) ? v : []; }
      catch (e) { return []; }
    },
    markVisited: function (name) {
      var v = Room.visited();
      if (v.indexOf(name) < 0) { v.push(name); try { localStorage.setItem(Room.VISITED_KEY, JSON.stringify(v)); } catch (e) {} }
    },

    /* ---------- postcards ----------
       src: a canvas the size of the stage (device pixels), or a function returning one.
       Crops to the play area, frames it on paper with the room name, date and address,
       then shows it over the room with save / share / close. */
    postcard: function (src, name) {
      var c = typeof src === 'function' ? src() : src;
      var dpr = stage.dpr;
      var top = stage.header ? Math.ceil(stage.header.getBoundingClientRect().bottom) + 4 : 0;
      var bottom = stage.playH;
      var sx = 0, sy = top * dpr, sw = c.width, sh = Math.max(40, (bottom - top)) * dpr;

      var maxW = 1400, scale = Math.min(1, maxW / sw);
      var iw = Math.round(sw * scale), ih = Math.round(sh * scale);
      var pad = Math.round(Math.max(36, iw * 0.05)), capH = Math.round(pad * 2.1);
      var out = document.createElement('canvas');
      out.width = iw + pad * 2; out.height = ih + pad + capH;
      var o = out.getContext('2d');
      var css = getComputedStyle(document.documentElement);
      var paper = css.getPropertyValue('--paper').trim() || '#fafaf7';
      var ink = css.getPropertyValue('--ink').trim() || '#111111';
      var muted = css.getPropertyValue('--muted').trim() || '#8a8a85';
      var line = css.getPropertyValue('--line').trim() || 'rgba(0,0,0,.12)';
      o.fillStyle = paper; o.fillRect(0, 0, out.width, out.height);
      o.drawImage(c, sx, sy, sw, sh, pad, pad, iw, ih);
      o.strokeStyle = line; o.lineWidth = Math.max(1, Math.round(iw / 900));
      o.strokeRect(pad + 0.5, pad + 0.5, iw - 1, ih - 1);

      var fs = Math.round(pad * 0.5), sans = '"Helvetica Neue", Helvetica, Arial, sans-serif';
      var y1 = pad + ih + Math.round(pad * 0.95);
      o.textBaseline = 'alphabetic';
      o.fillStyle = ink; o.font = '500 ' + fs + 'px ' + sans; o.textAlign = 'left';
      o.fillText(name, pad, y1);
      var d = new Date(), M = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
      o.fillStyle = muted; o.font = '400 ' + fs + 'px ' + sans; o.textAlign = 'right';
      o.fillText(d.getDate() + ' ' + M[d.getMonth()] + ' ' + d.getFullYear(), pad + iw, y1);
      o.font = '400 ' + Math.round(fs * 0.72) + 'px ' + sans; o.textAlign = 'left';
      o.fillText('playground.deeeen.xyz', pad, y1 + Math.round(fs * 1.25));

      Room.showCard(out, name);
    },

    showCard: function (card, name) {
      var old = document.querySelector('.card-sheet'); if (old) old.remove();
      var sheet = h('<div class="card-sheet" role="dialog" aria-label="postcard"><div class="card-inner">' +
        '<img alt=""><div class="card-actions"><button type="button" data-a="save">save image</button>' +
        '<button type="button" data-a="share" hidden>share</button><span class="spacer"></span>' +
        '<button type="button" data-a="close">close</button></div></div></div>');
      var img = sheet.querySelector('img');
      img.alt = 'postcard from ' + name;
      img.src = card.toDataURL('image/png');
      var stamp = new Date().toISOString().slice(0, 10);
      var fname = 'playground-' + name + '-' + stamp + '.png';
      function close() { sheet.remove(); }
      sheet.addEventListener('pointerdown', function (e) { e.stopPropagation(); if (e.target === sheet) close(); });
      /* keep room shortcuts (space, letters) from firing behind the card */
      sheet.addEventListener('keydown', function (e) { e.stopPropagation(); if (e.key === 'Escape') close(); });
      sheet.querySelector('[data-a=close]').addEventListener('click', close);
      sheet.querySelector('[data-a=save]').addEventListener('click', function () { Room.savePNG(card, name, fname); });
      var shareBtn = sheet.querySelector('[data-a=share]');
      card.toBlob(function (blob) {
        if (!blob || !navigator.canShare) return;
        var file = new File([blob], fname, { type: 'image/png' });
        if (!navigator.canShare({ files: [file] })) return;
        shareBtn.hidden = false;
        shareBtn.addEventListener('click', function () {
          navigator.share({ files: [file], title: name + ' · playground', text: 'made in playground.deeeen.xyz' })['catch'](function () {});
        });
      });
      document.body.appendChild(sheet);
      sheet.querySelector('[data-a=close]').focus();
    },

    /* ---------- tilt and shake (phones) ----------
       Room.tilt.x: -1 (left) … 1 (right), Room.tilt.y: -1 (tipped away) … 1 (toward you). 0 on desktops. */
    tilt: { x: 0, y: 0, live: false },
    _shakes: [],
    onShake: function (fn) { Room._shakes.push(fn); Room._listenMotion(); },
    useTilt: function () { Room._listenMotion(); },
    _motionOn: false,
    _listenMotion: function () {
      if (Room._motionOn) return;
      Room._motionOn = true;
      if (!('DeviceOrientationEvent' in global)) return;
      function attach() {
        global.addEventListener('deviceorientation', function (e) {
          if (e.gamma == null || e.beta == null) return;
          var portrait = !global.screen.orientation || /portrait/.test(global.screen.orientation.type);
          var gx = portrait ? e.gamma : e.beta, gy = portrait ? e.beta - 40 : -e.gamma;
          if (global.screen.orientation && global.screen.orientation.angle === 270) gx = -gx;
          Room.tilt.x = Math.max(-1, Math.min(1, gx / 35));
          Room.tilt.y = Math.max(-1, Math.min(1, gy / 35));
          Room.tilt.live = true;
        });
        var lastShake = 0, prevMag = null;
        global.addEventListener('devicemotion', function (e) {
          var a = e.accelerationIncludingGravity; if (!a || a.x == null) return;
          var mag = Math.hypot(a.x, a.y, a.z);
          if (prevMag != null && Math.abs(mag - prevMag) > 18) {
            var now = Date.now();
            if (now - lastShake > 1200) { lastShake = now; Room._shakes.forEach(function (fn) { fn(); }); }
          }
          prevMag = mag;
        });
      }
      var D = global.DeviceOrientationEvent;
      if (typeof D.requestPermission === 'function') {
        /* iOS asks once, and only from a tap */
        var ask = function () {
          document.removeEventListener('pointerup', ask);
          D.requestPermission().then(function (r) { if (r === 'granted') attach(); })['catch'](function () {});
          if (global.DeviceMotionEvent && typeof DeviceMotionEvent.requestPermission === 'function') {
            DeviceMotionEvent.requestPermission()['catch'](function () {});
          }
        };
        document.addEventListener('pointerup', ask);
      } else {
        attach();
      }
    },


    /* o: { name, hint, actions: [{ id, label, title, fn(btn) }] } */
    mount: function (o) {
      document.title = o.name + ' · playground';
      Room.markVisited(o.name);
      var coarse = global.matchMedia('(pointer: coarse)').matches;
      if (coarse && o.touchHint) o.hint = o.touchHint;
      Room.coarse = coarse;

      var header = h(
        '<header class="site-header">' +
        '<h1 class="site-title"><a href="' + HOME + '">Deen’s Plot <span class="blink" aria-hidden="true"></span></a></h1>' +
        '<nav class="site-nav"><a href="' + HOME + '">Home</a>' +
        '<button type="button" id="theme-toggle" class="theme-toggle" aria-label="Toggle dark mode"></button></nav>' +
        '</header>');
      document.body.appendChild(header);
      stage.header = header;
      header.querySelector('#theme-toggle').addEventListener('click', Sky.toggleTheme);

      var canvas = h('<canvas id="stage" class="touch"></canvas>');
      document.body.appendChild(canvas);
      stage.canvas = canvas;
      stage.ctx = canvas.getContext('2d');

      document.body.classList.add('room');
      var bar = h('<div class="bar"><a class="back" href="/" aria-label="playground, all rooms"><span class="back-glyph" aria-hidden="true">\u2190</span><span class="back-text">\u2190 all rooms</span></a><span id="hint"></span><span class="spacer"></span></div>');
      document.body.appendChild(bar);
      stage.bar = bar;
      var hint = bar.querySelector('#hint');
      /* on phones the bar has no room for a sentence, so the hint floats above it and fades on first touch */
      var float = h('<div class="hint-float" aria-hidden="true"></div>');
      document.body.appendChild(float);
      function setHint(t) { hint.textContent = t || ''; float.textContent = t || ''; float.classList.remove('gone'); }
      setHint(o.hint);
      var fade = setTimeout(function () { float.classList.add('gone'); }, 7000);
      function hideHint() { clearTimeout(fade); float.classList.add('gone'); }
      document.addEventListener('pointerdown', hideHint, { once: true });
      document.addEventListener('keydown', hideHint, { once: true });

      var btns = {};
      (o.actions || []).forEach(function (a) {
        var b = document.createElement('button');
        b.type = 'button';
        b.id = a.id;
        b.textContent = a.label;
        if (a.title) b.title = a.title;
        b.addEventListener('click', function () { a.fn(b); });
        bar.appendChild(b);
        btns[a.id] = b;
      });

      global.addEventListener('resize', resize);
      resize();

      return {
        canvas: canvas, ctx: stage.ctx, stage: stage, btns: btns,
        hint: function (t) { setHint(t); clearTimeout(fade); fade = setTimeout(function () { float.classList.add('gone'); }, 5000); }
      };
    },

    /* unified pointer: down(x,y,e) move(x,y,isDown,e) up(x,y,e) */
    pointer: function (c, hd) {
      var downs = {};
      c.addEventListener('pointerdown', function (e) {
        try { c.setPointerCapture(e.pointerId); } catch (err) {}
        downs[e.pointerId] = true;
        if (hd.down) hd.down(e.clientX, e.clientY, e);
      });
      c.addEventListener('pointermove', function (e) {
        if (hd.move) hd.move(e.clientX, e.clientY, !!downs[e.pointerId], e);
      });
      function up(e) {
        if (!downs[e.pointerId]) return;
        delete downs[e.pointerId];
        if (hd.up) hd.up(e.clientX, e.clientY, e);
      }
      c.addEventListener('pointerup', up);
      c.addEventListener('pointercancel', up);
      c.addEventListener('pointerleave', function (e) { if (hd.leave) hd.leave(e); });
    },

    loop: function (fn) {
      var last = performance.now();
      (function tick(now) {
        var dt = Math.min(0.05, (now - last) / 1000);
        last = now;
        fn(dt, now);
        requestAnimationFrame(tick);
      })(last);
    },

    savePNG: function (canvas, name, fname) {
      canvas.toBlob(function (blob) {
        if (!blob) return;
        var url = URL.createObjectURL(blob);
        var a = document.createElement('a');
        var stamp = new Date().toISOString().slice(0, 16).replace(/[-:T]/g, '');
        a.href = url;
        a.download = fname || ('playground-' + name + '-' + stamp + '.png');
        document.body.appendChild(a); a.click(); a.remove();
        setTimeout(function () { URL.revokeObjectURL(url); }, 4000);
      });
    },

    rand: function (a, b) { return a + Math.random() * (b - a); }
  };

  global.Room = Room;
})(window);
