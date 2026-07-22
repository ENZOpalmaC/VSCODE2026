"use strict";

/* Super Mario Bros - VSCODE2026
 * Plataformas 2D con canvas puro. Sin dependencias.
 */

const TILE = 32;
const GRAVITY = 0.6;
const MOVE_SPEED = 3.2;
const JUMP_VELOCITY = -12.5;
const MAX_FALL = 14;

const canvas = document.getElementById("game");
const ctx = canvas.getContext("2d");
const VIEW_W = canvas.width;
const VIEW_H = canvas.height;

const coinsEl = document.getElementById("coins");
const scoreEl = document.getElementById("score");
const livesEl = document.getElementById("lives");
const overlay = document.getElementById("overlay");
const overlayTitle = document.getElementById("overlay-title");
const overlayText = document.getElementById("overlay-text");
const startBtn = document.getElementById("start-btn");

/* Mapa del nivel.
 * X = ladrillo, # = suelo, ? = bloque moneda, C = moneda suelta,
 * G = goomba, F = bandera (meta), P = inicio jugador, espacio = aire
 */
const LEVEL = [
  "                                                                                            ",
  "                                                                                            ",
  "                                                                                            ",
  "                                                                                          F ",
  "                    C                                                                     F ",
  "                                          ?                                               F ",
  "                                                          C C C                           F ",
  "          ?   X?X                                                          XXXX            F ",
  "                                     C        G                       XXXX                 F ",
  "                              XX          XX          G        XX                          F ",
  "  P              G                                                                         F ",
  "###########   ############   #######   ########   #########   ##########   ################",
  "###########   ############   #######   ########   #########   ##########   ################",
];

const ROWS = LEVEL.length;
const COLS = LEVEL[0].length;
const LEVEL_W = COLS * TILE;
const LEVEL_H = ROWS * TILE;

const keys = { left: false, right: false, jump: false };

const state = {
  running: false,
  coins: 0,
  score: 0,
  lives: 3,
};

const player = {
  x: 0,
  y: 0,
  w: 24,
  h: 30,
  vx: 0,
  vy: 0,
  onGround: false,
  facing: 1,
  dead: false,
};

let solids = [];       // {x,y,w,h,type}
let coins = [];        // {x,y,w,h,taken}
let enemies = [];      // {x,y,w,h,vx,alive}
let flag = null;       // {x,y,w,h}
let spawn = { x: 64, y: 64 };
let cameraX = 0;
let animTime = 0;

function buildLevel() {
  solids = [];
  coins = [];
  enemies = [];
  flag = null;

  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      const ch = LEVEL[r][c];
      const x = c * TILE;
      const y = r * TILE;
      switch (ch) {
        case "#":
          solids.push({ x, y, w: TILE, h: TILE, type: "ground" });
          break;
        case "X":
          solids.push({ x, y, w: TILE, h: TILE, type: "brick" });
          break;
        case "?":
          solids.push({ x, y, w: TILE, h: TILE, type: "question" });
          break;
        case "C":
          coins.push({ x: x + 6, y: y + 4, w: 20, h: 24, taken: false });
          break;
        case "G":
          enemies.push({ x, y: y + 2, w: 28, h: 30, vx: -1.1, alive: true });
          break;
        case "F":
          if (!flag) flag = { x: x + TILE / 2 - 3, y, w: 6, h: TILE };
          break;
        case "P":
          spawn = { x, y };
          break;
      }
    }
  }
  if (flag) {
    // extender la bandera hacia abajo para cubrir toda la columna marcada
    let minY = flag.y;
    for (let r = 0; r < ROWS; r++) {
      const c = Math.floor((flag.x) / TILE);
      if (LEVEL[r][c] === "F") minY = Math.min(minY, r * TILE);
    }
    flag.y = minY;
    flag.h = LEVEL_H - minY - TILE * 2;
  }
}

function resetPlayer() {
  player.x = spawn.x;
  player.y = spawn.y;
  player.vx = 0;
  player.vy = 0;
  player.onGround = false;
  player.dead = false;
  player.facing = 1;
  cameraX = 0;
}

