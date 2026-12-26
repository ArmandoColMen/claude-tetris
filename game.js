'use strict';

const COLS = 10;
const ROWS = 20;
const BLOCK = 30;

const COLORS = [
  null,
  '#4dd0e1', // I - cyan
  '#ffd54f', // O - yellow
  '#ba68c8', // T - purple
  '#81c784', // S - green
  '#e57373', // Z - red
  '#90caf9', // J - pale blue
  '#ffb74d', // L - orange
  '#bdbdbd', // Tuerca - steel gray
  '#eceff1', // Bomba - near white
  '#ffee00', // Rayo - electric yellow
  '#ff4081', // Gravedad - pink
];

// Paleta más saturada para el tema claro (los pasteles no contrastan sobre fondo claro)
const COLORS_LIGHT = [
  null,
  '#00acc1', // I
  '#f9a825', // O
  '#8e24aa', // T
  '#43a047', // S
  '#e53935', // Z
  '#1e88e5', // J
  '#fb8c00', // L
  '#616161', // Tuerca
  '#212121', // Bomba
  '#3d5afe', // Rayo
  '#d81b60', // Gravedad
];

const PIECES = [
  null,
  [[0,0,0,0],[1,1,1,1],[0,0,0,0],[0,0,0,0]], // I
  [[2,2],[2,2]],                               // O
  [[0,3,0],[3,3,3],[0,0,0]],                  // T
  [[0,4,4],[4,4,0],[0,0,0]],                  // S
  [[5,5,0],[0,5,5],[0,0,0]],                  // Z
  [[6,0,0],[6,6,6],[0,0,0]],                  // J
  [[0,0,7],[7,7,7],[0,0,0]],                  // L
  [[8,8,8],[8,0,8],[8,8,8]],                  // Tuerca (centro vacío)
  [[9]],                                       // Bomba
  [[10]],                                      // Rayo
  [[11]],                                      // Gravedad
];

const NUT = 8;           // las piezas normales son los índices 1..NUT-1
const NUT_CHANCE = 0.04; // probabilidad de que salga (1 de cada 25)

const BOMB = 9;       // no sale al azar: aparece cada BOMB_EVERY líneas
const BOMB_EVERY = 5;

const LIGHTNING = 10;      // no sale al azar: aparece cada LIGHTNING_EVERY líneas
const LIGHTNING_EVERY = 8;

const GRAVITY = 11;       // no sale al azar: aparece cada GRAVITY_EVERY líneas
const GRAVITY_EVERY = 12;

const BLAST_MS = 250; // duración del destello de las piezas especiales

const LINE_SCORES = [0, 100, 300, 500, 800];

const canvas = document.getElementById('board');
const ctx = canvas.getContext('2d');
const nextCanvas = document.getElementById('next-canvas');
const nextCtx = nextCanvas.getContext('2d');
const scoreEl = document.getElementById('score');
const linesEl = document.getElementById('lines');
const levelEl = document.getElementById('level');
const overlay = document.getElementById('overlay');
const overlayTitle = document.getElementById('overlay-title');
const overlayScore = document.getElementById('overlay-score');
const restartBtn = document.getElementById('restart-btn');
const themeBtn = document.getElementById('theme-toggle');
const skinSelect = document.getElementById('skin-select');

let theme = 'dark';          // tema visible
let preferredTheme = 'dark'; // el elegido por el usuario; una skin darkOnly puede no usarlo
let gridColor = '#22222e';
let blockHighlight = 'rgba(255,255,255,0.12)';

function applyTheme(t) {
  const { darkOnly = false } = SKINS[skin];
  preferredTheme = t === 'light' ? 'light' : 'dark';
  theme = darkOnly ? 'dark' : preferredTheme;
  document.documentElement.dataset.theme = theme;
  gridColor = getComputedStyle(document.documentElement).getPropertyValue('--grid').trim() || gridColor;
  blockHighlight = theme === 'light' ? 'rgba(255,255,255,0.35)' : 'rgba(255,255,255,0.12)';
  const isLight = theme === 'light';
  themeBtn.setAttribute('aria-pressed', String(isLight));
  themeBtn.setAttribute('aria-label', isLight ? 'Tema oscuro' : 'Tema claro');
  themeBtn.textContent = isLight ? '☾ Oscuro' : '☀ Claro';
  themeBtn.disabled = darkOnly;
  themeBtn.title = darkOnly ? 'Esta skin solo tiene tema oscuro' : '';
}

