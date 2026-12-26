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

let theme = 'dark';
let gridColor = '#22222e';
let blockHighlight = 'rgba(255,255,255,0.12)';

function applyTheme(t) {
  theme = t === 'light' ? 'light' : 'dark';
  document.documentElement.dataset.theme = theme;
  gridColor = getComputedStyle(document.documentElement).getPropertyValue('--grid').trim() || gridColor;
  blockHighlight = theme === 'light' ? 'rgba(255,255,255,0.35)' : 'rgba(255,255,255,0.12)';
  const isLight = theme === 'light';
  themeBtn.setAttribute('aria-pressed', String(isLight));
  themeBtn.setAttribute('aria-label', isLight ? 'Tema oscuro' : 'Tema claro');
  themeBtn.textContent = isLight ? '☾ Oscuro' : '☀ Claro';
}

let board, current, next, score, lines, level, paused, gameOver, lastTime, dropAccum, dropInterval, animId;
let specialQueue; // piezas especiales ganadas que aún no han salido como next
let blast;        // destello en curso, en celdas: { x, y, w, h, color, start } o null
let combo;        // piezas consecutivas que han eliminado al menos una línea
let maxCombo;     // mejor combo de la partida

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
  combo = cleared ? combo + 1 : 0;
  maxCombo = Math.max(maxCombo, combo);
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
  return (theme === 'light' ? COLORS_LIGHT : COLORS)[type];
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

