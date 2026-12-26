# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Overview

Classic Tetris in vanilla JavaScript with HTML5 Canvas. There are no dependencies, `package.json`, build step, linter, or tests. The README and the overlay/control text are in Spanish (`lang="es"`), while the panel labels (SCORE, LINES, LEVEL, NEXT, CONTROLS) and code identifiers are in English.

## Running

Open `index.html` directly (`start index.html` on Windows), or serve the folder with any static server:

```bash
npx serve .
python3 -m http.server 8000
```

Changes are verified by playing in the browser.

## Architecture

All logic lives in `game.js`, a classic (non-module) script loaded at the end of `<body>`. It looks up DOM elements by ID at load time and calls `init()` immediately, so renaming an ID in `index.html` breaks it.

- **State** is a set of module-level `let` variables (`board`, `current`, `next`, `score`, `paused`, `gameOver`, ...). `init()` sets them all and doubles as the restart handler, so any new state must be reset there.
- **Cell values are piece types.** `0` is empty; `1`-`11` index `PIECES`, `COLORS` and `COLORS_LIGHT` (index 0 is `null` in each); `8` is the "tuerca", a 3x3 ring with an empty center; `9` is the "bomba", `10` the "rayo" and `11` the "gravedad", single cells that never reach the board. The numbers inside each `PIECES` matrix must equal that piece's index, because `merge()` copies them to the board and `drawBlock()` uses them as color indices. `randomPiece()` picks the tuerca with probability `NUT_CHANCE` and the other pieces uniformly; it assumes the regular pieces are `1` to `NUT - 1`, so add new regular pieces before the tuerca and update the hardcoded `NUT`, `BOMB`, `LIGHTNING` and `GRAVITY` indices (and the numbers in their matrices).
- **Movement** always goes through `collide(shape, x, y)` before changing `current`. Rotation replaces `current.shape` with a new matrix and tries horizontal kicks only (not SRS).
- **Piece lifecycle:** gravity (`loop`), `softDrop()` and `hardDrop()` all converge on `lockPiece()` → `merge()` → `clearLines()` → `spawn()`. `spawn()` calls `endGame()` if the new piece collides.
- **Special pieces:** `clearLines()` pushes `BOMB`, `LIGHTNING` or `GRAVITY` to `specialQueue` when `lines` crosses a multiple of `BOMB_EVERY`, `LIGHTNING_EVERY` or `GRAVITY_EVERY`, and `spawn()` shifts one per piece to make it `next`. `blast` (a rectangle in cells) only drives their flash in `draw()`. Their icons are drawn by the functions in `SPECIAL_DRAW`.
- **Bomba:** for a bomb, `lockPiece()` calls `explode()` instead of `merge()`: it empties the 3x3 around the bomb and drops the blocks above it with `dropColumn()`, then `clearLines()` runs as usual.
- **Rayo:** `lockPiece()` calls `strike()` instead of `merge()`: it removes the row it landed on, or empties its column if `current.vertical` is set. `tryRotate()` toggles that flag instead of rotating the shape, and `draw()` highlights the target from `lightningArea()`. Struck cells add no score and do not count towards `lines`.
- **Gravedad:** `lockPiece()` calls `compact()` instead of `merge()`: it runs `dropColumn()` on every column, wherever the piece landed, then `clearLines()` clears and scores any completed rows as usual.
- **Rendering:** `loop()` redraws the whole board every frame via `draw()`, so input handlers only mutate state. The next-piece preview and the HUD are not redrawn per frame: `drawNext()` runs from `spawn()`, and score, line or level changes need `updateHUD()`.
- **Loop control:** `animId` holds the pending `requestAnimationFrame`. Pause and game over stop the loop by cancelling it. A gravity lock can end the game inside `loop()`, where cancelling the running frame has no effect, so `loop()` also returns early on `gameOver`; it does not check `paused`.
- **Game over frame:** `endGame()` calls `draw()` once to paint the final stack. While `gameOver` is set, `draw()` skips the ghost and current piece and `drawNext()` leaves the preview empty.
- **Skins:** each `SKINS` entry has `dark`/`light` palettes and a `drawCell()`; `glow` and `darkOnly` are optional. `pieceColor()` and `drawBlock()` delegate to the active `skin`, and special pieces keep their `SPECIAL_DRAW` icon in every skin. Palette colors must be `#rrggbb` (`drawCellNeon()` appends an alpha). Skins with `glow` are painted once per piece type by `glowSprite()` on an offscreen canvas, because `shadowBlur` on every cell and frame is too slow; the visible canvases never set `shadowBlur`. In the other skins `drawCell()` runs with `globalAlpha` already set (0.2 for the ghost). Retro uses `COLORS` and `COLORS_LIGHT`.
- **Skin and theme:** `theme` is the visible theme and `preferredTheme` the user's choice; they differ only in a `darkOnly` skin (Neon), which disables `#theme-toggle` without touching the stored preference. After `setSkin()`, call `applyTheme(preferredTheme)` so that the theme, `gridColor` and the button follow. The `<head>` script sets `data-skin` and `data-theme` from `localStorage` (keys `skin` and `theme`) before the first paint; `data-theme` can be `light` in Neon until `game.js` runs, so the Neon CSS must redefine every variable.
- **Overlay:** pause and game over share one `#overlay` element, toggled with the `hidden` class.

## Coupled values

- A new piece type needs a color at its index in every `SKINS` palette, besides `COLORS` and `COLORS_LIGHT`.
- A new skin needs its `SKINS` entry, an `<option>` in `#skin-select` with the same key, and `:root[data-skin="..."]` blocks in `style.css` (dark, plus `[data-theme="light"]` unless `darkOnly`) after the base theme blocks. A new CSS color variable must be defined in every skin block.
- Changing `COLS`, `ROWS` or `BLOCK` requires updating `width`/`height` of `<canvas id="board">` in `index.html` (`COLS × BLOCK` by `ROWS × BLOCK`).
- The base speed of `1000` ms appears in both `init()` and the level formula in `clearLines()`.
- The README documents controls, scoring, the speed formula and tunable constants; keep it in sync when those change.