// Texturas de 10×10 "píxeles": L = luz, D = sombra, . = color base
const PIXEL_TEXTURE = [
  'LLLLLLLLLD',
  'L........D',
  'L.LL...D.D',
  'L.L...D..D',
  'L....D.D.D',
  'L.D.D....D',
  'L..D...L.D',
  'L.D...LL.D',
  'L........D',
  'DDDDDDDDDD',
];

function drawCellRetro(context, px, py, size, color) {
  context.fillStyle = color;
  context.fillRect(px + 1, py + 1, size - 2, size - 2);
  // highlight
  context.fillStyle = blockHighlight;
  context.fillRect(px + 1, py + 1, size - 2, 4);
}

function drawCellNeon(context, px, py, size, color) {
  // tubo de luz: el contorno usa el shadowBlur que activa glowSprite()
  context.strokeStyle = color;
  context.lineWidth = 2;
  for (let i = 0; i < 2; i++) // dos pasadas refuerzan el resplandor
    context.strokeRect(px + 4, py + 4, size - 8, size - 8);
  context.shadowBlur = 0;
  context.fillStyle = color + '59'; // relleno translúcido (35 %)
  context.fillRect(px + 5, py + 5, size - 10, size - 10);
}

function roundedPath(context, x, y, w, h, radius) {
  context.beginPath();
  context.moveTo(x + radius, y);
  context.arcTo(x + w, y, x + w, y + h, radius);
  context.arcTo(x + w, y + h, x, y + h, radius);
  context.arcTo(x, y + h, x, y, radius);
  context.arcTo(x, y, x + w, y, radius);
  context.closePath();
}

function drawCellPastel(context, px, py, size, color) {
  context.fillStyle = color;
  roundedPath(context, px + 1, py + 1, size - 2, size - 2, size * 0.27);
  context.fill();
  // borde suave que separa el bloque del fondo claro
  context.strokeStyle = 'rgba(60,40,90,0.22)';
  context.lineWidth = 1.5;
  context.stroke();
  // brillo
  context.fillStyle = 'rgba(255,255,255,0.4)';
  roundedPath(context, px + size * 0.24, py + size * 0.15, size * 0.52, size * 0.13, size * 0.065);
  context.fill();
}

function drawCellPixel(context, px, py, size, color) {
  const dot = size / PIXEL_TEXTURE.length;
  context.fillStyle = color;
  context.fillRect(px, py, size, size);
  for (const [tone, style] of [['L', 'rgba(255,255,255,0.4)'], ['D', 'rgba(0,0,0,0.35)']]) {
    context.fillStyle = style;
    context.beginPath();
    PIXEL_TEXTURE.forEach((row, r) => {
      for (let c = 0; c < row.length; c++)
        if (row[c] === tone) context.rect(px + c * dot, py + r * dot, dot, dot);
    });
    context.fill();
  }
}

// Cada skin define sus paletas (mismos índices que PIECES) y cómo se dibuja una celda.
// Opcionales: glow (radio del resplandor, en fracción de celda) y darkOnly (sin tema claro).
// Los colores van en formato #rrggbb. El resto de la página se colorea en style.css con [data-skin].
const SKINS = {
  retro: {
    dark: COLORS,
    light: COLORS_LIGHT,
    drawCell: drawCellRetro,
  },
  neon: {
    darkOnly: true,
    glow: 0.45,
    dark: [
      null,
      '#00e5ff', // I
      '#ffd000', // O
      '#b84dff', // T
      '#39ff14', // S
      '#ff3131', // Z
      '#4d7cff', // J
      '#ff8c00', // L
      '#8fa0ba', // Tuerca
      '#ffffff', // Bomba
      '#e6ff4d', // Rayo
      '#ff2bd6', // Gravedad
    ],
    drawCell: drawCellNeon,
  },
  pastel: {
    dark: [
      null,
      '#a0e4ee', // I
      '#fff0a3', // O
      '#d3b0f5', // T
      '#aee8b3', // S
      '#f79d9c', // Z
      '#9dbcf7', // J
      '#fbc68c', // L
      '#b0adbf', // Tuerca
      '#ffffff', // Bomba
      '#ddf55c', // Rayo
      '#ff94c8', // Gravedad
    ],
    light: [
      null,
      '#63c3d1', // I
      '#dcb02f', // O
      '#b088e0', // T
      '#79c588', // S
      '#e87f7d', // Z
      '#7a9fe8', // J
      '#ee9f58', // L
      '#a09db0', // Tuerca
      '#5c5670', // Bomba
      '#a3ad1f', // Rayo
      '#e46aa8', // Gravedad
    ],
    drawCell: drawCellPastel,
  },
  pixel: {
    dark: [
      null,
      '#41c7e8', // I
      '#ffcd45', // O
      '#a352d6', // T
      '#38b764', // S
      '#d83a4e', // Z
      '#3f70e6', // J
      '#ef7d3c', // L
      '#94a3b5', // Tuerca
      '#f4f4f4', // Bomba
      '#e4f04e', // Rayo
      '#ff77c0', // Gravedad
    ],
    light: [
      null,
      '#1597b5', // I
      '#dd9d00', // O
      '#7a3aa8', // T
      '#2d8a45', // S
      '#c22e3e', // Z
      '#2b50b8', // J
      '#d8601a', // L
      '#66707c', // Tuerca
      '#1f2233', // Bomba
      '#7a7a00', // Rayo
      '#d13a90', // Gravedad
    ],
    drawCell: drawCellPixel,
  },
};