function drawBlock(context, x, y, colorIndex, size, alpha) {
  if (!colorIndex) return;
  const color = pieceColor(colorIndex);
  context.globalAlpha = alpha ?? 1;
  if (SPECIAL_DRAW[colorIndex]) {
    SPECIAL_DRAW[colorIndex](context, x, y, color, size);
    context.globalAlpha = 1;
    return;
  }
  context.fillStyle = color;
  context.fillRect(x * size + 1, y * size + 1, size - 2, size - 2);
  // highlight
  context.fillStyle = blockHighlight;
  context.fillRect(x * size + 1, y * size + 1, size - 2, 4);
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

// ---- Records ----
const RECORDS_KEY = 'records';
const MAX_SCORES = 5;
const DEFAULT_NAME = 'Anónimo';
const RESET_CONFIRM_MS = 3000; // tiempo para confirmar el borrado con un segundo clic
const RESET_GUARD_MS = 400;    // un segundo clic más rápido es un doble clic, no una confirmación

const startScreen = document.getElementById('start-screen');
const playBtn = document.getElementById('play-btn');
const startRecords = document.getElementById('start-records');
const overlayRecords = document.getElementById('overlay-records');
const nameForm = document.getElementById('name-form');
const nameInput = document.getElementById('name-input');
const resetBtns = [startRecords, overlayRecords].map(el => el.querySelector('.records-reset'));

let recordsInMemory = false; // true si el almacenamiento está bloqueado: solo duran la sesión
let records = emptyRecords();
let lastEntry = null;        // puntuación de la última partida: su fila se resalta
let pendingEntry = null;     // la misma, mientras falte guardarla con su nombre
let resetTimer = null;       // distinto de null mientras el borrado espera confirmación
let resetArmedAt = 0;

function emptyRecords() {
  return { scores: [], bestCombo: 0, maxLines: 0 };
}

function isValidRecords(data) {
  const isCount = n => Number.isSafeInteger(n) && n >= 0;
  return Boolean(data) && Array.isArray(data.scores) &&
    data.scores.every(s => s && typeof s.name === 'string' && isCount(s.score) && s.score > 0) &&
    isCount(data.bestCombo) && isCount(data.maxLines);
}

// Se relee antes de cada cambio para no pisar lo que haya guardado otra pestaña
function readRecords() {
  if (recordsInMemory) return records;
  let raw;
  try {
    raw = localStorage.getItem(RECORDS_KEY);
  } catch (e) { // almacenamiento bloqueado
    recordsInMemory = true;
    return records;
  }
  try {
    const data = JSON.parse(raw);
    if (!isValidRecords(data)) return emptyRecords();
    data.scores = data.scores.sort((a, b) => b.score - a.score).slice(0, MAX_SCORES);
    return data;
  } catch (e) { // JSON corrupto
    return emptyRecords();
  }
}

function writeRecords() {
  if (recordsInMemory) return;
  try {
    localStorage.setItem(RECORDS_KEY, JSON.stringify(records));
  } catch (e) { // almacenamiento bloqueado o lleno
    recordsInMemory = true;
  }
}

// Top con la entrada añadida; en caso de empate queda por debajo de las anteriores
function rankScores(scores, entry) {
  return [...scores, entry].sort((a, b) => b.score - a.score).slice(0, MAX_SCORES);
}

function createScoreRow(entry, position) {
  const row = document.createElement('li');
  const cells = [`${position}.`, entry === pendingEntry ? 'Tú' : entry.name, entry.score.toLocaleString()];
  for (const text of cells) {
    const cell = document.createElement('span');
    cell.textContent = text; // nunca innerHTML: el nombre lo escribe el jugador
    row.append(cell);
  }
  if (entry === lastEntry) {
    row.className = 'current';
    row.setAttribute('aria-current', 'true');
  }
  return row;
}

function renderRecords() {
  disarmReset();
  const scores = pendingEntry ? rankScores(records.scores, pendingEntry) : records.scores;
  const isEmpty = !scores.length && !records.bestCombo && !records.maxLines;
  for (const el of [startRecords, overlayRecords]) {
    el.querySelector('.records-list').replaceChildren(...scores.map((s, i) => createScoreRow(s, i + 1)));
    el.querySelector('.records-empty').classList.toggle('hidden', scores.length > 0);
    el.querySelector('.best-combo').textContent = records.bestCombo;
    el.querySelector('.max-lines').textContent = records.maxLines;
    el.querySelector('.records-reset').disabled = isEmpty;
  }
  nameForm.classList.toggle('hidden', !pendingEntry);
}

// Al terminar la partida: guarda las marcas globales y pide el nombre si la puntuación entra en el top
function showGameRecords() {
  records = readRecords();
  records.bestCombo = Math.max(records.bestCombo, maxCombo);
  records.maxLines = Math.max(records.maxLines, lines);
  writeRecords();
  lastEntry = { name: DEFAULT_NAME, score };
  pendingEntry = score > 0 && rankScores(records.scores, lastEntry).includes(lastEntry) ? lastEntry : null;
  nameInput.value = '';
  renderRecords();
  overlayRecords.classList.remove('hidden');
  if (pendingEntry) nameInput.focus();
}

function hideGameRecords() {
  disarmReset();
  lastEntry = pendingEntry = null;
  overlayRecords.classList.add('hidden');
}

// No hace nada si no hay puntuación pendiente, así que nunca se guarda dos veces
function savePendingScore() {
  if (!pendingEntry) return;
  pendingEntry.name = nameInput.value.trim() || DEFAULT_NAME;
  records = readRecords();
  records.scores = rankScores(records.scores, pendingEntry);
  pendingEntry = null;
  writeRecords();
  renderRecords();
}

function disarmReset() {
  clearTimeout(resetTimer);
  resetTimer = null;
  for (const btn of resetBtns) {
    btn.textContent = 'Borrar records';
    btn.classList.remove('armed');
  }
}

// Borra todo lo que se ve en la tabla, incluida la puntuación pendiente de guardar
function resetRecords() {
  records = emptyRecords();
  lastEntry = pendingEntry = null;
  writeRecords();
  renderRecords();
}

for (const btn of resetBtns) {
  btn.addEventListener('click', () => {
    if (resetTimer !== null) {
      if (performance.now() - resetArmedAt >= RESET_GUARD_MS) resetRecords();
      return;
    }
    resetArmedAt = performance.now();
    btn.textContent = '¿Seguro? Pulsa otra vez';
    btn.classList.add('armed');
    resetTimer = setTimeout(disarmReset, RESET_CONFIRM_MS);
  });
  // Enter sostenido repite el clic: que no confirme solo
  btn.addEventListener('keydown', e => { if (e.repeat) e.preventDefault(); });
}

nameForm.addEventListener('submit', e => {
  e.preventDefault();
  savePendingScore();
  restartBtn.focus();
});

// La tecla con la que se jugaba puede seguir pulsada al aparecer el campo: que no escriba en él
nameInput.addEventListener('keydown', e => {
  if ((e.repeat && e.key.length === 1) || (e.key === ' ' && !nameInput.value)) e.preventDefault();
});

// Cerrar o recargar la página sin guardar tampoco pierde la puntuación
window.addEventListener('pagehide', savePendingScore);

playBtn.addEventListener('click', () => {
  startScreen.classList.add('hidden');
  init();
});

function endGame() {
  gameOver = true;
  cancelAnimationFrame(animId);
  draw();
  overlayTitle.textContent = 'GAME OVER';
  overlayScore.textContent = `Puntuación: ${score.toLocaleString()}`;
  overlay.classList.remove('hidden');
  showGameRecords();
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
  combo = 0;
  maxCombo = 0;
  hideGameRecords();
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

restartBtn.addEventListener('click', () => {
  savePendingScore();
  init();
});

themeBtn.addEventListener('click', () => {
  const t = theme === 'light' ? 'dark' : 'light';
  applyTheme(t);
  try { localStorage.setItem('theme', t); } catch (e) { /* almacenamiento bloqueado */ }
  themeBtn.blur(); // evita que Space/Enter vuelvan a activar el botón
  draw();
  drawNext();
});

applyTheme(document.documentElement.dataset.theme);

// Pantalla de inicio: con gameOver el teclado y la pausa no hacen nada hasta pulsar Jugar
board = createBoard();
gameOver = true;
draw();
records = readRecords();
renderRecords();
