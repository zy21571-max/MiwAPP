(function (root) {
  root.PPB = root.PPB || {};

  var PALETTE = {
    ".": null,
    w: "#FFF8E7",
    p: "#F4D3AE",
    r: "#D98A6C",
    b: "#5C3D2E",
    m: "#A8E6CF",
    k: "#FF8B94",
    g: "#FFD166",
  };

  function grid(raw) {
    var lines = String(raw).replace(/\r/g, "").split("\n");
    if (lines.length && lines[0].trim() === "") lines.shift();
    if (lines.length && lines[lines.length - 1].trim() === "") lines.pop();
    var pad = Infinity;
    for (var i = 0; i < lines.length; i++) {
      if (!lines[i].trim()) continue;
      var n = lines[i].match(/^ */)[0].length;
      if (n < pad) pad = n;
    }
    if (!isFinite(pad)) pad = 0;
    var g = [];
    for (var r = 0; r < lines.length; r++) {
      g.push(lines[r].slice(pad).replace(/\s+$/, ""));
    }
    if (!g.length || !g[0].length) throw new Error("Empty sprite");
    var w = g[0].length;
    for (var row = 0; row < g.length; row++) {
      if (g[row].length !== w) {
        throw new Error("Sprite row " + row + " is " + g[row].length + " wide, expected " + w);
      }
    }
    return g;
  }

  function drawSprite(ctx, sprite, x, y, opt) {
    if (!sprite || !sprite.length) return;
    var scale = (opt && opt.scale) || 1;
    var flip = !!(opt && opt.flip);
    var map = (opt && opt.map) || PALETTE;
    var h = sprite.length;
    var w = sprite[0].length;
    var ox = x | 0;
    var oy = y | 0;
    for (var row = 0; row < h; row++) {
      var line = sprite[row];
      for (var col = 0; col < w; col++) {
        var ch = line[flip ? w - 1 - col : col];
        var color = map[ch];
        if (!color) continue;
        ctx.fillStyle = color;
        ctx.fillRect(ox + col * scale, oy + row * scale, scale, scale);
      }
    }
  }

  root.PPB.spritePalette = PALETTE;
  root.PPB.grid = grid;
  root.PPB.drawSprite = drawSprite;
})(typeof window !== "undefined" ? window : globalThis);