let skin = 'retro';

// No vuelve a aplicar el tema: hay que llamar después a applyTheme()
function setSkin(name) {
  skin = Object.keys(SKINS).includes(name) ? name : 'retro';
  document.documentElement.dataset.skin = skin;
  skinSelect.value = skin;
}

let board, current, next, score, lines, level, paused, gameOver, lastTime, dropAccum, dropInterval, animId;
let specialQueue; // piezas especiales ganadas que aún no han salido como next
let blast;        // destello en curso, en celdas: { x, y, w, h, color, start } o null

function createBoard() {
  return Array.from({ length: ROWS }, () => new Array(COLS).fill(0));
}

function createPiece(type) {
  const shape = PIECES[type].map(row => [...row]);
  return { type, shape, x: Math.floor(COLS / 2) - Math.floor(shape[0].length / 2), y: 0 };
}

function randomPiece() {
  const type = Math.random() < NUT_CHANCE
    ? NUT
    : Math.floor(Math.random() * (NUT - 1)) + 1;
  return createPiece(type);
}

function collide(shape, ox, oy) {
  for (let r = 0; r < shape.length; r++) {
    for (let c = 0; c < shape[r].length; c++) {
      if (!shape[r][c]) continue;
      const nx = ox + c;
      const ny = oy + r;
      if (nx < 0 || nx >= COLS || ny >= ROWS) return true;
      if (ny >= 0 && board[ny][nx]) return true;
    }
  }
  return false;
}

function rotateCW(shape) {
  const rows = shape.length, cols = shape[0].length;
  const result = Array.from({ length: cols }, () => new Array(rows).fill(0));
  for (let r = 0; r < rows; r++)
    for (let c = 0; c < cols; c++)
      result[c][rows - 1 - r] = shape[r][c];
  return result;
}

function tryRotate() {
  if (current.type === LIGHTNING) { // una sola celda: rotar elige fila o columna
    current.vertical = !current.vertical;
    return;
  }
  const rotated = rotateCW(current.shape);
  const kicks = [0, -1, 1, -2, 2];
  for (const kick of kicks) {
    if (!collide(rotated, current.x + kick, current.y)) {
      current.shape = rotated;
      current.x += kick;
      return;
    }
  }
}

function merge() {
  for (let r = 0; r < current.shape.length; r++)
    for (let c = 0; c < current.shape[r].length; c++)
      if (current.shape[r][c])
        board[current.y + r][current.x + c] = current.shape[r][c];
}

// Deja caer los bloques de la columna c, desde la fila `from` hacia arriba, hasta apoyarse
function dropColumn(c, from) {
  for (let r = from; r >= 0; r--) {
    if (!board[r][c]) continue;
    let to = r;
    while (to + 1 < ROWS && !board[to + 1][c]) to++;
    const cell = board[r][c];
    board[r][c] = 0;
    board[to][c] = cell;
  }
}

// Vacía el 3×3 centrado en (x, y) y deja caer los bloques que quedaban encima
function explode(x, y) {
  const top = Math.max(0, y - 1), bottom = Math.min(ROWS - 1, y + 1);
  const left = Math.max(0, x - 1), right = Math.min(COLS - 1, x + 1);
  for (let c = left; c <= right; c++) {
    for (let r = top; r <= bottom; r++) board[r][c] = 0;
    dropColumn(c, top - 1);
  }
  blast = { x: x - 1, y: y - 1, w: 3, h: 3, color: '#ff7043', start: performance.now() };
}

