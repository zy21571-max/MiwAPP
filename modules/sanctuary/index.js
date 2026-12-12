(function () {
  var PPB = window.PPB;
  window.PPBModules = window.PPBModules || {};

  var W = 180;
  var H = 220;
  var life = 0;
  var raf = 0;
  var sprites = null;
  var canvas = null;
  var statusEl = null;
  var feedNote = null;
  var root = null;
  var saveTimer = 0;
  var state = null;
  var tool = "pet";
  var pointer = null;
  var treats = [];
  var hearts = [];
  var zzz = [];
  var flakes = [];
  var bubbles = [];
  var ripples = [];
  var last = 0;
  var handlers = [];
  var windowHandlers = [];

  var BREEDS = [
    ["calico", "Calico"],
    ["tabby", "Orange Tabby"],
    ["tuxedo", "Tuxedo"],
    ["siamese", "Siamese"],
    ["persian", "White Persian"],
    ["black", "Black Cat"]
  ];
  var FISH = [
    ["clown", "Clownfish"],
    ["koi", "Kohaku Koi"],
    ["tang", "Blue Tang"],
    ["goldfish", "Chubby Goldfish"],
    ["axolotl", "Pink Axolotl"],
    ["jelly", "Pastel Jellyfish"],
    ["puffer", "Pufferfish"],
    ["shrimp", "Tiny Moss Shrimp"]
  ];

  var CAT_STYLES = [
    { id: "classic", label: "Classic" },
    { id: "cream", label: "Cream Soft" },
    { id: "mint", label: "Mint Soft" },
    { id: "gold", label: "Sunny Gold" }
  ];
  var FISH_STYLES = [
    { id: "classic", label: "Classic" },
    { id: "pastel", label: "Pastel" },
    { id: "neon", label: "Neon" },
    { id: "sunset", label: "Sunset" }
  ];

  var CAT_STYLE_MAPS = {
    classic: null,
    cream: { ".": null, w: "#FFF8E7", p: "#F4D3AE", r: "#E8B89A", b: "#7A5A48", m: "#C8EEDD", k: "#FFB0B8", g: "#FFE08A" },
    mint: { ".": null, w: "#E8FFF4", p: "#C8EEDD", r: "#A8E6CF", b: "#4A6B5A", m: "#A8E6CF", k: "#FF8B94", g: "#FFD166" },
    gold: { ".": null, w: "#FFF3C4", p: "#FFD166", r: "#D98A6C", b: "#5C3D2E", m: "#A8E6CF", k: "#FF8B94", g: "#FFD166" }
  };
  var FISH_STYLE_MAPS = {
    classic: null,
    pastel: { ".": null, w: "#FFF8E7", p: "#FFD6E0", r: "#FFB0B8", b: "#7A5A48", m: "#C8EEDD", k: "#FF8B94", g: "#FFE08A" },
    neon: { ".": null, w: "#E8FFF4", p: "#A8E6CF", r: "#FF8B94", b: "#5C3D2E", m: "#7CFFCB", k: "#FF5C6A", g: "#FFE066" },
    sunset: { ".": null, w: "#FFF0E0", p: "#FFB088", r: "#FF8B94", b: "#5C3D2E", m: "#FFD166", k: "#FF8B94", g: "#FFD166" }
  };

  function loadSprites() {
    return new Promise(function (resolve, reject) {
      if (window.PPBSprites && window.PPBSprites.sanctuary) {
        resolve(window.PPBSprites.sanctuary);
        return;
      }
      var script = document.createElement("script");
      script.src = "./modules/sanctuary/sprite-data.js";
      script.onload = function () { resolve(window.PPBSprites.sanctuary); };
      script.onerror = function () { reject(new Error("sprites")); };
      document.body.appendChild(script);
    });
  }

  function freshState() {
    return {
      scene: "cats",
      cats: [{ id: "welcome-cat", breed: "tuxedo", x: 64, y: 148, dir: 1, mode: "wander", modeT: 2.4, hyper: 0, tx: 80, ty: 150, eatT: 0, style: "classic" }],
      fish: [{ id: "welcome-fish", species: "clown", x: 48, y: 90, baseY: 90, dir: 1, phase: 0.4, puff: 0, eatT: 0, style: "classic" }],
      props: { box: true, tree: true, yarn: true, window: "day", weed: true, chest: true, bubbler: true, light: "day", shelf: true, rug: true, plants: true },
      catStyle: "classic",
      fishStyle: "classic"
    };
  }

  function normalize(data) {
    var base = freshState();
    if (!data || typeof data !== "object") return base;
    base.scene = data.scene === "aqua" ? "aqua" : "cats";
    if (Array.isArray(data.cats) && data.cats.length) base.cats = data.cats;
    if (Array.isArray(data.fish)) base.fish = data.fish;
    if (data.props) base.props = Object.assign(base.props, data.props);
    base.catStyle = data.catStyle || "classic";
    base.fishStyle = data.fishStyle || "classic";
    base.cats.forEach(function (cat) {
      cat.mode = cat.mode || "wander";
      cat.modeT = cat.modeT || 2;
      cat.hyper = cat.hyper || 0;
      cat.dir = cat.dir === -1 ? -1 : 1;
      cat.eatT = cat.eatT || 0;
      cat.style = cat.style || base.catStyle;
    });
    base.fish.forEach(function (fish) {
      fish.baseY = fish.baseY || fish.y || 80;
      fish.puff = fish.puff || 0;
      fish.phase = fish.phase || 0;
      fish.dir = fish.dir === -1 ? -1 : 1;
      fish.eatT = fish.eatT || 0;
      fish.style = fish.style || base.fishStyle;
    });
    return base;
  }

  function persist() {
    PPB.storage.set("sanctuary", {
      scene: state.scene,
      cats: state.cats.map(function (cat) {
        return { id: cat.id, breed: cat.breed, x: cat.x, y: cat.y, dir: cat.dir, mode: cat.mode, modeT: cat.modeT, hyper: cat.hyper, tx: cat.tx, ty: cat.ty, style: cat.style || state.catStyle };
      }),
      fish: state.fish.map(function (fish) {
        return { id: fish.id, species: fish.species, x: fish.x, y: fish.y, baseY: fish.baseY, dir: fish.dir, phase: fish.phase, puff: 0, style: fish.style || state.fishStyle };
      }),
      props: state.props,
      catStyle: state.catStyle,
      fishStyle: state.fishStyle
    });
  }

  function queueSave() {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(persist, 350);
  }

  function setStatus(text) {
    if (statusEl) statusEl.textContent = text;
  }

  function catSprite(cat, now) {
    var frame = "idle";
    if (cat.mode === "nap") frame = "sleep";
    else if (cat.mode === "eat" || cat.eatT > 0) frame = Math.floor(now / 90) % 2 ? "blink" : "idle";
    else if (cat.mode === "groom" || cat.mode === "pet") frame = Math.floor(now / 180) % 2 ? "blink" : "idle";
    else if (cat.mode === "wander" || cat.mode === "chase" || cat.mode === "pounce") {
      frame = Math.floor(now / 140) % 2 ? "walk" : "idle";
    } else if (Math.floor(now / 1600) % 7 === 0) frame = "blink";
    var pack = sprites.cats[cat.breed] || sprites.cats.calico;
    return pack[frame] || pack.idle;
  }

  function fishSprite(fish, now) {
    var pack = sprites.fish[fish.species] || sprites.fish.clown;
    if (fish.species === "puffer" && fish.puff > 0) return pack.b;
    if (fish.eatT > 0) return Math.floor(now / 100) % 2 ? pack.b : pack.a;
    return Math.floor(now / 220 + fish.phase) % 2 ? pack.b : pack.a;
  }

  function moveToward(entity, x, y, dt, speed) {
    var dx = x - entity.x;
    var dy = y - entity.y;
    var dist = Math.hypot(dx, dy) || 1;
    entity.dir = dx < 0 ? -1 : 1;
    var step = Math.min(dist, speed * dt);
    entity.x += (dx / dist) * step;
    entity.y += (dy / dist) * step;
    return dist;
  }

  function nearestTreat(cat) {
    var best = null;
    var bestD = 1e9;
    treats.forEach(function (treat) {
      var d = Math.hypot(treat.x - cat.x, treat.y - cat.y);
      if (d < bestD) { bestD = d; best = treat; }
    });
    return best;
  }

  function nearestFlake(fish) {
    var best = null;
    var bestD = 1e9;
    flakes.forEach(function (bit) {
      var d = Math.hypot(bit.x - fish.x, bit.y - fish.y);
      if (d < bestD) { bestD = d; best = bit; }
    });
    return best;
  }

  function updateCats(dt, now) {
    state.cats.forEach(function (cat) {
      cat.modeT -= dt;
      if (cat.hyper > 0) cat.hyper -= dt;
      if (cat.eatT > 0) cat.eatT -= dt;
      var chasing = pointer && (tool === "laser" || tool === "feather") && !nearestTreat(cat);
      if (chasing) {
        cat.mode = "chase";
        var speed = tool === "feather" ? 52 : 88;
        if (cat.hyper > 0) speed += 24;
        moveToward(cat, pointer.x - 8, pointer.y - 8, dt, speed);
        if (Math.random() < dt * 3) hearts.push({ x: cat.x + 10, y: cat.y - 4, life: 0.5 });
        return;
      }
      if (cat.mode === "chase") {
        cat.mode = "wander";
        cat.modeT = 1.2;
      }
      var treat = nearestTreat(cat);
      if (treat) {
        cat.mode = "eat";
        var dist = moveToward(cat, treat.x - 6, treat.y - 4, dt, cat.hyper > 0 ? 58 : 42);
        if (dist < 12) {
          treats.splice(treats.indexOf(treat), 1);
          cat.mode = "eat";
          cat.eatT = 1.1;
          cat.modeT = 1.1;
          if (treat.type === "catnip") cat.hyper = 6;
          hearts.push({ x: cat.x + 8, y: cat.y - 6, life: 0.9 });
          PPB.audio.play("boop", { channel: "module" });
          setStatus("Nom nom. Happy tummy.");
        }
        return;
      }
      if (cat.eatT > 0) {
        cat.mode = "eat";
        if (Math.random() < dt * 4) hearts.push({ x: cat.x + 6 + Math.random() * 8, y: cat.y - 4, life: 0.5 });
        return;
      }
      if (cat.mode === "wander") {
        var speedW = cat.hyper > 0 ? 36 : 20;
        cat.x += cat.dir * speedW * dt;
        if (cat.x < 6 || cat.x > W - 40) cat.dir *= -1;
        if (cat.modeT <= 0) {
          var roll = Math.random();
          if (roll < 0.34) { cat.mode = "nap"; cat.modeT = 3.5 + Math.random() * 2; }
          else if (roll < 0.62) { cat.mode = "groom"; cat.modeT = 1.8; }
          else if (roll < 0.84) {
            cat.mode = "pounce";
            cat.modeT = 0.55;
            cat.tx = state.props.yarn ? 86 : 20 + Math.random() * 120;
            cat.ty = 156;
          } else cat.modeT = 1.5 + Math.random() * 2;
        }
      } else if (cat.mode === "nap") {
        if (Math.random() < dt * 2) zzz.push({ x: cat.x + 20, y: cat.y, life: 1 });
        if (cat.modeT <= 0) { cat.mode = "wander"; cat.modeT = 2; }
      } else if (cat.mode === "groom" || cat.mode === "pet") {
        if (cat.modeT <= 0) { cat.mode = "wander"; cat.modeT = 1.6; }
      } else if (cat.mode === "pounce") {
        moveToward(cat, cat.tx || cat.x + 20, cat.ty || cat.y, dt, 96);
        if (cat.modeT <= 0) { cat.mode = "wander"; cat.modeT = 1.4; }
      } else if (cat.mode === "eat") {
        if (cat.modeT <= 0 && cat.eatT <= 0) { cat.mode = "groom"; cat.modeT = 1.2; }
      }
      cat.x = Math.max(0, Math.min(W - 36, cat.x));
      cat.y = Math.max(132, Math.min(H - 36, cat.y));
    });
  }

  function updateFish(dt, now) {
    state.fish.forEach(function (fish) {
      if (fish.eatT > 0) fish.eatT -= dt;
      var speed = fish.species === "shrimp" ? 52 : fish.species === "jelly" ? 14 : fish.species === "axolotl" ? 18 : 28;
      var flake = nearestFlake(fish);
      if (flake) {
        fish.dir = flake.x < fish.x ? -1 : 1;
        var dist = moveToward(fish, flake.x - 4, flake.y - 2, dt, speed + 18);
        if (dist < 12) {
          flakes.splice(flakes.indexOf(flake), 1);
          fish.eatT = 0.9;
          hearts.push({ x: fish.x + 6, y: fish.y - 4, life: 0.7 });
          PPB.audio.play("boop", { channel: "module" });
          setStatus("Nibble nibble.");
        }
        return;
      }
      if (fish.eatT > 0) {
        fish.x += Math.sin(now / 80) * 8 * dt;
        return;
      }
      if (fish.species !== "axolotl") {
        var bob = fish.species === "jelly" ? 12 : 5;
        fish.y = fish.baseY + Math.sin(now / 480 + fish.phase) * bob;
      } else {
        fish.y = H - 52;
      }
      fish.x += fish.dir * speed * dt;
      if (fish.x < 4 || fish.x > W - 36) fish.dir *= -1;
      if (fish.puff > 0) fish.puff -= dt;
    });
    flakes.forEach(function (bit) {
      bit.y += 28 * dt;
      bit.x += Math.sin(bit.y / 8) * 10 * dt;
    });
    flakes = flakes.filter(function (bit) { return bit.y < H; });
    if (state.props.bubbler && Math.random() < 0.5) {
      bubbles.push({ x: 18 + Math.random() * 24, y: H - 16, r: 1 + Math.random() * 2 });
    }
    bubbles.forEach(function (b) { b.y -= 32 * dt; });
    bubbles = bubbles.filter(function (b) { return b.y > 8; });
    ripples.forEach(function (r) { r.life -= dt; r.r += 18 * dt; });
    ripples = ripples.filter(function (r) { return r.life > 0; });
    hearts.forEach(function (h) { h.y -= 18 * dt; h.life -= dt; });
    hearts = hearts.filter(function (h) { return h.life > 0; });
    zzz.forEach(function (z) { z.y -= 12 * dt; z.life -= dt; });
    zzz = zzz.filter(function (z) { return z.life > 0; });
  }

  function drawWindow(ctx, now) {
    var mode = state.props.window;
    ctx.fillStyle = PPB.palette.brown;
    ctx.fillRect(8, 8, 56, 46);
    ctx.fillStyle = PPB.palette.cream;
    ctx.fillRect(10, 10, 52, 42);
    ctx.fillStyle = mode === "sunset" ? PPB.palette.pink : mode === "rain" ? "#3D4A5C" : PPB.palette.mint;
    ctx.fillRect(12, 12, 48, 38);
    // Window panes
    ctx.fillStyle = PPB.palette.brown;
    ctx.fillRect(34, 12, 2, 38);
    ctx.fillRect(12, 30, 48, 2);
    if (mode === "day") {
      ctx.fillStyle = PPB.palette.gold;
      ctx.fillRect(40, 16, 12, 12);
    } else if (mode === "sunset") {
      ctx.fillStyle = PPB.palette.gold;
      ctx.fillRect(18, 30, 14, 8);
    } else {
      ctx.fillStyle = PPB.palette.gold;
      ctx.fillRect(18, 18, 2, 2);
      ctx.fillRect(40, 22, 2, 2);
      ctx.fillRect(28, 16, 2, 2);
      var drop = Math.floor(now / 70) % 20;
      ctx.fillStyle = PPB.palette.mint;
      for (var i = 0; i < 4; i++) ctx.fillRect(16 + i * 10, 14 + ((drop + i * 5) % 26), 1, 5);
    }
    // Curtains
    ctx.fillStyle = PPB.palette.coral;
    ctx.fillRect(8, 8, 6, 46);
    ctx.fillRect(58, 8, 6, 46);
  }

  function drawRoom(ctx, now) {
    // Wallpaper
    ctx.fillStyle = "#F7E0C8";
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = PPB.palette.peach;
    for (var wy = 8; wy < 128; wy += 10) {
      for (var wx = 0; wx < W; wx += 10) {
        if (((wx / 10) + (wy / 10)) % 2 === 0) ctx.fillRect(wx, wy, 10, 10);
      }
    }
    // Wainscoting
    ctx.fillStyle = PPB.palette.coral;
    ctx.fillRect(0, 110, W, 18);
    ctx.fillStyle = PPB.palette.brown;
    ctx.fillRect(0, 110, W, 3);
    ctx.fillRect(0, 125, W, 3);
    drawWindow(ctx, now);
    // Shelf with decor
    if (state.props.shelf !== false) {
      ctx.fillStyle = PPB.palette.brown;
      ctx.fillRect(78, 28, 90, 5);
      ctx.fillRect(78, 33, 4, 10);
      ctx.fillRect(164, 33, 4, 10);
      ctx.fillStyle = PPB.palette.pink;
      ctx.fillRect(88, 18, 10, 10);
      ctx.fillStyle = PPB.palette.mint;
      ctx.fillRect(108, 16, 8, 12);
      ctx.fillStyle = PPB.palette.gold;
      ctx.fillRect(126, 20, 12, 8);
      if (sprites.props.plantA) PPB.drawSprite(ctx, sprites.props.plantA.a, 148, 12, { scale: 1 });
    }
    // Floorboards
    for (var y = 128; y < H; y += 8) {
      for (var x = 0; x < W; x += 16) {
        ctx.fillStyle = ((x / 16) + (y / 8)) % 2 === 0 ? PPB.palette.coral : "#C97A5C";
        ctx.fillRect(x, y, 16, 8);
      }
    }
    // Rug
    if (state.props.rug !== false) {
      ctx.fillStyle = PPB.palette.mint;
      ctx.fillRect(42, 164, 80, 28);
      ctx.fillStyle = PPB.palette.pink;
      ctx.fillRect(48, 170, 68, 16);
      ctx.fillStyle = PPB.palette.cream;
      ctx.fillRect(56, 174, 12, 8);
      ctx.fillRect(96, 174, 12, 8);
    }
    if (state.props.tree) PPB.drawSprite(ctx, sprites.props.tree.a, 136, 96, { scale: 1 });
    if (state.props.yarn) PPB.drawSprite(ctx, sprites.props.yarn.a, 78, 176, { scale: 1 });
    if (sprites.props.plantB) {
      PPB.drawSprite(ctx, sprites.props.plantB.a, 4, 148, { scale: 1 });
      PPB.drawSprite(ctx, sprites.props.plantA.a, 160, 152, { scale: 1 });
    }
    var styleMap = CAT_STYLE_MAPS[state.catStyle] || null;
    state.cats.forEach(function (cat) {
      var grid = catSprite(cat, now);
      var scale = grid.length > 16 ? 1 : 2;
      var map = CAT_STYLE_MAPS[cat.style || state.catStyle] || styleMap;
      var eating = cat.mode === "eat" || cat.eatT > 0;
      var bob = eating ? Math.sin(now / 70) * 2 : 0;
      PPB.drawSprite(ctx, grid, cat.x, cat.y + bob, { scale: scale, flip: cat.dir < 0, map: map || undefined });
      if (eating) {
        var open = Math.floor(now / 90) % 2 === 0;
        ctx.fillStyle = PPB.palette.pink;
        ctx.fillRect(cat.x + (cat.dir < 0 ? 4 : 14), cat.y + 16 + bob, open ? 6 : 3, open ? 3 : 1);
        ctx.fillStyle = PPB.palette.gold;
        ctx.fillRect(cat.x + 16, cat.y + 6 + Math.sin(now / 50) * 2, 2, 2);
        ctx.fillRect(cat.x + 20, cat.y + 12, 2, 2);
        ctx.fillStyle = PPB.palette.coral;
        ctx.fillRect(cat.x + 8, cat.y + 4, 2, 2);
      }
    });
    if (state.props.box) PPB.drawSprite(ctx, sprites.props.box.a, 8, 168, { scale: 2 });
    treats.forEach(function (treat) {
      ctx.fillStyle = treat.type === "salmon" ? PPB.palette.coral : treat.type === "catnip" ? PPB.palette.mint : PPB.palette.pink;
      ctx.fillRect(treat.x, treat.y, 8, 5);
      ctx.fillStyle = PPB.palette.cream;
      ctx.fillRect(treat.x + 1, treat.y + 1, 2, 2);
    });
    if (pointer && (tool === "laser" || tool === "feather")) {
      ctx.fillStyle = tool === "laser" ? PPB.palette.gold : PPB.palette.pink;
      ctx.fillRect(pointer.x - 2, pointer.y - 2, 4, 4);
      ctx.fillRect(pointer.x - 6, pointer.y, 3, 1);
      if (tool === "feather") {
        ctx.fillStyle = PPB.palette.cream;
        ctx.fillRect(pointer.x + 2, pointer.y - 6, 2, 8);
      }
    }
    hearts.forEach(function (h) {
      PPB.drawSprite(ctx, sprites.props.heart.a, h.x, h.y, { scale: 1 });
    });
    zzz.forEach(function (z) {
      ctx.fillStyle = PPB.palette.brown;
      ctx.fillRect(z.x, z.y, 4, 2);
      ctx.fillRect(z.x + 5, z.y - 4, 3, 2);
    });
  }

  function drawTank(ctx, now) {
    var light = state.props.light;
    if (light === "neon") ctx.fillStyle = "#2A3A48";
    else if (light === "sunset") ctx.fillStyle = "#E8A090";
    else ctx.fillStyle = "#7EC8C8";
    ctx.fillRect(0, 0, W, H);
    // Water gradient bands
    ctx.fillStyle = light === "neon" ? "#3A5A68" : light === "sunset" ? "#F0B8A0" : "#A8D8D8";
    ctx.fillRect(0, 40, W, 40);
    ctx.fillStyle = light === "day" ? "#C8E8E0" : light === "neon" ? "#2A4A58" : "#F8C8B0";
    ctx.fillRect(0, 140, W, 50);
    if (light === "day") {
      ctx.fillStyle = PPB.palette.cream;
      ctx.fillRect(0, 150, W, 70);
      ctx.fillStyle = "rgba(255,248,231,0.35)";
    } else if (light === "neon") {
      ctx.fillStyle = PPB.palette.mint;
      for (var i = 0; i < 8; i++) ctx.fillRect(12 + i * 20, 20 + (i % 3) * 30, 3, 3);
    } else {
      ctx.fillStyle = PPB.palette.gold;
      ctx.fillRect(120, 24, 28, 16);
    }
    // Sand
    ctx.fillStyle = PPB.palette.peach;
    ctx.fillRect(0, 186, W, 34);
    ctx.fillStyle = PPB.palette.coral;
    for (var sx = 0; sx < W; sx += 8) ctx.fillRect(sx, 190 + (sx % 16) / 4, 4, 2);
    // Plants & coral
    if (state.props.weed !== false || state.props.plants !== false) {
      PPB.drawSprite(ctx, sprites.props.weed.a, 6, 150, { scale: 2 });
      PPB.drawSprite(ctx, sprites.props.weed.a, 24, 158, { scale: 2 });
      if (sprites.props.plantA) {
        PPB.drawSprite(ctx, sprites.props.plantA.a, 50, 160, { scale: 2 });
        PPB.drawSprite(ctx, sprites.props.plantB.a, 150, 156, { scale: 2 });
      }
      if (sprites.props.coral) {
        PPB.drawSprite(ctx, sprites.props.coral.a, 90, 168, { scale: 2 });
        PPB.drawSprite(ctx, sprites.props.coral.a, 110, 172, { scale: 1 });
      }
    }
    if (state.props.chest) PPB.drawSprite(ctx, sprites.props.chest.a, 120, 168, { scale: 2 });
    bubbles.forEach(function (b) {
      ctx.fillStyle = PPB.palette.cream;
      ctx.fillRect(b.x, b.y, b.r + 1, b.r + 1);
    });
    var fishMap = FISH_STYLE_MAPS[state.fishStyle] || null;
    state.fish.forEach(function (fish) {
      var grid = fishSprite(fish, now);
      var map = FISH_STYLE_MAPS[fish.style || state.fishStyle] || fishMap;
      var bob = fish.eatT > 0 ? Math.sin(now / 60) * 2 : 0;
      PPB.drawSprite(ctx, grid, fish.x, fish.y + bob, { scale: 2, flip: fish.dir < 0, map: map || undefined });
      if (fish.eatT > 0) {
        var open = Math.floor(now / 80) % 2 === 0;
        ctx.fillStyle = PPB.palette.pink;
        ctx.fillRect(fish.x + (fish.dir < 0 ? 2 : 16), fish.y + 8 + bob, open ? 6 : 3, open ? 3 : 1);
        ctx.fillStyle = PPB.palette.gold;
        ctx.fillRect(fish.x + 10, fish.y + 2 + Math.sin(now / 40) * 2, 2, 2);
        ctx.fillRect(fish.x + 18, fish.y + 10, 2, 2);
      }
    });
    flakes.forEach(function (bit) {
      ctx.fillStyle = PPB.palette.gold;
      ctx.fillRect(bit.x, bit.y, 3, 2);
    });
    ripples.forEach(function (rip) {
      ctx.strokeStyle = PPB.palette.cream;
      ctx.strokeRect(rip.x - rip.r, rip.y - rip.r * 0.4, rip.r * 2, rip.r * 0.8);
    });
    hearts.forEach(function (h) {
      PPB.drawSprite(ctx, sprites.props.heart.a, h.x, h.y, { scale: 1 });
    });
  }

  function loop(now) {
    raf = requestAnimationFrame(loop);
    if (!canvas || !state) return;
    var dt = Math.min(0.05, (now - last) / 1000 || 0.016);
    last = now;
    if (state.scene === "cats") {
      updateCats(dt, now);
      hearts.forEach(function (h) { h.y -= 18 * dt; h.life -= dt; });
      hearts = hearts.filter(function (h) { return h.life > 0; });
      zzz.forEach(function (z) { z.y -= 12 * dt; z.life -= dt; });
      zzz = zzz.filter(function (z) { return z.life > 0; });
    } else updateFish(dt, now);
    var ctx = canvas.getContext("2d");
    if (state.scene === "cats") drawRoom(ctx, now);
    else drawTank(ctx, now);
  }

  function canvasPos(event) {
    var rect = canvas.getBoundingClientRect();
    return {
      x: (event.clientX - rect.left) * (canvas.width / rect.width),
      y: (event.clientY - rect.top) * (canvas.height / rect.height)
    };
  }

  function hitCat(p) {
    for (var i = state.cats.length - 1; i >= 0; i--) {
      var cat = state.cats[i];
      var grid = sprites.cats[cat.breed].idle;
      var scale = grid.length > 16 ? 1 : 2;
      var w = grid[0].length * scale;
      var h = grid.length * scale;
      if (p.x >= cat.x && p.x <= cat.x + w && p.y >= cat.y && p.y <= cat.y + h) return cat;
    }
    return null;
  }

  function hitFish(p) {
    for (var i = state.fish.length - 1; i >= 0; i--) {
      var fish = state.fish[i];
      var grid = sprites.fish[fish.species].a;
      var scale = 2;
      var w = grid[0].length * scale;
      var h = grid.length * scale;
      if (p.x >= fish.x && p.x <= fish.x + w && p.y >= fish.y && p.y <= fish.y + h) return fish;
    }
    return null;
  }

  function pet(cat, p) {
    cat.mode = "pet";
    cat.modeT = 1.4;
    hearts.push({ x: cat.x + 6, y: cat.y - 8, life: 1.1 });
    hearts.push({ x: p.x, y: p.y - 6, life: 1 });
    hearts.push({ x: cat.x + 14, y: cat.y - 12, life: 0.8 });
    PPB.audio.startPurr();
    setTimeout(function () { PPB.audio.stopPurr(); }, 700);
    setStatus("Soft purrs. Nice work.");
  }

  function noteFeed(text) {
    setStatus(text);
    if (feedNote) feedNote.textContent = text;
  }

  function dropTreat(type) {
    pointer = null;
    if (!state.cats.length) {
      noteFeed("No cat here yet. Summon one first.");
      return;
    }
    var treat = { type: type, x: 36 + Math.random() * 100, y: 158 };
    treats.push(treat);
    var nearest = null;
    var best = 1e9;
    state.cats.forEach(function (cat) {
      var dist = Math.hypot(treat.x - cat.x, treat.y - cat.y);
      if (dist < best) { best = dist; nearest = cat; }
    });
    if (nearest) {
      nearest.mode = "eat";
      nearest.modeT = 1.4;
      nearest.eatT = 0.35;
    }
    noteFeed(type === "salmon" ? "Salmon on the rug. Nom nom." : type === "churu" ? "Churu tube down. Nom nom." : "Catnip sprinkled. Nom nom.");
    PPB.audio.play("boop", { channel: "module" });
    queueSave();
  }

  function feedFish() {
    if (!state.fish.length) {
      noteFeed("No fish in the tank yet. Add one first.");
      return;
    }
    for (var i = 0; i < 4; i++) {
      flakes.push({ x: 30 + Math.random() * 120, y: 40 + Math.random() * 20 });
    }
    state.fish.forEach(function (fish) {
      fish.eatT = Math.max(fish.eatT || 0, 0.85);
    });
    noteFeed("Flakes in the water. Nibble nibble.");
    PPB.audio.play("boop", { channel: "module" });
  }

  function spawnCat(breed) {
    if (state.cats.length >= 8) {
      setStatus("The room is full of paws.");
      return;
    }
    state.cats.push({
      id: "cat-" + Date.now(),
      breed: breed,
      x: 24 + Math.random() * 90,
      y: 150,
      dir: 1,
      mode: "wander",
      modeT: 2,
      hyper: 0,
      tx: 80,
      ty: 156,
      eatT: 0,
      style: state.catStyle
    });
    PPB.audio.play("meow", { channel: "module" });
    setStatus("A new pal moved in.");
    queueSave();
  }

  function spawnFish(species) {
    if (state.fish.length >= 10) {
      setStatus("The tank is happily full.");
      return;
    }
    var baseY = species === "jelly" ? 36 : species === "axolotl" ? 168 : species === "shrimp" ? 140 : 60 + Math.random() * 50;
    state.fish.push({
      id: "fish-" + Date.now(),
      species: species,
      x: 20 + Math.random() * 100,
      y: baseY,
      baseY: baseY,
      dir: Math.random() < 0.5 ? -1 : 1,
      phase: Math.random() * 6,
      puff: 0,
      eatT: 0,
      style: state.fishStyle
    });
    PPB.audio.play("boop", { channel: "module" });
    setStatus("Splish. A new swimmer.");
    queueSave();
  }

  function clearCats() {
    state.cats = [];
    treats = [];
    queueSave();
    setStatus("All paws headed home.");
    rebuildDrawer();
  }

  function clearFish() {
    state.fish = [];
    flakes = [];
    queueSave();
    setStatus("Tank cleared. Quiet water.");
    rebuildDrawer();
  }

  function bindReliableTap(el, fn) {
    var start = null;
    var lastFire = 0;
    function go() {
      var now = performance.now();
      if (now - lastFire < 280) return;
      lastFire = now;
      fn();
    }
    el.addEventListener("pointerdown", function (event) {
      if (event.pointerType === "mouse" && event.button !== 0) return;
      start = { id: event.pointerId, x: event.clientX, y: event.clientY };
      try { el.setPointerCapture(event.pointerId); } catch (err) {}
    });
    el.addEventListener("pointerup", function (event) {
      if (!start || event.pointerId !== start.id) return;
      var dx = event.clientX - start.x;
      var dy = event.clientY - start.y;
      start = null;
      if (dx * dx + dy * dy > 24 * 24) return;
      go();
    });
    el.addEventListener("pointercancel", function () { start = null; });
    el.addEventListener("click", function () { go(); });
  }

  function feedButton(label, fn) {
    var btn = document.createElement("button");
    btn.type = "button";
    btn.className = "px-btn feed-btn";
    btn.textContent = label;
    bindReliableTap(btn, fn);
    return btn;
  }

  function iconBtn(drawFn, label, on, pressed) {
    var btn = document.createElement("button");
    btn.type = "button";
    btn.className = "px-chip icon-chip" + (pressed ? " is-on" : "");
    btn.setAttribute("aria-label", label);
    btn.title = label;
    var cv = document.createElement("canvas");
    cv.width = 16;
    cv.height = 16;
    cv.setAttribute("aria-hidden", "true");
    drawFn(cv.getContext("2d"));
    btn.appendChild(cv);
    btn.addEventListener("click", on);
    return btn;
  }

  function px(ctx, color, rects) {
    ctx.fillStyle = color;
    rects.forEach(function (r) { ctx.fillRect(r[0], r[1], r[2], r[3]); });
  }

  function drawIconPet(ctx) {
    px(ctx, PPB.palette.pink, [[3, 3, 4, 3], [9, 3, 4, 3], [2, 5, 12, 4], [4, 9, 8, 3], [6, 12, 4, 2]]);
  }
  function drawIconLaser(ctx) {
    px(ctx, PPB.palette.gold, [[7, 2, 2, 2], [6, 5, 4, 4], [7, 10, 2, 4]]);
    px(ctx, PPB.palette.cream, [[7, 6, 2, 2]]);
  }
  function drawIconFeather(ctx) {
    px(ctx, PPB.palette.pink, [[7, 1, 2, 10], [5, 3, 2, 2], [9, 5, 2, 2], [4, 7, 2, 2]]);
    px(ctx, PPB.palette.brown, [[7, 11, 2, 4]]);
  }
  function drawIconSalmon(ctx) {
    px(ctx, PPB.palette.coral, [[2, 6, 12, 5], [3, 5, 10, 1]]);
    px(ctx, PPB.palette.cream, [[4, 7, 2, 2], [8, 8, 2, 1]]);
  }
  function drawIconChuru(ctx) {
    px(ctx, PPB.palette.pink, [[6, 2, 4, 12]]);
    px(ctx, PPB.palette.cream, [[7, 3, 2, 3]]);
  }
  function drawIconCatnip(ctx) {
    px(ctx, PPB.palette.mint, [[4, 4, 8, 8], [6, 2, 4, 2], [6, 12, 4, 2]]);
    px(ctx, PPB.palette.brown, [[7, 6, 2, 4]]);
  }
  function drawIconClear(ctx) {
    px(ctx, PPB.palette.coral, [[3, 3, 10, 10]]);
    px(ctx, PPB.palette.cream, [[5, 7, 6, 2], [7, 5, 2, 6]]);
  }
  function drawIconFeed(ctx) {
    px(ctx, PPB.palette.gold, [[4, 4, 3, 3], [9, 6, 3, 3], [6, 10, 3, 3]]);
  }
  function drawIconBox(ctx) {
    px(ctx, PPB.palette.peach, [[3, 5, 10, 8]]);
    px(ctx, PPB.palette.brown, [[3, 5, 10, 2], [3, 5, 2, 8], [11, 5, 2, 8]]);
  }
  function drawIconTree(ctx) {
    px(ctx, PPB.palette.coral, [[6, 3, 4, 10]]);
    px(ctx, PPB.palette.brown, [[4, 12, 8, 2]]);
  }
  function drawIconYarn(ctx) {
    px(ctx, PPB.palette.pink, [[4, 4, 8, 8]]);
    px(ctx, PPB.palette.cream, [[6, 6, 2, 2]]);
  }
  function drawIconWindow(ctx, kind) {
    px(ctx, PPB.palette.brown, [[3, 3, 10, 10]]);
    px(ctx, kind === "rain" ? PPB.palette.brown : kind === "sunset" ? PPB.palette.pink : PPB.palette.mint, [[4, 4, 8, 8]]);
  }
  function drawIconLight(ctx, kind) {
    px(ctx, kind === "neon" ? PPB.palette.mint : kind === "sunset" ? PPB.palette.pink : PPB.palette.gold, [[5, 2, 6, 8]]);
    px(ctx, PPB.palette.brown, [[6, 10, 4, 4]]);
  }
  function drawIconBubbles(ctx) {
    px(ctx, PPB.palette.cream, [[4, 4, 3, 3], [9, 7, 4, 4], [5, 11, 2, 2]]);
  }
  function drawIconWeed(ctx) {
    px(ctx, PPB.palette.mint, [[4, 2, 2, 12], [8, 4, 2, 10], [12, 3, 2, 11]]);
  }
  function drawIconChest(ctx) {
    px(ctx, PPB.palette.gold, [[3, 6, 10, 7]]);
    px(ctx, PPB.palette.brown, [[7, 8, 2, 3]]);
  }
  function drawIconBreed(ctx, breed) {
    var pack = sprites.cats[breed];
    if (pack) PPB.drawSprite(ctx, pack.idle, 0, 0, { scale: 1 });
  }
  function drawIconFish(ctx, species) {
    var pack = sprites.fish[species];
    if (pack) PPB.drawSprite(ctx, pack.a, 0, 0, { scale: 1 });
  }
  function drawIconStyle(ctx, color) {
    px(ctx, color, [[3, 3, 10, 10]]);
    px(ctx, PPB.palette.cream, [[5, 5, 3, 3]]);
  }

  function rebuildDrawer() {
    var box = root.querySelector(".drawer");
    box.innerHTML = "";
    var feeds = document.createElement("div");
    feeds.className = "feed-row";
    feedNote = document.createElement("p");
    feedNote.className = "feed-note";
    if (state.scene === "cats") {
      feeds.appendChild(feedButton("Salmon", function () { dropTreat("salmon"); }));
      feeds.appendChild(feedButton("Churu", function () { dropTreat("churu"); }));
      feeds.appendChild(feedButton("Catnip", function () { dropTreat("catnip"); }));
      feedNote.textContent = state.cats.length ? "Tap a treat. They will scamper over and eat." : "No cat here yet. Summon one first.";
      box.appendChild(feeds);
      box.appendChild(feedNote);
      var tools = document.createElement("div");
      tools.className = "chip-row";
      [
        ["pet", "Pet", drawIconPet],
        ["laser", "Laser pointer", drawIconLaser],
        ["feather", "Feather toy", drawIconFeather]
      ].forEach(function (item) {
        tools.appendChild(iconBtn(item[2], item[1], function () {
          tool = item[0];
          setStatus(item[0] === "pet" ? "Tap a cat to pet." : "Drag on the room. They will chase.");
          rebuildDrawer();
        }, tool === item[0]));
      });
      tools.appendChild(iconBtn(drawIconClear, "Clear all cats", clearCats, false));
      box.appendChild(tools);

      var spawn = document.createElement("div");
      spawn.className = "chip-row";
      BREEDS.forEach(function (item) {
        spawn.appendChild(iconBtn(function (ctx) { drawIconBreed(ctx, item[0]); }, "Add " + item[1], function () { spawnCat(item[0]); }, false));
      });
      spawn.appendChild(iconBtn(function (ctx) {
        px(ctx, PPB.palette.coral, [[4, 4, 8, 8]]);
        px(ctx, PPB.palette.cream, [[6, 6, 4, 4]]);
      }, "Remove last cat", function () {
        if (state.cats.length) state.cats.pop();
        queueSave();
        setStatus("One pal headed home.");
      }, false));
      box.appendChild(spawn);

      var decor = document.createElement("div");
      decor.className = "chip-row";
      decor.appendChild(iconBtn(drawIconBox, "Toggle box", function () { state.props.box = !state.props.box; queueSave(); rebuildDrawer(); }, state.props.box));
      decor.appendChild(iconBtn(drawIconTree, "Toggle cat tree", function () { state.props.tree = !state.props.tree; queueSave(); rebuildDrawer(); }, state.props.tree));
      decor.appendChild(iconBtn(drawIconYarn, "Toggle yarn", function () { state.props.yarn = !state.props.yarn; queueSave(); rebuildDrawer(); }, state.props.yarn));
      [["day", "Day window"], ["sunset", "Sunset window"], ["rain", "Rainy night window"]].forEach(function (item) {
        decor.appendChild(iconBtn(function (ctx) { drawIconWindow(ctx, item[0]); }, item[1], function () {
          state.props.window = item[0];
          queueSave();
          rebuildDrawer();
        }, state.props.window === item[0]));
      });
      box.appendChild(decor);

      var styles = document.createElement("div");
      styles.className = "chip-row";
      CAT_STYLES.forEach(function (item) {
        var color = item.id === "mint" ? PPB.palette.mint : item.id === "gold" ? PPB.palette.gold : item.id === "cream" ? PPB.palette.peach : PPB.palette.coral;
        styles.appendChild(iconBtn(function (ctx) { drawIconStyle(ctx, color); }, "Cat style " + item.label, function () {
          state.catStyle = item.id;
          state.cats.forEach(function (cat) { cat.style = item.id; });
          queueSave();
          rebuildDrawer();
          setStatus("Cat style: " + item.label);
        }, state.catStyle === item.id));
      });
      box.appendChild(styles);
    } else {
      feeds.classList.add("one");
      feeds.appendChild(feedButton("Feed fish", feedFish));
      feedNote.textContent = state.fish.length ? "Tap Feed fish. They nibble the flakes." : "No fish in the tank yet. Add one first.";
      box.appendChild(feeds);
      box.appendChild(feedNote);
      var lights = document.createElement("div");
      lights.className = "chip-row";
      [["day", "Daylight"], ["neon", "Neon night"], ["sunset", "Sunset glow"]].forEach(function (item) {
        lights.appendChild(iconBtn(function (ctx) { drawIconLight(ctx, item[0]); }, item[1], function () {
          state.props.light = item[0];
          queueSave();
          rebuildDrawer();
        }, state.props.light === item[0]));
      });
      lights.appendChild(iconBtn(drawIconBubbles, "Toggle bubbles", function () {
        state.props.bubbler = !state.props.bubbler;
        queueSave();
        rebuildDrawer();
      }, state.props.bubbler));
      lights.appendChild(iconBtn(drawIconWeed, "Toggle plants", function () {
        state.props.weed = !state.props.weed;
        state.props.plants = state.props.weed;
        queueSave();
        rebuildDrawer();
      }, state.props.weed));
      lights.appendChild(iconBtn(drawIconChest, "Toggle treasure chest", function () {
        state.props.chest = !state.props.chest;
        queueSave();
        rebuildDrawer();
      }, state.props.chest));
      lights.appendChild(iconBtn(drawIconClear, "Clear all fish", clearFish, false));
      box.appendChild(lights);

      var spawnFishRow = document.createElement("div");
      spawnFishRow.className = "chip-row";
      FISH.forEach(function (item) {
        spawnFishRow.appendChild(iconBtn(function (ctx) { drawIconFish(ctx, item[0]); }, "Add " + item[1], function () { spawnFish(item[0]); }, false));
      });
      spawnFishRow.appendChild(iconBtn(function (ctx) {
        px(ctx, PPB.palette.coral, [[4, 4, 8, 8]]);
        px(ctx, PPB.palette.cream, [[6, 6, 4, 4]]);
      }, "Remove last fish", function () {
        if (state.fish.length) state.fish.pop();
        queueSave();
        setStatus("A swimmer waved goodbye.");
      }, false));
      box.appendChild(spawnFishRow);

      var fishStyles = document.createElement("div");
      fishStyles.className = "chip-row";
      FISH_STYLES.forEach(function (item) {
        var color = item.id === "pastel" ? PPB.palette.pink : item.id === "neon" ? PPB.palette.mint : item.id === "sunset" ? PPB.palette.coral : PPB.palette.gold;
        fishStyles.appendChild(iconBtn(function (ctx) { drawIconStyle(ctx, color); }, "Fish style " + item.label, function () {
          state.fishStyle = item.id;
          state.fish.forEach(function (f) { f.style = item.id; });
          queueSave();
          rebuildDrawer();
          setStatus("Fish style: " + item.label);
        }, state.fishStyle === item.id));
      });
      box.appendChild(fishStyles);
    }
  }

  function build(container) {
    state = normalize(PPB.storage.get("sanctuary", null));
    container.innerHTML = "";
    root = document.createElement("div");
    root.className = "sanctuary";
    var switcher = document.createElement("div");
    switcher.className = "switcher";
    var catBtn = document.createElement("button");
    catBtn.type = "button";
    catBtn.className = "px-btn";
    catBtn.textContent = "Cozy Cat Room";
    var seaBtn = document.createElement("button");
    seaBtn.type = "button";
    seaBtn.className = "px-btn mint";
    seaBtn.textContent = "Zen Pixel Aquarium";
    function syncSwitch() {
      catBtn.classList.toggle("is-on", state.scene === "cats");
      seaBtn.classList.toggle("is-on", state.scene === "aqua");
      catBtn.style.background = state.scene === "cats" ? PPB.palette.gold : PPB.palette.peach;
      seaBtn.style.background = state.scene === "aqua" ? PPB.palette.mint : PPB.palette.peach;
    }
    catBtn.addEventListener("click", function () {
      state.scene = "cats";
      syncSwitch();
      rebuildDrawer();
      queueSave();
      setStatus("The cat room is open.");
    });
    seaBtn.addEventListener("click", function () {
      state.scene = "aqua";
      syncSwitch();
      rebuildDrawer();
      queueSave();
      setStatus("Tap the glass for ripples, or feed the fish.");
    });
    switcher.appendChild(catBtn);
    switcher.appendChild(seaBtn);
    var stage = document.createElement("div");
    stage.className = "stage";
    canvas = document.createElement("canvas");
    canvas.width = W;
    canvas.height = H;
    canvas.setAttribute("aria-label", "Sanctuary play area");
    stage.appendChild(canvas);
    statusEl = document.createElement("p");
    statusEl.className = "status";
    var drawer = document.createElement("div");
    drawer.className = "drawer";
    root.appendChild(switcher);
    root.appendChild(stage);
    root.appendChild(statusEl);
    root.appendChild(drawer);
    container.appendChild(root);
    syncSwitch();
    rebuildDrawer();
    setStatus(state.scene === "cats" ? "Tap a cat, or drag the laser." : "Tap the glass for ripples, or feed the fish.");

    function down(event) {
      try { canvas.setPointerCapture(event.pointerId); } catch (e) {}
      var p = canvasPos(event);
      if (state.scene === "cats") {
        if (tool === "laser" || tool === "feather") {
          pointer = p;
          return;
        }
        var cat = hitCat(p);
        if (cat) pet(cat, p);
      } else {
        var fish = hitFish(p);
        ripples.push({ x: p.x, y: p.y, r: 4, life: 0.8 });
        flakes.push({ x: p.x, y: p.y });
        if (fish && fish.species === "puffer") {
          fish.puff = 1.5;
          PPB.audio.play("pop", { channel: "module" });
          setStatus("The puffer puffed.");
        } else if (fish) {
          hearts.push({ x: fish.x + 4, y: fish.y - 4, life: 0.7 });
          setStatus("Hello, little swimmer.");
        }
      }
    }
    function move(event) {
      if (!pointer) return;
      pointer = canvasPos(event);
    }
    function up() { pointer = null; }
    canvas.addEventListener("pointerdown", down);
    canvas.addEventListener("pointermove", move);
    canvas.addEventListener("pointerup", up);
    canvas.addEventListener("pointercancel", up);
    canvas.addEventListener("lostpointercapture", up);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", up);
    handlers = [
      ["pointerdown", down],
      ["pointermove", move],
      ["pointerup", up],
      ["pointercancel", up],
      ["lostpointercapture", up]
    ];
    windowHandlers = [
      ["pointerup", up],
      ["pointercancel", up]
    ];
    last = performance.now();
    raf = requestAnimationFrame(loop);
  }

  window.PPBModules.sanctuary = {
    id: "sanctuary",
    title: "Pixel Sanctuary",
    mount: function (container) {
      var token = ++life;
      loadSprites().then(function (data) {
        if (token !== life) return;
        sprites = data;
        build(container);
      }).catch(function () {
        if (token !== life) return;
        container.textContent = "";
        var p = document.createElement("p");
        p.className = "boot-error";
        p.textContent = "The sanctuary blankets snagged. Head home and try again.";
        container.appendChild(p);
      });
    },
    unmount: function () {
      life += 1;
      if (raf) cancelAnimationFrame(raf);
      raf = 0;
      clearTimeout(saveTimer);
      if (state) persist();
      if (canvas) {
        handlers.forEach(function (pair) { canvas.removeEventListener(pair[0], pair[1]); });
      }
      windowHandlers.forEach(function (pair) { window.removeEventListener(pair[0], pair[1]); });
      handlers = [];
      windowHandlers = [];
      PPB.audio.stopPurr();
      PPB.audio.stopModule();
      pointer = null;
      canvas = null;
      root = null;
      state = null;
    }
  };
})();
