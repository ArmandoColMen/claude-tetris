# Tetris

Implementación del clásico **Tetris** en JavaScript vanilla, usando HTML5 Canvas y CSS. Sin dependencias externas, sin frameworks, sin proceso de build: solo abrir y jugar.

![Tech](https://img.shields.io/badge/HTML5-Canvas-orange)
![Tech](https://img.shields.io/badge/CSS3-blueviolet)
![Tech](https://img.shields.io/badge/JavaScript-Vanilla-yellow)

---

## Tabla de contenidos

- [Tetris](#tetris)
  - [Tabla de contenidos](#tabla-de-contenidos)
  - [Qué hace el proyecto](#qué-hace-el-proyecto)
  - [Cómo ejecutar el juego](#cómo-ejecutar-el-juego)
    - [Opción 1: abrir el archivo directamente](#opción-1-abrir-el-archivo-directamente)
    - [Opción 2: servidor local (recomendado)](#opción-2-servidor-local-recomendado)
  - [Controles](#controles)
  - [Cómo funciona](#cómo-funciona)
    - [1. `index.html`](#1-indexhtml)
    - [2. `style.css`](#2-stylecss)
    - [3. `game.js`](#3-gamejs)
    - [Flujo del juego](#flujo-del-juego)
  - [Tecnologías](#tecnologías)
  - [Estructura del proyecto](#estructura-del-proyecto)
  - [Personalización](#personalización)
  - [Licencia](#licencia)

---

## Qué hace el proyecto

Es una versión jugable del Tetris clásico con todas las mecánicas que esperarías:

- Tablero de **10 × 20** celdas.
- Las **7 piezas estándar** (I, O, T, S, Z, J, L) con colores diferenciados.
- Una pieza extra de reto, la **tuerca**: un bloque de 3 × 3 con el centro vacío. Su hueco queda encerrado y no se puede rellenar hasta eliminar la fila de encima o usar una pieza especial. Sale con poca frecuencia (4 %, cerca de 1 de cada 25 piezas).
- Una pieza especial, la **bomba**: aparece cada 5 líneas eliminadas y ocupa una sola celda. Al fijarse destruye el área de **3 × 3** centrada en ella, y los bloques que quedaban encima caen hasta apoyarse. La explosión no da puntos, pero las líneas que complete la caída sí.
- Otra pieza especial, el **rayo**: aparece cada 8 líneas eliminadas y también ocupa una sola celda. Al fijarse limpia la **fila** o la **columna** completa en la que cae; rotarlo alterna entre las dos, y una franja sobre el tablero marca lo que se va a limpiar. Lo que limpia no da puntos ni cuenta como línea.
- Una tercera pieza especial, la **gravedad**: aparece cada 12 líneas eliminadas y ocupa una sola celda. Al fijarse, caiga donde caiga, compacta el tablero: los bloques de cada columna bajan hasta rellenar los huecos que tenían debajo. La compactación no da puntos, pero las líneas que complete sí.
- **Rotación** con _wall kicks_ básicos (pequeños desplazamientos para que la pieza pueda rotar pegada a la pared).
- **Soft drop** (bajada acelerada) y **hard drop** (caída instantánea).
- **Pieza fantasma** (_ghost piece_): muestra dónde aterrizará la pieza actual.
- **Vista previa** de la siguiente pieza.
- **Sistema de puntuación** clásico de Tetris (100 / 300 / 500 / 800 multiplicado por nivel).
- **Niveles** que aumentan cada 10 líneas y aceleran la caída.
- **Pausa** y **Game Over** con opción de reinicio.
- Cuatro **skins** (Retro, Neon, Pastel y Pixel art) que cambian la apariencia completa sin recargar la página.

---

## Cómo ejecutar el juego

No hay nada que instalar ni compilar. Tienes dos opciones:

### Opción 1: abrir el archivo directamente

```bash
open index.html        # macOS
xdg-open index.html    # Linux
start index.html       # Windows
```

### Opción 2: servidor local (recomendado)

Cualquier servidor estático funciona. Algunos ejemplos:

```bash
# Con Python 3
python3 -m http.server 8000

# Con Node.js (npx)
npx serve .

# Con PHP
php -S localhost:8000
```

Después abre `http://localhost:8000` en el navegador.

---

## Controles

| Tecla     | Acción                            |
| --------- | --------------------------------- |
| `←` / `→` | Mover la pieza horizontalmente    |
| `↑` o `X` | Rotar la pieza en sentido horario (con el rayo, alternar entre fila y columna) |
| `↓`       | Soft drop (bajar más rápido)      |
| `Espacio` | Hard drop (caída instantánea)     |
| `P`       | Pausar / reanudar                 |

Además, el botón **☀ Claro / ☾ Oscuro** (esquina superior derecha) alterna entre tema oscuro (por defecto) y claro. La preferencia se guarda en `localStorage` (clave `theme`) y se aplica antes del primer pintado para evitar parpadeo. En modo claro el tablero usa una paleta de piezas más saturada (`COLORS_LIGHT`).

### Skins

El selector que hay bajo el botón de tema cambia los colores de toda la página y la forma de dibujar los bloques, también en pausa o en game over:

| Skin          | Bloques                                                  | Tema           |
| ------------- | -------------------------------------------------------- | -------------- |
| **Retro**     | Cuadrados de color plano (por defecto)                   | Oscuro y claro |
| **Neon**      | Contorno luminoso con `shadowBlur` sobre fondo negro     | Solo oscuro    |
| **Pastel**    | Colores suaves y esquinas redondeadas                    | Oscuro y claro |
| **Pixel art** | Textura de 10 × 10 píxeles sobre cada bloque             | Oscuro y claro |

La preferencia se guarda en `localStorage` (clave `skin`); un valor desconocido equivale a Retro. Neon deshabilita el botón de tema, pero conserva la preferencia guardada y la recupera al cambiar de skin.

---

## Cómo funciona

El juego se compone de tres archivos que cooperan:

### 1. `index.html`

Define la estructura visual:

- Un `<canvas id="board">` de **300 × 600** píxeles donde se renderiza el tablero.
- Un panel lateral con `SCORE`, `LINES`, `LEVEL`, vista de la siguiente pieza y la lista de controles.
- Un overlay para los estados **PAUSA** y **GAME OVER**.

### 2. `style.css`

Aporta el aspecto visual con estética _dark / retro arcade_: fondo oscuro, tipografía monoespaciada para los marcadores y _backdrop blur_ en los overlays.

### 3. `game.js`

Contiene toda la lógica del juego. A grandes rasgos:

- **Modelo del tablero**: una matriz `ROWS × COLS` donde cada celda guarda `0` (vacía) o un índice de color (1–8) que identifica la pieza.
- **Piezas**: definidas como matrices cuadradas. Para rotar se calcula la transposición + reverso de filas (`rotateCW`).
- **Detección de colisiones** (`collide`): comprueba que ninguna celda de la pieza salga del tablero ni se solape con bloques ya fijados.
- **Wall kicks** (`tryRotate`): si la rotación choca, intenta desplazar la pieza ±1 y ±2 columnas antes de descartar el giro.
- **Game loop** (`loop`): basado en `requestAnimationFrame`, acumula el tiempo transcurrido y baja la pieza una fila cuando se supera `dropInterval`.
- **Limpieza de líneas** (`clearLines`): recorre el tablero de abajo hacia arriba; cada fila completa se elimina y se inserta una vacía en la cima.
- **Piezas especiales** (`specialQueue`): `clearLines` pone en cola una bomba, un rayo o una gravedad al cruzar un múltiplo de `BOMB_EVERY`, `LIGHTNING_EVERY` o `GRAVITY_EVERY`, y `spawn` saca una de la cola como siguiente pieza. Si coinciden, salen en ese mismo orden.
- **Bomba** (`explode`): al fijarse vacía su 3 × 3 en lugar de escribirse en el tablero, así que no completa líneas por sí misma.
- **Rayo** (`strike`): tampoco se escribe en el tablero. En modo fila elimina la fila donde se fija y baja las de encima; en modo columna vacía la columna entera.
- **Gravedad** (`compact`): tampoco se escribe en el tablero. Deja caer los bloques de todas las columnas y después `clearLines` elimina las líneas que se hayan completado.
- **Puntuación**: usa la tabla clásica `[0, 100, 300, 500, 800]` multiplicada por el nivel actual (más de 4 líneas a la vez puntúan como 4); el hard drop suma 2 puntos por celda recorrida y el soft drop 1 punto por fila.
- **Nivel y velocidad**: el nivel sube cada 10 líneas; la velocidad de caída se calcula como `max(100, 1000 − (level − 1) × 90)` milisegundos.
- **Ghost piece** (`ghostY`): proyecta la posición final de la pieza actual hacia abajo y la dibuja con `globalAlpha = 0.2` (el doble en las skins con resplandor).

### Flujo del juego

```
init()
  ├─ createBoard()                  → matriz vacía
  ├─ next = randomPiece()
  ├─ spawn()                        → mueve next a current y genera nueva next
  └─ requestAnimationFrame(loop)
        ↓
   loop(timestamp)
     ├─ acumula dt
     ├─ si dt ≥ dropInterval → baja la pieza o llama a lockPiece()
     ├─ draw()  (grid + tablero + ghost + pieza actual)
     └─ requestAnimationFrame(loop)

   keydown → mover / rotar / soft-drop / hard-drop / pausa
```

Cuando una pieza recién generada ya colisiona al aparecer (`spawn`), se dispara `endGame()` y se muestra el overlay de **Game Over**.

---

## Tecnologías

- **HTML5** — marcado y dos elementos `<canvas>` (tablero y vista previa).
- **CSS3** — _flexbox_, variables de color, `backdrop-filter` y `box-shadow`.
- **JavaScript (ES6+) vanilla** — `const`/`let`, _arrow functions_, _spread operator_, `Array.from`, _template literals_…
- **Canvas 2D API** — para todo el renderizado del juego.
- **`requestAnimationFrame`** — para el bucle de juego sincronizado con el navegador.

**Sin dependencias.** No hay `package.json`, ni bundler, ni transpilador.

---

## Estructura del proyecto

```
03-tetris/
├── index.html      # Estructura del DOM y canvas
├── style.css       # Estilos del juego (dark theme)
├── game.js         # Toda la lógica del Tetris (~510 líneas)
└── README.md
```

---

## Personalización

Algunos parámetros fáciles de tunear en `game.js`:

| Constante      | Significado                              | Por defecto           |
| -------------- | ---------------------------------------- | --------------------- |
| `COLS`         | Columnas del tablero                     | `10`                  |
| `ROWS`         | Filas del tablero                        | `20`                  |
| `BLOCK`        | Tamaño en píxeles de cada celda          | `30`                  |
| `COLORS`       | Paleta de colores por tipo de pieza      | 11 colores            |
| `COLORS_LIGHT` | Paleta de piezas para el tema claro      | 11 colores            |
| `SKINS`        | Paletas y función de dibujo de cada skin | 4 skins               |
| `NUT_CHANCE`   | Probabilidad de que salga la tuerca (0–1) | `0.04`               |
| `BOMB_EVERY`   | Líneas eliminadas entre bombas           | `5`                   |
| `LIGHTNING_EVERY` | Líneas eliminadas entre rayos         | `8`                   |
| `GRAVITY_EVERY` | Líneas eliminadas entre gravedades      | `12`                  |
| `LINE_SCORES`  | Puntos por 1, 2, 3 o 4 líneas eliminadas | `[0,100,300,500,800]` |
| `dropInterval` | Velocidad inicial de caída en ms         | `1000`                |

> Si cambias `COLS`, `ROWS` o `BLOCK`, recuerda ajustar también `width` y `height` del `<canvas id="board">` en `index.html` para que coincida (`COLS × BLOCK` × `ROWS × BLOCK`).

Para añadir una skin:

1. Crea su entrada en `SKINS` con `dark` y `light` (11 colores `#rrggbb` cada una, con `null` en el índice 0) y `drawCell(context, px, py, size, color)`, que dibuja una celda desde su esquina en píxeles. Opcionalmente, `glow` añade resplandor y `darkOnly: true` prescinde del tema claro (y de la paleta `light`).
2. Añade su `<option>` a `#skin-select` en `index.html`, con la misma clave.
3. Define las variables de color en `style.css` con `:root[data-skin="clave"]` y, si tiene tema claro, `:root[data-skin="clave"][data-theme="light"]`.

---

## Licencia

Proyecto de uso libre con fines educativos y de práctica.