// Celdas que limpia el rayo al fijarse en (x, y)
function lightningArea(x, y, vertical) {
  return vertical ? { x, y: 0, w: 1, h: ROWS } : { x: 0, y, w: COLS, h: 1 };
}

// Vacía la columna x, o elimina la fila y bajando las de encima
function strike(x, y, vertical) {
  if (vertical) {
    for (let r = 0; r < ROWS; r++) board[r][x] = 0;
  } else {
    board.splice(y, 1);
    board.unshift(new Array(COLS).fill(0));
  }
  blast = { ...lightningArea(x, y, vertical), color: pieceColor(LIGHTNING), start: performance.now() };
}

// Compacta el tablero: los bloques de cada columna caen hasta que no quedan huecos debajo
function compact() {
  const top = board.findIndex(row => row.some(v => v !== 0));
  if (top === -1) return; // tablero vacío
  for (let c = 0; c < COLS; c++) dropColumn(c, ROWS - 1);
  blast = { x: 0, y: top, w: COLS, h: ROWS - top, color: pieceColor(GRAVITY), start: performance.now() };
}

function clearLines() {
  let cleared = 0;
  for (let r = ROWS - 1; r >= 0; r--) {
    if (board[r].every(v => v !== 0)) {
      board.splice(r, 1);
      board.unshift(new Array(COLS).fill(0));
      cleared++;
      r++;
    }
  }
  if (cleared) {
    const linesBefore = lines;
    lines += cleared;
    for (const [type, every] of [[BOMB, BOMB_EVERY], [LIGHTNING, LIGHTNING_EVERY], [GRAVITY, GRAVITY_EVERY]])
      if (Math.floor(lines / every) > Math.floor(linesBefore / every)) specialQueue.push(type);
    // la bomba y la gravedad pueden completar más de 4 líneas a la vez
    score += LINE_SCORES[Math.min(cleared, LINE_SCORES.length - 1)] * level;
    level = Math.floor(lines / 10) + 1;
    dropInterval = Math.max(100, 1000 - (level - 1) * 90);
    updateHUD();
  }
}

function ghostY() {
  let gy = current.y;
  while (!collide(current.shape, current.x, gy + 1)) gy++;
  return gy;
}

function hardDrop() {
  const gy = ghostY();
  score += (gy - current.y) * 2;
  current.y = gy;
  lockPiece();
}

function softDrop() {
  if (!collide(current.shape, current.x, current.y + 1)) {
    current.y++;
    score += 1;
    updateHUD();
  } else {
    lockPiece();
  }
}

function lockPiece() {
  if (current.type === BOMB) explode(current.x, current.y);
  else if (current.type === LIGHTNING) strike(current.x, current.y, current.vertical);
  else if (current.type === GRAVITY) compact();
  else merge();
  clearLines();
  spawn();
}

function spawn() {
  current = next;
  next = specialQueue.length ? createPiece(specialQueue.shift()) : randomPiece();
  if (collide(current.shape, current.x, current.y)) {
    endGame();
  }
  drawNext();
}

function updateHUD() {
  scoreEl.textContent = score.toLocaleString();
  linesEl.textContent = lines;
  levelEl.textContent = level;
}

function pieceColor(type) {
  return SKINS[skin][theme][type];
}

function drawBomb(context, x, y, color, size) {
  const cx = (x + 0.46) * size, cy = (y + 0.58) * size;
  context.fillStyle = color;
  context.beginPath();
  context.arc(cx, cy, size * 0.34, 0, Math.PI * 2);
  context.fill();
  // mecha
  context.strokeStyle = color;
  context.lineWidth = size * 0.1;
  context.beginPath();
  context.moveTo(cx + size * 0.2, cy - size * 0.24);
  context.lineTo(cx + size * 0.34, cy - size * 0.4);
  context.stroke();
  // chispa
  context.fillStyle = '#ff7043';
  context.beginPath();
  context.arc(cx + size * 0.36, cy - size * 0.42, size * 0.12, 0, Math.PI * 2);
  context.fill();
}

function drawLightning(context, x, y, color, size) {
  const points = [[0.6, 0.06], [0.2, 0.56], [0.46, 0.56], [0.38, 0.94], [0.8, 0.42], [0.54, 0.42]];
  context.fillStyle = color;
  context.beginPath();
  for (const [px, py] of points) context.lineTo((x + px) * size, (y + py) * size);
  context.closePath();
  context.fill();
}

