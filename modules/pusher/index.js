(function () {
  var PPB = window.PPB;
  window.PPBModules = window.PPBModules || {};

  var W = 180;
  var H = 250;
  var platform = { x: 34, y: 46, w: 112, h: 118 };
  var life = 0;
  var raf = 0;
  var last = 0;
  var sprites = null;
  var canvas = null;
  var root = null;
  var hopperEl = null;
  var scoreEl = null;
  var trophyEl = null;
  var slotEl = null;
  var reelEls = [];
  var slotText = null;
  var coins = [];
  var hopper = 20;
  var score = 0;
  var trophies = { duck: 0, cake: 0, cat: 0, console: 0, crown: 0 };
  var pusherT = 0;
  var auto = false;
  var autoAt = 0;
  var spinning = false;
  var spinUntil = 0;
  var reelTick = 0;
  var result = null;
  var rain = [];
  var soundAt = 0;
  var timeouts = [];

  var PRIZES = [
    ["duck", "Duck"],
    ["cake", "Cake"],
    ["cat", "Lucky Cat"],
    ["console", "Console"],
    ["crown", "Crown"]
  ];

  function loadSprites() {
    return new Promise(function (resolve, reject) {
      if (window.PPBSprites && window.PPBSprites.pusher) {
        resolve(window.PPBSprites.pusher);
        return;
      }
      var script = document.createElement("script");
      script.src = "./modules/pusher/sprite-data.js";
      script.onload = function () { resolve(window.PPBSprites.pusher); };
      script.onerror = function () { reject(new Error("sprites")); };
      document.body.appendChild(script);
    });
  }

  function defaultSave() {
    return { hopper: 20, score: 0, trophies: { duck: 0, cake: 0, cat: 0, console: 0, crown: 0 } };
  }

  function loadSave() {
    var data = PPB.storage.get("pusher", null) || defaultSave();
    hopper = data.hopper || 0;
    score = data.score || 0;
    trophies = Object.assign({ duck: 0, cake: 0, cat: 0, console: 0, crown: 0 }, data.trophies || {});
  }

  function persist() {
    PPB.storage.set("pusher", { hopper: hopper, score: score, trophies: trophies });
  }

  function lipY() { return platform.y + platform.h; }

  function makeCoin(x, y, kind) {
    return {
      x: x,
      y: y,
      vx: (Math.random() - 0.5) * 30,
      vy: 10 + Math.random() * 20,
      r: kind === "giant" ? 10 : 6,
      kind: kind || "normal",
      falling: false,
      gutter: false
    };
  }

  function seedPile() {
    coins = [];
    for (var i = 0; i < 16; i++) {
      coins.push(makeCoin(
        platform.x + 14 + Math.random() * (platform.w - 28),
        platform.y + 48 + Math.random() * 58,
        "normal"
      ));
      coins[i].vx = 0;
      coins[i].vy = 0;
    }
  }

  function pusherBox() {
    var travel = 50;
    var y = platform.y + 6 + (Math.sin(pusherT * 1.25) + 1) / 2 * travel;
    var vy = Math.cos(pusherT * 1.25) * 1.25 * travel / 2;
    return { x: platform.x + 6, y: y, w: platform.w - 12, h: 14, vy: vy };
  }

  function basketX() {
    return platform.x + platform.w / 2 + Math.sin(pusherT * 1.6) * 28;
  }

  function project(x, y) {
    var t = (y - platform.y) / platform.h;
    if (t < 0) t = 0;
    var inset = (1 - Math.min(t, 1)) * 14;
    var left = platform.x + inset;
    var right = platform.x + platform.w - inset;
    var u = (x - platform.x) / platform.w;
    return { x: left + u * (right - left), y: platform.y + Math.min(t, 1.15) * platform.h, s: 0.82 + Math.min(t, 1) * 0.28 };
  }

  function hitPusher(coin, box) {
    var cx = Math.max(box.x, Math.min(coin.x, box.x + box.w));
    var cy = Math.max(box.y, Math.min(coin.y, box.y + box.h));
    var dx = coin.x - cx;
    var dy = coin.y - cy;
    var d2 = dx * dx + dy * dy;
    if (d2 > coin.r * coin.r) return;
    if (d2 < 0.001) { dx = 0; dy = 1; d2 = 1; }
    var dist = Math.sqrt(d2);
    coin.x += (dx / dist) * (coin.r - dist);
    coin.y += (dy / dist) * (coin.r - dist);
    if (box.vy > 0) {
      coin.vy = Math.max(coin.vy, box.vy);
      coin.vx += (Math.random() - 0.5) * 16;
    }
  }

  function resolvePair(a, b) {
    var dx = b.x - a.x;
    var dy = b.y - a.y;
    var dist = Math.hypot(dx, dy) || 0.001;
    var min = a.r + b.r;
    if (dist >= min) return;
    var nx = dx / dist;
    var ny = dy / dist;
    var overlap = (min - dist) * 0.5;
    a.x -= nx * overlap;
    a.y -= ny * overlap;
    b.x += nx * overlap;
    b.y += ny * overlap;
    var rel = (a.vx - b.vx) * nx + (a.vy - b.vy) * ny;
    if (rel > 0) {
      var j = rel * 0.7;
      a.vx -= nx * j;
      a.vy -= ny * j;
      b.vx += nx * j;
      b.vy += ny * j;
    }
  }

  function playCoin() {
    var now = performance.now();
    if (now - soundAt < 90) return;
    soundAt = now;
    PPB.audio.play("coin", { channel: "module" });
  }

  function award(kind) {
    if (kind === "gem") score += 10;
    else if (kind === "giant") score += 5;
    else score += 1;
    playCoin();
    paintHud();
    persist();
  }

  function triggerSpin() {
    if (spinning) return;
    spinning = true;
    spinUntil = performance.now() + 1600;
    result = null;
    reelTick = 0;
    slotEl.hidden = false;
    slotText.textContent = "Reels are spinning...";
    PPB.audio.play("crank", { channel: "module" });
  }

  function finishSpin() {
    var bag = ["giant", "giant", "giant", "gem", "gem", "gem", "duck", "cake", "cat", "console", "crown"];
    result = bag[Math.floor(Math.random() * bag.length)];
    var label = {
      giant: "Giant coins rain down!",
      gem: "Gems spill over the lip!",
      duck: "A Duck plushie!",
      cake: "Strawberry Cake plushie!",
      cat: "Lucky Cat plushie!",
      console: "Handheld Console plushie!",
      crown: "A tiny Crown plushie!"
    }[result];
    slotText.textContent = label;
    PPB.audio.play("win", { channel: "module" });
    if (trophies[result] != null) {
      trophies[result] += 1;
      paintTrophies();
    }
    var kind = result === "gem" ? "gem" : "giant";
    var count = result === "gem" ? 7 : 8;
    for (var i = 0; i < count; i++) {
      rain.push({
        at: performance.now() + i * 90,
        kind: kind,
        x: platform.x + 16 + Math.random() * (platform.w - 32)
      });
    }
    persist();
    var hide = setTimeout(function () {
      spinning = false;
      if (slotEl) slotEl.hidden = true;
    }, 1400);
    timeouts.push(hide);
  }

  function step(dt) {
    pusherT += dt;
    var box = pusherBox();
    var ready = [];
    rain = rain.filter(function (drop) {
      if (performance.now() >= drop.at) {
        if (coins.length < 70) coins.push(makeCoin(drop.x, platform.y + 8, drop.kind));
        return false;
      }
      return true;
    });
    coins.forEach(function (coin) {
      if (!isFinite(coin.x) || !isFinite(coin.y)) {
        coin.dead = true;
        return;
      }
      coin.x += coin.vx * dt;
      coin.y += coin.vy * dt;
      var damp = Math.exp(-1.35 * dt);
      coin.vx *= damp;
      coin.vy *= damp;
      if (coin.falling) coin.vy += 360 * dt;
      else hitPusher(coin, box);
      var nearFront = coin.y > lipY() - 34;
      if (!coin.falling && !nearFront) {
        if (coin.x < platform.x + coin.r) { coin.x = platform.x + coin.r; coin.vx = Math.abs(coin.vx); }
        if (coin.x > platform.x + platform.w - coin.r) {
          coin.x = platform.x + platform.w - coin.r;
          coin.vx = -Math.abs(coin.vx);
        }
        if (coin.y < platform.y + coin.r) { coin.y = platform.y + coin.r; coin.vy *= -0.2; }
      }
      if (!coin.falling && nearFront && (coin.x < platform.x || coin.x > platform.x + platform.w)) {
        coin.falling = true;
        coin.gutter = true;
      }
      if (!coin.falling && coin.y >= lipY()) {
        coin.falling = true;
        coin.gutter = false;
      }
      if (!coin.falling && !spinning && coin.vy > 40 && coin.y > lipY() - 8) {
        if (Math.abs(coin.x - basketX()) < 12) {
          coin.dead = true;
          triggerSpin();
        }
      }
      var sp = Math.hypot(coin.vx, coin.vy);
      if (sp > 260) { coin.vx *= 260 / sp; coin.vy *= 260 / sp; }
      if (coin.falling && coin.y > H - 16) {
        coin.dead = true;
        if (coin.gutter) PPB.audio.play("lose", { channel: "module" });
        else award(coin.kind);
      }
    });
    for (var pass = 0; pass < 2; pass++) {
      for (var i = 0; i < coins.length; i++) {
        for (var j = i + 1; j < coins.length; j++) {
          if (!coins[i].falling && !coins[j].falling) resolvePair(coins[i], coins[j]);
        }
      }
    }
    coins = coins.filter(function (coin) { return !coin.dead; });
    if (auto && hopper > 0 && coins.length < 60 && performance.now() > autoAt) {
      autoAt = performance.now() + 180;
      dropAt(platform.x + 18 + Math.random() * (platform.w - 36));
    }
    if (spinning && !result && performance.now() > spinUntil) finishSpin();
  }

  function fillDisc(ctx, cx, cy, r, color) {
    ctx.fillStyle = color;
    var rr = r * r;
    for (var y = -r; y <= r; y++) {
      for (var x = -r; x <= r; x++) {
        if (x * x + y * y <= rr) ctx.fillRect((cx + x) | 0, (cy + y) | 0, 1, 1);
      }
    }
  }

  function drawCoin(ctx, coin) {
    var p = project(coin.x, coin.y);
    var r = Math.max(3, Math.round(coin.r * p.s));
    var color = coin.kind === "gem" ? PPB.palette.mint : coin.kind === "giant" ? PPB.palette.gold : PPB.palette.gold;
    ctx.fillStyle = PPB.palette.brown;
    for (var edge = 1; edge <= 3; edge++) {
      ctx.fillRect((p.x - r + 1) | 0, (p.y + r - 1 + edge) | 0, r * 2 - 2, 1);
    }
    fillDisc(ctx, p.x | 0, p.y | 0, r, color);
    if (coin.kind === "gem") fillDisc(ctx, p.x | 0, p.y | 0, Math.max(2, r - 2), PPB.palette.cream);
    ctx.fillStyle = PPB.palette.cream;
    ctx.fillRect((p.x - 2) | 0, (p.y - 2) | 0, 2, 2);
  }

  function draw() {
    if (!canvas) return;
    var ctx = canvas.getContext("2d");
    var c = PPB.palette;
    ctx.fillStyle = c.brown;
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = c.coral;
    ctx.fillRect(8, platform.y, 22, platform.h + 20);
    ctx.fillRect(W - 30, platform.y, 22, platform.h + 20);
    ctx.fillStyle = c.peach;
    ctx.fillRect(18, lipY() + 8, W - 36, 28);
    for (var row = 0; row < platform.h; row++) {
      var t = row / platform.h;
      var inset = (1 - t) * 14;
      ctx.fillStyle = row % 10 < 5 ? c.cream : c.peach;
      ctx.fillRect(platform.x + inset, platform.y + row, platform.w - inset * 2, 1);
    }
    var sorted = coins.slice().sort(function (a, b) { return a.y - b.y; });
    sorted.forEach(function (coin) { if (!coin.falling) drawCoin(ctx, coin); });
    var box = pusherBox();
    var left = project(box.x, box.y);
    var right = project(box.x + box.w, box.y);
    ctx.fillStyle = c.gold;
    ctx.fillRect(left.x, left.y, Math.max(4, right.x - left.x), 8);
    ctx.fillStyle = c.brown;
    ctx.fillRect(left.x, left.y + 8, Math.max(4, right.x - left.x), 3);
    ctx.fillStyle = c.coral;
    for (var stripe = 0; stripe < 4; stripe++) ctx.fillRect(left.x + 6 + stripe * 14, left.y + 2, 4, 4);
    var bp = project(basketX(), lipY() - 8);
    ctx.fillStyle = c.mint;
    ctx.fillRect(bp.x - 10, bp.y - 8, 20, 10);
    ctx.fillStyle = c.brown;
    ctx.fillRect(bp.x - 10, bp.y + 2, 20, 3);
    ctx.fillStyle = c.gold;
    ctx.fillRect(bp.x - 2, bp.y - 4, 4, 4);
    sorted.forEach(function (coin) { if (coin.falling) drawCoin(ctx, coin); });
    if (spinning) {
      reelTick += 1;
      var keys = ["giant", "gem", "duck", "cake", "cat", "console", "crown"];
      for (var i = 0; i < 3; i++) {
        var key = result && reelTick > 20 + i * 8 ? (i === 1 ? result : keys[(reelTick + i) % keys.length]) : keys[(reelTick + i * 3) % keys.length];
        paintReel(reelEls[i], key);
      }
    }
  }

  function paintReel(el, key) {
    if (!el) return;
    var ctx = el.getContext("2d");
    ctx.fillStyle = PPB.palette.peach;
    ctx.fillRect(0, 0, 16, 16);
    if (key === "giant") {
      ctx.fillStyle = PPB.palette.gold;
      ctx.fillRect(3, 3, 10, 10);
      ctx.fillStyle = PPB.palette.brown;
      ctx.fillRect(3, 12, 10, 2);
    } else if (key === "gem") {
      PPB.drawSprite(ctx, sprites.prizes.gem.a, 0, 0);
    } else if (sprites.prizes[key]) {
      PPB.drawSprite(ctx, sprites.prizes[key].a, 0, 0);
    }
  }

  function loop(now) {
    raf = requestAnimationFrame(loop);
    var dt = Math.min(0.033, (now - last) / 1000 || 0.016);
    last = now;
    step(dt);
    draw();
  }

  function paintHud() {
    if (hopperEl) hopperEl.textContent = "Hopper " + hopper;
    if (scoreEl) scoreEl.textContent = "Won " + score;
  }

  function paintTrophies() {
    if (!trophyEl) return;
    trophyEl.innerHTML = "";
    PRIZES.forEach(function (item) {
      var card = document.createElement("div");
      card.className = "trophy";
      var icon = document.createElement("canvas");
      icon.width = 16;
      icon.height = 16;
      PPB.drawSprite(icon.getContext("2d"), sprites.prizes[item[0]].a, 0, 0);
      var count = document.createElement("span");
      count.textContent = item[1] + " " + (trophies[item[0]] || 0);
      card.appendChild(icon);
      card.appendChild(count);
      trophyEl.appendChild(card);
    });
  }

  function dropAt(x) {
    if (hopper <= 0) return false;
    if (coins.length >= 70) return false;
    hopper -= 1;
    var clamped = Math.max(platform.x + 12, Math.min(platform.x + platform.w - 12, x));
    coins.push(makeCoin(clamped, platform.y + 10, "normal"));
    paintHud();
    persist();
    return true;
  }

  function addCoins(n) {
    hopper += n;
    paintHud();
    persist();
    PPB.audio.play("coin", { channel: "module" });
  }

  function nudge() {
    coins.forEach(function (coin) {
      if (!coin.falling) {
        coin.vx += (Math.random() - 0.5) * 160;
        coin.vy += 40 + Math.random() * 80;
      }
    });
    var stage = root.querySelector(".pusher-stage");
    stage.classList.add("shake");
    var timer = setTimeout(function () { if (stage) stage.classList.remove("shake"); }, 180);
    timeouts.push(timer);
    PPB.audio.play("boop", { channel: "module" });
  }

  function build(container) {
    loadSave();
    seedPile();
    container.innerHTML = "";
    root = document.createElement("div");
    root.className = "pusher";
    var hud = document.createElement("div");
    hud.className = "hud";
    hopperEl = document.createElement("span");
    scoreEl = document.createElement("span");
    hud.appendChild(hopperEl);
    hud.appendChild(scoreEl);
    var stage = document.createElement("div");
    stage.className = "pusher-stage";
    canvas = document.createElement("canvas");
    canvas.width = W;
    canvas.height = H;
    canvas.setAttribute("aria-label", "Coin pusher");
    slotEl = document.createElement("div");
    slotEl.className = "slot";
    slotEl.hidden = true;
    var title = document.createElement("p");
    title.className = "font-pixel";
    title.textContent = "SPIN";
    var reels = document.createElement("div");
    reels.className = "reels";
    reelEls = [0, 1, 2].map(function () {
      var reel = document.createElement("canvas");
      reel.width = 16;
      reel.height = 16;
      reels.appendChild(reel);
      return reel;
    });
    slotText = document.createElement("p");
    slotText.textContent = "Reels are spinning...";
    slotEl.appendChild(title);
    slotEl.appendChild(reels);
    slotEl.appendChild(slotText);
    stage.appendChild(canvas);
    stage.appendChild(slotEl);
    var buttons = document.createElement("div");
    buttons.className = "btn-grid";
    function action(label, quiet, fn) {
      var btn = document.createElement("button");
      btn.type = "button";
      btn.className = "px-btn";
      btn.textContent = label;
      if (quiet) btn.setAttribute("data-quiet", "");
      btn.addEventListener("click", fn);
      buttons.appendChild(btn);
      return btn;
    }
    action("+100 Coins", false, function () { addCoins(100); });
    action("+999 Coins", false, function () { addCoins(999); });
    var autoBtn = action("Auto-Drop", true, function () {
      auto = !auto;
      autoBtn.classList.toggle("is-on", auto);
      autoBtn.style.background = auto ? PPB.palette.mint : PPB.palette.gold;
      autoBtn.setAttribute("aria-pressed", auto ? "true" : "false");
    });
    autoBtn.setAttribute("aria-pressed", "false");
    action("Nudge Machine", true, nudge);
    var hint = document.createElement("p");
    hint.className = "hint";
    hint.textContent = "Tap the glass to drop a coin. Front lip scores, side gutters swallow.";
    trophyEl = document.createElement("div");
    trophyEl.className = "trophies";
    root.appendChild(hud);
    root.appendChild(stage);
    root.appendChild(buttons);
    root.appendChild(hint);
    root.appendChild(trophyEl);
    container.appendChild(root);
    paintHud();
    paintTrophies();
    canvas.addEventListener("pointerdown", function (event) {
      var rect = canvas.getBoundingClientRect();
      var x = (event.clientX - rect.left) * (canvas.width / rect.width);
      var mapped = platform.x + ((x - 20) / (W - 40)) * platform.w;
      if (!dropAt(mapped)) {
        hint.textContent = hopper <= 0 ? "Hopper is empty. Add a stack of coins." : "The table is full. Let a few fall.";
      }
    });
    last = performance.now();
    raf = requestAnimationFrame(loop);
  }

  window.PPBModules.pusher = {
    id: "pusher",
    title: "Lucky Pusher",
    mount: function (container) {
      var token = ++life;
      spinning = false;
      result = null;
      rain = [];
      auto = false;
      loadSprites().then(function (data) {
        if (token !== life) return;
        sprites = data;
        build(container);
      }).catch(function () {
        if (token !== life) return;
        var p = document.createElement("p");
        p.className = "boot-error";
        p.textContent = "The pusher jammed. Head home and try again.";
        container.appendChild(p);
      });
    },
    unmount: function () {
      life += 1;
      if (raf) cancelAnimationFrame(raf);
      raf = 0;
      timeouts.forEach(function (id) { clearTimeout(id); });
      timeouts = [];
      persist();
      PPB.audio.stopModule();
      canvas = null;
      root = null;
      slotEl = null;
      coins = [];
      spinning = false;
    }
  };
})();
