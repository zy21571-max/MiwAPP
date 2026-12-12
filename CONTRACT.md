# Pocket Pixel Box module contract

The hub is a static site. It works from a subpath such as `/MiwAPP/` and from a zip opened under any folder. Every file reference inside the app uses a relative `./` path. Do not use leading-slash paths.

The shell draws the arcade room, the time-of-day greeting, the Mute toggle, and the `< Home` button. Each cartridge lazy-loads one module.

## Drop-in shape

Each module lives in its own folder:

- `modules/gacha/`
- `modules/sanctuary/`
- `modules/pusher/`
- `modules/ledger/`
- `modules/frog/`
- `modules/antistress/`

The hub loads `./modules/<id>/index.js` and `./modules/<id>/style.css`. `index.js` is a classic script (not `type="module"`). It must assign one global:

```js
window.PPBModules = window.PPBModules || {};
window.PPBModules.gacha = {
  id: "gacha",
  title: "Bite Gacha",
  mount: function (container) {},
  unmount: function () {}
};
```

Use the id that matches the folder: `gacha`, `sanctuary`, `pusher`, `ledger`, `frog`, or `antistress`.

`mount(container)` receives an empty scroll area under the top bar. Build the module UI inside that element. `unmount()` must stop every `requestAnimationFrame` loop, clear timers, abort fetches you still care about, and stop module audio. The hub calls `unmount()` when the player taps `< Home` and when the page is hidden. If they come back to a hidden module, the hub calls `mount` again, so keep anything precious in `localStorage`.

A module may load extra files with a relative script or stylesheet URL, for example `./modules/gacha/sprite-data.js`. Those files are listed in `sw.js` so they work offline. If you add a file, add it to the cache list in `sw.js`.

## Shared helpers

`window.PPB` is ready before a module mounts.

- `PPB.palette` — `cream`, `peach`, `coral`, `brown`, `mint`, `pink`, `gold` (`#FFF8E7`, `#F4D3AE`, `#D98A6C`, `#5C3D2E`, `#A8E6CF`, `#FF8B94`, `#FFD166`).
- `PPB.fonts` — CSS class names `font-pixel` (Press Start 2P) and `font-body` (VT323). The same families are `--font-pixel` and `--font-body` on `:root`, along with `--cream`, `--peach`, `--coral`, `--brown`, `--mint`, `--pink`, and `--gold`.
- `PPB.storage.get(key, fallback)`, `set(key, value)`, `remove(key)`. Keys are stored as `ppb_` + your key. Passing a key that already starts with `ppb_` does not double the prefix. Values are JSON.
- `PPB.audio.play(name, { channel: "module" })` plays a tiny 8-bit cue: `tap`, `open`, `back`, `boop`, `crank`, `pop`, `coin`, `lose`, `win`, `meow`, `toggle`. Use `channel: "module"` for sounds that should stop when the player leaves. `PPB.audio.startPurr()` / `stopPurr()` is the cat purr. `PPB.audio.stopModule()` stops module sounds. Mute is the top-bar toggle and is stored as `ppb_muted`.
- `PPB.grid(template)` turns a string drawing into rows. `PPB.drawSprite(ctx, rows, x, y, { scale, flip })` paints it. Color letters: `.` transparent, `w` cream, `p` peach, `r` coral, `b` brown, `m` mint, `k` pink, `g` gold.
- `PPB.goHome()` returns to the arcade room.

Creature and dish art is stored as explicit 16×16 or 24×24 string grids in each module's `sprite-data.js`.

## UI rules

All buttons, labels, and status lines inside the app are cute natural English. Do not put Chinese characters in HTML, CSS, or JS. The player manual is a separate Markdown file.

Canvases use `image-rendering: pixelated`. Buttons use the shared `.px-btn` and `.px-chip` classes so the press offset and stepped border stay consistent. The hub plays a tap for those controls unless the control has `data-quiet`.

## Package

From the repo root:

```sh
sh scripts/pack.sh
```

That writes `dist/pocket-pixel-box.zip` with `index.html` at the zip root.