function drawGravity(context, x, y, color, size) {
  // flecha hacia abajo sobre una base
  const points = [[0.38, 0.08], [0.62, 0.08], [0.62, 0.4], [0.84, 0.4], [0.5, 0.74], [0.16, 0.4], [0.38, 0.4]];
  context.fillStyle = color;
  context.beginPath();
  for (const [px, py] of points) context.lineTo((x + px) * size, (y + py) * size);
  context.closePath();
  context.fill();
  context.fillRect((x + 0.14) * size, (y + 0.82) * size, size * 0.72, size * 0.1);
}

const SPECIAL_DRAW = { [BOMB]: drawBomb, [LIGHTNING]: drawLightning, [GRAVITY]: drawGravity };

function drawBlast() {
  if (!blast) return;
  const t = (performance.now() - blast.start) / BLAST_MS;
  if (t >= 1) { blast = null; return; }
  ctx.globalAlpha = 0.8 * (1 - t);
  ctx.fillStyle = blast.color;
  ctx.fillRect(blast.x * BLOCK, blast.y * BLOCK, blast.w * BLOCK, blast.h * BLOCK);
  ctx.globalAlpha = 1;
}

function drawCellOrIcon(context, x, y, colorIndex, size) {
  const color = pieceColor(colorIndex);
  if (SPECIAL_DRAW[colorIndex]) SPECIAL_DRAW[colorIndex](context, x, y, color, size);
  else SKINS[skin].drawCell(context, x * size, y * size, size, color);
}

// shadowBlur es caro: cada bloque con resplandor se pinta una vez en un canvas aparte y se reutiliza
const glowSprites = {};

function glowSprite(colorIndex, size) {
  const key = [skin, theme, colorIndex, size].join('-');
  if (!glowSprites[key]) {
    const sprite = document.createElement('canvas');
    sprite.width = sprite.height = size * 2; // media celda de margen para el resplandor
    const spriteCtx = sprite.getContext('2d');
    spriteCtx.shadowColor = pieceColor(colorIndex);
    spriteCtx.shadowBlur = size * SKINS[skin].glow;
    drawCellOrIcon(spriteCtx, 0.5, 0.5, colorIndex, size);
    glowSprites[key] = sprite;
  }
  return glowSprites[key];
}

function drawBlock(context, x, y, colorIndex, size, alpha) {
  if (!colorIndex) return;
  context.globalAlpha = alpha ?? 1;
  if (SKINS[skin].glow) {
    // el fantasma es casi todo contorno: con el alpha normal apenas se ve sobre negro
    if (alpha) context.globalAlpha = Math.min(1, alpha * 2);
    context.drawImage(glowSprite(colorIndex, size), (x - 0.5) * size, (y - 0.5) * size);
  } else {
    drawCellOrIcon(context, x, y, colorIndex, size);
  }
  context.globalAlpha = 1;
}

function drawGrid() {
  ctx.strokeStyle = gridColor;
  ctx.lineWidth = 0.5;
  for (let c = 1; c < COLS; c++) {
    ctx.beginPath();
    ctx.moveTo(c * BLOCK, 0);
    ctx.lineTo(c * BLOCK, ROWS * BLOCK);
    ctx.stroke();
  }
  for (let r = 1; r < ROWS; r++) {
    ctx.beginPath();
    ctx.moveTo(0, r * BLOCK);
    ctx.lineTo(COLS * BLOCK, r * BLOCK);
    ctx.stroke();
  }
}

function draw() {
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  drawGrid();

  // board
  for (let r = 0; r < ROWS; r++)
    for (let c = 0; c < COLS; c++)
      drawBlock(ctx, c, r, board[r][c], BLOCK);

  if (gameOver) return; // solo la pila final: la pieza que no cupo no se pinta

  // ghost
  const gy = ghostY();
  if (current.type === LIGHTNING) { // franja con la fila o columna que se va a limpiar
    const area = lightningArea(current.x, gy, current.vertical);
    ctx.globalAlpha = 0.25;
    ctx.fillStyle = pieceColor(LIGHTNING);
    ctx.fillRect(area.x * BLOCK, area.y * BLOCK, area.w * BLOCK, area.h * BLOCK);
    ctx.globalAlpha = 1;
  }
  for (let r = 0; r < current.shape.length; r++)
    for (let c = 0; c < current.shape[r].length; c++)
      if (current.shape[r][c])
        drawBlock(ctx, current.x + c, gy + r, current.shape[r][c], BLOCK, 0.2);

  // current piece
  for (let r = 0; r < current.shape.length; r++)
    for (let c = 0; c < current.shape[r].length; c++)
      drawBlock(ctx, current.x + c, current.y + r, current.shape[r][c], BLOCK);

  drawBlast();
}

