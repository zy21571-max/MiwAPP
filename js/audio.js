(function (root) {
  root.PPB = root.PPB || {};
  var storage = root.PPB.storage;

  var ctx = null;
  var master = null;
  var muted = storage.get("muted", false) === true;
  var unlocked = false;
  var moduleNodes = new Set();
  var purr = null;

  function createContext() {
    if (ctx) return ctx;
    var AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = muted ? 0 : 0.8;
    master.connect(ctx.destination);
    return ctx;
  }

  function ensure() {
    if (!unlocked || muted) return null;
    var ac = createContext();
    if (!ac || ac.state !== "running") return null;
    return ac;
  }

  function applyMute() {
    if (master) master.gain.value = muted ? 0 : 0.8;
  }

  function tone(freq, dur, type, when, vol, channel, slideTo) {
    var ac = ensure();
    if (!ac || muted) return;
    var o = ac.createOscillator();
    var g = ac.createGain();
    o.type = type || "square";
    o.frequency.setValueAtTime(freq, when);
    if (slideTo) o.frequency.linearRampToValueAtTime(slideTo, when + dur);
    g.gain.setValueAtTime(vol, when);
    g.gain.exponentialRampToValueAtTime(0.0001, when + dur);
    o.connect(g);
    g.connect(master);
    o.start(when);
    o.stop(when + dur + 0.03);
    if (channel === "module") {
      moduleNodes.add(o);
      o.onended = function () {
        moduleNodes.delete(o);
      };
    }
  }

  var SONGS = {
    tap: [{ f: 740, d: 0.045, t: 0, v: 0.05 }],
    toggle: [{ f: 320, d: 0.07, t: 0, type: "triangle", v: 0.06 }],
    boop: [
      { f: 520, d: 0.07, t: 0, v: 0.05 },
      { f: 780, d: 0.09, t: 0.06, v: 0.05 },
    ],
    open: [
      { f: 523, d: 0.08, t: 0, v: 0.05 },
      { f: 659, d: 0.08, t: 0.08, v: 0.05 },
      { f: 784, d: 0.12, t: 0.16, v: 0.05 },
    ],
    back: [
      { f: 659, d: 0.07, t: 0, v: 0.05 },
      { f: 392, d: 0.1, t: 0.07, v: 0.05 },
    ],
    crank: [
      { f: 220, d: 0.12, t: 0, v: 0.05, slide: 660 },
      { f: 523, d: 0.08, t: 0.12, v: 0.05 },
      { f: 659, d: 0.08, t: 0.2, v: 0.05 },
      { f: 784, d: 0.08, t: 0.28, v: 0.05 },
      { f: 1046, d: 0.14, t: 0.36, v: 0.05 },
    ],
    pop: [
      { f: 880, d: 0.06, t: 0, v: 0.06 },
      { f: 1320, d: 0.1, t: 0.05, v: 0.05 },
    ],
    coin: [{ f: 988, d: 0.05, t: 0, v: 0.05 }],
    lose: [{ f: 180, d: 0.14, t: 0, type: "triangle", v: 0.05 }],
    win: [
      { f: 523, d: 0.08, t: 0, v: 0.05 },
      { f: 659, d: 0.08, t: 0.08, v: 0.05 },
      { f: 784, d: 0.08, t: 0.16, v: 0.05 },
      { f: 1046, d: 0.16, t: 0.24, v: 0.06 },
    ],
    meow: [{ f: 720, d: 0.18, t: 0, v: 0.05, slide: 380 }],
  };

  function play(name, opt) {
    var song = SONGS[name];
    if (!song) return;
    var ac = ensure();
    if (!ac || muted) return;
    var channel = opt && opt.channel;
    var now = ac.currentTime + 0.01;
    for (var i = 0; i < song.length; i++) {
      var n = song[i];
      tone(n.f, n.d, n.type || "square", now + n.t, n.v, channel, n.slide);
    }
  }

  function startPurr() {
    stopPurr();
    var ac = ensure();
    if (!ac || muted) return;
    var o = ac.createOscillator();
    var g = ac.createGain();
    var lfo = ac.createOscillator();
    var lg = ac.createGain();
    o.type = "triangle";
    o.frequency.value = 70;
    lfo.frequency.value = 18;
    lg.gain.value = 12;
    g.gain.value = 0.04;
    lfo.connect(lg);
    lg.connect(o.frequency);
    o.connect(g);
    g.connect(master);
    o.start();
    lfo.start();
    purr = { o: o, g: g, lfo: lfo };
    moduleNodes.add(o);
    moduleNodes.add(lfo);
  }

  function stopPurr() {
    if (!purr) return;
    try { purr.o.stop(); } catch (e) { /* already stopped */ }
    try { purr.lfo.stop(); } catch (e) { /* already stopped */ }
    moduleNodes.delete(purr.o);
    moduleNodes.delete(purr.lfo);
    purr = null;
  }

  function stopModule() {
    stopPurr();
    moduleNodes.forEach(function (node) {
      try { node.stop(); } catch (e) { /* ended */ }
    });
    moduleNodes.clear();
  }

  root.PPB.audio = {
    play: play,
    startPurr: startPurr,
    stopPurr: stopPurr,
    stopModule: stopModule,
    unlock: function () {
      unlocked = true;
      var ac = createContext();
      if (ac && ac.state === "suspended") ac.resume();
    },
    suspend: function () {
      stopModule();
      if (ctx && ctx.state === "running") ctx.suspend();
    },
    resume: function () {
      if (unlocked && ctx && ctx.state === "suspended") ctx.resume();
    },
    isMuted: function () {
      return muted;
    },
    setMuted: function (next) {
      muted = !!next;
      storage.set("muted", muted);
      if (muted) stopModule();
      applyMute();
      return muted;
    },
    toggle: function () {
      return root.PPB.audio.setMuted(!muted);
    },
  };
})(typeof window !== "undefined" ? window : globalThis);
