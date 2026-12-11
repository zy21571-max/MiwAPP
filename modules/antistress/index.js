(function () {
  var PPB = window.PPB;
  window.PPBModules = window.PPBModules || {};
  var PREF = "antistress_prefs_v1";
  var NOTES = [523.25, 587.33, 659.25, 783.99, 880];

  var life = 0;
  var raf = 0;
  var root = null;
  var canvas = null;
  var ctx = null;
  var stage = null;
  var readout = null;
  var mode = "bubbles";
  var prefs = { sound: true, vibrate: true };
  var view = { w: 300, h: 400, dpr: 1 };
  var ac = null;
  var noiseBuf = null;
  var washNodes = null;
  var drone = null;
  var vibAt = 0;
  var audioStarted = false;
  var scroller = null;
  var prevOverflow = "";
  var resizeObs = null;
  var timers = [];
  var activeId = null;
  var lastPoint = null;

  var bubbles = [];
  var bubbleParts = [];
  var shake = 0;
  var riseAt = 0;
  var sheetToken = 0;

  var picture = null;
  var dirt = null;
  var pictureIndex = 0;
  var splashes = [];
  var droplets = [];
  var sparkles = [];
  var clean = 0;
  var lastMeasure = 0;
  var wipe = null;
  var cleanUntil = 0;
  var washing = false;
  var fingerSpeed = 0;
  var lastMoveAt = 0;

  var particles = [];
  var stars = [];
  var hole = null;
  var ripple = null;
  var rings = [];
  var swallowAt = 0;
  var swallowBurst = 0;
  var chimeUntil = 0;
  var fit = { w: 0, h: 0 };

  function later(fn, ms) {
    var id = setTimeout(fn, ms);
    timers.push(id);
    return id;
  }

  function clearTimers() {
    timers.forEach(function (id) { clearTimeout(id); });
    timers = [];
  }

  function loadPrefs() {
    var data = PPB.storage.get(PREF, null);
    prefs = {
      sound: !data || data.sound !== false,
      vibrate: !data || data.vibrate !== false
    };
  }

  function savePrefs() {
    PPB.storage.set(PREF, { sound: prefs.sound, vibrate: prefs.vibrate });
  }

  function canHear() {
    if (!prefs.sound) return false;
    try {
      if (PPB.audio && PPB.audio.isMuted && PPB.audio.isMuted()) return false;
    } catch (err) {}
    return true;
  }

  function audioCtx() {
    if (ac) return ac;
    var AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    try { ac = new AC(); } catch (err) { ac = null; }
    return ac;
  }

  function resumeAudio() {
    var a = audioCtx();
    audioStarted = true;
    if (a && a.state === "suspended") {
      a.resume().catch(function () {});
    }
  }

  function ensureNoise() {
    var a = audioCtx();
    if (!a) return null;
    if (noiseBuf) return noiseBuf;
    var len = a.sampleRate;
    noiseBuf = a.createBuffer(1, len, a.sampleRate);
    var data = noiseBuf.getChannelData(0);
    for (var i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    return noiseBuf;
  }

  function buzz() {
    if (!prefs.vibrate) return;
    var now = performance.now();
    if (now - vibAt < 40) return;
    vibAt = now;
    try {
      if (navigator.vibrate) navigator.vibrate(12);
    } catch (err) {}
  }

  function popSound() {
    if (!canHear()) return;
    var a = audioCtx();
    var buf = ensureNoise();
    if (!a || !buf) return;
    var now = a.currentTime;
    var pitch = 0.85 + Math.random() * 0.3;
    var o = a.createOscillator();
    var g = a.createGain();
    o.type = "sine";
    o.frequency.setValueAtTime(750 * pitch, now);
    o.frequency.exponentialRampToValueAtTime(Math.max(40, 180 * pitch), now + 0.045);
    g.gain.setValueAtTime(0.08, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.045);
    o.connect(g);
    g.connect(a.destination);
    o.start(now);
    o.stop(now + 0.05);
    var src = a.createBufferSource();
    src.buffer = buf;
    var hp = a.createBiquadFilter();
    hp.type = "highpass";
    hp.frequency.value = 1400;
    var ng = a.createGain();
    ng.gain.setValueAtTime(0.05, now);
    ng.gain.exponentialRampToValueAtTime(0.001, now + 0.02);
    src.connect(hp);
    hp.connect(ng);
    ng.connect(a.destination);
    src.start(now);
    src.stop(now + 0.02);
  }

  function startWash() {
    if (washNodes || !canHear()) return;
    var a = audioCtx();
    var buf = ensureNoise();
    if (!a || !buf) return;
    var src = a.createBufferSource();
    src.buffer = buf;
    src.loop = true;
    var bp = a.createBiquadFilter();
    bp.type = "bandpass";
    bp.frequency.value = 800;
    bp.Q.value = 0.7;
    var g = a.createGain();
    var now = a.currentTime;
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.06, now + 0.08);
    src.connect(bp);
    bp.connect(g);
    g.connect(a.destination);
    src.start();
    washNodes = { src: src, bp: bp, g: g };
  }

  function retuneWash(speed) {
    if (!washNodes) return;
    var a = audioCtx();
    if (!a) return;
    var hz = 800 + Math.max(0, Math.min(1, speed / 1.6)) * 1600;
    try { washNodes.bp.frequency.linearRampToValueAtTime(hz, a.currentTime + 0.05); } catch (err) {}
  }

  function stopWash() {
    if (!washNodes) return;
    var a = audioCtx();
    var nodes = washNodes;
    washNodes = null;
    if (!a) return;
    var now = a.currentTime;
    try {
      nodes.g.gain.cancelScheduledValues(now);
      nodes.g.gain.setValueAtTime(Math.max(0.0001, nodes.g.gain.value), now);
      nodes.g.gain.linearRampToValueAtTime(0.0001, now + 0.12);
      nodes.src.stop(now + 0.14);
    } catch (err) {}
  }

  function chord() {
    if (!canHear()) return;
    var a = audioCtx();
    if (!a) return;
    var now = a.currentTime;
    [523.25, 659.25, 783.99].forEach(function (freq) {
      var o = a.createOscillator();
      var g = a.createGain();
      o.type = "sine";
      o.frequency.value = freq;
      g.gain.setValueAtTime(0.05, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.45);
      o.connect(g);
      g.connect(a.destination);
      o.start(now);
      o.stop(now + 0.48);
    });
  }

  function startDrone() {
    if (drone || !canHear()) return;
    var a = audioCtx();
    if (!a) return;
    var o = a.createOscillator();
    var g = a.createGain();
    o.type = "sine";
    o.frequency.value = 75;
    var now = a.currentTime;
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.04, now + 0.08);
    o.connect(g);
    g.connect(a.destination);
    o.start();
    drone = { o: o, g: g };
  }

  function stopDrone() {
    if (!drone) return;
    var a = audioCtx();
    var node = drone;
    drone = null;
    if (!a) return;
    var now = a.currentTime;
    try {
      node.g.gain.cancelScheduledValues(now);
      node.g.gain.setValueAtTime(Math.max(0.0001, node.g.gain.value), now);
      node.g.gain.linearRampToValueAtTime(0.0001, now + 0.15);
      node.o.stop(now + 0.16);
    } catch (err) {}
  }

  function swallowSound() {
    if (!canHear()) return;
    var a = audioCtx();
    if (!a) return;
    var now = performance.now();
    if (now < chimeUntil) return;
    if (now - swallowAt < 90) swallowBurst += 1;
    else swallowBurst = 1;
    swallowAt = now;
    if (swallowBurst >= 4) {
      chimeUntil = now + 220;
      swallowBurst = 0;
      var start = a.currentTime;
      NOTES.forEach(function (freq, i) {
        var o = a.createOscillator();
        var g = a.createGain();
        o.type = "sine";
        o.frequency.value = freq;
        var t = start + i * 0.045;
        g.gain.setValueAtTime(0.0001, t);
        g.gain.linearRampToValueAtTime(0.04, t + 0.02);
        g.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
        o.connect(g);
        g.connect(a.destination);
        o.start(t);
        o.stop(t + 0.2);
      });
      return;
    }
    var freq = NOTES[Math.floor(Math.random() * NOTES.length)];
    var o = a.createOscillator();
    var g = a.createGain();
    o.type = "sine";
    var t0 = a.currentTime;
    o.frequency.setValueAtTime(freq, t0);
    o.frequency.exponentialRampToValueAtTime(Math.max(80, freq * 0.72), t0 + 0.09);
    g.gain.setValueAtTime(0.035, t0);
    g.gain.exponentialRampToValueAtTime(0.001, t0 + 0.1);
    o.connect(g);
    g.connect(a.destination);
    o.start(t0);
    o.stop(t0 + 0.11);
  }

  function stopAudio() {
    stopWash();
    stopDrone();
  }

  function pos(event) {
    var rect = canvas.getBoundingClientRect();
    return {
      x: (event.clientX - rect.left) * (view.w / rect.width),
      y: (event.clientY - rect.top) * (view.h / rect.height)
    };
  }

  function layoutBubbles() {
    clearTimers();
    sheetToken += 1;
    var cols = 6;
    var rows = 9;
    var padX = 8;
    var padY = 8;
    var cw = (view.w - padX * 2) / cols;
    var rh = (view.h - padY * 2) / rows;
    var rad = Math.max(12, Math.min(cw, rh) * 0.42);
    var goldWant = Math.random() < 0.45 ? 1 : 2;
    var picked = {};
    var guard = 0;
    while (Object.keys(picked).length < goldWant && guard < 40) {
      picked[Math.floor(Math.random() * cols) + ":" + Math.floor(Math.random() * rows)] = true;
      guard += 1;
    }
    bubbles = [];
    bubbleParts = [];
    for (var r = 0; r < rows; r++) {
      for (var c = 0; c < cols; c++) {
        bubbles.push({
          c: c,
          r: r,
          x: padX + cw * (c + 0.5),
          y: padY + rh * (r + 0.5),
          rad: rad,
          popped: false,
          gold: !!picked[c + ":" + r]
        });
      }
    }
    riseAt = performance.now();
  }

  function burst(b) {
    var n = 5 + Math.floor(Math.random() * 4);
    for (var i = 0; i < n; i++) {
      var ang = Math.random() * Math.PI * 2;
      var sp = 40 + Math.random() * 90;
      bubbleParts.push({
        x: b.x,
        y: b.y,
        vx: Math.cos(ang) * sp,
        vy: Math.sin(ang) * sp - 20,
        life: 0.45 + Math.random() * 0.2,
        gold: b.gold
      });
    }
    shake = 1.5;
  }

  function popBubble(b, fromChain, token) {
    if (!b || b.popped || token !== sheetToken) return;
    b.popped = true;
    burst(b);
    popSound();
    buzz();
    if (b.gold && !fromChain) {
      var origin = b;
      var stamp = sheetToken;
      bubbles.forEach(function (other) {
        if (other === origin || other.popped) return;
        var ring = Math.max(Math.abs(other.c - origin.c), Math.abs(other.r - origin.r));
        later(function () { popBubble(other, true, stamp); }, Math.max(1, ring) * 35);
      });
    }
    if (bubbles.length && bubbles.every(function (item) { return item.popped; })) {
      var stampAll = sheetToken;
      later(function () {
        if (stampAll !== sheetToken) return;
        if (bubbles.every(function (item) { return item.popped; })) layoutBubbles();
      }, 350);
    }
  }

  function popAt(x, y) {
    for (var i = 0; i < bubbles.length; i++) {
      var b = bubbles[i];
      if (b.popped) continue;
      if (Math.hypot(b.x - x, b.y - y) <= b.rad + 2) popBubble(b, false, sheetToken);
    }
  }

  function popSegment(a, b) {
    var dist = Math.hypot(b.x - a.x, b.y - a.y);
    var steps = Math.max(1, Math.ceil(dist / 6));
    for (var i = 0; i <= steps; i++) {
      var t = i / steps;
      popAt(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t);
    }
  }

  function paintPicture(which, target) {
    var c = target.getContext("2d");
    var w = target.width;
    var h = target.height;
    c.setTransform(1, 0, 0, 1, 0, 0);
    if (which === 0) {
      var tiles = ["#FF8B94", "#FFD166", "#A8E6CF", "#8FD3FF", "#C9B6FF", "#F4D3AE"];
      var size = Math.max(12, Math.floor(w / 8));
      for (var y = 0; y < h; y += size) {
        for (var x = 0; x < w; x += size) {
          c.fillStyle = tiles[(x / size + y / size) % tiles.length | 0];
          c.fillRect(x, y, size, size);
        }
      }
    } else if (which === 1) {
      c.fillStyle = "#1B2A4A";
      c.fillRect(0, 0, w, h);
      c.strokeStyle = "#E6B85C";
      c.lineWidth = Math.max(4, w / 40);
      c.strokeRect(w * 0.12, h * 0.08, w * 0.76, h * 0.84);
      c.beginPath();
      c.moveTo(w * 0.5, h * 0.08);
      c.lineTo(w * 0.5, h * 0.92);
      c.moveTo(w * 0.12, h * 0.5);
      c.lineTo(w * 0.88, h * 0.5);
      c.stroke();
      for (var s = 0; s < 28; s++) {
        c.fillStyle = s % 3 === 0 ? "#FFD166" : "#F7F9F2";
        c.fillRect((s * 47) % w, (s * 29) % h, 3, 3);
      }
    } else if (which === 2) {
      var sky = c.createLinearGradient(0, 0, 0, h);
      sky.addColorStop(0, "#8FD3FF");
      sky.addColorStop(0.45, "#7EC8C8");
      sky.addColorStop(1, "#1F6F78");
      c.fillStyle = sky;
      c.fillRect(0, 0, w, h);
      c.fillStyle = "#E7C79A";
      c.fillRect(0, h * 0.78, w, h * 0.22);
      for (var k = 0; k < 5; k++) {
        c.fillStyle = k % 2 ? "#FF8B5A" : "#F7F9F2";
        c.beginPath();
        c.ellipse(w * (0.15 + k * 0.16), h * (0.35 + (k % 3) * 0.12), w * 0.08, h * 0.035, k * 0.4, 0, Math.PI * 2);
        c.fill();
      }
      c.fillStyle = "#7EC850";
      c.beginPath();
      c.ellipse(w * 0.3, h * 0.62, w * 0.12, h * 0.04, 0, 0, Math.PI * 2);
      c.fill();
      c.fillStyle = "#FF9AA2";
      c.beginPath();
      c.arc(w * 0.3, h * 0.6, w * 0.03, 0, Math.PI * 2);
      c.fill();
    } else {
      c.fillStyle = "#141826";
      c.fillRect(0, 0, w, h);
      var cols = ["#FF4D8D", "#49E6FF", "#C6FF4D", "#B388FF"];
      for (var n = 0; n < 8; n++) {
        c.fillStyle = cols[n % cols.length];
        c.fillRect(w * (0.08 + (n % 4) * 0.22), h * (0.12 + Math.floor(n / 4) * 0.28), w * 0.16, h * 0.18);
        c.fillStyle = "#F7F9F2";
        c.fillRect(w * (0.1 + (n % 4) * 0.22), h * (0.16 + Math.floor(n / 4) * 0.28), w * 0.05, h * 0.04);
      }
      c.fillStyle = "#2C3E21";
      c.fillRect(w * 0.7, h * 0.62, w * 0.04, h * 0.28);
      c.fillStyle = "#7EC850";
      c.beginPath();
      c.arc(w * 0.72, h * 0.58, w * 0.06, 0, Math.PI * 2);
      c.fill();
    }
  }

  function buildWash(keepPicture) {
    if (!keepPicture) pictureIndex = pictureIndex % 4;
    var w = Math.max(2, Math.round(view.w * view.dpr));
    var h = Math.max(2, Math.round(view.h * view.dpr));
    picture = document.createElement("canvas");
    picture.width = w;
    picture.height = h;
    paintPicture(pictureIndex, picture);
    dirt = document.createElement("canvas");
    dirt.width = w;
    dirt.height = h;
    var dctx = dirt.getContext("2d");
    dctx.fillStyle = "rgba(88, 74, 60, 0.94)";
    dctx.fillRect(0, 0, w, h);
    var img = dctx.getImageData(0, 0, w, h);
    var data = img.data;
    for (var i = 0; i < data.length; i += 16) {
      var n = Math.random();
      if (n > 0.72) {
        data[i] = data[i + 1] = data[i + 2] = 236;
        data[i + 3] = 210;
      } else if (n < 0.2) {
        data[i] = 48;
        data[i + 1] = 40;
        data[i + 2] = 34;
        data[i + 3] = 230;
      }
    }
    dctx.putImageData(img, 0, 0);
    clean = 0;
    wipe = null;
    cleanUntil = 0;
    splashes = [];
    droplets = [];
  }

  function eraseAt(x, y) {
    if (!dirt || wipe || cleanUntil) return;
    var dctx = dirt.getContext("2d");
    dctx.setTransform(view.dpr, 0, 0, view.dpr, 0, 0);
    dctx.globalCompositeOperation = "destination-out";
    dctx.beginPath();
    dctx.arc(x, y, 38, 0, Math.PI * 2);
    dctx.fill();
    dctx.globalCompositeOperation = "source-over";
    for (var i = 0; i < 4; i++) {
      splashes.push({
        x: x + (Math.random() - 0.5) * 30,
        y: y + (Math.random() - 0.5) * 20,
        vx: (Math.random() - 0.5) * 80,
        vy: -30 - Math.random() * 50,
        life: 0.35
      });
    }
    droplets.push({ x: x, y: y, vy: 50 + Math.random() * 70, life: 0.7 });
  }

  function eraseSegment(a, b) {
    var dist = Math.hypot(b.x - a.x, b.y - a.y);
    var steps = Math.max(1, Math.ceil(dist / 16));
    for (var i = 0; i <= steps; i++) {
      var t = i / steps;
      eraseAt(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t);
    }
  }

  function measureClean() {
    if (!dirt) return 0;
    var w = dirt.width;
    var h = dirt.height;
    var data = dirt.getContext("2d").getImageData(0, 0, w, h).data;
    var step = 8;
    var total = 0;
    var clear = 0;
    for (var y = 0; y < h; y += step) {
      for (var x = 0; x < w; x += step) {
        total += 1;
        if (data[(y * w + x) * 4 + 3] < 28) clear += 1;
      }
    }
    return total ? clear / total : 0;
  }

  function beginFinale() {
    if (wipe || cleanUntil) return;
    wipe = { start: performance.now() };
    stopWash();
    washing = false;
    chord();
    buzz();
    for (var i = 0; i < 24; i++) {
      sparkles.push({
        x: Math.random() * view.w,
        y: Math.random() * view.h,
        life: 0.8 + Math.random() * 0.4
      });
    }
  }

  function seedHole() {
    stars = [];
    for (var i = 0; i < 70; i++) {
      stars.push({ x: Math.random(), y: Math.random(), s: Math.random() < 0.2 ? 2 : 1 });
    }
    particles = [];
    for (var n = 0; n < 700; n++) {
      particles.push({
        x: Math.random() * view.w,
        y: Math.random() * view.h,
        vx: (Math.random() - 0.5) * 10,
        vy: (Math.random() - 0.5) * 10,
        hue: Math.floor(Math.random() * 360),
        rad: 1.4 + Math.random() * 2.2
      });
    }
  }

  function replenish(p) {
    var edge = Math.floor(Math.random() * 4);
    if (edge === 0) { p.x = Math.random() * view.w; p.y = -6; }
    else if (edge === 1) { p.x = view.w + 6; p.y = Math.random() * view.h; }
    else if (edge === 2) { p.x = Math.random() * view.w; p.y = view.h + 6; }
    else { p.x = -6; p.y = Math.random() * view.h; }
    p.vx = (Math.random() - 0.5) * 12;
    p.vy = (Math.random() - 0.5) * 12;
    p.hue = Math.floor(Math.random() * 360);
  }

  function resize() {
    if (!canvas || !stage) return;
    var rect = stage.getBoundingClientRect();
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    view.w = Math.max(2, rect.width);
    view.h = Math.max(2, rect.height);
    view.dpr = dpr;
    canvas.width = Math.round(view.w * dpr);
    canvas.height = Math.round(view.h * dpr);
    ctx = canvas.getContext("2d");
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    var grew = Math.abs(view.w - fit.w) > 24 || Math.abs(view.h - fit.h) > 24;
    if (mode === "bubbles" && view.h > 80 && (bubbles.length === 0 || (grew && fit.h < 80))) layoutBubbles();
    if (mode === "wash" && view.h > 80 && (!dirt || fit.h < 80) && !wipe && !cleanUntil) buildWash(true);
    if (mode === "hole" && view.h > 80 && (particles.length < 600 || grew || fit.h < 80)) seedHole();
    fit.w = view.w;
    fit.h = view.h;
  }

  function switchMode(next) {
    if (mode === "wash") stopWash();
    if (mode === "hole") stopDrone();
    mode = next;
    hole = null;
    ripple = null;
    washing = false;
    activeId = null;
    lastPoint = null;
    if (mode === "bubbles" && !bubbles.length) layoutBubbles();
    if (mode === "wash") buildWash(true);
    if (mode === "hole") seedHole();
    paintChrome();
    requestAnimationFrame(function () { resize(); });
  }

  function paintChrome() {
    if (!root) return;
    root.querySelectorAll("[data-toy]").forEach(function (btn) {
      var on = btn.getAttribute("data-toy") === mode;
      btn.classList.toggle("is-on", on);
      btn.style.background = on ? PPB.palette.gold : PPB.palette.peach;
    });
    var soundBtn = root.querySelector("[data-sound]");
    var vibBtn = root.querySelector("[data-vib]");
    var sheetBtn = root.querySelector("[data-sheet]");
    if (soundBtn) soundBtn.textContent = prefs.sound ? "Sound on" : "Sound off";
    if (vibBtn) vibBtn.textContent = prefs.vibrate ? "Vibrate on" : "Vibrate off";
    if (sheetBtn) sheetBtn.hidden = mode !== "bubbles";
    if (readout) {
      if (mode === "wash") readout.textContent = "Clean " + Math.round(clean * 100) + "%";
      else readout.textContent = "";
    }
  }

  function drawBubbles(now) {
    var rise = Math.min(1, (now - riseAt) / 420);
    var offset = (1 - rise) * view.h;
    ctx.fillStyle = "#c5e6f4";
    ctx.fillRect(0, 0, view.w, view.h);
    ctx.save();
    if (shake > 0.2) ctx.translate((Math.random() - 0.5) * shake, (Math.random() - 0.5) * shake);
    bubbles.forEach(function (b) {
      var y = b.y + offset;
      ctx.beginPath();
      ctx.arc(b.x, y, b.rad, 0, Math.PI * 2);
      if (b.popped) {
        ctx.fillStyle = "#d5e2ea";
        ctx.fill();
        ctx.beginPath();
        ctx.ellipse(b.x, y + b.rad * 0.15, b.rad * 0.5, b.rad * 0.28, 0, 0, Math.PI * 2);
        ctx.fillStyle = "#b7c9d4";
        ctx.fill();
        return;
      }
      var g = ctx.createRadialGradient(b.x - b.rad * 0.3, y - b.rad * 0.35, b.rad * 0.1, b.x, y, b.rad);
      if (b.gold) {
        g.addColorStop(0, "#fff6c2");
        g.addColorStop(0.55, "#ffd166");
        g.addColorStop(1, "#e09a22");
      } else {
        g.addColorStop(0, "#ffffff");
        g.addColorStop(0.5, "#d7f3ff");
        g.addColorStop(1, "#7eb8d8");
      }
      ctx.fillStyle = g;
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = b.gold ? "rgba(180,120,20,0.45)" : "rgba(50,90,110,0.28)";
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(b.x - b.rad * 0.28, y - b.rad * 0.32, b.rad * 0.18, 0, Math.PI * 2);
      ctx.fillStyle = "rgba(255,255,255,0.9)";
      ctx.fill();
    });
    bubbleParts.forEach(function (p) {
      ctx.globalAlpha = Math.max(0, p.life * 2);
      ctx.fillStyle = p.gold ? "#ffd166" : "#ffffff";
      ctx.fillRect(p.x, p.y + offset, 3, 3);
      ctx.globalAlpha = 1;
    });
    ctx.restore();
  }

  function drawWash(now) {
    if (picture) ctx.drawImage(picture, 0, 0, view.w, view.h);
    if (dirt && !cleanUntil) ctx.drawImage(dirt, 0, 0, view.w, view.h);
    splashes.forEach(function (p) {
      ctx.globalAlpha = Math.max(0, p.life * 2);
      ctx.fillStyle = "#f7fbff";
      ctx.fillRect(p.x, p.y, 3, 3);
    });
    droplets.forEach(function (d) {
      ctx.globalAlpha = Math.max(0, d.life);
      ctx.fillStyle = "#d7f3ff";
      ctx.fillRect(d.x, d.y, 2, 4);
    });
    ctx.globalAlpha = 1;
    sparkles.forEach(function (s) {
      ctx.globalAlpha = Math.max(0, s.life);
      ctx.fillStyle = "#fff6c2";
      ctx.fillRect(s.x, s.y, 3, 3);
    });
    ctx.globalAlpha = 1;
    if (wipe) {
      var t = Math.min(1, (now - wipe.start) / 420);
      ctx.fillStyle = "rgba(255,255,255," + t + ")";
      ctx.fillRect(0, 0, view.w * t, view.h);
      if (t >= 1 && dirt) {
        dirt.getContext("2d").clearRect(0, 0, dirt.width, dirt.height);
        wipe = null;
        clean = 1;
        cleanUntil = now + 1200;
        paintChrome();
      }
    }
  }

  function drawHole() {
    ctx.fillStyle = "#10141c";
    ctx.fillRect(0, 0, view.w, view.h);
    stars.forEach(function (s) {
      ctx.fillStyle = "#f7f9f2";
      ctx.fillRect(s.x * view.w, s.y * view.h, s.s, s.s);
    });
    particles.forEach(function (p) {
      ctx.fillStyle = "hsl(" + p.hue + ", 80%, 78%)";
      var speed = Math.hypot(p.vx, p.vy);
      if (hole && Math.hypot(hole.x - p.x, hole.y - p.y) < 30) {
        ctx.fillRect(p.x, p.y, Math.max(p.rad, speed * 0.04), p.rad * 0.7);
      } else {
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.rad, 0, Math.PI * 2);
        ctx.fill();
      }
    });
    rings.forEach(function (ring) {
      ctx.strokeStyle = "rgba(255,255,255," + Math.max(0, ring.life) + ")";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(ring.x, ring.y, ring.r, 0, Math.PI * 2);
      ctx.stroke();
    });
    if (hole) {
      var grd = ctx.createRadialGradient(hole.x, hole.y, 2, hole.x, hole.y, 28);
      grd.addColorStop(0, "#05060a");
      grd.addColorStop(0.7, "rgba(10,12,20,0.85)");
      grd.addColorStop(1, "rgba(10,12,20,0)");
      ctx.fillStyle = grd;
      ctx.beginPath();
      ctx.arc(hole.x, hole.y, 28, 0, Math.PI * 2);
      ctx.fill();
    }
    if (ripple) {
      ctx.strokeStyle = "rgba(200,220,255," + Math.max(0, 1 - ripple.r / 180) + ")";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(ripple.x, ripple.y, ripple.r, 0, Math.PI * 2);
      ctx.stroke();
    }
  }

  function step(dt, now) {
    if (shake > 0) shake = Math.max(0, shake - dt * 6);
    bubbleParts.forEach(function (p) {
      p.life -= dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += 80 * dt;
    });
    bubbleParts = bubbleParts.filter(function (p) { return p.life > 0; });
    splashes.forEach(function (p) {
      p.life -= dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += 120 * dt;
    });
    splashes = splashes.filter(function (p) { return p.life > 0; });
    droplets.forEach(function (d) {
      d.life -= dt;
      d.y += d.vy * dt;
      d.vy += 40 * dt;
    });
    droplets = droplets.filter(function (d) { return d.life > 0 && d.y < view.h + 8; });
    sparkles.forEach(function (s) { s.life -= dt; });
    sparkles = sparkles.filter(function (s) { return s.life > 0; });
    if (cleanUntil && now > cleanUntil) {
      cleanUntil = 0;
      pictureIndex = (pictureIndex + 1) % 4;
      buildWash(true);
      paintChrome();
    }
    if (mode === "wash" && washing && !wipe && !cleanUntil && now - lastMeasure > 200) {
      lastMeasure = now;
      clean = measureClean();
      paintChrome();
      if (clean >= 0.92) beginFinale();
    }
    if (hole) hole.power = Math.min(1, (hole.power || 0) + dt * 2.5);
    particles.forEach(function (p) {
      if (hole && hole.power > 0) {
        var dx = hole.x - p.x;
        var dy = hole.y - p.y;
        var dist = Math.hypot(dx, dy) + 0.001;
        var pull = (160 * hole.power) / Math.max(18, dist);
        p.vx += (dx / dist) * pull * dt * 60;
        p.vy += (dy / dist) * pull * dt * 60;
        p.vx += (-dy / dist) * 70 * hole.power * dt;
        p.vy += (dx / dist) * 70 * hole.power * dt;
        if (dist < 10) {
          rings.push({ x: hole.x, y: hole.y, r: 8, life: 0.45 });
          swallowSound();
          buzz();
          replenish(p);
        }
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= 0.995;
      p.vy *= 0.995;
      if (p.x < -20 || p.y < -20 || p.x > view.w + 20 || p.y > view.h + 20) replenish(p);
    });
    if (mode === "hole" && particles.length < 600) {
      while (particles.length < 700) {
        particles.push({
          x: Math.random() * view.w,
          y: Math.random() * view.h,
          vx: (Math.random() - 0.5) * 8,
          vy: (Math.random() - 0.5) * 8,
          hue: Math.floor(Math.random() * 360),
          rad: 2 + Math.random() * 1.6
        });
      }
    }
    rings.forEach(function (ring) {
      ring.life -= dt;
      ring.r += 40 * dt;
    });
    rings = rings.filter(function (ring) { return ring.life > 0; });
    if (ripple) {
      ripple.r += 220 * dt;
      if (ripple.r > 200) ripple = null;
    }
  }

  function frame(now) {
    raf = requestAnimationFrame(frame);
    if (!ctx) return;
    var dt = Math.min(0.033, (now - (frame.last || now)) / 1000 || 0.016);
    frame.last = now;
    step(dt, now);
    ctx.setTransform(view.dpr, 0, 0, view.dpr, 0, 0);
    ctx.clearRect(0, 0, view.w, view.h);
    if (mode === "bubbles") drawBubbles(now);
    else if (mode === "wash") drawWash(now);
    else drawHole();
  }

  function pointerDown(event) {
    resumeAudio();
    if (event.cancelable) event.preventDefault();
    activeId = event.pointerId;
    try { canvas.setPointerCapture(event.pointerId); } catch (err) {}
    var p = pos(event);
    lastPoint = p;
    lastMoveAt = performance.now();
    if (mode === "bubbles") popAt(p.x, p.y);
    else if (mode === "wash" && !wipe && !cleanUntil) {
      washing = true;
      startWash();
      eraseAt(p.x, p.y);
    } else if (mode === "hole") {
      hole = { x: p.x, y: p.y, power: 0.2 };
      ripple = null;
      startDrone();
    }
  }

  function pointerMove(event) {
    if (event.pointerId !== activeId || !lastPoint) return;
    if (event.cancelable) event.preventDefault();
    var p = pos(event);
    var now = performance.now();
    var dt = Math.max(0.008, (now - lastMoveAt) / 1000);
    fingerSpeed = Math.hypot(p.x - lastPoint.x, p.y - lastPoint.y) / dt / Math.max(1, view.w);
    lastMoveAt = now;
    if (mode === "bubbles") popSegment(lastPoint, p);
    else if (mode === "wash" && washing) {
      eraseSegment(lastPoint, p);
      retuneWash(fingerSpeed);
    } else if (mode === "hole" && hole) {
      hole.x = p.x;
      hole.y = p.y;
    }
    lastPoint = p;
  }

  function pointerUp(event) {
    if (event.pointerId !== activeId && activeId != null) return;
    activeId = null;
    lastPoint = null;
    if (mode === "wash") {
      washing = false;
      stopWash();
    }
    if (mode === "hole" && hole) {
      var x = hole.x;
      var y = hole.y;
      particles.forEach(function (p) {
        var dx = p.x - x;
        var dy = p.y - y;
        var dist = Math.hypot(dx, dy) + 1;
        var push = 220 / Math.max(12, dist);
        p.vx += (dx / dist) * push;
        p.vy += (dy / dist) * push;
      });
      ripple = { x: x, y: y, r: 6 };
      hole = null;
      stopDrone();
    }
  }

  function build(container) {
    loadPrefs();
    container.innerHTML = "";
    root = document.createElement("div");
    root.className = "anti";
    var tabs = document.createElement("div");
    tabs.className = "anti-tabs";
    [["bubbles", "Bubble Wrap"], ["wash", "Power Wash"], ["hole", "Black Hole"]].forEach(function (item) {
      var btn = document.createElement("button");
      btn.type = "button";
      btn.className = "px-btn";
      btn.setAttribute("data-toy", item[0]);
      btn.textContent = item[1];
      btn.addEventListener("click", function () { switchMode(item[0]); });
      tabs.appendChild(btn);
    });
    var tools = document.createElement("div");
    tools.className = "anti-tools";
    function toggle(attr, label, fn) {
      var btn = document.createElement("button");
      btn.type = "button";
      btn.className = "px-btn";
      btn.setAttribute(attr, "");
      btn.textContent = label;
      btn.addEventListener("click", fn);
      tools.appendChild(btn);
      return btn;
    }
    toggle("data-sound", "Sound on", function () {
      prefs.sound = !prefs.sound;
      if (!prefs.sound) stopAudio();
      savePrefs();
      paintChrome();
    });
    toggle("data-vib", "Vibrate on", function () {
      prefs.vibrate = !prefs.vibrate;
      savePrefs();
      paintChrome();
    });
    var sheet = document.createElement("button");
    sheet.type = "button";
    sheet.className = "px-btn tiny";
    sheet.setAttribute("data-sheet", "");
    sheet.textContent = "New sheet";
    sheet.addEventListener("click", function () { layoutBubbles(); });
    tools.appendChild(sheet);
    readout = document.createElement("p");
    readout.className = "anti-readout";
    stage = document.createElement("div");
    stage.className = "anti-stage";
    canvas = document.createElement("canvas");
    canvas.setAttribute("aria-label", "Sensory toy");
    stage.appendChild(canvas);
    root.appendChild(tabs);
    root.appendChild(tools);
    root.appendChild(readout);
    root.appendChild(stage);
    container.appendChild(root);
    canvas.addEventListener("pointerdown", pointerDown);
    canvas.addEventListener("pointermove", pointerMove);
    canvas.addEventListener("pointerup", pointerUp);
    canvas.addEventListener("pointercancel", pointerUp);
    canvas.addEventListener("touchmove", function (event) { event.preventDefault(); }, { passive: false });
    stage.addEventListener("touchmove", function (event) { event.preventDefault(); }, { passive: false });
    scroller = container.parentElement;
    if (scroller) {
      prevOverflow = scroller.style.overflow;
      scroller.style.overflow = "hidden";
      scroller.style.touchAction = "none";
      scroller.style.overscrollBehavior = "none";
    }
    document.documentElement.style.overscrollBehavior = "none";
    document.body.style.overscrollBehavior = "none";
    resize();
    if (window.ResizeObserver) {
      resizeObs = new ResizeObserver(function () { resize(); });
      resizeObs.observe(stage);
    }
    paintChrome();
    raf = requestAnimationFrame(frame);
  }

  window.PPBModules.antistress = {
    id: "antistress",
    title: "Antistress",
    mount: function (container) {
      var token = ++life;
      mode = "bubbles";
      bubbles = [];
      particles = [];
      dirt = null;
      if (token !== life) return;
      try {
        build(container);
      } catch (err) {
        container.innerHTML = "";
        var p = document.createElement("p");
        p.className = "boot-error";
        p.textContent = "The toys rolled under the couch. Head home and try again.";
        container.appendChild(p);
      }
    },
    unmount: function () {
      life += 1;
      sheetToken += 1;
      if (raf) cancelAnimationFrame(raf);
      raf = 0;
      clearTimers();
      stopAudio();
      if (resizeObs) resizeObs.disconnect();
      resizeObs = null;
      if (scroller) {
        scroller.style.overflow = prevOverflow || "";
        scroller.style.touchAction = "";
        scroller.style.overscrollBehavior = "";
      }
      scroller = null;
      document.documentElement.style.overscrollBehavior = "";
      document.body.style.overscrollBehavior = "";
      try {
        if (ac && ac.state !== "closed" && ac.close) ac.close();
      } catch (err) {}
      ac = null;
      noiseBuf = null;
      root = null;
      canvas = null;
      ctx = null;
      bubbles = [];
      particles = [];
      PPB.audio.stopModule();
    }
  };
})();
