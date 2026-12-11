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
      cats: [{ id: "welcome-cat", breed: "calico", x: 64, y: 148, dir: 1, mode: "wander", modeT: 2.4, hyper: 0, tx: 80, ty: 150 }],
      fish: [{ id: "welcome-fish", species: "clown", x: 48, y: 90, baseY: 90, dir: 1, phase: 0.4, puff: 0 }],
      props: { box: true, tree: false, yarn: true, window: "day", weed: true, chest: false, bubbler: true, light: "day" }
    };
  }

  function normalize(data) {
    var base = freshState();
    if (!data || typeof data !== "object") return base;
    base.scene = data.scene === "aqua" ? "aqua" : "cats";
    if (Array.isArray(data.cats) && data.cats.length) base.cats = data.cats;
    if (Array.isArray(data.fish)) base.fish = data.fish;
    if (data.props) base.props = Object.assign(base.props, data.props);
    base.cats.forEach(function (cat) {
      cat.mode = cat.mode || "wander";
      cat.modeT = cat.modeT || 2;
      cat.hyper = cat.hyper || 0;
      cat.dir = cat.dir === -1 ? -1 : 1;
    });
    base.fish.forEach(function (fish) {
      fish.baseY = fish.baseY || fish.y || 80;
      fish.puff = fish.puff || 0;
      fish.phase = fish.phase || 0;
      fish.dir = fish.dir === -1 ? -1 : 1;
    });
    return base;
  }

  function persist() {
    PPB.storage.set("sanctuary", {
      scene: state.scene,
      cats: state.cats.map(function (cat) {
        return { id: cat.id, breed: cat.breed, x: cat.x, y: cat.y, dir: cat.dir, mode: cat.mode, modeT: cat.modeT, hyper: cat.hyper, tx: cat.tx, ty: cat.ty };
      }),
      fish: state.fish.map(function (fish) {
        return { id: fish.id, species: fish.species, x: fish.x, y: fish.y, baseY: fish.baseY, dir: fish.dir, phase: fish.phase, puff: 0 };
      }),
      props: state.props
    });
  }

  function queueSave() {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(persist, 350);
  }

  function setStatus(text) {
    if (statusEl) statusEl.textContent = text;
  }

  function spriteSize(grid, scale) {
    return { w: grid[0].length * scale, h: grid.length * scale };
  }

  function catSprite(cat, now) {
    var frame = "idle";
    if (cat.mode === "nap") frame = "sleep";
    else if (cat.mode === "groom" || cat.mode === "pet") frame = Math.floor(now / 180) % 2 ? "blink" : "idle";
    else if (cat.mode === "wander" || cat.mode === "chase" || cat.mode === "pounce" || cat.mode === "eat") {
      frame = Math.floor(now / 150) % 2 ? "walk" : "idle";
    } else if (Math.floor(now / 1600) % 7 === 0) frame = "blink";
    var pack = sprites.cats[cat.breed] || sprites.cats.calico;
    return pack[frame] || pack.idle;
  }

  function fishSprite(fish, now) {
    var pack = sprites.fish[fish.species] || sprites.fish.clown;
    if (fish.species === "puffer" && fish.puff > 0) return pack.b;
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

  function updateCats(dt, now) {
    state.cats.forEach(function (cat) {
      cat.modeT -= dt;
      if (cat.hyper > 0) cat.hyper -= dt;
      var chasing = pointer && (tool === "laser" || tool === "feather");
      if (chasing) {
        cat.mode = "chase";
        var speed = tool === "feather" ? 46 : 78;
        if (cat.hyper > 0) speed += 20;
        moveToward(cat, pointer.x - 8, pointer.y - 8, dt, speed);
        return;
      }
      if (cat.mode === "chase") {
        cat.mode = "wander";
        cat.modeT = 1.2;
      }
      var treat = nearestTreat(cat);
      if (treat && cat.mode !== "pet") {
        cat.mode = "eat";
        var dist = moveToward(cat, treat.x, treat.y, dt, cat.hyper > 0 ? 50 : 36);
        if (dist < 14) {
          treats.splice(treats.indexOf(treat), 1);
          cat.mode = "groom";
          cat.modeT = 1.1;
          if (treat.type === "catnip") cat.hyper = 6;
          PPB.audio.play("boop", { channel: "module" });
        }
        return;
      }
      if (cat.mode === "wander") {
        var speedW = cat.hyper > 0 ? 34 : 18;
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
        moveToward(cat, cat.tx || cat.x + 20, cat.ty || cat.y, dt, 90);
        if (cat.modeT <= 0) { cat.mode = "wander"; cat.modeT = 1.4; }
      }
      cat.x = Math.max(0, Math.min(W - 36, cat.x));
      cat.y = Math.max(132, Math.min(H - 36, cat.y));
    });
  }

  function updateFish(dt, now) {
    state.fish.forEach(function (fish) {
      var speed = fish.species === "shrimp" ? 48 : fish.species === "jelly" ? 12 : fish.species === "axolotl" ? 16 : 26;
      var flake = null;
      var best = 1e9;
      flakes.forEach(function (bit) {
        var d = Math.hypot(bit.x - fish.x, bit.y - fish.y);
        if (d < best) { best = d; flake = bit; }
      });
      if (flake) {
        fish.dir = flake.x < fish.x ? -1 : 1;
        fish.y += (flake.y - fish.y) * Math.min(1, dt * 1.6);
        if (best < 14) flakes.splice(flakes.indexOf(flake), 1);
      } else if (fish.species !== "axolotl") {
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
    ctx.fillRect(8, 8, 52, 42);
    ctx.fillStyle = mode === "sunset" ? PPB.palette.pink : mode === "rain" ? PPB.palette.brown : PPB.palette.mint;
    ctx.fillRect(12, 12, 44, 34);
    if (mode === "day") {
      ctx.fillStyle = PPB.palette.gold;
      ctx.fillRect(36, 16, 12, 12);
    } else if (mode === "sunset") {
      ctx.fillStyle = PPB.palette.gold;
      ctx.fillRect(18, 28, 14, 8);
    } else {
      ctx.fillStyle = PPB.palette.gold;
      ctx.fillRect(18, 18, 2, 2);
      ctx.fillRect(34, 24, 2, 2);
      ctx.fillRect(28, 16, 2, 2);
      var drop = Math.floor(now / 70) % 20;
      ctx.fillStyle = PPB.palette.mint;
      for (var i = 0; i < 4; i++) ctx.fillRect(16 + i * 10, 14 + ((drop + i * 5) % 26), 1, 5);
    }
  }

  function drawRoom(ctx, now) {
    ctx.fillStyle = PPB.palette.peach;
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = PPB.palette.brown;
    ctx.fillRect(0, 0, W, 6);
    drawWindow(ctx, now);
    for (var y = 128; y < H; y += 8) {
      for (var x = 0; x < W; x += 8) {
        ctx.fillStyle = ((x / 8) + (y / 8)) % 2 === 0 ? PPB.palette.coral : PPB.palette.peach;
        ctx.fillRect(x, y, 8, 8);
      }
    }
    ctx.fillStyle = PPB.palette.mint;
    ctx.fillRect(48, 168, 70, 18);
    if (state.props.tree) PPB.drawSprite(ctx, sprites.props.tree.a, 136, 96, { scale: 1 });
    if (state.props.yarn) PPB.drawSprite(ctx, sprites.props.yarn.a, 78, 176, { scale: 1 });
    state.cats.forEach(function (cat) {
      var grid = catSprite(cat, now);
      var scale = grid.length > 16 ? 1 : 2;
      PPB.drawSprite(ctx, grid, cat.x, cat.y, { scale: scale, flip: cat.dir < 0 });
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
    if (light === "neon") ctx.fillStyle = PPB.palette.brown;
    else if (light === "sunset") ctx.fillStyle = PPB.palette.pink;
    else ctx.fillStyle = PPB.palette.mint;
    ctx.fillRect(0, 0, W, H);
    if (light === "day") {
      ctx.fillStyle = PPB.palette.cream;
      ctx.fillRect(0, 150, W, 70);
    } else if (light === "neon") {
      ctx.fillStyle = PPB.palette.mint;
      for (var i = 0; i < 8; i++) ctx.fillRect(12 + i * 20, 20 + (i % 3) * 30, 3, 3);
    } else {
      ctx.fillStyle = PPB.palette.gold;
      ctx.fillRect(120, 24, 28, 16);
    }
    ctx.fillStyle = PPB.palette.peach;
    ctx.fillRect(0, 186, W, 34);
    if (state.props.weed) {
      PPB.drawSprite(ctx, sprites.props.weed.a, 6, 150, { scale: 2 });
      PPB.drawSprite(ctx, sprites.props.weed.a, 24, 158, { scale: 2 });
    }
    if (state.props.chest) PPB.drawSprite(ctx, sprites.props.chest.a, 120, 168, { scale: 2 });
    bubbles.forEach(function (b) {
      ctx.fillStyle = PPB.palette.cream;
      ctx.fillRect(b.x, b.y, b.r + 1, b.r + 1);
    });
    state.fish.forEach(function (fish) {
      var grid = fishSprite(fish, now);
      var scale = grid.length > 16 ? 2 : 2;
      PPB.drawSprite(ctx, grid, fish.x, fish.y, { scale: scale, flip: fish.dir < 0 });
    });
    flakes.forEach(function (bit) {
      ctx.fillStyle = PPB.palette.gold;
      ctx.fillRect(bit.x, bit.y, 3, 2);
    });
    ripples.forEach(function (rip) {
      ctx.strokeStyle = PPB.palette.cream;
      ctx.strokeRect(rip.x - rip.r, rip.y - rip.r * 0.4, rip.r * 2, rip.r * 0.8);
    });
  }

  function loop(now) {
    raf = requestAnimationFrame(loop);
    if (!canvas || !state) return;
    var dt = Math.min(0.05, (now - last) / 1000 || 0.016);
    last = now;
    if (state.scene === "cats") updateCats(dt, now);
    else updateFish(dt, now);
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
    cat.modeT = 1.3;
    hearts.push({ x: cat.x + 6, y: cat.y - 8, life: 1.1 });
    hearts.push({ x: p.x, y: p.y - 6, life: 1 });
    PPB.audio.startPurr();
    setTimeout(function () { PPB.audio.stopPurr(); }, 700);
    setStatus("Soft purrs. Nice work.");
  }

  function dropTreat(type) {
    if (!state.cats.length) {
      setStatus("Spawn a cat before snack time.");
      return;
    }
    treats.push({ type: type, x: 30 + Math.random() * 110, y: 160 });
    setStatus(type === "salmon" ? "Salmon on the rug." : type === "churu" ? "Churu tube down." : "Catnip sprinkled.");
    queueSave();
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
      ty: 156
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
      puff: 0
    });
    PPB.audio.play("boop", { channel: "module" });
    setStatus("Splish. A new swimmer.");
    queueSave();
  }

  function chip(label, on, pressed) {
    var btn = document.createElement("button");
    btn.type = "button";
    btn.className = "px-chip" + (pressed ? " is-on" : "");
    btn.textContent = label;
    btn.addEventListener("click", on);
    return btn;
  }

  function rebuildDrawer() {
    var box = root.querySelector(".drawer");
    box.innerHTML = "";
    var row = document.createElement("div");
    row.className = "chip-row";
    if (state.scene === "cats") {
      [["pet", "Pet"], ["laser", "Laser"], ["feather", "Feather"]].forEach(function (item) {
        row.appendChild(chip(item[1], function () {
          tool = item[0];
          setStatus(item[0] === "pet" ? "Tap a cat to pet." : "Drag on the room. They will chase.");
          rebuildDrawer();
        }, tool === item[0]));
      });
      row.appendChild(chip("Salmon", function () { dropTreat("salmon"); }, false));
      row.appendChild(chip("Churu", function () { dropTreat("churu"); }, false));
      row.appendChild(chip("Catnip", function () { dropTreat("catnip"); }, false));
      box.appendChild(row);
      var spawn = document.createElement("div");
      spawn.className = "chip-row";
      BREEDS.forEach(function (item) {
        spawn.appendChild(chip(item[1], function () { spawnCat(item[0]); }, false));
      });
      spawn.appendChild(chip("Bye last paw", function () {
        if (state.cats.length) state.cats.pop();
        queueSave();
        setStatus("One pal headed home.");
      }, false));
      box.appendChild(spawn);
      var decor = document.createElement("div");
      decor.className = "chip-row";
      decor.appendChild(chip("Box", function () { state.props.box = !state.props.box; queueSave(); rebuildDrawer(); }, state.props.box));
      decor.appendChild(chip("Cat Tree", function () { state.props.tree = !state.props.tree; queueSave(); rebuildDrawer(); }, state.props.tree));
      decor.appendChild(chip("Yarn Ball", function () { state.props.yarn = !state.props.yarn; queueSave(); rebuildDrawer(); }, state.props.yarn));
      [["day", "Day Window"], ["sunset", "Sunset Window"], ["rain", "Rainy Night"]].forEach(function (item) {
        decor.appendChild(chip(item[1], function () {
          state.props.window = item[0];
          queueSave();
          rebuildDrawer();
        }, state.props.window === item[0]));
      });
      box.appendChild(decor);
    } else {
      var lights = document.createElement("div");
      lights.className = "chip-row";
      [["day", "Daylight"], ["neon", "Neon Night"], ["sunset", "Sunset Glow"]].forEach(function (item) {
        lights.appendChild(chip(item[1], function () {
          state.props.light = item[0];
          queueSave();
          rebuildDrawer();
        }, state.props.light === item[0]));
      });
      lights.appendChild(chip("Bubbles", function () {
        state.props.bubbler = !state.props.bubbler;
        queueSave();
        rebuildDrawer();
      }, state.props.bubbler));
      lights.appendChild(chip("Seaweed", function () {
        state.props.weed = !state.props.weed;
        queueSave();
        rebuildDrawer();
      }, state.props.weed));
      lights.appendChild(chip("Treasure Chest", function () {
        state.props.chest = !state.props.chest;
        queueSave();
        rebuildDrawer();
      }, state.props.chest));
      box.appendChild(lights);
      var spawnFishRow = document.createElement("div");
      spawnFishRow.className = "chip-row";
      FISH.forEach(function (item) {
        spawnFishRow.appendChild(chip(item[1], function () { spawnFish(item[0]); }, false));
      });
      spawnFishRow.appendChild(chip("Bye last fish", function () {
        if (state.fish.length) state.fish.pop();
        queueSave();
        setStatus("A swimmer waved goodbye.");
      }, false));
      box.appendChild(spawnFishRow);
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
      setStatus("Tap the glass for ripples and flakes.");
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
    setStatus(state.scene === "cats" ? "Tap a cat, or drag the laser." : "Tap the glass for ripples and flakes.");

    function down(event) {
      canvas.setPointerCapture(event.pointerId);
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
    handlers = [
      ["pointerdown", down],
      ["pointermove", move],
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
      handlers = [];
      PPB.audio.stopPurr();
      PPB.audio.stopModule();
      pointer = null;
      canvas = null;
      root = null;
      state = null;
    }
  };
})();
