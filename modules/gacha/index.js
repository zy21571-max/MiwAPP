(function () {
  var PPB = window.PPB;
  window.PPBModules = window.PPBModules || {};

  var PRESETS = [
    { label: "Central", q: "Central, Hong Kong", lat: 22.2819, lon: 114.1581 },
    { label: "Mong Kok", q: "Mong Kok, Hong Kong", lat: 22.3193, lon: 114.1694 },
    { label: "Tsim Sha Tsui", q: "Tsim Sha Tsui, Hong Kong", lat: 22.2988, lon: 114.1722 },
    { label: "Causeway Bay", q: "Causeway Bay, Hong Kong", lat: 22.2804, lon: 114.1843 }
  ];

  var CATEGORIES = [
    ["all", "All"],
    ["japanese", "Japanese"],
    ["chinese", "Chinese/Dim Sum"],
    ["western", "Western/Burger"],
    ["cafe", "Cafe/Bakery"],
    ["thaiviet", "Thai/Viet"],
    ["korean", "Korean"],
    ["fast", "Fast Bite"],
    ["favorites", "My Treats"]
  ];

  var NAMES = {
    japanese: ["Lantern Sushi", "Little Ramen Pot", "Cozy Izakaya"],
    chinese: ["Dim Sum Basket", "Noodle Nook", "Teahouse Table"],
    western: ["Burger Window", "Patty House", "Oven Slice"],
    cafe: ["Cream Cafe", "Sugar Bun", "Mint Cup"],
    thaiviet: ["Basil Bowl", "Pho Corner", "Lemongrass Kitchen"],
    korean: ["Seoul Skillet", "Kimchi Table", "Grill Alley"],
    fast: ["Quick Bite", "Crispy Window", "Pocket Snack"],
    other: ["Mystery Kitchen", "Neighborhood Pot", "Hidden Spoon"]
  };

  var life = 0;
  var raf = 0;
  var sprites = null;
  var root = null;
  var canvas = null;
  var statusEl = null;
  var resultEl = null;
  var treatBox = null;
  var origin = null;
  var places = [];
  var radius = 500;
  var category = "all";
  var price = "any";
  var favs = {};
  var phase = "idle";
  var phaseUntil = 0;
  var confetti = [];
  var busy = false;
  var showTreats = false;

  function hasNonLatin(text) {
    return /[^\u0000-\u024F\s\d.,'"&()/+\-:#]/.test(text || "");
  }

  function hashId(id) {
    var n = 0;
    var s = String(id || "x");
    for (var i = 0; i < s.length; i++) n += s.charCodeAt(i);
    return n;
  }

  function loadSprites() {
    return new Promise(function (resolve, reject) {
      if (window.PPBSprites && window.PPBSprites.gacha) {
        resolve(window.PPBSprites.gacha);
        return;
      }
      var script = document.createElement("script");
      script.src = "./modules/gacha/sprite-data.js";
      script.onload = function () { resolve(window.PPBSprites.gacha); };
      script.onerror = function () { reject(new Error("sprites")); };
      document.body.appendChild(script);
    });
  }

  function haversine(lat1, lon1, lat2, lon2) {
    var R = 6371000;
    var p = Math.PI / 180;
    var dLat = (lat2 - lat1) * p;
    var dLon = (lon2 - lon1) * p;
    var a = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos(lat1 * p) * Math.cos(lat2 * p) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
    return 2 * R * Math.asin(Math.min(1, Math.sqrt(a)));
  }

  function walkText(meters) {
    var mins = Math.max(1, Math.round(meters / 80));
    var dist = meters < 1000 ? Math.round(meters) + " m" : (meters / 1000).toFixed(1) + " km";
    return dist + " · " + mins + " min walk";
  }

  function categorize(tags) {
    var blob = ((tags.cuisine || "") + " " + (tags.amenity || "") + " " + (tags.name || "") + " " + (tags["name:en"] || "")).toLowerCase();
    if (/japan|sushi|ramen|izakaya|udon|tempura|donburi/.test(blob)) return "japanese";
    if (/chinese|dim.?sum|cantonese|dumpling|sichuan|congee|hong kong|noodle/.test(blob)) return "chinese";
    if (/thai|viet|pho|banh/.test(blob)) return "thaiviet";
    if (/korean|kimchi|bibim/.test(blob)) return "korean";
    if (/cafe|coffee|bakery|dessert|tea/.test(blob) || tags.amenity === "cafe") return "cafe";
    if (/burger|pizza|american|italian|french|steak|western|sandwich/.test(blob)) return "western";
    if (tags.amenity === "fast_food" || /fast|fried|kebab/.test(blob)) return "fast";
    return "other";
  }

  function priceVibe(tags) {
    var raw = String(tags.price || tags.price_range || tags.cost || tags.fee || "").toLowerCase();
    if (raw.indexOf("$$$") >= 0 || raw === "3" || raw === "expensive") return 3;
    if (raw.indexOf("$$") >= 0 || raw === "2") return 2;
    if (raw.indexOf("$") >= 0 || raw === "1" || raw === "cheap" || raw === "no") return 1;
    var cuisine = ((tags.cuisine || "") + " " + (tags.name || "")).toLowerCase();
    if (/omakase|french|steakhouse|kaiseki|fine_dining/.test(cuisine)) return 3;
    if (tags.amenity === "fast_food") return 1;
    if (tags.amenity === "cafe") return 2;
    return 2;
  }

  function prettyCuisine(value) {
    if (!value || hasNonLatin(value)) return "";
    return String(value).replace(/[_:;|]/g, " ").replace(/\s+/g, " ").trim();
  }

  function rawAddress(tags) {
    return [tags["addr:housenumber"], tags["addr:street"], tags["addr:suburb"], tags["addr:city"] || tags["addr:district"]].filter(Boolean).join(", ") || tags["addr:full"] || "";
  }

  function englishAddress(tags) {
    var parts = [tags["addr:housenumber"], tags["addr:street"], tags["addr:suburb"], tags["addr:city"] || tags["addr:district"]].filter(function (part) {
      return part && !hasNonLatin(part);
    });
    if (parts.length) return parts.join(", ");
    return "See the map for the front door";
  }

  function englishName(tags, categoryId, id) {
    var en = tags["name:en"] || tags["brand:en"] || "";
    if (en && !hasNonLatin(en)) return { name: en, local: false };
    var name = tags.name || "";
    if (name && !hasNonLatin(name)) return { name: name, local: false };
    var list = NAMES[categoryId] || NAMES.other;
    return { name: list[hashId(id) % list.length], local: true };
  }

  function cleanPhone(raw) {
    if (!raw) return "";
    var keep = String(raw).replace(/[^\d+]/g, "");
    return keep.length >= 6 ? keep : "";
  }

  function setStatus(text) {
    if (statusEl) statusEl.textContent = text;
  }

  function radiusLabel() {
    if (radius === 500) return "500 m";
    if (radius === 2000) return "2 km";
    return "1 km";
  }

  function cacheKey() {
    return "gacha_" + origin.lat.toFixed(3) + "_" + origin.lon.toFixed(3) + "_" + radius;
  }

  function readCache(allowStale) {
    var pack = PPB.storage.get(cacheKey(), null);
    if (!pack || !pack.places) return null;
    var fresh = Date.now() - pack.at < 15 * 60 * 1000;
    if (!fresh && !allowStale) return null;
    return pack;
  }

  function parseElement(el) {
    var tags = el.tags || {};
    var lat = el.lat != null ? el.lat : (el.center && el.center.lat);
    var lon = el.lon != null ? el.lon : (el.center && el.center.lon);
    if (lat == null || lon == null) return null;
    var id = (el.type || "node") + "/" + el.id;
    var cat = categorize(tags);
    var named = englishName(tags, cat, id);
    var phoneRaw = tags.phone || tags["contact:phone"] || "";
    return {
      id: id,
      name: named.name,
      localSign: named.local,
      mapName: tags["name:en"] || tags.name || named.name,
      lat: lat,
      lon: lon,
      address: englishAddress(tags),
      mapAddress: rawAddress(tags),
      phone: cleanPhone(phoneRaw),
      cuisine: prettyCuisine(tags.cuisine),
      category: cat,
      amenity: tags.amenity || "",
      price: priceVibe(tags),
      distance: haversine(origin.lat, origin.lon, lat, lon),
      custom: false
    };
  }

  function applyPlaces(list, note) {
    places = list.slice().sort(function (a, b) { return a.distance - b.distance; }).slice(0, 60);
    setStatus(note || (places.length + " bites within " + radiusLabel() + "."));
    paintChips();
  }

  function samplePlaces() {
    var samples = [
      ["Lantern Sushi", "japanese", 1, 22.2834, 114.1572],
      ["Dim Sum Basket", "chinese", 2, 22.2822, 114.1555],
      ["Patty House", "western", 1, 22.2808, 114.1594],
      ["Cream Cafe", "cafe", 2, 22.2841, 114.1602],
      ["Basil Bowl", "thaiviet", 2, 22.2799, 114.1564],
      ["Seoul Skillet", "korean", 3, 22.285, 114.1548],
      ["Quick Bite", "fast", 1, 22.2811, 114.1611],
      ["Noodle Nook", "chinese", 1, 22.2838, 114.1539]
    ];
    return samples.map(function (row, index) {
      return {
        id: "sample-" + index,
        name: row[0],
        localSign: false,
        mapName: row[0] + " Hong Kong",
        lat: row[3],
        lon: row[4],
        address: "Sample spot near Central",
        mapAddress: "Central Hong Kong",
        phone: "",
        cuisine: "sample",
        category: row[1],
        amenity: "restaurant",
        price: row[2],
        distance: origin ? haversine(origin.lat, origin.lon, row[3], row[4]) : 400,
        custom: false
      };
    });
  }

  function fetchOverpass(token) {
    var query = "[out:json][timeout:25];(" +
      "node[\"amenity\"~\"^(restaurant|cafe|fast_food)$\"](around:" + radius + "," + origin.lat + "," + origin.lon + ");" +
      "way[\"amenity\"~\"^(restaurant|cafe|fast_food)$\"](around:" + radius + "," + origin.lat + "," + origin.lon + ");" +
      ");out center tags;";
    var urls = [
      "https://maps.mail.ru/osm/tools/overpass/api/interpreter?data=" + encodeURIComponent(query),
      "https://overpass.kumi.systems/api/interpreter?data=" + encodeURIComponent(query),
      "https://overpass-api.de/api/interpreter?data=" + encodeURIComponent(query)
    ];
    function tryAt(index) {
      if (token !== life) return;
      if (index >= urls.length) {
        var stale = readCache(true);
        if (stale && stale.places && stale.places.length) {
          applyPlaces(stale.places, "The live map is sleepy. Using saved bites.");
        } else {
          applyPlaces(samplePlaces(), "The live map is sleepy, so these are sample bites.");
        }
        return;
      }
      fetch(urls[index]).then(function (res) {
        if (!res.ok) throw new Error("status");
        return res.json();
      }).then(function (data) {
        if (token !== life) return;
        if (!data || data.error || !Array.isArray(data.elements)) throw new Error("bad map");
        var parsed = [];
        (data.elements || []).forEach(function (el) {
          var place = parseElement(el);
          if (place) parsed.push(place);
        });
        var slim = parsed.map(function (place) {
          return {
            id: place.id, name: place.name, localSign: place.localSign, mapName: place.mapName,
            lat: place.lat, lon: place.lon, address: place.address, mapAddress: place.mapAddress,
            phone: place.phone, cuisine: place.cuisine, category: place.category,
            amenity: place.amenity, price: place.price, distance: place.distance, custom: false
          };
        });
        PPB.storage.set(cacheKey(), { at: Date.now(), places: slim });
        if (!slim.length) setStatus("No bites in this circle. Try a wider stroll.");
        applyPlaces(slim);
      }).catch(function () {
        tryAt(index + 1);
      });
    }
    setStatus("Sniffing the neighborhood...");
    tryAt(0);
  }

  function loadPlaces(force) {
    var token = life;
    if (!force) {
      var fresh = readCache(false);
      if (fresh) {
        applyPlaces(fresh.places, fresh.places.length + " bites saved nearby.");
        return;
      }
    }
    fetchOverpass(token);
  }

  function useOrigin(lat, lon, label, source) {
    origin = { lat: lat, lon: lon, label: label, source: source };
    loadPlaces(false);
  }

  function searchNominatim(query) {
    var q = query.trim();
    if (!q) return;
    setStatus("Asking the map post office...");
    var token = life;
    fetch("https://nominatim.openstreetmap.org/search?format=jsonv2&limit=1&q=" + encodeURIComponent(q))
      .then(function (res) { if (!res.ok) throw new Error("nominatim"); return res.json(); })
      .then(function (rows) {
        if (token !== life) return;
        if (!rows || !rows.length) throw new Error("empty");
        var hit = rows[0];
        var label = String(hit.display_name || q).split(",").map(function (part) { return part.trim(); }).filter(function (part) {
          return part && !hasNonLatin(part);
        }).slice(0, 2).join(", ");
        useOrigin(parseFloat(hit.lat), parseFloat(hit.lon), label || "Pinned spot", "search");
      })
      .catch(function () {
        if (token !== life) return;
        var preset = PRESETS.filter(function (item) {
          return item.q.toLowerCase() === q.toLowerCase() || item.label.toLowerCase() === q.toLowerCase();
        })[0];
        if (preset) {
          useOrigin(preset.lat, preset.lon, preset.q, "preset");
          return;
        }
        setStatus("The map post office is napping. Try Central, Mong Kok, or Tsim Sha Tsui.");
      });
  }

  function locate() {
    if (!navigator.geolocation) {
      setStatus("Location is off, so we strolled to Central, Hong Kong.");
      useOrigin(PRESETS[0].lat, PRESETS[0].lon, PRESETS[0].q, "default");
      return;
    }
    setStatus("Peeking out the window...");
    navigator.geolocation.getCurrentPosition(function (pos) {
      if (!root) return;
      useOrigin(pos.coords.latitude, pos.coords.longitude, "Your spot", "gps");
    }, function () {
      if (!root) return;
      setStatus("Location is off, so we strolled to Central, Hong Kong.");
      useOrigin(PRESETS[0].lat, PRESETS[0].lon, PRESETS[0].q, "default");
    }, { enableHighAccuracy: false, timeout: 8000, maximumAge: 120000 });
  }

  function filtered() {
    if (category === "favorites") {
      return Object.keys(favs).map(function (key) { return favs[key].place; }).filter(Boolean);
    }
    return places.filter(function (place) {
      if (category !== "all" && place.category !== category) return false;
      if (price !== "any" && place.price !== price) return false;
      return true;
    });
  }

  function paintChips() {
    root.querySelectorAll("[data-radius]").forEach(function (btn) {
      btn.classList.toggle("is-on", Number(btn.getAttribute("data-radius")) === radius);
    });
    root.querySelectorAll("[data-cat]").forEach(function (btn) {
      btn.classList.toggle("is-on", btn.getAttribute("data-cat") === category);
    });
    root.querySelectorAll("[data-price]").forEach(function (btn) {
      btn.classList.toggle("is-on", btn.getAttribute("data-price") === String(price));
    });
    renderTreats();
  }

  function saveFavs() {
    PPB.storage.set("gacha_favs", favs);
  }

  function scoreOf(place) {
    var row = favs[place.id];
    return row ? row.score : 0;
  }

  function setScore(place, score) {
    if (!score) {
      delete favs[place.id];
    } else {
      favs[place.id] = { score: score, place: place };
    }
    saveFavs();
    paintHearts(place);
    renderTreats();
  }

  function paintHearts(place) {
    var score = scoreOf(place);
    resultEl.querySelectorAll("[data-heart]").forEach(function (btn) {
      var n = Number(btn.getAttribute("data-heart"));
      var ctx = btn.querySelector("canvas").getContext("2d");
      ctx.clearRect(0, 0, 16, 16);
      drawHeart(ctx, n <= score);
    });
  }

  function drawHeart(ctx, filled) {
    var c = filled ? PPB.palette.pink : PPB.palette.cream;
    var b = PPB.palette.brown;
    ctx.fillStyle = b;
    [[4, 2, 3, 3], [9, 2, 3, 3], [3, 4, 10, 4], [5, 8, 6, 2], [7, 10, 2, 2]].forEach(function (r) {
      ctx.fillRect(r[0], r[1], r[2], r[3]);
    });
    ctx.fillStyle = c;
    [[5, 3, 2, 2], [9, 3, 2, 2], [4, 5, 8, 2], [6, 8, 4, 2], [7, 10, 2, 1]].forEach(function (r) {
      ctx.fillRect(r[0], r[1], r[2], r[3]);
    });
  }

  function showCard(place) {
    resultEl.innerHTML = "";
    var card = document.createElement("article");
    card.className = "result-card";
    var dish = document.createElement("canvas");
    dish.className = "dish";
    dish.width = 24;
    dish.height = 24;
    var key = sprites.dishes[place.category] ? place.category : "other";
    PPB.drawSprite(dish.getContext("2d"), sprites.dishes[key].a, 0, 0);
    var body = document.createElement("div");
    var title = document.createElement("h2");
    title.textContent = place.name;
    var meta = document.createElement("p");
    var bits = [];
    if (!place.custom) bits.push(walkText(place.distance));
    if (place.cuisine) bits.push(place.cuisine);
    var vibe = place.price === 1 ? "$ budget" : place.price === 3 ? "$$$ treat" : "$$ casual";
    bits.push(vibe);
    meta.textContent = bits.join(" · ");
    var addr = document.createElement("p");
    addr.textContent = place.address || "A cozy corner";
    body.appendChild(title);
    body.appendChild(meta);
    body.appendChild(addr);
    if (place.localSign) {
      var note = document.createElement("p");
      note.className = "local-note";
      note.textContent = "The shop sign is local. The map has the full name.";
      body.appendChild(note);
    }
    var hearts = document.createElement("div");
    hearts.className = "hearts";
    hearts.setAttribute("role", "group");
    hearts.setAttribute("aria-label", "Heart score");
    for (var n = 1; n <= 5; n++) {
      var hb = document.createElement("button");
      hb.type = "button";
      hb.className = "px-btn";
      hb.setAttribute("data-heart", String(n));
      hb.setAttribute("aria-label", n + (n === 1 ? " heart" : " hearts"));
      var hc = document.createElement("canvas");
      hc.width = 16;
      hc.height = 16;
      hb.appendChild(hc);
      (function (score) {
        hb.addEventListener("click", function () {
          setScore(place, scoreOf(place) === score ? 0 : score);
        });
      })(n);
      hearts.appendChild(hb);
    }
    body.appendChild(hearts);
    if (place.phone) {
      var call = document.createElement("a");
      call.className = "px-btn mint";
      call.href = "tel:" + place.phone;
      call.textContent = "Call";
      body.appendChild(call);
    }
    var map = document.createElement("a");
    map.className = "px-btn wide";
    var query = (place.mapName || place.name) + " " + (place.mapAddress || "") + " " + place.lat + "," + place.lon;
    map.href = "https://www.google.com/maps/search/?api=1&query=" + encodeURIComponent(query.trim());
    map.target = "_blank";
    map.rel = "noopener noreferrer";
    map.textContent = "Open in Google Maps";
    body.appendChild(map);
    card.appendChild(dish);
    card.appendChild(body);
    resultEl.appendChild(card);
    paintHearts(place);
  }

  function spawnConfetti() {
    confetti = [];
    var colors = ["k", "g", "m", "r", "w"];
    for (var i = 0; i < 28; i++) {
      confetti.push({
        x: 80 + Math.random() * 20,
        y: 90,
        vx: (Math.random() - 0.5) * 80,
        vy: -40 - Math.random() * 50,
        c: colors[i % colors.length],
        life: 0.9
      });
    }
  }

  function crank(pool) {
    var list = pool || filtered();
    if (!list.length) {
      setStatus(category === "favorites" ? "Pin a treat first, then spin the list." : "No bites match. Widen the stroll or pick All.");
      return;
    }
    if (busy) return;
    busy = true;
    phase = "shake";
    phaseUntil = performance.now() + 520;
    crank.pick = list[Math.floor(Math.random() * list.length)];
    PPB.audio.play("crank", { channel: "module" });
  }

  function frame(now) {
    raf = requestAnimationFrame(frame);
    if (!canvas) return;
    var ctx = canvas.getContext("2d");
    var c = PPB.palette;
    ctx.fillStyle = c.cream;
    ctx.fillRect(0, 0, 180, 156);
    ctx.fillStyle = c.coral;
    ctx.fillRect(30, 36, 100, 96);
    ctx.fillStyle = c.brown;
    ctx.fillRect(30, 36, 100, 6);
    ctx.fillRect(30, 126, 100, 6);
    ctx.fillRect(40, 8, 80, 74);
    ctx.fillStyle = c.mint;
    ctx.fillRect(44, 12, 72, 62);
    ctx.fillStyle = c.cream;
    ctx.fillRect(48, 16, 8, 16);
    var colors = [c.pink, c.gold, c.cream, c.coral, c.mint, c.peach];
    var shake = phase === "shake" ? Math.sin(now / 36) * 3 : 0;
    for (var i = 0; i < 6; i++) {
      var bob = Math.sin(now / 280 + i) * 2;
      ctx.fillStyle = colors[i];
      ctx.fillRect(50 + (i % 3) * 18 + shake, 28 + Math.floor(i / 3) * 22 + bob, 12, 10);
      ctx.fillStyle = c.cream;
      ctx.fillRect(50 + (i % 3) * 18 + shake, 32 + Math.floor(i / 3) * 22 + bob, 12, 2);
    }
    if (phase === "shake" && now > phaseUntil) {
      phase = "drop";
      phaseUntil = now + 680;
    }
    if (phase === "drop" || phase === "pop") {
      var t = phase === "drop" ? 1 - Math.max(0, phaseUntil - now) / 680 : 1;
      var y = 78 + Math.max(0, Math.min(1, t)) * 48;
      ctx.fillStyle = c.gold;
      ctx.fillRect(72, y, 16, 14);
      ctx.fillStyle = c.cream;
      ctx.fillRect(72, y + 6, 16, 2);
    }
    if (phase === "drop" && now > phaseUntil) {
      phase = "pop";
      phaseUntil = now + 900;
      PPB.audio.play("pop", { channel: "module" });
      PPB.audio.play("win", { channel: "module" });
      spawnConfetti();
      showCard(crank.pick);
    }
    if (phase === "pop" && now > phaseUntil) {
      phase = "idle";
      busy = false;
    }
    confetti.forEach(function (bit) {
      bit.life -= 0.016;
      bit.x += bit.vx * 0.016;
      bit.y += bit.vy * 0.016;
      bit.vy += 80 * 0.016;
      if (bit.life > 0) {
        ctx.fillStyle = PPB.spritePalette[bit.c];
        ctx.fillRect(bit.x, bit.y, 3, 3);
      }
    });
    confetti = confetti.filter(function (bit) { return bit.life > 0; });
    ctx.fillStyle = c.brown;
    ctx.fillRect(68, 118, 28, 18);
    ctx.fillStyle = c.peach;
    ctx.fillRect(72, 122, 20, 10);
    var ang = phase === "shake" ? Math.sin(now / 40) * 8 : 0;
    ctx.fillStyle = c.gold;
    ctx.fillRect(132, 78 + ang, 18, 8);
    ctx.fillStyle = c.brown;
    ctx.fillRect(136, 62, 6, 20);
  }

  function renderTreats() {
    if (!treatBox) return;
    treatBox.innerHTML = "";
    if (!showTreats) return;
    var list = document.createElement("div");
    list.className = "treat-list";
    var keys = Object.keys(favs);
    if (!keys.length) {
      var empty = document.createElement("p");
      empty.className = "hint";
      empty.textContent = "No pinned treats yet. Score a bite or add one.";
      list.appendChild(empty);
    }
    keys.forEach(function (key) {
      var row = document.createElement("div");
      row.className = "treat-row";
      var label = document.createElement("span");
      var item = favs[key];
      label.textContent = item.place.name + " · " + item.score;
      var bye = document.createElement("button");
      bye.type = "button";
      bye.className = "px-btn";
      bye.textContent = "Unpin";
      bye.addEventListener("click", function () {
        delete favs[key];
        saveFavs();
        renderTreats();
        paintChips();
      });
      row.appendChild(label);
      row.appendChild(bye);
      list.appendChild(row);
    });
    var form = document.createElement("div");
    form.className = "search-row";
    var input = document.createElement("input");
    input.className = "px-field";
    input.placeholder = "A place you love";
    input.maxLength = 40;
    var add = document.createElement("button");
    add.type = "button";
    add.className = "px-btn";
    add.textContent = "Pin it";
    add.addEventListener("click", function () {
      var name = input.value.trim();
      if (!name) return;
      if (hasNonLatin(name)) {
        setStatus("Use English letters for the list, pal.");
        return;
      }
      var id = "custom-" + Date.now();
      var place = {
        id: id,
        name: name,
        localSign: false,
        mapName: name,
        lat: origin ? origin.lat : PRESETS[0].lat,
        lon: origin ? origin.lon : PRESETS[0].lon,
        address: origin ? origin.label : "Central, Hong Kong",
        mapAddress: "",
        phone: "",
        cuisine: "saved treat",
        category: "other",
        amenity: "",
        price: 2,
        distance: 0,
        custom: true
      };
      favs[id] = { score: 5, place: place };
      saveFavs();
      input.value = "";
      renderTreats();
      setStatus("Pinned to your treat list.");
    });
    form.appendChild(input);
    form.appendChild(add);
    treatBox.appendChild(list);
    treatBox.appendChild(form);
  }

  function build(container) {
    favs = PPB.storage.get("gacha_favs", {}) || {};
    container.innerHTML = "";
    root = document.createElement("div");
    root.className = "gacha";
    statusEl = document.createElement("p");
    statusEl.className = "status";
    statusEl.textContent = "Warming the capsule machine...";
    var searchRow = document.createElement("div");
    searchRow.className = "search-row";
    var field = document.createElement("input");
    field.className = "px-field";
    field.placeholder = "Central, Hong Kong";
    field.setAttribute("aria-label", "District search");
    field.value = "Central, Hong Kong";
    var searchBtn = document.createElement("button");
    searchBtn.type = "button";
    searchBtn.className = "px-btn";
    searchBtn.textContent = "Search";
    searchBtn.addEventListener("click", function () { searchNominatim(field.value); });
    searchRow.appendChild(field);
    searchRow.appendChild(searchBtn);

    var presets = document.createElement("div");
    presets.className = "chip-row";
    PRESETS.forEach(function (preset) {
      var btn = document.createElement("button");
      btn.type = "button";
      btn.className = "px-chip";
      btn.textContent = preset.label;
      btn.addEventListener("click", function () {
        field.value = preset.q;
        useOrigin(preset.lat, preset.lon, preset.q, "preset");
      });
      presets.appendChild(btn);
    });

    var radii = document.createElement("div");
    radii.className = "chip-row";
    [[500, "500 m"], [1000, "1 km"], [2000, "2 km"]].forEach(function (item) {
      var btn = document.createElement("button");
      btn.type = "button";
      btn.className = "px-chip";
      btn.setAttribute("data-radius", String(item[0]));
      btn.textContent = item[1];
      btn.addEventListener("click", function () {
        radius = item[0];
        if (origin) loadPlaces(false);
        paintChips();
      });
      radii.appendChild(btn);
    });

    var cats = document.createElement("div");
    cats.className = "chip-row";
    CATEGORIES.forEach(function (item) {
      var btn = document.createElement("button");
      btn.type = "button";
      btn.className = "px-chip";
      btn.setAttribute("data-cat", item[0]);
      btn.textContent = item[1];
      btn.addEventListener("click", function () {
        category = item[0];
        paintChips();
      });
      cats.appendChild(btn);
    });

    var prices = document.createElement("div");
    prices.className = "chip-row";
    [["any", "Any"], ["1", "$ Budget"], ["2", "$$ Casual"], ["3", "$$$ Treat"]].forEach(function (item) {
      var btn = document.createElement("button");
      btn.type = "button";
      btn.className = "px-chip";
      btn.setAttribute("data-price", item[0]);
      btn.textContent = item[1];
      btn.addEventListener("click", function () {
        price = item[0] === "any" ? "any" : Number(item[0]);
        paintChips();
      });
      prices.appendChild(btn);
    });

    var actions = document.createElement("div");
    actions.className = "btn-row";
    var surprise = document.createElement("button");
    surprise.type = "button";
    surprise.className = "px-btn pink";
    surprise.setAttribute("data-quiet", "");
    surprise.textContent = "Surprise Me";
    surprise.addEventListener("click", function () { crank(places.slice()); });
    var turn = document.createElement("button");
    turn.type = "button";
    turn.className = "px-btn";
    turn.setAttribute("data-quiet", "");
    turn.textContent = "Turn the crank";
    turn.addEventListener("click", function () { crank(); });
    var refresh = document.createElement("button");
    refresh.type = "button";
    refresh.className = "px-btn peach";
    refresh.textContent = "Refresh map";
    refresh.addEventListener("click", function () { if (origin) loadPlaces(true); });
    actions.appendChild(surprise);
    actions.appendChild(turn);

    var machine = document.createElement("div");
    machine.className = "machine-wrap";
    canvas = document.createElement("canvas");
    canvas.width = 180;
    canvas.height = 156;
    canvas.setAttribute("aria-hidden", "true");
    machine.appendChild(canvas);
    resultEl = document.createElement("div");
    var treatToggle = document.createElement("button");
    treatToggle.type = "button";
    treatToggle.className = "px-btn wide peach";
    treatToggle.textContent = "My treat list";
    treatToggle.addEventListener("click", function () {
      showTreats = !showTreats;
      renderTreats();
    });
    treatBox = document.createElement("div");
    root.appendChild(statusEl);
    root.appendChild(searchRow);
    root.appendChild(presets);
    root.appendChild(radii);
    root.appendChild(cats);
    root.appendChild(prices);
    root.appendChild(actions);
    root.appendChild(refresh);
    root.appendChild(machine);
    root.appendChild(resultEl);
    root.appendChild(treatToggle);
    root.appendChild(treatBox);
    container.appendChild(root);
    paintChips();
    raf = requestAnimationFrame(frame);
    locate();
  }

  window.PPBModules.gacha = {
    id: "gacha",
    title: "Bite Gacha",
    mount: function (container) {
      var token = ++life;
      phase = "idle";
      busy = false;
      confetti = [];
      loadSprites().then(function (data) {
        if (token !== life) return;
        sprites = data;
        build(container);
      }).catch(function () {
        if (token !== life) return;
        container.innerHTML = "";
        var p = document.createElement("p");
        p.className = "boot-error";
        p.textContent = "The capsule art snagged. Head home and try again.";
        container.appendChild(p);
      });
    },
    unmount: function () {
      life += 1;
      if (raf) cancelAnimationFrame(raf);
      raf = 0;
      PPB.audio.stopModule();
      root = null;
      canvas = null;
      statusEl = null;
      resultEl = null;
      treatBox = null;
      confetti = [];
    }
  };
})();
