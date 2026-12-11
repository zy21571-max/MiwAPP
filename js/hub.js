(function () {
  var PPB = window.PPB;
  var homeBtn = document.getElementById("home-btn");
  var muteBtn = document.getElementById("mute-btn");
  var titleEl = document.getElementById("top-title");
  var viewHome = document.getElementById("view-home");
  var viewModule = document.getElementById("view-module");
  var moduleRoot = document.getElementById("module-root");

  var MODULES = [
    { id: "gacha", title: "Bite Gacha", sticker: "BITE\nGACHA", blurb: "Nearby snacks", accent: "#FF8B94" },
    { id: "sanctuary", title: "Pixel Sanctuary", sticker: "PIXEL\nDEN", blurb: "Cats and a sea", accent: "#A8E6CF" },
    { id: "pusher", title: "Lucky Pusher", sticker: "LUCKY\nPUSH", blurb: "Coins and prizes", accent: "#FFD166" },
    { id: "ledger", title: "Berry Ledger", sticker: "BERRY\nBOOK", blurb: "Cozy coin journal", accent: "#D98A6C" },
    { id: "frog", title: "Pocket Frog", sticker: "POCKET\nFROG", blurb: "Garden and trips", accent: "#7EC850" },
    { id: "antistress", title: "Antistress", sticker: "ANTI\nSTRESS", blurb: "Soft sensory toys", accent: "#8FD3FF" },
  ];

  var ICONS = {
    gacha: PPB.grid(`
      ................
      .....bbbbbb.....
      ...bbkkkkkkbb...
      ..bkwwkwwkwwkb..
      ..bkkkkkkkkkkb..
      ...bbkkkkkkbb...
      .....b....b.....
      .....bbbbbb.....
      ....bwwwwwwb....
      ....bwggggwb....
      ....bwwwwwwb....
      .....bbbbbb.....
      ......b..b......
      .....bb..bb.....
      ................
      ................
    `),
    sanctuary: PPB.grid(`
      ................
      ....b......b....
      ...bbb....bbb...
      ...bkb....bkb...
      ...bbbbbbbbbb...
      ..bbwwbbwwbbbb..
      ..bbbbbbbbbbbb..
      ...bbbkkbbbbb...
      ..bbbbbbbbbbbb..
      .bbbbbbbbbbbbbb.
      .bbb.bbbbb.bbb..
      ..b...bbb...b...
      ................
      ................
      ....gg....gg....
      ................
    `),
    pusher: PPB.grid(`
      ................
      ......bbbb......
      ....bbggggbb....
      ...bggwwwwggb...
      ...bggggggggb...
      ...bggggggggb...
      ...bgggbbgggb...
      ...bggggggggb...
      ....bbggggbb....
      ......bbbb......
      ................
      ....bbbbbbbb....
      ....bggggggb....
      ....bbbbbbbb....
      ................
      ................
    `),
    ledger: PPB.grid(`
      ................
      ...bbbbbbbbbb...
      ...bwwwwwwwwb...
      ...bwkkkkkwwb...
      ...bwwwwwwwwb...
      ...bwwbwwbwwb...
      ...bwwwwwwwwb...
      ...bkkkkkkkkb...
      ...bwwwwwwwwb...
      ...bwwwwwwwwb...
      ...bbbbbbbbbb...
      ....b......b....
      ...mmb....bmm...
      ................
      ................
      ................
    `),
    frog: PPB.grid(`
      ................
      ......gggg......
      ....gggggggg....
      ...gggwwwwggg...
      ...ggbwwwwbgg...
      ...gggggggggg...
      ....gggggggg....
      ...gggggggggg...
      ...ggg....ggg...
      ....gg....gg....
      ................
      ................
      ................
      ................
      ................
      ................
    `),
    antistress: PPB.grid(`
      ................
      .....bbbbbb.....
      ...bbwwwwwwbb...
      ..bwwwwwwwwwwb..
      ..bwwwggggwwwb..
      ..bwwwggggwwwb..
      ..bwwwwwwwwwwb..
      ...bbwwwwwwbb...
      .....bbbbbb.....
      ................
      ....bbbbbbbb....
      ...bbwwwwwwbb...
      ....bbbbbbbb....
      ................
      ................
      ................
    `),
  };

  var CAT_A = PPB.grid(`
    ................
    ................
    .....rrrr.......
    ....rrrrrr.r....
    ....rwwrrrrr....
    ....rbbbrrrr....
    ....rrrrrrr.....
    .....rrrrr......
    ....rrrrrr......
    ...rrrrrrr......
    ...rr.rr.r......
    ...r..r..r......
    ................
    ................
    ................
    ................
  `);

  var CAT_B = PPB.grid(`
    ................
    ................
    .....rrrr.......
    ....rrrrrr.r....
    ....rwwrrrrr....
    ....rbbbrrrr....
    ....rrrrrrr.....
    .....rrrrr......
    ....rrrrrr......
    ...rrrrrrr......
    ..r.rr.rr.......
    .r...r..r.......
    ................
    ................
    ................
    ................
  `);

  var homeRaf = 0;
  var homeOn = false;
  var current = null;
  var opening = false;
  var openSeq = 0;
  var roomCanvas = null;

  function greeting(date) {
    var h = date.getHours();
    if (h < 5) return "Night owls get snacks";
    if (h < 12) return "Good morning, pixel pal";
    if (h < 17) return "Good afternoon, pixel pal";
    if (h < 21) return "Good evening, pixel pal";
    return "Good night, pixel pal";
  }

  function skyFor(hour) {
    if (hour >= 5 && hour < 12) return { fill: PPB.palette.mint, orb: PPB.palette.gold, ox: 28, oy: 18, night: false };
    if (hour >= 12 && hour < 17) return { fill: PPB.palette.cream, orb: PPB.palette.gold, ox: 22, oy: 22, night: false };
    if (hour >= 17 && hour < 21) return { fill: PPB.palette.pink, orb: PPB.palette.coral, ox: 16, oy: 30, night: false };
    return { fill: PPB.palette.brown, orb: PPB.palette.cream, ox: 30, oy: 18, night: true };
  }

  function drawRoom(now) {
    if (!roomCanvas) return;
    var ctx = roomCanvas.getContext("2d");
    var tick = Math.floor(now / 140);
    var hour = new Date().getHours();
    var sky = skyFor(hour);
    var c = PPB.palette;
    ctx.clearRect(0, 0, 160, 96);
    ctx.fillStyle = c.peach;
    ctx.fillRect(0, 0, 160, 96);
    ctx.fillStyle = c.brown;
    ctx.fillRect(0, 0, 160, 10);
    ctx.fillStyle = c.coral;
    for (var beam = 0; beam < 160; beam += 16) ctx.fillRect(beam, 0, 3, 10);

    for (var y = 62; y < 96; y += 8) {
      for (var x = 0; x < 160; x += 8) {
        ctx.fillStyle = ((x / 8) + (y / 8)) % 2 === 0 ? c.coral : c.brown;
        ctx.fillRect(x, y, 8, 8);
      }
    }

    ctx.fillStyle = c.mint;
    ctx.fillRect(48, 74, 64, 16);
    ctx.fillStyle = c.pink;
    ctx.fillRect(52, 78, 56, 8);

    ctx.fillStyle = c.brown;
    ctx.fillRect(8, 16, 44, 36);
    ctx.fillStyle = sky.fill;
    ctx.fillRect(12, 20, 36, 28);
    ctx.fillStyle = sky.orb;
    ctx.fillRect(sky.ox, sky.oy, 8, 8);
    if (sky.night) {
      ctx.fillStyle = c.gold;
      ctx.fillRect(16, 24, 2, 2);
      ctx.fillRect(24, 32, 2, 2);
      ctx.fillRect(36, 26, 2, 2);
      if (tick % 8 < 4) ctx.fillRect(20, 38, 2, 2);
    }

    ctx.fillStyle = c.brown;
    ctx.fillRect(58, 34, 44, 4);
    ctx.fillStyle = c.mint;
    ctx.fillRect(62, 26, 6, 8);
    ctx.fillStyle = c.pink;
    ctx.fillRect(72, 28, 8, 6);
    ctx.fillStyle = c.gold;
    ctx.fillRect(86, 24, 6, 10);

    ctx.fillStyle = c.brown;
    ctx.fillRect(78, 10, 2, 12);
    ctx.fillStyle = c.gold;
    ctx.fillRect(72, 20, 14, 6);
    if (tick % 10 < 8) {
      ctx.fillStyle = c.peach;
      ctx.fillRect(74, 26, 10, 2);
    }

    ctx.fillStyle = c.brown;
    ctx.fillRect(114, 20, 40, 50);
    ctx.fillStyle = c.cream;
    ctx.fillRect(118, 24, 32, 26);
    ctx.fillStyle = tick % 12 < 10 ? c.mint : c.gold;
    ctx.fillRect(120, 26, 28, 18);
    ctx.fillStyle = c.brown;
    ctx.fillRect(124 + (tick % 4) * 4, 32, 6, 6);
    ctx.fillStyle = c.gold;
    ctx.fillRect(118, 52, 32, 6);
    ctx.fillStyle = c.pink;
    ctx.fillRect(122, 62, 6, 4);
    ctx.fillStyle = c.gold;
    ctx.fillRect(132, 62, 4, 4);
    ctx.fillStyle = tick % 6 < 3 ? c.mint : c.brown;
    ctx.fillRect(146, 62, 3, 3);

    var span = 46;
    var p = tick % (span * 2);
    var forward = p < span;
    var cx = 16 + (forward ? p : span * 2 - p);
    PPB.drawSprite(ctx, (tick % 8 < 4) ? CAT_A : CAT_B, cx, 46, { flip: !forward });
  }

  function homeLoop(ts) {
    if (!homeOn) return;
    homeRaf = requestAnimationFrame(homeLoop);
    if (window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      drawRoom(0);
      homeOn = false;
      return;
    }
    drawRoom(ts || performance.now());
  }

  function startHome() {
    if (document.hidden || homeOn) return;
    homeOn = true;
    homeRaf = requestAnimationFrame(homeLoop);
  }

  function stopHome() {
    homeOn = false;
    if (homeRaf) cancelAnimationFrame(homeRaf);
    homeRaf = 0;
  }

  function updateGreeting() {
    var el = document.getElementById("greeting");
    if (el) el.textContent = greeting(new Date());
  }

  function renderHome() {
    viewHome.innerHTML = "";
    var frame = document.createElement("div");
    frame.className = "room-frame";
    roomCanvas = document.createElement("canvas");
    roomCanvas.width = 160;
    roomCanvas.height = 96;
    roomCanvas.setAttribute("aria-hidden", "true");
    frame.appendChild(roomCanvas);
    viewHome.appendChild(frame);

    var greet = document.createElement("p");
    greet.id = "greeting";
    greet.className = "greeting";
    viewHome.appendChild(greet);

    var sub = document.createElement("p");
    sub.className = "subhead";
    sub.textContent = "Pick a cartridge, pal.";
    viewHome.appendChild(sub);

    var grid = document.createElement("div");
    grid.className = "cart-grid";
    MODULES.forEach(function (mod) {
      var btn = document.createElement("button");
      btn.type = "button";
      btn.className = "cartridge";
      btn.style.setProperty("--accent", mod.accent);
      btn.setAttribute("aria-label", mod.title);
      var ridge = document.createElement("span");
      ridge.className = "cart-ridge";
      ridge.setAttribute("aria-hidden", "true");
      var icon = document.createElement("canvas");
      icon.className = "cart-icon";
      icon.width = 16;
      icon.height = 16;
      var ictx = icon.getContext("2d");
      ictx.fillStyle = PPB.palette.cream;
      ictx.fillRect(0, 0, 16, 16);
      PPB.drawSprite(ictx, ICONS[mod.id], 0, 0);
      var label = document.createElement("span");
      label.className = "cart-label";
      var name = document.createElement("span");
      name.className = "cart-name";
      name.textContent = mod.sticker;
      var blurb = document.createElement("span");
      blurb.className = "cart-blurb";
      blurb.textContent = mod.blurb;
      label.appendChild(name);
      label.appendChild(blurb);
      btn.appendChild(ridge);
      btn.appendChild(icon);
      btn.appendChild(label);
      btn.addEventListener("click", function () { openModule(mod.id); });
      grid.appendChild(btn);
    });
    viewHome.appendChild(grid);
    updateGreeting();
    startHome();
  }

  function showHomeChrome() {
    viewModule.hidden = true;
    viewHome.hidden = false;
    homeBtn.hidden = true;
    titleEl.textContent = "Pocket Pixel Box";
    moduleRoot.innerHTML = "";
    updateGreeting();
    startHome();
  }

  function showModuleChrome(title) {
    stopHome();
    viewHome.hidden = true;
    viewModule.hidden = false;
    homeBtn.hidden = false;
    titleEl.textContent = title;
  }

  function safeUnmount() {
    if (!current || !current.mounted) return;
    try {
      current.mod.unmount();
    } catch (err) {
      PPB.lastError = String((err && err.message) || err);
    }
    current.mounted = false;
    PPB.audio.stopModule();
  }

  function loadCss(href) {
    if (document.querySelector('link[data-ppb-href="' + href + '"]')) return;
    var link = document.createElement("link");
    link.rel = "stylesheet";
    link.href = href;
    link.setAttribute("data-ppb-href", href);
    document.head.appendChild(link);
  }

  function loadScript(src) {
    return new Promise(function (resolve, reject) {
      if (document.querySelector('script[data-ppb-src="' + src + '"]')) {
        resolve();
        return;
      }
      var script = document.createElement("script");
      script.src = src;
      script.setAttribute("data-ppb-src", src);
      script.onload = function () { resolve(); };
      script.onerror = function () { reject(new Error("script")); };
      document.body.appendChild(script);
    });
  }

  function bootError() {
    moduleRoot.innerHTML = "";
    var p = document.createElement("p");
    p.className = "boot-error";
    p.textContent = "This cartridge sputtered. Head home and try again.";
    moduleRoot.appendChild(p);
    showModuleChrome("Oops");
    current = null;
  }

  function openModule(id) {
    if (opening) return;
    var meta = MODULES.filter(function (m) { return m.id === id; })[0];
    if (!meta) return;
    var seq = ++openSeq;
    opening = true;
    PPB.audio.play("open");
    safeUnmount();
    current = null;
    moduleRoot.innerHTML = "";
    showModuleChrome(meta.title);
    loadCss("./modules/" + id + "/style.css");
    loadScript("./modules/" + id + "/index.js").then(function () {
      if (seq !== openSeq) return;
      var mod = window.PPBModules && window.PPBModules[id];
      if (!mod || typeof mod.mount !== "function") {
        bootError();
        return;
      }
      current = { id: id, mod: mod, mounted: false };
      try {
        mod.mount(moduleRoot);
        current.mounted = true;
      } catch (err) {
        PPB.lastError = String((err && err.message) || err);
        bootError();
      }
    }).catch(function () {
      if (seq !== openSeq) return;
      bootError();
    }).then(function () {
      if (seq === openSeq) opening = false;
    });
  }

  function goHome() {
    openSeq += 1;
    opening = false;
    safeUnmount();
    current = null;
    PPB.audio.play("back");
    showHomeChrome();
  }

  function syncMute() {
    var muted = PPB.audio.isMuted();
    muteBtn.textContent = muted ? "Muted" : "Mute";
    muteBtn.setAttribute("aria-pressed", muted ? "true" : "false");
    muteBtn.classList.toggle("is-muted", muted);
  }

  PPB.goHome = goHome;
  PPB.openModule = openModule;
  PPB.modules = MODULES.map(function (m) { return { id: m.id, title: m.title }; });

  homeBtn.addEventListener("click", goHome);
  muteBtn.addEventListener("click", function () {
    var muted = PPB.audio.toggle();
    syncMute();
    if (!muted) PPB.audio.play("toggle");
  });

  document.addEventListener("click", function (event) {
    var btn = event.target.closest(".px-btn, .px-chip, .cat-btn");
    if (!btn || btn.dataset.quiet != null) return;
    PPB.audio.play("tap");
  });

  function pressFrom(event) {
    var el = event.target.closest(".px-btn, .cartridge, .px-chip, .key");
    if (el) el.classList.add("is-down");
  }
  function releasePress() {
    document.querySelectorAll(".is-down").forEach(function (el) { el.classList.remove("is-down"); });
  }
  document.addEventListener("pointerdown", function (event) {
    PPB.audio.unlock();
    pressFrom(event);
  }, true);
  document.addEventListener("pointerup", releasePress);
  document.addEventListener("pointercancel", releasePress);

  document.addEventListener("visibilitychange", function () {
    if (document.hidden) {
      stopHome();
      if (current && current.mounted) {
        safeUnmount();
        current.resume = true;
      }
      PPB.audio.suspend();
    } else {
      PPB.audio.resume();
      if (current && current.resume && current.mod) {
        current.resume = false;
        try {
          current.mod.mount(moduleRoot);
          current.mounted = true;
        } catch (err) {
          PPB.lastError = String((err && err.message) || err);
          bootError();
        }
      } else if (!current) {
        startHome();
      }
    }
  });

  if ("serviceWorker" in navigator) {
    window.addEventListener("load", function () {
      navigator.serviceWorker.register("./sw.js").catch(function (err) {
        PPB.lastError = "sw " + String((err && err.message) || err);
      });
    });
  }

  syncMute();
  renderHome();
  setInterval(updateGreeting, 30000);
})();