function resetLevel() {
  buildLevel();
  resetPlayer();
  state.coins = 0;
  state.score = 0;
  state.lives = 3;
  updateHud();
}

function updateHud() {
  coinsEl.textContent = state.coins;
  scoreEl.textContent = state.score;
  livesEl.textContent = state.lives;
}

function rectsOverlap(a, b) {
  return (
    a.x < b.x + b.w &&
    a.x + a.w > b.x &&
    a.y < b.y + b.h &&
    a.y + a.h > b.y
  );
}

function loseLife() {
  state.lives -= 1;
  updateHud();
  if (state.lives <= 0) {
    endGame(false);
  } else {
    resetPlayer();
  }
}

function endGame(win) {
  state.running = false;
  overlay.classList.remove("hidden");
  if (win) {
    overlayTitle.textContent = "¡GANASTE!";
    overlayText.textContent = "Puntos: " + state.score + " · Monedas: " + state.coins;
  } else {
    overlayTitle.textContent = "GAME OVER";
    overlayText.textContent = "Puntos: " + state.score + " · Pulsa JUGAR para reintentar";
  }
  startBtn.textContent = "JUGAR";
}

function startGame() {
  resetLevel();
  state.running = true;
  overlay.classList.add("hidden");
}

/* ---------- Física ---------- */
function moveAndCollide() {
  // Horizontal
  player.x += player.vx;
  for (const s of solids) {
    if (rectsOverlap(player, s)) {
      if (player.vx > 0) player.x = s.x - player.w;
      else if (player.vx < 0) player.x = s.x + s.w;
      player.vx = 0;
    }
  }
  if (player.x < 0) player.x = 0;
  if (player.x + player.w > LEVEL_W) player.x = LEVEL_W - player.w;

  // Vertical
  player.y += player.vy;
  player.onGround = false;
  for (const s of solids) {
    if (rectsOverlap(player, s)) {
      if (player.vy > 0) {
        player.y = s.y - player.h;
        player.onGround = true;
        player.vy = 0;
      } else if (player.vy < 0) {
        player.y = s.y + s.h;
        player.vy = 0;
        if (s.type === "question") s.type = "used";
        state.score += 50;
        updateHud();
      }
    }
  }
}

function updateEnemies() {
  for (const e of enemies) {
    if (!e.alive) continue;
    e.x += e.vx;
    // rebote en bordes de plataforma / paredes
    let blocked = false;
    for (const s of solids) {
      if (rectsOverlap(e, s)) {
        if (e.vx > 0) e.x = s.x - e.w;
        else e.x = s.x + s.w;
        blocked = true;
      }
    }
    // detectar borde: si no hay suelo delante, girar
    const aheadX = e.vx > 0 ? e.x + e.w + 2 : e.x - 2;
    const footY = e.y + e.h + 2;
    let groundAhead = false;
    for (const s of solids) {
      if (aheadX >= s.x && aheadX <= s.x + s.w && footY >= s.y && footY <= s.y + s.h) {
        groundAhead = true;
        break;
      }
    }
    if (blocked || !groundAhead) e.vx *= -1;

    // colisión con jugador
    if (player.dead) continue;
    if (rectsOverlap(player, e)) {
      const stomped = player.vy > 0 && player.y + player.h - e.y < 18;
      if (stomped) {
        e.alive = false;
        player.vy = JUMP_VELOCITY * 0.6;
        state.score += 200;
        updateHud();
      } else {
        player.dead = true;
        loseLife();
        return;
      }
    }
  }
}

function collectCoins() {
  for (const c of coins) {
    if (c.taken) continue;
    if (rectsOverlap(player, c)) {
      c.taken = true;
      state.coins += 1;
      state.score += 100;
      updateHud();
    }
  }
}

