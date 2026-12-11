(function () {
  var PPB = window.PPB;
  window.PPBModules = window.PPBModules || {};

  var KEY = "pixel_frog_save_v1";
  var CW = 180;
  var CH = 124;
  var PW = 112;
  var PH = 72;
  var PAL = {
    ".": null,
    K: "#2C3E21",
    G: "#7EC850",
    D: "#569E32",
    W: "#F7F9F2",
    P: "#FF9AA2",
    H: "#E6B85C",
    R: "#D9534F"
  };

  var TRAVEL = PPB.grid(
    ".....KKKKKK.....\n" +
    "....KHHHHHHK....\n" +
    "..KKRRRRRRRRKK..\n" +
    ".KHHHHHHHHHHHHK.\n" +
    "..KKKK....KKKK..\n" +
    ".KWKKWK..KWKKWK.\n" +
    ".KWWWWKKKKWWWWK.\n" +
    "KGPGGGGKKGGGGPGK\n" +
    ".KGGGGGGGGGGGGK.\n" +
    "..KGGGWWWWGGGK..\n" +
    ".KGGWWWWWWWWGGK.\n" +
    "KDGWWWWWWWWWWGDK\n" +
    "KDDGWWWWWWWWGDDK\n" +
    ".KDDGGGGGGGGDDK.\n" +
    "KKGGKKKKKKKKGGKK\n" +
    "................"
  );

  var SPOTS = [
    [14, 24], [38, 18], [62, 30], [112, 20], [136, 28], [160, 18],
    [16, 50], [40, 62], [128, 48], [154, 58],
    [18, 82], [48, 86], [126, 80], [158, 84]
  ];

  var SHOP = [
    { id: "bento_scallion", name: "Scallion Bao", kind: "bento", price: 20, minutes: 60, souvenir: false },
    { id: "bento_clover", name: "Clover Sandwich", kind: "bento", price: 50, minutes: 180, souvenir: false },
    { id: "bento_pumpkin", name: "Pumpkin Bagel", kind: "bento", price: 80, minutes: 360, souvenir: true },
    { id: "charm_bell", name: "Lucky Bell", kind: "charm", price: 120, bonus: 0.5 },
    { id: "charm_fourleaf", name: "Four-Leaf Clover", kind: "charm", price: 0, bonus: 0.4, harvest: true },
    { id: "tool_bowl", name: "Lacquer Bowl", kind: "tool", price: 100, dest: "river" },
    { id: "tool_tent", name: "Mini Tent", kind: "tool", price: 150, dest: "camp" },
    { id: "tool_lantern", name: "Paper Lantern", kind: "tool", price: 180, dest: "cave" }
  ];

  var DESTS = [
    { id: "fuji", name: "Snowy Mt Fuji" },
    { id: "lighthouse", name: "Seaside Lighthouse" },
    { id: "onsen", name: "Bamboo Onsen" },
    { id: "lotus", name: "Lotus Stream" },
    { id: "camp", name: "Starry Campsite", tool: "tool_tent" },
    { id: "cave", name: "Firefly Cave", tool: "tool_lantern" },
    { id: "river", name: "Bowl Drift River", tool: "tool_bowl" }
  ];

  var KEEPS = {
    fuji: [{ id: "fuji_bell", name: "Snow Bell" }, { id: "fuji_mini", name: "Mini Fuji" }],
    lighthouse: [{ id: "shell", name: "Stripe Shell" }, { id: "scarf", name: "Sailor Scarf" }],
    onsen: [{ id: "bamboo_cup", name: "Bamboo Cup" }, { id: "steam_stone", name: "Steam Stone" }],
    lotus: [{ id: "lotus_seed", name: "Lotus Seed" }, { id: "paper_boat", name: "Paper Boat" }],
    camp: [{ id: "star_pin", name: "Star Pin" }, { id: "toasty", name: "Toasty Stick" }],
    cave: [{ id: "firefly_jar", name: "Firefly Jar" }, { id: "glow_pebble", name: "Glow Pebble" }],
    river: [{ id: "lacquer_spoon", name: "Lacquer Spoon" }, { id: "river_pebble", name: "River Pebble" }]
  };

  var LOG_LINES = [
    "Frog waved at a passing cloud.",
    "A pebble looked lucky, so Frog kept the story.",
    "The path smelled like warm grass.",
    "Frog hummed a tiny travel song.",
    "Someone left a paper star on the trail.",
    "Frog stopped to watch bugs dance.",
    "The wind tugged the straw hat, gently.",
    "A stream giggled under a little bridge.",
    "Frog sketched a snack in the dust.",
    "Lantern light blinked hello from far away.",
    "Frog shared a quiet hello with a crab.",
    "The moon peeked out, then got shy."
  ];

  var ACTIVITIES = ["EATING", "READING", "CARVING", "DOZING"];
  var life = 0;
  var raf = 0;
  var last = 0;
  var state = null;
  var root = null;
  var canvas = null;
  var hudEl = null;
  var logEl = null;
  var bodyEl = null;
  var barEl = null;
  var barFill = null;
  var travelBtn = null;
  var speedBtn = null;
  var view = "garden";
  var pick = { bento: null, charm: null, tool: null };
  var pending = null;
  var cardLayer = null;
  var logBank = 0;
  var growBank = 0;
  var pointer = null;
  var timeouts = [];

  function shopById(id) {
    for (var i = 0; i < SHOP.length; i++) if (SHOP[i].id === id) return SHOP[i];
    return null;
  }

  function destById(id) {
    for (var i = 0; i < DESTS.length; i++) if (DESTS[i].id === id) return DESTS[i];
    return DESTS[0];
  }

  function buzz(ms) {
    try {
      if (navigator.vibrate) navigator.vibrate(ms || 16);
    } catch (err) { /* iOS often has no vibrate */ }
  }

  function countOf(id) {
    var row = (state.inventory || []).filter(function (item) { return item.itemId === id; })[0];
    return row ? row.count : 0;
  }

  function addCount(id, n) {
    var row = state.inventory.filter(function (item) { return item.itemId === id; })[0];
    if (!row) {
      row = { itemId: id, count: 0 };
      state.inventory.push(row);
    }
    row.count += n;
    if (row.count <= 0) state.inventory = state.inventory.filter(function (item) { return item.count > 0; });
  }

  function defaultSave() {
    return {
      clovers: 100,
      gardenPlot: SPOTS.map(function (spot, i) {
        return { id: "plant-" + i, x: spot[0], y: spot[1], rare: Math.random() < 0.05, grown: i % 2 === 0 };
      }),
      inventory: [],
      prepBag: { bentoId: null, charmId: null, toolId: null },
      frog: { status: "AT_HOME", homeActivity: "DOZING", trip: null },
      album: [],
      souvenirs: [],
      speed: 1
    };
  }

  function load() {
    var data = PPB.storage.get(KEY, null);
    if (!data || typeof data !== "object" || !Array.isArray(data.gardenPlot)) {
      state = defaultSave();
      PPB.storage.set(KEY, state);
      return;
    }
    state = data;
    if (state.gardenPlot.length < 12) state.gardenPlot = defaultSave().gardenPlot;
    if (state.gardenPlot.length > 16) state.gardenPlot = state.gardenPlot.slice(0, 16);
    state.inventory = Array.isArray(state.inventory) ? state.inventory : [];
    state.prepBag = state.prepBag || { bentoId: null, charmId: null, toolId: null };
    state.frog = state.frog || { status: "AT_HOME", homeActivity: "DOZING", trip: null };
    if (state.frog.status !== "TRAVELING" && state.frog.status !== "RETURNED") state.frog.status = "AT_HOME";
    if (ACTIVITIES.indexOf(state.frog.homeActivity) < 0) state.frog.homeActivity = "DOZING";
    if (state.frog.status === "TRAVELING") {
      var trip = state.frog.trip;
      if (!trip || !trip.destinationId || !trip.totalMinutes) {
        state.frog.status = "AT_HOME";
        state.frog.trip = null;
      } else {
        trip.elapsedMinutes = trip.elapsedMinutes || 0;
        trip.logs = Array.isArray(trip.logs) ? trip.logs : [];
      }
    } else {
      state.frog.trip = null;
    }
    state.album = Array.isArray(state.album) ? state.album : [];
    state.souvenirs = Array.isArray(state.souvenirs) ? state.souvenirs : [];
    if (state.speed !== 15 && state.speed !== 60) state.speed = 1;
    if (typeof state.clovers !== "number") state.clovers = 100;
    pick.bento = state.prepBag.bentoId;
    pick.charm = state.prepBag.charmId;
    pick.tool = state.prepBag.toolId;
  }

  function save() {
    if (state) PPB.storage.set(KEY, state);
  }

  function setLog(text) {
    if (logEl) logEl.textContent = text || "";
  }

  function lastLog() {
    var trip = state.frog.trip;
    if (!trip || !trip.logs || !trip.logs.length) return "";
    return trip.logs[trip.logs.length - 1];
  }

  function pushLog() {
    var trip = state.frog.trip;
    if (!trip) return;
    var line = LOG_LINES[Math.floor(Math.random() * LOG_LINES.length)];
    if (line === lastLog()) line = LOG_LINES[(LOG_LINES.indexOf(line) + 1) % LOG_LINES.length];
    trip.logs.push(line);
    if (trip.logs.length > 12) trip.logs.shift();
    setLog(line);
  }

  function addTripLogs(n) {
    for (var i = 0; i < n; i++) pushLog();
  }

  function homeSprite(blink) {
    return TRAVEL.map(function (row, i) {
      if (i < 4) return "................";
      if (blink && (i === 5 || i === 6)) return row.replace(/W/g, "G");
      return row;
    });
  }

  function travelSprite(blink) {
    return TRAVEL.map(function (row, i) {
      if (blink && (i === 5 || i === 6)) return row.replace(/W/g, "G");
      return row;
    });
  }

  function statusLabel() {
    var frog = state.frog;
    if (frog.status === "TRAVELING" && frog.trip) {
      var dest = destById(frog.trip.destinationId);
      return "On the road · " + dest.name;
    }
    if (frog.status === "RETURNED") return "Just got home";
    var act = { EATING: "nibbling", READING: "reading", CARVING: "carving", DOZING: "dozing" }[frog.homeActivity] || "resting";
    return "At home · " + act;
  }

  function paintHud() {
    if (!state) return;
    if (hudEl) hudEl.textContent = "Clovers " + state.clovers + "  ·  " + statusLabel();
    if (speedBtn) speedBtn.textContent = "Speed " + state.speed + "x";
    if (travelBtn) travelBtn.textContent = state.frog.status === "TRAVELING" ? "Return Now" : "Depart Now";
    var trip = state.frog.trip;
    if (barEl && barFill) {
      if (state.frog.status === "TRAVELING" && trip) {
        barEl.classList.add("on");
        var pct = Math.max(0, Math.min(100, (trip.elapsedMinutes / trip.totalMinutes) * 100));
        barFill.style.width = pct + "%";
        if (!logEl.textContent) setLog(lastLog() || "Frog is out with the straw hat.");
      } else {
        barEl.classList.remove("on");
        barFill.style.width = "0%";
      }
    }
  }

  function cycleActivity() {
    var i = ACTIVITIES.indexOf(state.frog.homeActivity);
    state.frog.homeActivity = ACTIVITIES[(i + 1) % ACTIVITIES.length];
  }

  function ownedDestinations() {
    return DESTS.filter(function (dest) { return !dest.tool || countOf(dest.tool) > 0; });
  }

  function pickDestination() {
    var pool = [];
    ownedDestinations().forEach(function (dest) {
      var weight = state.prepBag.toolId && dest.tool === state.prepBag.toolId ? 4 : 1;
      for (var i = 0; i < weight; i++) pool.push(dest);
    });
    if (!pool.length) pool = DESTS.slice(0, 4);
    return pool[Math.floor(Math.random() * pool.length)];
  }

  function grantSouvenir(dest) {
    var options = KEEPS[dest.id] || KEEPS.fuji;
    var item = options[Math.floor(Math.random() * options.length)];
    var row = state.souvenirs.filter(function (s) { return s.souvenirId === item.id; })[0];
    if (!row) {
      row = { souvenirId: item.id, count: 0, unlockedAt: Date.now(), name: item.name };
      state.souvenirs.push(row);
    }
    row.count += 1;
    row.name = item.name;
    return row;
  }

  function finishTrip() {
    var trip = state.frog.trip;
    if (!trip) return;
    var dest = destById(trip.destinationId);
    var friend = ["butterfly", "crab", "hamster"][Math.floor(Math.random() * 3)];
    var card = {
      id: "card-" + Date.now(),
      destinationId: dest.id,
      destinationName: dest.name,
      number: state.album.length + 1,
      at: Date.now(),
      friend: friend,
      toolId: trip.toolId || null
    };
    state.album.push(card);
    var chance = 0.3;
    if (trip.charmId === "charm_fourleaf") chance += 0.4;
    if (trip.charmId === "charm_bell") chance += 0.5;
    if (chance > 0.95) chance = 0.95;
    if (trip.guaranteed) chance = 1;
    var souvenir = Math.random() < chance ? grantSouvenir(dest) : null;
    state.frog.trip = null;
    state.frog.status = "RETURNED";
    state.frog.homeActivity = "EATING";
    pending = { card: card, souvenir: souvenir };
    buzz(22);
    setLog(souvenir ? "A postcard and a little souvenir." : "Frog brought a postcard home.");
    PPB.audio.play("win", { channel: "module" });
  }

  function advance(minutes, opt) {
    if (!state || minutes <= 0) return;
    opt = opt || {};
    var frog = state.frog;
    if (frog.status === "TRAVELING" && frog.trip) {
      frog.trip.elapsedMinutes = Math.min(frog.trip.totalMinutes, frog.trip.elapsedMinutes + minutes);
      if (!opt.quiet) {
        logBank += minutes;
        var pops = 0;
        while (logBank >= 28 && pops < 2 && frog.trip) {
          logBank -= 28;
          pushLog();
          pops += 1;
        }
      }
      if (frog.trip && frog.trip.elapsedMinutes >= frog.trip.totalMinutes - 0.001) finishTrip();
      return;
    }
    if (frog.status === "RETURNED") return;
    growBank += minutes;
    var grown = 0;
    while (growBank >= 25 && grown < 4) {
      growBank -= 25;
      grown += 1;
      var waiting = state.gardenPlot.filter(function (plant) { return !plant.grown; });
      if (waiting.length) waiting[Math.floor(Math.random() * waiting.length)].grown = true;
    }
    if (minutes >= 30) cycleActivity();
  }

  function readyToLeave() {
    return !!(state.prepBag.bentoId && countOf(state.prepBag.bentoId) > 0 && shopById(state.prepBag.bentoId));
  }

  function depart() {
    if (!readyToLeave()) {
      setLog("Pack a bento before Frog can leave.");
      return false;
    }
    var bento = shopById(state.prepBag.bentoId);
    addCount(bento.id, -1);
    var dest = pickDestination();
    state.frog.status = "TRAVELING";
    state.frog.trip = {
      destinationId: dest.id,
      totalMinutes: bento.minutes,
      elapsedMinutes: 0,
      logs: ["Frog tied the straw hat and stepped outside."],
      bentoId: bento.id,
      charmId: state.prepBag.charmId || null,
      toolId: state.prepBag.toolId || null,
      guaranteed: !!bento.souvenir
    };
    state.prepBag.bentoId = null;
    pick.bento = null;
    logBank = 0;
    setLog(state.frog.trip.logs[0]);
    PPB.audio.play("open", { channel: "module" });
    return true;
  }

  function plusHour() {
    buzz(18);
    if (state.frog.status === "TRAVELING" && state.frog.trip) {
      addTripLogs(Math.random() < 0.5 ? 1 : 2);
      advance(60, { quiet: true });
      if (state.frog.status === "TRAVELING") setLog(lastLog() || "An hour hopped past.");
    } else {
      if (state.frog.status === "RETURNED") state.frog.status = "AT_HOME";
      advance(60, { quiet: true });
      if (readyToLeave()) {
        depart();
        setLog("Frog put on the straw hat and left.");
      } else setLog("An hour drifted by at home.");
    }
    save();
    paintHud();
    renderBody();
  }

  function onTravelButton() {
    if (state.frog.status === "TRAVELING") {
      if (state.frog.trip) state.frog.trip.elapsedMinutes = state.frog.trip.totalMinutes;
      finishTrip();
      save();
      paintHud();
      renderBody();
      showPending();
      return;
    }
    if (state.frog.status === "RETURNED") state.frog.status = "AT_HOME";
    if (!depart()) {
      paintHud();
      return;
    }
    save();
    paintHud();
    renderBody();
  }

  function cycleSpeed() {
    state.speed = state.speed === 1 ? 15 : state.speed === 15 ? 60 : 1;
    buzz(16);
    setLog(state.speed === 1 ? "Time strolls at 1x." : "Time scurries at " + state.speed + "x.");
    save();
    paintHud();
  }

  function growAll() {
    state.gardenPlot.forEach(function (plant) { plant.grown = true; });
    setLog("The garden plumped up with clovers.");
    save();
    PPB.audio.play("boop", { channel: "module" });
  }

  function harvestPlant(plant) {
    if (!plant.grown) return false;
    plant.grown = false;
    if (plant.rare) {
      addCount("charm_fourleaf", 1);
      state.clovers += 8;
      setLog("A four-leaf clover! Pack it for rarer trips.");
    } else {
      state.clovers += 4;
      setLog("Clover picked. The basket is heavier.");
    }
    buzz(14);
    PPB.audio.play("coin", { channel: "module" });
    save();
    paintHud();
    return true;
  }

  function canvasPos(event) {
    var rect = canvas.getBoundingClientRect();
    return {
      x: (event.clientX - rect.left) * (canvas.width / rect.width),
      y: (event.clientY - rect.top) * (canvas.height / rect.height)
    };
  }

  function harvestAlong(a, b) {
    if (view !== "garden") return;
    var dist = Math.hypot(b.x - a.x, b.y - a.y);
    var steps = Math.max(1, Math.ceil(dist / 8));
    for (var i = 0; i <= steps; i++) {
      var t = i / steps;
      var x = a.x + (b.x - a.x) * t;
      var y = a.y + (b.y - a.y) * t;
      state.gardenPlot.forEach(function (plant) {
        if (plant.grown && Math.hypot(plant.x + 4 - x, plant.y + 4 - y) < 16) harvestPlant(plant);
      });
    }
  }

  function px(ctx, color, x, y, w, h) {
    ctx.fillStyle = color;
    ctx.fillRect(x | 0, y | 0, w, h);
  }

  function drawFrog(ctx, x, y, hatted, blink, now) {
    var bob = Math.sin(now / 520) > 0 ? 0 : 1;
    var rows = hatted ? travelSprite(blink) : homeSprite(blink);
    PPB.drawSprite(ctx, rows, x, y + bob, { map: PAL });
    return bob;
  }

  function drawProp(ctx, activity, x, y, now) {
    if (activity === "READING") {
      px(ctx, "#F7F9F2", x + 16, y + 8, 8, 6);
      px(ctx, "#2C3E21", x + 19, y + 8, 1, 6);
      px(ctx, "#D9534F", x + 17, y + 10, 2, 1);
    } else if (activity === "EATING") {
      px(ctx, "#E6B85C", x + 16, y + 10, 8, 3);
      px(ctx, "#FF9AA2", x + 18, y + 8, 3, 2);
      if (Math.floor(now / 180) % 2 === 0) px(ctx, "#7EC850", x + 22, y + 6, 2, 2);
    } else if (activity === "CARVING") {
      px(ctx, "#E6B85C", x + 16, y + 10, 7, 4);
      px(ctx, "#F7F9F2", x + 22, y + 8, 1, 4);
      px(ctx, "#569E32", x + 14, y + 8, 2, 2);
    } else {
      px(ctx, "#2C3E21", x + 18, y - 2, 3, 2);
      px(ctx, "#2C3E21", x + 22, y - 6, 2, 2);
    }
  }

  function drawGarden(ctx, now) {
    px(ctx, "#B7E3F5", 0, 0, CW, 28);
    px(ctx, "#F7F9F2", 150, 6, 8, 8);
    px(ctx, "#8FD37A", 0, 28, CW, CH - 28);
    for (var gy = 28; gy < CH; gy += 4) {
      if ((gy / 4) % 2 === 0) px(ctx, "#7EC850", 0, gy, CW, 2);
    }
    px(ctx, "#3E8E9A", 68, 40, 46, 26);
    px(ctx, "#7ED0D6", 74, 44, 28, 8);
    px(ctx, "#C8B49A", 0, 102, CW, 8);
    px(ctx, "#A89880", 8, 104, 10, 4);
    px(ctx, "#A89880", 40, 104, 12, 4);
    px(ctx, "#A89880", 86, 104, 14, 4);
    px(ctx, "#A89880", 130, 104, 12, 4);
    state.gardenPlot.forEach(function (plant) {
      var bob = plant.grown && Math.sin(now / 280 + plant.x) > 0.65 ? -1 : 0;
      var leaf = plant.rare ? "#E6B85C" : "#7EC850";
      var y = plant.y + bob;
      if (!plant.grown) {
        px(ctx, "#8D6A52", plant.x + 3, plant.y + 6, 2, 3);
        return;
      }
      px(ctx, "#569E32", plant.x + 3, y + 4, 2, 5);
      px(ctx, leaf, plant.x, y, 3, 3);
      px(ctx, leaf, plant.x + 4, y, 3, 3);
      px(ctx, leaf, plant.x + 2, y + 3, 3, 3);
      if (plant.rare) px(ctx, "#F7F9F2", plant.x + 2, y - 2, 3, 3);
    });
    var blink = Math.floor(now / 180) % 18 === 0;
    var away = state.frog.status === "TRAVELING";
    var bob = drawFrog(ctx, away ? 148 : 78, 88, away, blink, now);
    if (!away) drawProp(ctx, state.frog.homeActivity, 78, 88 + bob, now);
  }

  function drawHouse(ctx, now) {
    px(ctx, "#E7C79A", 0, 0, CW, CH);
    for (var y = 0; y < CH; y += 8) px(ctx, y % 16 === 0 ? "#D7B184" : "#E7C79A", 0, y, CW, 8);
    px(ctx, "#8D5A3C", 8, 78, 52, 28);
    px(ctx, "#F7F9F2", 12, 82, 44, 12);
    px(ctx, "#FF9AA2", 14, 84, 16, 8);
    px(ctx, "#6B3E2A", 96, 70, 70, 6);
    px(ctx, "#6B3E2A", 100, 76, 4, 28);
    px(ctx, "#6B3E2A", 156, 76, 4, 28);
    px(ctx, "#C4A574", 18, 40, 36, 22);
    px(ctx, "#A88455", 22, 36, 28, 6);
    px(ctx, "#F7F9F2", 108, 52, 46, 16);
    px(ctx, "#2C3E21", 112, 56, 28, 2);
    px(ctx, "#2C3E21", 112, 62, 18, 2);
    var blink = Math.floor(now / 180) % 18 === 0;
    var away = state.frog.status === "TRAVELING";
    if (away) {
      px(ctx, "#2C3E21", 70, 96, 20, 2);
      drawFrog(ctx, 150, 96, true, blink, now);
    } else {
      var bob = drawFrog(ctx, 64, 96, false, blink, now);
      drawProp(ctx, state.frog.homeActivity, 64, 96 + bob, now);
    }
  }

  function drawFriend(ctx, kind, x, y) {
    if (kind === "butterfly") {
      px(ctx, "#FF9AA2", x, y, 3, 2);
      px(ctx, "#E6B85C", x + 4, y, 3, 2);
      px(ctx, "#2C3E21", x + 3, y + 1, 1, 3);
    } else if (kind === "crab") {
      px(ctx, "#D9534F", x, y + 2, 7, 3);
      px(ctx, "#D9534F", x - 1, y, 2, 2);
      px(ctx, "#D9534F", x + 6, y, 2, 2);
      px(ctx, "#F7F9F2", x + 1, y + 3, 1, 1);
    } else {
      px(ctx, "#E6B85C", x, y, 6, 4);
      px(ctx, "#FF9AA2", x + 4, y + 2, 2, 1);
      px(ctx, "#2C3E21", x + 1, y + 1, 1, 1);
    }
  }

  function drawPostcard(ctx, card) {
    var id = card.destinationId;
    ctx.clearRect(0, 0, PW, PH);
    if (id === "fuji") {
      px(ctx, "#F7C6D0", 0, 0, PW, PH);
      px(ctx, "#F7F9F2", 0, 40, PW, 32);
      px(ctx, "#F7F9F2", 28, 18, 56, 40);
      px(ctx, "#D7E4EA", 40, 18, 28, 16);
      px(ctx, "#E6B85C", 8, 10, 6, 6);
    } else if (id === "lighthouse") {
      px(ctx, "#8FD0EA", 0, 0, PW, 36);
      px(ctx, "#3E8E9A", 0, 36, PW, 20);
      px(ctx, "#E7C79A", 0, 56, PW, 16);
      px(ctx, "#F7F9F2", 78, 16, 10, 40);
      px(ctx, "#D9534F", 76, 12, 14, 8);
      px(ctx, "#D9534F", 78, 28, 10, 6);
      px(ctx, "#E6B85C", 82, 22, 3, 3);
    } else if (id === "onsen") {
      px(ctx, "#9DDC7A", 0, 0, PW, PH);
      px(ctx, "#2C3E21", 6, 8, 4, 40);
      px(ctx, "#2C3E21", 16, 4, 4, 48);
      px(ctx, "#2C3E21", 90, 6, 4, 36);
      px(ctx, "#7ED0D6", 30, 36, 52, 22);
      px(ctx, "#F7F9F2", 40, 28, 2, 6);
      px(ctx, "#F7F9F2", 58, 24, 2, 8);
    } else if (id === "camp") {
      px(ctx, "#1C2430", 0, 0, PW, 40);
      px(ctx, "#31402A", 0, 40, PW, 32);
      px(ctx, "#F7F9F2", 8, 8, 2, 2);
      px(ctx, "#F7F9F2", 24, 16, 2, 2);
      px(ctx, "#E6B85C", 70, 12, 2, 2);
      px(ctx, "#F7F9F2", 40, 6, 2, 2);
      px(ctx, "#E6B85C", 78, 30, 18, 12);
      px(ctx, "#D9534F", 84, 34, 6, 8);
    } else if (id === "lotus") {
      px(ctx, "#8FD0C8", 0, 0, PW, PH);
      px(ctx, "#3E8E9A", 0, 28, PW, 44);
      px(ctx, "#FF9AA2", 20, 40, 8, 4);
      px(ctx, "#FF9AA2", 70, 48, 10, 4);
      px(ctx, "#7EC850", 18, 44, 12, 2);
      px(ctx, "#7EC850", 68, 52, 14, 2);
      px(ctx, "#F7F9F2", 48, 36, 6, 3);
    } else if (id === "cave") {
      px(ctx, "#243028", 0, 0, PW, PH);
      px(ctx, "#1A241C", 0, 0, 16, PH);
      px(ctx, "#1A241C", 96, 0, 16, PH);
      px(ctx, "#1A241C", 0, 0, PW, 10);
      px(ctx, "#E6F27A", 24, 20, 2, 2);
      px(ctx, "#E6F27A", 50, 30, 2, 2);
      px(ctx, "#E6F27A", 70, 18, 2, 2);
      px(ctx, "#F7F9F2", 40, 46, 2, 2);
    } else {
      px(ctx, "#8FD0EA", 0, 0, PW, 24);
      px(ctx, "#3E8E9A", 0, 24, PW, 48);
      px(ctx, "#7EC850", 0, 58, 30, 14);
      px(ctx, "#7EC850", 82, 60, 30, 12);
    }
    var frogX = id === "river" ? 46 : 48;
    var frogY = id === "onsen" ? 40 : 40;
    var hatted = id !== "onsen";
    if (id === "river" || card.toolId === "tool_bowl") {
      px(ctx, "#8D3A32", 40, 52, 22, 6);
      px(ctx, "#E6B85C", 62, 48, 8, 2);
      frogY = 36;
    }
    if (id === "onsen") {
      px(ctx, "#F7F9F2", 36, 30, 2, 6);
      frogY = 42;
    }
    if (id === "camp" || card.toolId === "tool_tent") frogX = 58;
    if (id === "cave" || card.toolId === "tool_lantern") {
      px(ctx, "#E6B85C", 30, 36, 5, 6);
      px(ctx, "#D9534F", 31, 34, 3, 2);
    }
    PPB.drawSprite(ctx, hatted ? TRAVEL : homeSprite(false), frogX, frogY, { map: PAL, scale: 1 });
    drawFriend(ctx, card.friend || "butterfly", 8, 8);
  }

  function draw() {
    if (!canvas || (view !== "garden" && view !== "house")) return;
    var ctx = canvas.getContext("2d");
    ctx.imageSmoothingEnabled = false;
    var now = performance.now();
    if (view === "garden") drawGarden(ctx, now);
    else drawHouse(ctx, now);
  }

  function chip(label, on, fn) {
    var btn = document.createElement("button");
    btn.type = "button";
    btn.className = "px-chip" + (on ? " is-on" : "");
    btn.textContent = label;
    btn.addEventListener("click", fn);
    return btn;
  }

  function renderBody() {
    if (!bodyEl) return;
    bodyEl.innerHTML = "";
    root.querySelectorAll(".frog-tabs .px-btn").forEach(function (btn) {
      btn.classList.toggle("is-on", btn.getAttribute("data-view") === view);
      btn.style.background = btn.getAttribute("data-view") === view ? PPB.palette.gold : PPB.palette.peach;
    });
    if (view === "garden" || view === "house") {
      var stage = document.createElement("div");
      stage.className = "frog-stage";
      canvas = document.createElement("canvas");
      canvas.width = CW;
      canvas.height = CH;
      canvas.setAttribute("aria-label", view === "garden" ? "Clover garden" : "Wooden frog house");
      stage.appendChild(canvas);
      bodyEl.appendChild(stage);
      bindCanvas(canvas);
      if (view === "house") bodyEl.appendChild(buildHousePanel());
    } else if (view === "album") {
      canvas = null;
      var list = document.createElement("div");
      list.className = "album-grid";
      if (!state.album.length) {
        var empty = document.createElement("p");
        empty.className = "hint";
        empty.textContent = "No postcards yet. Pack a bento and send Frog out.";
        list.appendChild(empty);
      }
      state.album.slice().reverse().forEach(function (card) {
        var btn = document.createElement("button");
        btn.type = "button";
        btn.className = "album-card";
        var thumb = document.createElement("canvas");
        thumb.width = PW;
        thumb.height = PH;
        var tctx = thumb.getContext("2d");
        tctx.imageSmoothingEnabled = false;
        drawPostcard(tctx, card);
        var label = document.createElement("span");
        label.textContent = card.destinationName + " · No. " + card.number;
        btn.appendChild(thumb);
        btn.appendChild(label);
        btn.addEventListener("click", function () {
          buzz(16);
          openCard(card, null);
        });
        list.appendChild(btn);
      });
      bodyEl.appendChild(list);
    } else {
      canvas = null;
      var box = document.createElement("div");
      box.className = "souv-list";
      if (!state.souvenirs.length) {
        var none = document.createElement("p");
        none.className = "hint";
        none.textContent = "No souvenirs yet. A pumpkin bagel always brings one home.";
        box.appendChild(none);
      }
      state.souvenirs.forEach(function (row) {
        var line = document.createElement("div");
        line.className = "souv-row";
        var name = document.createElement("span");
        name.textContent = (row.name || row.souvenirId) + " × " + row.count;
        line.appendChild(name);
        box.appendChild(line);
      });
      bodyEl.appendChild(box);
    }
    showPending();
  }

  function buildHousePanel() {
    var wrap = document.createElement("div");
    var bag = document.createElement("p");
    bag.className = "hint";
    var bentoItem = state.prepBag.bentoId ? shopById(state.prepBag.bentoId) : null;
    var charmItem = state.prepBag.charmId ? shopById(state.prepBag.charmId) : null;
    var toolItem = state.prepBag.toolId ? shopById(state.prepBag.toolId) : null;
    var bentoName = bentoItem ? bentoItem.name : "none";
    var charmName = charmItem ? charmItem.name : "none";
    var toolName = toolItem ? toolItem.name : "none";
    bag.textContent = "Packed bag · " + bentoName + " · " + charmName + " · " + toolName;
    wrap.appendChild(bag);

    function chooser(kind, title) {
      var block = document.createElement("div");
      var heading = document.createElement("p");
      heading.className = "hint";
      heading.textContent = title;
      var row = document.createElement("div");
      row.className = "choice-row";
      SHOP.filter(function (item) { return item.kind === kind && countOf(item.id) > 0; }).forEach(function (item) {
        var on = pick[kind] === item.id;
        row.appendChild(chip(item.name + " " + countOf(item.id), on, function () {
          pick[kind] = pick[kind] === item.id ? null : item.id;
          renderBody();
        }));
      });
      if (!row.childNodes.length) {
        var miss = document.createElement("p");
        miss.className = "hint";
        miss.textContent = kind === "charm" ? "No charms yet. Harvest a four-leaf or buy a bell." : "Nothing packed in this pocket yet.";
        block.appendChild(heading);
        block.appendChild(miss);
        return block;
      }
      block.appendChild(heading);
      block.appendChild(row);
      return block;
    }

    wrap.appendChild(chooser("bento", "Choose a bento"));
    wrap.appendChild(chooser("charm", "Choose a charm"));
    wrap.appendChild(chooser("tool", "Choose a tool"));
    var pack = document.createElement("button");
    pack.type = "button";
    pack.className = "px-btn wide";
    pack.textContent = "Pack Bag";
    pack.addEventListener("click", function () {
      if (!pick.bento || countOf(pick.bento) < 1) {
        setLog("Choose a bento you already bought.");
        return;
      }
      if (pick.charm && countOf(pick.charm) < 1) {
        setLog("That charm is not in the basket.");
        return;
      }
      if (pick.tool && countOf(pick.tool) < 1) {
        setLog("That tool is not in the basket.");
        return;
      }
      state.prepBag = { bentoId: pick.bento, charmId: pick.charm || null, toolId: pick.tool || null };
      buzz(18);
      save();
      setLog("Bag packed. The straw hat waits by the door.");
      PPB.audio.play("boop", { channel: "module" });
      renderBody();
    });
    wrap.appendChild(pack);

    var shopTitle = document.createElement("p");
    shopTitle.className = "hint";
    shopTitle.textContent = "Clover shop";
    wrap.appendChild(shopTitle);
    SHOP.forEach(function (item) {
      var row = document.createElement("div");
      row.className = "shop-row";
      var copy = document.createElement("p");
      if (item.harvest) copy.textContent = item.name + " · from the garden · owned " + countOf(item.id);
      else if (item.kind === "bento") copy.textContent = item.name + " · " + item.price + " · " + item.minutes + " min · owned " + countOf(item.id);
      else copy.textContent = item.name + " · " + item.price + " · owned " + countOf(item.id);
      row.appendChild(copy);
      if (!item.harvest) {
        var buy = document.createElement("button");
        buy.type = "button";
        buy.className = "px-btn";
        buy.textContent = "Buy";
        buy.addEventListener("click", function () {
          if (state.clovers < item.price) {
            setLog("Need more clovers for " + item.name + ".");
            return;
          }
          state.clovers -= item.price;
          addCount(item.id, 1);
          save();
          paintHud();
          setLog(item.name + " dropped into the basket.");
          PPB.audio.play("coin", { channel: "module" });
          renderBody();
        });
        row.appendChild(buy);
      }
      wrap.appendChild(row);
    });
    return wrap;
  }

  function bindCanvas(node) {
    function down(event) {
      if (view !== "garden") return;
      try { node.setPointerCapture(event.pointerId); } catch (err) {}
      pointer = canvasPos(event);
      harvestAlong(pointer, pointer);
    }
    function move(event) {
      if (!pointer || view !== "garden") return;
      var next = canvasPos(event);
      harvestAlong(pointer, next);
      pointer = next;
    }
    function up() { pointer = null; }
    node.addEventListener("pointerdown", down);
    node.addEventListener("pointermove", move);
    node.addEventListener("pointerup", up);
    node.addEventListener("pointercancel", up);
  }

  function openCard(card, souvenir) {
    closeCard();
    buzz(16);
    cardLayer = document.createElement("div");
    cardLayer.className = "polaroid-wrap";
    var frame = document.createElement("div");
    frame.className = "polaroid";
    var pic = document.createElement("canvas");
    pic.width = PW;
    pic.height = PH;
    var ctx = pic.getContext("2d");
    ctx.imageSmoothingEnabled = false;
    drawPostcard(ctx, card);
    var title = document.createElement("h2");
    title.textContent = card.destinationName;
    var num = document.createElement("p");
    num.textContent = "No. " + card.number;
    frame.appendChild(pic);
    frame.appendChild(title);
    frame.appendChild(num);
    if (souvenir) {
      var gift = document.createElement("p");
      gift.textContent = "Unboxed " + (souvenir.name || "a souvenir") + ".";
      frame.appendChild(gift);
    }
    var tuck = document.createElement("button");
    tuck.type = "button";
    tuck.className = "px-btn";
    tuck.textContent = "Tuck it in the album";
    tuck.addEventListener("click", function () {
      if (state.frog.status === "RETURNED") state.frog.status = "AT_HOME";
      pending = null;
      closeCard();
      save();
      paintHud();
    });
    frame.appendChild(tuck);
    cardLayer.appendChild(frame);
    root.appendChild(cardLayer);
  }

  function closeCard() {
    if (cardLayer && cardLayer.parentNode) cardLayer.parentNode.removeChild(cardLayer);
    cardLayer = null;
  }

  function showPending() {
    if (!pending || cardLayer) return;
    openCard(pending.card, pending.souvenir);
  }

  function frame(now) {
    raf = requestAnimationFrame(frame);
    var dt = Math.min(0.05, (now - last) / 1000 || 0.016);
    last = now;
    if (state && (state.frog.status === "TRAVELING" || state.frog.status === "AT_HOME")) {
      var before = state.frog.status;
      var mins = state.frog.trip ? state.frog.trip.elapsedMinutes : 0;
      advance(dt * (state.speed || 1) / 1.25);
      if (state.frog.status !== before || (state.frog.trip && Math.floor(state.frog.trip.elapsedMinutes) !== Math.floor(mins))) {
        paintHud();
        if (state.frog.status !== before) renderBody();
      }
    }
    draw();
  }

  function build(container) {
    container.innerHTML = "";
    root = document.createElement("div");
    root.className = "frog";
    hudEl = document.createElement("p");
    hudEl.className = "frog-hud";
    logEl = document.createElement("p");
    logEl.className = "frog-log";
    logEl.textContent = "Swipe the clovers. Grow All fills the patch.";
    var tabs = document.createElement("div");
    tabs.className = "frog-tabs";
    [["garden", "Garden"], ["house", "House"], ["album", "Album"], ["souvenirs", "Souvenirs"]].forEach(function (item) {
      var btn = document.createElement("button");
      btn.type = "button";
      btn.className = "px-btn";
      btn.setAttribute("data-view", item[0]);
      btn.textContent = item[1];
      btn.addEventListener("click", function () {
        view = item[0];
        renderBody();
      });
      tabs.appendChild(btn);
    });
    bodyEl = document.createElement("div");
    bodyEl.className = "frog-body";
    barEl = document.createElement("div");
    barEl.className = "trip-bar";
    barFill = document.createElement("span");
    barEl.appendChild(barFill);
    var controls = document.createElement("div");
    controls.className = "frog-controls";
    function control(label, fn) {
      var btn = document.createElement("button");
      btn.type = "button";
      btn.className = "px-btn";
      btn.textContent = label;
      btn.addEventListener("click", fn);
      controls.appendChild(btn);
      return btn;
    }
    control("Grow All", growAll);
    control("+1 Hour", plusHour);
    speedBtn = control("Speed 1x", cycleSpeed);
    travelBtn = control("Depart Now", onTravelButton);
    root.appendChild(hudEl);
    root.appendChild(logEl);
    root.appendChild(tabs);
    root.appendChild(bodyEl);
    root.appendChild(barEl);
    root.appendChild(controls);
    container.appendChild(root);
    renderBody();
    paintHud();
    last = performance.now();
    raf = requestAnimationFrame(frame);
  }

  window.PPBModules.frog = {
    id: "frog",
    title: "Pocket Frog",
    mount: function (container) {
      var token = ++life;
      view = "garden";
      pending = null;
      load();
      if (token !== life) return;
      try {
        build(container);
      } catch (err) {
        container.innerHTML = "";
        var p = document.createElement("p");
        p.className = "boot-error";
        p.textContent = "The frog forgot a suitcase. Head home and try again.";
        container.appendChild(p);
      }
    },
    unmount: function () {
      life += 1;
      if (raf) cancelAnimationFrame(raf);
      raf = 0;
      timeouts.forEach(function (id) { clearTimeout(id); });
      timeouts = [];
      save();
      closeCard();
      PPB.audio.stopModule();
      root = null;
      canvas = null;
      state = null;
      pointer = null;
    }
  };
})();