function drawNext() {
  const NB = 30;
  nextCtx.clearRect(0, 0, nextCanvas.width, nextCanvas.height);
  if (gameOver) return;
  const shape = next.shape;
  const offX = Math.floor((4 - shape[0].length) / 2);
  const offY = Math.floor((4 - shape.length) / 2);
  for (let r = 0; r < shape.length; r++)
    for (let c = 0; c < shape[r].length; c++)
      drawBlock(nextCtx, offX + c, offY + r, shape[r][c], NB);
}

function endGame() {
  gameOver = true;
  cancelAnimationFrame(animId);
  draw();
  overlayTitle.textContent = 'GAME OVER';
  overlayScore.textContent = `Puntuación: ${score.toLocaleString()}`;
  overlay.classList.remove('hidden');
}

function togglePause() {
  if (gameOver) return;
  paused = !paused;
  if (!paused) {
    lastTime = performance.now();
    loop(lastTime);
  } else {
    cancelAnimationFrame(animId);
    overlayTitle.textContent = 'PAUSA';
    overlayScore.textContent = '';
    overlay.classList.remove('hidden');
  }
}

function loop(ts) {
  const dt = ts - lastTime;
  lastTime = ts;
  dropAccum += dt;
  if (dropAccum >= dropInterval) {
    dropAccum = 0;
    if (!collide(current.shape, current.x, current.y + 1)) {
      current.y++;
    } else {
      lockPiece();
    }
  }
  if (gameOver) return; // endGame() no puede cancelar el frame en curso
  draw();
  animId = requestAnimationFrame(loop);
}

function init() {
  board = createBoard();
  score = 0;
  lines = 0;
  level = 1;
  paused = false;
  gameOver = false;
  dropInterval = 1000;
  dropAccum = 0;
  specialQueue = [];
  blast = null;
  lastTime = performance.now();
  next = randomPiece();
  spawn();
  updateHUD();
  overlay.classList.add('hidden');
  cancelAnimationFrame(animId);
  animId = requestAnimationFrame(loop);
}

document.addEventListener('keydown', e => {
  if (e.code === 'KeyP') { togglePause(); return; }
  if (paused || gameOver) return;
  switch (e.code) {
    case 'ArrowLeft':
      if (!collide(current.shape, current.x - 1, current.y)) current.x--;
      break;
    case 'ArrowRight':
      if (!collide(current.shape, current.x + 1, current.y)) current.x++;
      break;
    case 'ArrowDown':
      softDrop();
      break;
    case 'ArrowUp':
    case 'KeyX':
      tryRotate();
      break;
    case 'Space':
      e.preventDefault();
      hardDrop();
      break;
  }
  updateHUD();
});

restartBtn.addEventListener('click', init);

themeBtn.addEventListener('click', () => {
  const t = theme === 'light' ? 'dark' : 'light';
  applyTheme(t);
  try { localStorage.setItem('theme', t); } catch (e) { /* almacenamiento bloqueado */ }
  themeBtn.blur(); // evita que Space/Enter vuelvan a activar el botón
  draw();
  drawNext();
});

skinSelect.addEventListener('change', () => {
  setSkin(skinSelect.value);
  applyTheme(preferredTheme);
  try { localStorage.setItem('skin', skin); } catch (e) { /* almacenamiento bloqueado */ }
  skinSelect.blur(); // devuelve las flechas y Space al juego
  draw();
  drawNext();
});

// Cerrar la lista sin cambiar de skin no emite ningún evento y deja el foco en el selector
let skinFocusedByPointer = false;
skinSelect.addEventListener('pointerdown', () => { skinFocusedByPointer = true; });
skinSelect.addEventListener('blur', () => { skinFocusedByPointer = false; });

// Con el foco en el selector las teclas eligen skin y no mueven la pieza, salvo que se
// llegara con el ratón y la lista ya esté cerrada: entonces la tecla es para el juego
skinSelect.addEventListener('keydown', e => {
  if (skinFocusedByPointer && CSS.supports('selector(:open)') && !skinSelect.matches(':open')) {
    e.preventDefault();
    skinSelect.blur();
    return;
  }
  e.stopPropagation();
  if (e.code === 'Escape') skinSelect.blur();
});

setSkin(document.documentElement.dataset.skin);
applyTheme(document.documentElement.dataset.theme);
init();