function update() {
  if (!state.running) return;
  animTime += 1;

  // input horizontal
  if (keys.left && !keys.right) {
    player.vx = -MOVE_SPEED;
    player.facing = -1;
  } else if (keys.right && !keys.left) {
    player.vx = MOVE_SPEED;
    player.facing = 1;
  } else {
    player.vx = 0;
  }

  // salto
  if (keys.jump && player.onGround) {
    player.vy = JUMP_VELOCITY;
    player.onGround = false;
  }

  // gravedad
  player.vy = Math.min(player.vy + GRAVITY, MAX_FALL);

  moveAndCollide();
  updateEnemies();
  collectCoins();

  // caída al vacío
  if (player.y > LEVEL_H + 40) {
    player.dead = true;
    loseLife();
  }

  // meta
  if (flag && rectsOverlap(player, flag)) {
    state.score += 1000;
    updateHud();
    endGame(true);
  }

  // cámara
  cameraX = player.x - VIEW_W / 3;
  cameraX = Math.max(0, Math.min(cameraX, LEVEL_W - VIEW_W));
}

/* ---------- Render ---------- */
function drawBackground() {
  ctx.fillStyle = "#5c94fc";
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  // nubes decorativas
  ctx.fillStyle = "rgba(255,255,255,0.85)";
  for (let i = 0; i < 6; i++) {
    const cx = (i * 260 - cameraX * 0.4) % (LEVEL_W) ;
    const bx = ((cx % (VIEW_W + 200)) + VIEW_W + 200) % (VIEW_W + 200) - 100;
    const by = 60 + (i % 3) * 40;
    cloud(bx, by);
  }
}

function cloud(x, y) {
  ctx.beginPath();
  ctx.arc(x, y, 18, 0, Math.PI * 2);
  ctx.arc(x + 20, y + 4, 22, 0, Math.PI * 2);
  ctx.arc(x + 44, y, 18, 0, Math.PI * 2);
  ctx.fill();
}

function drawTile(s) {
  const x = s.x - cameraX;
  const y = s.y;
  if (x + TILE < 0 || x > VIEW_W) return;
  if (s.type === "ground") {
    ctx.fillStyle = "#c84c0c";
    ctx.fillRect(x, y, TILE, TILE);
    ctx.fillStyle = "#e07a2c";
    ctx.fillRect(x + 2, y + 2, TILE - 4, 8);
    ctx.strokeStyle = "#7a2c00";
    ctx.strokeRect(x, y, TILE, TILE);
  } else if (s.type === "brick") {
    ctx.fillStyle = "#b5651d";
    ctx.fillRect(x, y, TILE, TILE);
    ctx.strokeStyle = "#5a2e00";
    ctx.strokeRect(x, y, TILE, TILE);
    ctx.beginPath();
    ctx.moveTo(x, y + TILE / 2);
    ctx.lineTo(x + TILE, y + TILE / 2);
    ctx.moveTo(x + TILE / 2, y);
    ctx.lineTo(x + TILE / 2, y + TILE / 2);
    ctx.stroke();
  } else if (s.type === "question") {
    const bob = Math.sin(animTime * 0.15) * 1.5;
    ctx.fillStyle = "#f5a623";
    ctx.fillRect(x, y + bob, TILE, TILE);
    ctx.strokeStyle = "#8a5a00";
    ctx.strokeRect(x, y + bob, TILE, TILE);
    ctx.fillStyle = "#fff";
    ctx.font = "bold 22px monospace";
    ctx.textAlign = "center";
    ctx.fillText("?", x + TILE / 2, y + TILE / 2 + 8 + bob);
    ctx.textAlign = "left";
  } else if (s.type === "used") {
    ctx.fillStyle = "#8a5a00";
    ctx.fillRect(x, y, TILE, TILE);
    ctx.strokeStyle = "#5a3a00";
    ctx.strokeRect(x, y, TILE, TILE);
  }
}

function drawCoin(c) {
  if (c.taken) return;
  const x = c.x - cameraX + c.w / 2;
  const y = c.y + c.h / 2;
  if (x + 20 < 0 || x - 20 > VIEW_W) return;
  const scaleX = Math.abs(Math.cos(animTime * 0.1));
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scaleX + 0.3, 1);
  ctx.fillStyle = "#ffd700";
  ctx.beginPath();
  ctx.arc(0, 0, 10, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = "#b8860b";
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.restore();
  ctx.lineWidth = 1;
}

