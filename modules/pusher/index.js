(function () {
  var PPB = window.PPB;
  window.PPBModules = window.PPBModules || {};

  var W = 180;
  var H = 250;
  var platform = { x: 34, y: 46, w: 112, h: 118 };
  var MAX_COINS = 42;
  var COIN_CAP = 9999;
  var life = 0;
  var raf = 0;
  var last = 0;
  var sprites = null;
  var canvas = null;
  var root = null;
  var balanceEl = null;
  var trophyEl = null;
  var slotEl = null;
  var reelEls = [];
  var slotText = null;
  var coins = [];
  var balance = 20;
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
  var shelfPrizes = [
    { key: "duck", x: 42, bob: 0 },
    { key: "cake", x: 70, bob: 0.7 },
    { key: "cat", x: 98, bob: 1.4 },
    { key: "crown", x: 126, bob: 2.1 }
  ];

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
    return { balance: 20, trophies: { duck: 0, cake: 0, cat: 0, console: 0, crown: 0 } };
  }

  function loadSave() {
    var data = PPB.storage.get("pusher", null) || defaultSave();
    // Migrate old hopper + score into one balance
    if (typeof data.balance === "number") {
      balance = data.balance;
    } else {
      balance = (data.hopper || 0) + (data.score || 0);
    }
    if (balance > COIN_CAP) balance = balance % (COIN_CAP + 1);
    if (balance < 0) balance = 0;
    trophies = Object.assign({ duck: 0, cake: 0, cat: 0, console: 0, crown: 0 }, data.trophies || {});
  }

  function persist() {
    PPB.storage.set("pusher", { balance: balance, trophies: trophies });
  }

  function addBalance(n) {
    var next = balance + n;
    if (next > COIN_CAP) balance = 0;
    else if (next < 0) balance = 0;
    else balance = next;
    paintHud();
    persist();
  }

  function lipY() { return platform.y + platform.h; }

  function makeCoin(x, y, kind) {
    return {
      x: x,
      y: y,
      vx: (Math.random() - 0.5) * 20,
      vy: 8 + Math.random() * 16,
      r: kind === "giant" ? 9 : 5.5,
      kind: kind || "normal",
      falling: false,
      gutter: false,
      stuck: 0
    };
  }

  function seedPile() {
    coins = [];
    for (var i = 0; i < 14; i++) {
      var c = makeCoin(
        platform.x + 16 + Math.random() * (platform.w - 32),
        platform.y + 52 + Math.random() * 52,
        "normal"
      );
      c.vx = 0;
      c.vy = 0;
      coins.push(c);
    }
  }

  function pusherBox() {
    var travel = 54;
    var y = platform.y + 4 + (Math.sin(pusherT * 1.35) + 1) / 2 * travel;
    var vy = Math.cos(pusherT * 1.35) * 1.35 * travel / 2;
    return { x: platform.x + 4, y: y, w: platform.w - 8, h: 16, vy: vy };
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
    // Solid bar: push coins whose centers overlap the bar vertically and horizontally
    var top = box.y;
    var bottom = box.y + box.h;
    var left = box.x;
    var right = box.x + box.w;
    if (coin.x + coin.r < left || coin.x - coin.r > right) return;
    if (coin.y + coin.r < top || coin.y - coin.r > bottom + 4) return;
    // If coin is in front of the advancing face, shove it forward
    if (box.vy > 0 && coin.y >= top - coin.r) {
      var face = bottom;
      if (coin.y < face + coin.r) {
        coin.y = face + coin.r + 0.5;
        coin.vy = Math.max(coin.vy, box.vy * 1.35 + 18);
        coin.vx += (Math.random() - 0.5) * 24;
        coin.stuck = 0;
      }
    } else if (box.vy <= 0) {
      // Retracting: light contact only
      if (coin.y < bottom && coin.y > top) {
        coin.y = bottom + coin.r * 0.2;
      }
    }
  }

  function resolvePair(a, b) {
    var dx = b.x - a.x;
    var dy = b.y - a.y;
    var dist = Math.hypot(dx, dy) || 0.001;
    var min = a.r + b.r - 0.2;
    if (dist >= min) return;
    var nx = dx / dist;
    var ny = dy / dist;
    var overlap = (min - dist) * 0.55;
    a.x -= nx * overlap;
    a.y -= ny * overlap;
    b.x += nx * overlap;
    b.y += ny * overlap;
    var rel = (a.vx - b.vx) * nx + (a.vy - b.vy) * ny;
    if (rel > 0) {
      var j = rel * 0.55;
      a.vx -= nx * j;
      a.vy -= ny * j;
      b.vx += nx * j;
      b.vy += ny * j;
    }
    // Prefer forward drift when jammed side-by-side
    if (Math.abs(ny) < 0.35 && Math.abs(nx) > 0.65) {
      a.vy += 6;
      b.vy += 6;
    }
  }

  function playCoin() {
    var now = performance.now();
    if (now - soundAt < 90) return;
    soundAt = now;
    PPB.audio.play("coin", { channel: "module" });
  }

  function award(kind) {
    var n = kind === "gem" ? 10 : kind === "giant" ? 5 : 1;
    addBalance(n);
    playCoin();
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
    var count = result === "gem" ? 6 : 7;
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
    rain = rain.filter(function (drop) {
      if (performance.now() >= drop.at) {
        if (coins.length < MAX_COINS) coins.push(makeCoin(drop.x, platform.y + 8, drop.kind));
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
      var damp = Math.exp(-1.1 * dt);
      coin.vx *= damp;
      coin.vy *= damp;
      if (coin.falling) {
        coin.vy += 380 * dt;
      } else {
        hitPusher(coin, box);
        // Gentle forward creep so piles never freeze forever
        coin.vy += 10 * dt;
        var sp = Math.hypot(coin.vx, coin.vy);
        if (sp < 8) {
          coin.stuck = (coin.stuck || 0) + dt;
          if (coin.stuck > 0.9) {
            coin.vy += 28 + Math.random() * 20;
            coin.vx += (Math.random() - 0.5) * 30;
            coin.stuck = 0;
          }
        } else {
          coin.stuck = 0;
        }
      }
      var nearFront = coin.y > lipY() - 34;
      if (!coin.falling && !nearFront) {
        if (coin.x < platform.x + coin.r) { coin.x = platform.x + coin.r; coin.vx = Math.abs(coin.vx) * 0.6; }
        if (coin.x > platform.x + platform.w - coin.r) {
          coin.x = platform.x + platform.w - coin.r;
          coin.vx = -Math.abs(coin.vx) * 0.6;
        }
        if (coin.y < platform.y + coin.r + 2) { coin.y = platform.y + coin.r + 2; coin.vy = Math.max(coin.vy, 12); }
      }
      if (!coin.falling && nearFront && (coin.x < platform.x || coin.x > platform.x + platform.w)) {
        coin.falling = true;
        coin.gutter = true;
      }
      if (!coin.falling && coin.y >= lipY()) {
        coin.falling = true;
        coin.gutter = false;
      }
      if (!coin.falling && !spinning && coin.vy > 30 && coin.y > lipY() - 10) {
        if (Math.abs(coin.x - basketX()) < 12) {
          coin.dead = true;
          triggerSpin();
        }
      }
      var spd = Math.hypot(coin.vx, coin.vy);
      if (spd > 240) { coin.vx *= 240 / spd; coin.vy *= 240 / spd; }
      if (coin.falling && coin.y > H - 16) {
        coin.dead = true;
        if (coin.gutter) PPB.audio.play("lose", { channel: "module" });
        else award(coin.kind);
      }
    });
    // One cheap collision pass with early exit by y-sort bands
    var sorted = coins.slice().sort(function (a, b) { return a.y - b.y; });
    for (var i = 0; i < sorted.length; i++) {
      if (sorted[i].falling) continue;
      for (var j = i + 1; j < sorted.length; j++) {
        if (sorted[j].falling) continue;
        if (sorted[j].y - sorted[i].y > 18) break;
        resolvePair(sorted[i], sorted[j]);
      }
    }
    coins = coins.filter(function (coin) { return !coin.dead; });
    if (auto && balance > 0 && coins.length < MAX_COINS - 2 && performance.now() > autoAt) {
      autoAt = performance.now() + 220;
      dropAt(platform.x + 18 + Math.random() * (platform.w - 36));
    }
    if (spinning && !result && performance.now() > spinUntil) finishSpin();
  }

  function fillDisc(ctx, cx, cy, r, color) {
    ctx.fillStyle = color;
    var rr = r * r;
    for (var y = -r; y <= r; y++) {
      var span = Math.sqrt(rr - y * y) | 0;
      ctx.fillRect((cx - span) | 0, (cy + y) | 0, span * 2 + 1, 1);
    }
  }

  function drawCoin(ctx, coin) {
    var p = project(coin.x, coin.y);
    var r = Math.max(3, Math.round(coin.r * p.s));
    var face = coin.kind === "gem" ? PPB.palette.mint : PPB.palette.gold;
    var rim = PPB.palette.coral;
    var dark = PPB.palette.brown;
    // Thickness / edge stack
    ctx.fillStyle = dark;
    ctx.fillRect((p.x - r + 1) | 0, (p.y + r - 1) | 0, r * 2 - 2, 3);
    ctx.fillStyle = rim;
    ctx.fillRect((p.x - r + 1) | 0, (p.y + r - 2) | 0, r * 2 - 2, 2);
    fillDisc(ctx, p.x | 0, p.y | 0, r, face);
    fillDisc(ctx, p.x | 0, (p.y - 1) | 0, Math.max(2, r - 2), coin.kind === "gem" ? PPB.palette.cream : "#FFE08A");
    ctx.fillStyle = PPB.palette.cream;
    ctx.fillRect((p.x - 2) | 0, (p.y - 2) | 0, 2, 2);
    if (coin.kind === "giant") {
      ctx.fillStyle = dark;
      ctx.fillRect((p.x - 1) | 0, (p.y - 2) | 0, 2, 4);
      ctx.fillRect((p.x - 2) | 0, (p.y - 1) | 0, 4, 2);
    }
  }

  function drawCabinet(ctx, now) {
    var c = PPB.palette;
    // Outer cabinet wood
    ctx.fillStyle = c.brown;
    ctx.fillRect(0, 0, W, H);
    // Side panels
    ctx.fillStyle = c.coral;
    ctx.fillRect(6, platform.y - 8, 26, platform.h + 36);
    ctx.fillRect(W - 32, platform.y - 8, 26, platform.h + 36);
    // Marquee lights
    for (var i = 0; i < 9; i++) {
      var on = Math.floor(now / 180 + i) % 2 === 0;
      ctx.fillStyle = on ? c.gold : c.pink;
      ctx.fillRect(14 + i * 18, 6, 8, 6);
    }
    // Top shelf for plushies
    ctx.fillStyle = c.peach;
    ctx.fillRect(28, 18, W - 56, 22);
    ctx.fillStyle = c.brown;
    ctx.fillRect(28, 38, W - 56, 3);
    shelfPrizes.forEach(function (item, idx) {
      var bob = Math.sin(now / 420 + item.bob) * 1.5;
      if (sprites.prizes[item.key]) {
        PPB.drawSprite(ctx, sprites.prizes[item.key].a, item.x, 20 + bob, { scale: 1 });
      }
    });
    // Playfield glass tint
    for (var row = 0; row < platform.h; row++) {
      var t = row / platform.h;
      var inset = (1 - t) * 14;
      ctx.fillStyle = row % 12 < 6 ? c.cream : "#F7E6C8";
      ctx.fillRect(platform.x + inset, platform.y + row, platform.w - inset * 2, 1);
    }
    // Metal rails
    ctx.fillStyle = c.gold;
    ctx.fillRect(platform.x - 2, platform.y, 3, platform.h);
    ctx.fillRect(platform.x + platform.w - 1, platform.y, 3, platform.h);
    // Coin tray
    ctx.fillStyle = c.peach;
    ctx.fillRect(18, lipY() + 6, W - 36, 30);
    ctx.fillStyle = c.coral;
    ctx.fillRect(22, lipY() + 10, W - 44, 18);
    ctx.fillStyle = c.gold;
    ctx.fillRect(40, lipY() + 14, W - 80, 8);
    // Neon title strip
    ctx.fillStyle = c.pink;
    ctx.fillRect(48, H - 18, 84, 10);
    ctx.fillStyle = c.cream;
    ctx.fillRect(52, H - 16, 8, 6);
    ctx.fillRect(64, H - 16, 8, 6);
    ctx.fillRect(76, H - 16, 8, 6);
  }

  function draw() {
    if (!canvas) return;
    var ctx = canvas.getContext("2d");
    var now = performance.now();
    drawCabinet(ctx, now);
    var sorted = coins.slice().sort(function (a, b) { return a.y - b.y; });
    sorted.forEach(function (coin) { if (!coin.falling) drawCoin(ctx, coin); });
    var box = pusherBox();
    var left = project(box.x, box.y);
    var right = project(box.x + box.w, box.y);
    var bw = Math.max(4, right.x - left.x);
    // Metallic pusher bar
    ctx.fillStyle = PPB.palette.gold;
    ctx.fillRect(left.x, left.y, bw, 10);
    ctx.fillStyle = "#FFE08A";
    ctx.fillRect(left.x + 2, left.y + 1, bw - 4, 3);
    ctx.fillStyle = PPB.palette.brown;
    ctx.fillRect(left.x, left.y + 10, bw, 4);
    ctx.fillStyle = PPB.palette.coral;
    for (var stripe = 0; stripe < 5; stripe++) ctx.fillRect(left.x + 4 + stripe * 16, left.y + 3, 5, 4);
    var bp = project(basketX(), lipY() - 8);
    ctx.fillStyle = PPB.palette.mint;
    ctx.fillRect(bp.x - 10, bp.y - 8, 20, 10);
    ctx.fillStyle = PPB.palette.brown;
    ctx.fillRect(bp.x - 10, bp.y + 2, 20, 3);
    ctx.fillStyle = PPB.palette.gold;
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
    if (balanceEl) balanceEl.textContent = "Coins " + balance;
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
    if (balance <= 0) return false;
    if (coins.length >= MAX_COINS) return false;
    addBalance(-1);
    var clamped = Math.max(platform.x + 12, Math.min(platform.x + platform.w - 12, x));
    coins.push(makeCoin(clamped, platform.y + 10, "normal"));
    return true;
  }

  function addCoins(n) {
    addBalance(n);
    PPB.audio.play("coin", { channel: "module" });
  }

  function nudge() {
    coins.forEach(function (coin) {
      if (!coin.falling) {
        coin.vx += (Math.random() - 0.5) * 180;
        coin.vy += 70 + Math.random() * 90;
        coin.stuck = 0;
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
    balanceEl = document.createElement("span");
    hud.appendChild(balanceEl);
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
    hint.textContent = "Tap the glass to drop a coin. Front lip scores, side gutters swallow. Coins cap at 9999 then reset.";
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
        hint.textContent = balance <= 0 ? "Out of coins. Add a stack." : "The table is full. Let a few fall.";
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
