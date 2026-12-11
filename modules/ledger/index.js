(function () {
  var PPB = window.PPB;
  window.PPBModules = window.PPBModules || {};

  var CURRENCIES = [
    ["HKD", "HK$"],
    ["USD", "US$"],
    ["JPY", "JP¥"],
    ["CNY", "CN¥"],
    ["EUR", "€"],
    ["GBP", "£"]
  ];
  var CATS = [
    ["food", "Food"],
    ["transport", "Transport"],
    ["shopping", "Shopping"],
    ["boba", "Boba/Coffee"],
    ["groceries", "Groceries"],
    ["fun", "Fun/Games"],
    ["bills", "Home/Bills"],
    ["health", "Health"],
    ["pets", "Pets"],
    ["salary", "Salary/Gift"]
  ];
  var DEFAULT_BUDGETS = { HKD: 5000, USD: 800, JPY: 50000, CNY: 3000, EUR: 700, GBP: 600 };

  var life = 0;
  var raf = 0;
  var sprites = null;
  var root = null;
  var state = null;
  var amountStr = "0";
  var entryType = "expense";
  var category = "food";
  var mode = "entry";
  var editing = null;
  var monthCursor = startOfMonth(new Date());
  var statusEl = null;
  var amountEl = null;
  var meterFill = null;
  var meterLabel = null;
  var moodCanvas = null;
  var catBox = null;
  var barBox = null;
  var listBox = null;
  var deleteBtn = null;
  var budgetBtn = null;

  function loadSprites() {
    return new Promise(function (resolve, reject) {
      if (window.PPBSprites && window.PPBSprites.ledger) {
        resolve(window.PPBSprites.ledger);
        return;
      }
      var script = document.createElement("script");
      script.src = "./modules/ledger/sprite-data.js";
      script.onload = function () { resolve(window.PPBSprites.ledger); };
      script.onerror = function () { reject(new Error("sprites")); };
      document.body.appendChild(script);
    });
  }

  function startOfMonth(date) {
    return new Date(date.getFullYear(), date.getMonth(), 1);
  }

  function sameMonth(ts, cursor) {
    var d = new Date(ts);
    return d.getFullYear() === cursor.getFullYear() && d.getMonth() === cursor.getMonth();
  }

  function freshState() {
    return { currency: "HKD", budgets: Object.assign({}, DEFAULT_BUDGETS), entries: [] };
  }

  function loadState() {
    var data = PPB.storage.get("ledger", null);
    var next = freshState();
    if (!data || typeof data !== "object") return next;
    if (CURRENCIES.some(function (item) { return item[0] === data.currency; })) next.currency = data.currency;
    if (data.budgets) {
      CURRENCIES.forEach(function (item) {
        var n = Number(data.budgets[item[0]]);
        if (isFinite(n) && n >= 0) next.budgets[item[0]] = n;
      });
    }
    if (Array.isArray(data.entries)) {
      next.entries = data.entries.filter(function (row) {
        return row && isFinite(row.amount) && row.amount > 0 && (row.type === "expense" || row.type === "income");
      }).map(function (row) {
        return {
          id: String(row.id || Date.now()),
          type: row.type,
          category: CATS.some(function (c) { return c[0] === row.category; }) ? row.category : "food",
          amount: Math.round(Number(row.amount) * 100) / 100,
          currency: CURRENCIES.some(function (c) { return c[0] === row.currency; }) ? row.currency : "HKD",
          ts: Number(row.ts) || Date.now()
        };
      });
    }
    return next;
  }

  function persist() {
    PPB.storage.set("ledger", state);
  }

  function symbol(code) {
    var hit = CURRENCIES.filter(function (item) { return item[0] === code; })[0];
    return hit ? hit[1] : "HK$";
  }

  function money(n, code) {
    var value = code === "JPY" ? String(Math.round(n)) : n.toFixed(2);
    return symbol(code) + value;
  }

  function monthEntries() {
    return state.entries.filter(function (row) {
      return row.currency === state.currency && sameMonth(row.ts, monthCursor);
    }).sort(function (a, b) { return b.ts - a.ts; });
  }

  function spentThisMonth() {
    return monthEntries().reduce(function (sum, row) {
      return row.type === "expense" ? sum + row.amount : sum;
    }, 0);
  }

  function incomeThisMonth() {
    return monthEntries().reduce(function (sum, row) {
      return row.type === "income" ? sum + row.amount : sum;
    }, 0);
  }

  function moodKey(now) {
    var budget = state.budgets[state.currency] || 0;
    var spent = spentThisMonth();
    var blink = Math.floor(now / 700) % 8 === 0;
    if (budget > 0 && spent > budget) return blink ? "blink" : "flop";
    var left = budget > 0 ? (budget - spent) / budget : 1;
    if (left > 0.55) return blink ? "blink" : "proud";
    if (left > 0.25) return blink ? "blink" : "munch";
    return blink ? "blink" : "worried";
  }

  function moodLine() {
    var budget = state.budgets[state.currency] || 0;
    var spent = spentThisMonth();
    if (budget > 0 && spent > budget) return "Berry flopped. Over budget.";
    var left = budget > 0 ? (budget - spent) / budget : 1;
    if (left > 0.55) return "Berry is proud of you.";
    if (left > 0.25) return "Berry is still munching.";
    return "Berry is a little worried.";
  }

  function setStatus(text) {
    if (statusEl) statusEl.textContent = text;
  }

  function paintAmount() {
    var n = parseFloat(amountStr);
    if (!isFinite(n)) n = 0;
    amountEl.textContent = money(n, state.currency);
  }

  function paintMeter(now) {
    var budget = state.budgets[state.currency] || 0;
    var spent = spentThisMonth();
    var remain = Math.max(0, budget - spent);
    var pct = budget > 0 ? Math.max(0, Math.min(1, remain / budget)) : 0;
    meterFill.style.width = (pct * 100) + "%";
    meterFill.style.background = pct > 0.55 ? PPB.palette.mint : pct > 0.25 ? PPB.palette.gold : PPB.palette.pink;
    meterLabel.textContent = money(remain, state.currency) + " left of " + money(budget, state.currency);
    var key = moodKey(now || 0);
    var ctx = moodCanvas.getContext("2d");
    ctx.fillStyle = PPB.palette.cream;
    ctx.fillRect(0, 0, 24, 24);
    PPB.drawSprite(ctx, sprites.moods[key].a, 0, 0);
  }

  function paintCats() {
    catBox.querySelectorAll(".cat-btn").forEach(function (btn) {
      btn.classList.toggle("is-on", btn.getAttribute("data-cat") === category);
    });
  }

  function paintBars() {
    barBox.innerHTML = "";
    var rows = monthEntries().filter(function (row) { return row.type === "expense"; });
    var sums = {};
    var max = 1;
    rows.forEach(function (row) {
      sums[row.category] = (sums[row.category] || 0) + row.amount;
      if (sums[row.category] > max) max = sums[row.category];
    });
    CATS.forEach(function (item) {
      if (!sums[item[0]]) return;
      var line = document.createElement("div");
      line.className = "bar-row";
      var name = document.createElement("span");
      name.textContent = item[1];
      var track = document.createElement("div");
      track.className = "bar-track";
      var fill = document.createElement("span");
      fill.style.width = (sums[item[0]] / max * 100) + "%";
      track.appendChild(fill);
      var num = document.createElement("span");
      num.textContent = money(sums[item[0]], state.currency);
      line.appendChild(name);
      line.appendChild(track);
      line.appendChild(num);
      barBox.appendChild(line);
    });
    if (!barBox.childNodes.length) {
      var empty = document.createElement("p");
      empty.className = "hint";
      empty.textContent = "No berries counted yet.";
      barBox.appendChild(empty);
    }
  }

  function paintList() {
    listBox.innerHTML = "";
    var rows = monthEntries();
    var groups = [];
    rows.forEach(function (row) {
      var label = new Date(row.ts).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" });
      var last = groups[groups.length - 1];
      if (!last || last.label !== label) {
        last = { label: label, rows: [] };
        groups.push(last);
      }
      last.rows.push(row);
    });
    if (!groups.length) {
      var empty = document.createElement("p");
      empty.className = "hint";
      empty.textContent = "This month is a fresh page.";
      listBox.appendChild(empty);
      return;
    }
    groups.forEach(function (group) {
      var block = document.createElement("section");
      block.className = "day-block";
      var h = document.createElement("h3");
      h.textContent = group.label;
      block.appendChild(h);
      group.rows.forEach(function (row) {
        var btn = document.createElement("button");
        btn.type = "button";
        btn.className = "entry";
        var left = document.createElement("span");
        var cat = CATS.filter(function (item) { return item[0] === row.category; })[0];
        left.textContent = (cat ? cat[1] : "Food") + " · " + (row.type === "income" ? "in" : "out");
        var right = document.createElement("strong");
        right.textContent = (row.type === "income" ? "+" : "-") + money(row.amount, row.currency);
        btn.appendChild(left);
        btn.appendChild(right);
        btn.addEventListener("click", function () { beginEdit(row); });
        block.appendChild(btn);
      });
      listBox.appendChild(block);
    });
  }

  function paintAll(now) {
    paintAmount();
    paintMeter(now);
    paintCats();
    paintBars();
    paintList();
    if (deleteBtn) deleteBtn.hidden = !editing;
    if (budgetBtn) budgetBtn.classList.toggle("is-on", mode === "budget");
    var title = root.querySelector("[data-month]");
    if (title) {
      title.textContent = monthCursor.toLocaleDateString("en-US", { month: "long", year: "numeric" });
    }
    var pocket = root.querySelector("[data-income]");
    if (pocket) pocket.textContent = "Pocketed " + money(incomeThisMonth(), state.currency);
    setStatus(mode === "budget" ? "Type this month's snack budget." : editing ? "Editing this berry." : moodLine());
  }

  function beginEdit(row) {
    editing = row.id;
    entryType = row.type;
    category = row.category;
    amountStr = state.currency === "JPY" ? String(Math.round(row.amount)) : String(row.amount);
    mode = "entry";
    syncTypeButtons();
    paintAll(performance.now());
  }

  function syncTypeButtons() {
    var out = root.querySelector("[data-type='expense']");
    var inn = root.querySelector("[data-type='income']");
    if (!out || !inn) return;
    out.style.background = entryType === "expense" ? PPB.palette.pink : PPB.palette.peach;
    inn.style.background = entryType === "income" ? PPB.palette.mint : PPB.palette.peach;
  }

  function pushKey(key) {
    if (key === "c") {
      amountStr = "0";
    } else if (key === "back") {
      amountStr = amountStr.slice(0, -1) || "0";
    } else if (key === "dot") {
      if (state.currency === "JPY") return;
      if (amountStr.indexOf(".") === -1) amountStr += ".";
    } else if (key === "sign") {
      entryType = entryType === "expense" ? "income" : "expense";
      if (entryType === "income" && category === "food") category = "salary";
      if (entryType === "expense" && category === "salary") category = "food";
      syncTypeButtons();
    } else {
      if (amountStr === "0") amountStr = key;
      else if (amountStr.length < 10) amountStr += key;
      if (state.currency !== "JPY" && amountStr.indexOf(".") >= 0) {
        var bits = amountStr.split(".");
        amountStr = bits[0] + "." + bits[1].slice(0, 2);
      }
    }
    paintAmount();
    paintCats();
    setStatus(mode === "budget" ? "Type this month's snack budget." : editing ? "Editing this berry." : moodLine());
  }

  function saveAmount() {
    var n = parseFloat(amountStr);
    if (!isFinite(n) || n <= 0) {
      setStatus("Type an amount bigger than zero.");
      return;
    }
    if (state.currency === "JPY") n = Math.round(n);
    else n = Math.round(n * 100) / 100;
    if (mode === "budget") {
      state.budgets[state.currency] = n;
      mode = "entry";
      amountStr = "0";
      persist();
      paintAll(performance.now());
      setStatus("Budget tucked in.");
      return;
    }
    if (editing) {
      var row = state.entries.filter(function (item) { return item.id === editing; })[0];
      if (row) {
        row.type = entryType;
        row.category = category;
        row.amount = n;
        row.currency = state.currency;
      }
      editing = null;
    } else {
      state.entries.push({
        id: "berry-" + Date.now(),
        type: entryType,
        category: category,
        amount: n,
        currency: state.currency,
        ts: Date.now()
      });
      monthCursor = startOfMonth(new Date());
    }
    amountStr = "0";
    persist();
    PPB.audio.play("coin", { channel: "module" });
    paintAll(performance.now());
    setStatus("Saved in the berry book.");
  }

  function removeEditing() {
    if (!editing) return;
    state.entries = state.entries.filter(function (row) { return row.id !== editing; });
    editing = null;
    amountStr = "0";
    persist();
    paintAll(performance.now());
    setStatus("That line wandered off.");
  }

  function download(name, text, type) {
    var blob = new Blob([text], { type: type });
    var url = URL.createObjectURL(blob);
    var link = document.createElement("a");
    link.href = url;
    link.download = name;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 800);
  }

  function exportCsv() {
    var lines = ["date,type,category,amount,currency"];
    state.entries.forEach(function (row) {
      var cat = CATS.filter(function (item) { return item[0] === row.category; })[0];
      lines.push([
        new Date(row.ts).toISOString(),
        row.type,
        cat ? cat[1] : row.category,
        row.amount,
        row.currency
      ].join(","));
    });
    download("berry-ledger.csv", lines.join("\n"), "text/csv");
    setStatus("CSV hopped into your downloads.");
  }

  function exportBackup() {
    download("pocket-pixel-box-ledger.json", JSON.stringify(state), "application/json");
    setStatus("Backup file is ready.");
  }

  function restoreFile(file) {
    var reader = new FileReader();
    reader.onload = function () {
      try {
        var data = JSON.parse(String(reader.result || ""));
        if (!data || !Array.isArray(data.entries)) throw new Error("bad");
        state = loadStateFrom(data);
        persist();
        amountStr = "0";
        editing = null;
        paintAll(performance.now());
        setStatus("Backup tucked into the book.");
      } catch (err) {
        setStatus("That file was not a berry backup.");
      }
    };
    reader.readAsText(file);
  }

  function loadStateFrom(data) {
    var keep = PPB.storage.get("ledger", null);
    PPB.storage.set("ledger", data);
    var next = loadState();
    if (keep) PPB.storage.set("ledger", keep);
    return next;
  }

  function loop(now) {
    raf = requestAnimationFrame(loop);
    if (moodCanvas) paintMeter(now);
  }

  function build(container) {
    state = loadState();
    container.innerHTML = "";
    root = document.createElement("div");
    root.className = "ledger";
    statusEl = document.createElement("p");
    statusEl.className = "status hint";

    var currencyRow = document.createElement("div");
    currencyRow.className = "chip-row";
    CURRENCIES.forEach(function (item) {
      var btn = document.createElement("button");
      btn.type = "button";
      btn.className = "px-chip";
      btn.textContent = item[1];
      btn.setAttribute("data-code", item[0]);
      btn.addEventListener("click", function () {
        state.currency = item[0];
        amountStr = "0";
        editing = null;
        persist();
        paintCurrency();
        paintAll(performance.now());
      });
      currencyRow.appendChild(btn);
    });

    var typeRow = document.createElement("div");
    typeRow.className = "row";
    [["expense", "Expense"], ["income", "Income"]].forEach(function (item) {
      var btn = document.createElement("button");
      btn.type = "button";
      btn.className = "px-btn";
      btn.setAttribute("data-type", item[0]);
      btn.textContent = item[1];
      btn.addEventListener("click", function () {
        entryType = item[0];
        syncTypeButtons();
        paintAll(performance.now());
      });
      typeRow.appendChild(btn);
    });

    var meter = document.createElement("div");
    meter.className = "meter";
    moodCanvas = document.createElement("canvas");
    moodCanvas.width = 24;
    moodCanvas.height = 24;
    var meterBody = document.createElement("div");
    var hp = document.createElement("div");
    hp.className = "hp";
    meterFill = document.createElement("span");
    hp.appendChild(meterFill);
    meterLabel = document.createElement("p");
    meterLabel.className = "hint";
    var income = document.createElement("p");
    income.className = "hint";
    income.setAttribute("data-income", "");
    meterBody.appendChild(hp);
    meterBody.appendChild(meterLabel);
    meterBody.appendChild(income);
    meter.appendChild(moodCanvas);
    meter.appendChild(meterBody);

    amountEl = document.createElement("p");
    amountEl.className = "amount";

    catBox = document.createElement("div");
    catBox.className = "cat-grid";
    CATS.forEach(function (item) {
      var btn = document.createElement("button");
      btn.type = "button";
      btn.className = "cat-btn";
      btn.setAttribute("data-cat", item[0]);
      btn.setAttribute("aria-label", item[1]);
      var icon = document.createElement("canvas");
      icon.width = 16;
      icon.height = 16;
      PPB.drawSprite(icon.getContext("2d"), sprites.icons[item[0]].a, 0, 0);
      var label = document.createElement("span");
      label.textContent = item[1];
      btn.appendChild(icon);
      btn.appendChild(label);
      btn.addEventListener("click", function () {
        category = item[0];
        paintCats();
      });
      catBox.appendChild(btn);
    });

    var keys = document.createElement("div");
    keys.className = "keys";
    ["7", "8", "9", "back", "4", "5", "6", "c", "1", "2", "3", "sign", "dot", "0", "save"].forEach(function (key) {
      var btn = document.createElement("button");
      btn.type = "button";
      btn.className = "key" + (key === "save" ? " save" : "");
      btn.setAttribute("data-quiet", "");
      var labels = { back: "DEL", c: "C", sign: "+/-", dot: ".", save: "Save" };
      btn.textContent = labels[key] || key;
      btn.addEventListener("click", function () {
        if (key === "save") saveAmount();
        else {
          pushKey(key);
          PPB.audio.play("tap", { channel: "module" });
        }
      });
      keys.appendChild(btn);
    });

    deleteBtn = document.createElement("button");
    deleteBtn.type = "button";
    deleteBtn.className = "px-btn pink wide";
    deleteBtn.textContent = "Delete line";
    deleteBtn.hidden = true;
    deleteBtn.addEventListener("click", removeEditing);

    budgetBtn = document.createElement("button");
    budgetBtn.type = "button";
    budgetBtn.className = "px-btn peach wide";
    budgetBtn.textContent = "Set Monthly Budget";
    budgetBtn.addEventListener("click", function () {
      mode = mode === "budget" ? "entry" : "budget";
      editing = null;
      amountStr = "0";
      paintAll(performance.now());
    });

    var monthRow = document.createElement("div");
    monthRow.className = "row";
    var prev = document.createElement("button");
    prev.type = "button";
    prev.className = "px-btn";
    prev.textContent = "< Month";
    prev.addEventListener("click", function () {
      monthCursor = new Date(monthCursor.getFullYear(), monthCursor.getMonth() - 1, 1);
      paintAll(performance.now());
    });
    var monthLabel = document.createElement("span");
    monthLabel.setAttribute("data-month", "");
    var next = document.createElement("button");
    next.type = "button";
    next.className = "px-btn";
    next.textContent = "Month >";
    next.addEventListener("click", function () {
      var upcoming = new Date(monthCursor.getFullYear(), monthCursor.getMonth() + 1, 1);
      var now = startOfMonth(new Date());
      if (upcoming > now) return;
      monthCursor = upcoming;
      paintAll(performance.now());
    });
    monthRow.appendChild(prev);
    monthRow.appendChild(monthLabel);
    monthRow.appendChild(next);

    barBox = document.createElement("div");
    barBox.className = "bars";
    listBox = document.createElement("div");

    var tools = document.createElement("div");
    tools.className = "btn-grid";
    var csv = document.createElement("button");
    csv.type = "button";
    csv.className = "px-btn";
    csv.textContent = "Export CSV";
    csv.addEventListener("click", exportCsv);
    var backup = document.createElement("button");
    backup.type = "button";
    backup.className = "px-btn";
    backup.textContent = "Backup File";
    backup.addEventListener("click", exportBackup);
    var restore = document.createElement("label");
    restore.className = "px-btn file-btn";
    restore.textContent = "Restore Backup";
    var file = document.createElement("input");
    file.type = "file";
    file.accept = "application/json,.json";
    file.addEventListener("change", function () {
      if (file.files && file.files[0]) restoreFile(file.files[0]);
      file.value = "";
    });
    restore.appendChild(file);
    tools.appendChild(csv);
    tools.appendChild(backup);

    root.appendChild(statusEl);
    root.appendChild(currencyRow);
    root.appendChild(typeRow);
    root.appendChild(meter);
    root.appendChild(amountEl);
    root.appendChild(catBox);
    root.appendChild(keys);
    root.appendChild(deleteBtn);
    root.appendChild(budgetBtn);
    root.appendChild(monthRow);
    root.appendChild(barBox);
    root.appendChild(listBox);
    root.appendChild(tools);
    root.appendChild(restore);
    container.appendChild(root);

    function paintCurrency() {
      currencyRow.querySelectorAll("[data-code]").forEach(function (btn) {
        btn.classList.toggle("is-on", btn.getAttribute("data-code") === state.currency);
      });
    }
    paintCurrency();
    syncTypeButtons();
    paintAll(0);
    raf = requestAnimationFrame(loop);
  }

  window.PPBModules.ledger = {
    id: "ledger",
    title: "Berry Ledger",
    mount: function (container) {
      var token = ++life;
      amountStr = "0";
      editing = null;
      mode = "entry";
      entryType = "expense";
      category = "food";
      monthCursor = startOfMonth(new Date());
      loadSprites().then(function (data) {
        if (token !== life) return;
        sprites = data;
        build(container);
      }).catch(function () {
        if (token !== life) return;
        var p = document.createElement("p");
        p.className = "boot-error";
        p.textContent = "The berry book snagged. Head home and try again.";
        container.appendChild(p);
      });
    },
    unmount: function () {
      life += 1;
      if (raf) cancelAnimationFrame(raf);
      raf = 0;
      if (state) persist();
      PPB.audio.stopModule();
      root = null;
      moodCanvas = null;
    }
  };
})();