function drawEnemy(e) {
  if (!e.alive) return;
  const x = e.x - cameraX;
  const y = e.y;
  if (x + e.w < 0 || x > VIEW_W) return;
  const wobble = Math.sin(animTime * 0.2) * 2;
  // cuerpo
  ctx.fillStyle = "#8b4513";
  ctx.beginPath();
  ctx.ellipse(x + e.w / 2, y + e.h / 2, e.w / 2, e.h / 2.2, 0, 0, Math.PI * 2);
  ctx.fill();
  // pies
  ctx.fillStyle = "#3a2000";
  ctx.fillRect(x + 2, y + e.h - 6, 9, 6 + wobble);
  ctx.fillRect(x + e.w - 11, y + e.h - 6, 9, 6 - wobble);
  // ojos
  ctx.fillStyle = "#fff";
  ctx.fillRect(x + 6, y + 8, 6, 8);
  ctx.fillRect(x + e.w - 12, y + 8, 6, 8);
  ctx.fillStyle = "#000";
  ctx.fillRect(x + 8, y + 11, 3, 4);
  ctx.fillRect(x + e.w - 10, y + 11, 3, 4);
}

function drawFlag() {
  if (!flag) return;
  const x = flag.x - cameraX;
  ctx.fillStyle = "#e0e0e0";
  ctx.fillRect(x, flag.y, flag.w, flag.h);
  ctx.fillStyle = "#2ecc40";
  ctx.beginPath();
  ctx.moveTo(x + flag.w, flag.y + 6);
  ctx.lineTo(x + flag.w + 34, flag.y + 18);
  ctx.lineTo(x + flag.w, flag.y + 30);
  ctx.closePath();
  ctx.fill();
  // base
  ctx.fillStyle = "#0b6";
  ctx.fillRect(x - 8, flag.y + flag.h, flag.w + 16, 10);
}

function drawPlayer() {
  const x = player.x - cameraX;
  const y = player.y;
  const w = player.w;
  const h = player.h;
  // gorra / cabeza
  ctx.fillStyle = "#e52521";
  ctx.fillRect(x, y, w, 8);
  ctx.fillRect(x + (player.facing === 1 ? w - 4 : 0), y + 2, 4, 4);
  // cara
  ctx.fillStyle = "#ffc9a0";
  ctx.fillRect(x + 2, y + 8, w - 4, 8);
  // ojo
  ctx.fillStyle = "#000";
  ctx.fillRect(x + (player.facing === 1 ? w - 8 : 4), y + 10, 3, 4);
  // overol
  ctx.fillStyle = "#2b56d6";
  ctx.fillRect(x, y + 16, w, h - 16);
  // botones
  ctx.fillStyle = "#ffd700";
  ctx.fillRect(x + 4, y + 19, 3, 3);
  ctx.fillRect(x + w - 7, y + 19, 3, 3);
  // piernas (animación de caminar)
  ctx.fillStyle = "#5a2e00";
  const step = state.running && player.vx !== 0 ? Math.sin(animTime * 0.4) * 3 : 0;
  ctx.fillRect(x + 2, y + h - 4, 8, 4 + step);
  ctx.fillRect(x + w - 10, y + h - 4, 8, 4 - step);
}

function render() {
  drawBackground();
  for (const s of solids) drawTile(s);
  for (const c of coins) drawCoin(c);
  drawFlag();
  for (const e of enemies) drawEnemy(e);
  drawPlayer();
}

function loop() {
  update();
  render();
  requestAnimationFrame(loop);
}

/* ---------- Input ---------- */
function onKey(e, down) {
  switch (e.code) {
    case "ArrowLeft":
    case "KeyA":
      keys.left = down;
      break;
    case "ArrowRight":
    case "KeyD":
      keys.right = down;
      break;
    case "ArrowUp":
    case "KeyW":
    case "Space":
      keys.jump = down;
      if (down) e.preventDefault();
      break;
    case "KeyR":
      if (down) startGame();
      break;
  }
}

window.addEventListener("keydown", (e) => onKey(e, true));
window.addEventListener("keyup", (e) => onKey(e, false));
startBtn.addEventListener("click", startGame);

// inicializar mundo para el render de fondo del menú
buildLevel();
resetPlayer();
updateHud();
render();
loop();
