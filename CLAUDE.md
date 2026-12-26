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

All logic lives in `game.js`, a classic (non-module) script loaded at the end of `<body>`. It looks up DOM elements by ID at load time, so renaming an ID in `index.html` breaks it.

- **Start screen:** on load the script does not call `init()`; it sets an empty `board` and `gameOver = true`, so the keyboard, pause and `draw()` stay inert under `#start-screen` until "Jugar" calls `init()`. The other state is still `undefined` at that point. Restarting never returns to this screen.
- **State** is a set of module-level `let` variables (`board`, `current`, `next`, `score`, `paused`, `gameOver`, ...). `init()` sets them all and doubles as the restart handler, so any new state must be reset there.
- **Cell values are piece types.** `0` is empty; `1`-`11` index `PIECES`, `COLORS` and `COLORS_LIGHT` (index 0 is `null` in each); `8` is the "tuerca", a 3x3 ring with an empty center; `9` is the "bomba", `10` the "rayo" and `11` the "gravedad", single cells that never reach the board. The numbers inside each `PIECES` matrix must equal that piece's index, because `merge()` copies them to the board and `drawBlock()` uses them as color indices. `randomPiece()` picks the tuerca with probability `NUT_CHANCE` and the other pieces uniformly; it assumes the regular pieces are `1` to `NUT - 1`, so add new regular pieces before the tuerca and update the hardcoded `NUT`, `BOMB`, `LIGHTNING` and `GRAVITY` indices (and the numbers in their matrices).
- **Movement** always goes through `collide(shape, x, y)` before changing `current`. Rotation replaces `current.shape` with a new matrix and tries horizontal kicks only (not SRS).
- **Piece lifecycle:** gravity (`loop`), `softDrop()` and `hardDrop()` all converge on `lockPiece()` → `merge()` → `clearLines()` → `spawn()`. `spawn()` calls `endGame()` if the new piece collides.
- **Combo:** `clearLines()` runs once per locked piece and updates `combo` (consecutive pieces that cleared at least one line) and `maxCombo`.
- **Special pieces:** `clearLines()` pushes `BOMB`, `LIGHTNING` or `GRAVITY` to `specialQueue` when `lines` crosses a multiple of `BOMB_EVERY`, `LIGHTNING_EVERY` or `GRAVITY_EVERY`, and `spawn()` shifts one per piece to make it `next`. `blast` (a rectangle in cells) only drives their flash in `draw()`. Their icons are drawn by the functions in `SPECIAL_DRAW`.
- **Bomba:** for a bomb, `lockPiece()` calls `explode()` instead of `merge()`: it empties the 3x3 around the bomb and drops the blocks above it with `dropColumn()`, then `clearLines()` runs as usual.
- **Rayo:** `lockPiece()` calls `strike()` instead of `merge()`: it removes the row it landed on, or empties its column if `current.vertical` is set. `tryRotate()` toggles that flag instead of rotating the shape, and `draw()` highlights the target from `lightningArea()`. Struck cells add no score and do not count towards `lines`.
- **Gravedad:** `lockPiece()` calls `compact()` instead of `merge()`: it runs `dropColumn()` on every column, wherever the piece landed, then `clearLines()` clears and scores any completed rows as usual.
- **Rendering:** `loop()` redraws the whole board every frame via `draw()`, so input handlers only mutate state. The next-piece preview and the HUD are not redrawn per frame: `drawNext()` runs from `spawn()`, and score, line or level changes need `updateHUD()`.
- **Loop control:** `animId` holds the pending `requestAnimationFrame`. Pause and game over stop the loop by cancelling it. A gravity lock can end the game inside `loop()`, where cancelling the running frame has no effect, so `loop()` also returns early on `gameOver`; it does not check `paused`.
- **Game over frame:** `endGame()` calls `draw()` once to paint the final stack. While `gameOver` is set, `draw()` skips the ghost and current piece and `drawNext()` leaves the preview empty.
- **Overlay:** pause and game over share one `#overlay` element, toggled with the `hidden` class. `#overlay-records` inside it is shown only by `endGame()` and hidden by `init()`, so it never appears during a pause.
- **Records:** stored in `localStorage` under `records` as `{ scores: [{ name, score }], bestCombo, maxLines }`; anything with another shape is read as empty, so changing the shape discards existing records. If storage fails, `recordsInMemory` keeps them for the session. `endGame()` saves `bestCombo` and `maxLines` at once, while a score that enters the top stays in `pendingEntry` until `savePendingScore()` runs (name form, restart or `pagehide`). `renderRecords()` paints both screens; player names must go through `textContent`.

## Coupled values

- Changing `COLS`, `ROWS` or `BLOCK` requires updating `width`/`height` of `<canvas id="board">` in `index.html` (`COLS × BLOCK` by `ROWS × BLOCK`).
- The base speed of `1000` ms appears in both `init()` and the level formula in `clearLines()`.
- The README documents controls, scoring, the speed formula and tunable constants; keep it in sync when those change.
