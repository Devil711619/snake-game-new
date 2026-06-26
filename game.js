const canvas = document.getElementById("game");
const ctx = canvas.getContext("2d");

const scoreEl = document.getElementById("score");
const highScoreEl = document.getElementById("high-score");
const lengthEl = document.getElementById("length");
const comboEl = document.getElementById("combo");
const overlay = document.getElementById("overlay");
const overlayTitle = document.getElementById("overlay-title");
const overlayMessage = document.getElementById("overlay-message");
const overlayExtra = document.getElementById("overlay-extra");
const overlayBtn = document.getElementById("overlay-btn");
const btnStart = document.getElementById("btn-start");
const btnPause = document.getElementById("btn-pause");
const btnRestart = document.getElementById("btn-restart");
const btnSound = document.getElementById("btn-sound");
const btnRefreshBoard = document.getElementById("btn-refresh-board");
const boardStatusEl = document.getElementById("board-status");
const playerNameInput = document.getElementById("player-name");
const leaderboardEl = document.getElementById("leaderboard");
const difficultyField = document.getElementById("difficulty-field");
const difficultyDescEl = document.getElementById("difficulty-desc");
const difficultyInputs = document.querySelectorAll('input[name="difficulty"]');

const CANVAS_SIZE = 720;
const PLAYER_NAME_KEY = "snake-player-name";
const SOUND_KEY = "snake-sound-enabled";
const DIFFICULTY_KEY = "snake-difficulty";
const API_BASE = window.SNAKE_API_BASE || "";
const LEADERBOARD_REFRESH_MS = 30000;
const DEFAULT_NAME = "玩家";

const DIFFICULTIES = {
  easy: {
    label: "低",
    gridSize: 32,
    tickMs: 170,
    speedDecrement: 2,
    minTick: 110,
    wrapWalls: true,
    obstacleCount: 0,
    specialFoodChance: 0.18,
    comboWindowMs: 2500,
    desc: "穿墙模式 · 慢速 · 无障碍物",
  },
  medium: {
    label: "中",
    gridSize: 36,
    tickMs: 135,
    speedDecrement: 3,
    minTick: 75,
    wrapWalls: false,
    obstacleCount: 5,
    specialFoodChance: 0.22,
    comboWindowMs: 2000,
    desc: "撞墙结束 · 中速 · 5 个障碍",
  },
  hard: {
    label: "高",
    gridSize: 40,
    tickMs: 105,
    speedDecrement: 4,
    minTick: 50,
    wrapWalls: false,
    obstacleCount: 12,
    specialFoodChance: 0.28,
    comboWindowMs: 1800,
    desc: "撞墙结束 · 极速 · 12 个障碍",
  },
};

const FOOD_TYPES = {
  normal: { color: "#ff6b6b", glow: "#ff8888", points: 10, label: "普通" },
  golden: { color: "#ffd166", glow: "#ffe599", points: 30, label: "金果" },
  speed: { color: "#4dabf7", glow: "#74c0fc", points: 15, label: "闪电" },
};

const Direction = {
  up: { x: 0, y: -1 },
  down: { x: 0, y: 1 },
  left: { x: -1, y: 0 },
  right: { x: 1, y: 0 },
};

let gridSize = DIFFICULTIES.easy.gridSize;
let cellSize = CANVAS_SIZE / gridSize;
let difficulty = "easy";
let config = DIFFICULTIES.easy;

let snake = [];
let direction = Direction.right;
let nextDirection = Direction.right;
let food = null;
let obstacles = [];
let score = 0;
let combo = 1;
let lastEatTime = 0;
let speedBoostTicks = 0;
let gameLoop = null;
let tickMs = 170;
let state = "idle";
let leaderboardEntries = [];
let serverOnline = false;
let floatTexts = [];

const sound = createSoundManager();

function createSoundManager() {
  let audioCtx = null;
  let enabled = localStorage.getItem(SOUND_KEY) !== "false";

  function ensureContext() {
    if (!audioCtx) {
      audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    }
    if (audioCtx.state === "suspended") {
      audioCtx.resume();
    }
    return audioCtx;
  }

  function playTone({ frequency, duration = 0.08, type = "sine", volume = 0.08, when = 0 }) {
    if (!enabled) return;

    const actx = ensureContext();
    const oscillator = actx.createOscillator();
    const gain = actx.createGain();
    const startAt = actx.currentTime + when;

    oscillator.type = type;
    oscillator.frequency.setValueAtTime(frequency, startAt);
    gain.gain.setValueAtTime(volume, startAt);
    gain.gain.exponentialRampToValueAtTime(0.001, startAt + duration);

    oscillator.connect(gain);
    gain.connect(actx.destination);

    oscillator.start(startAt);
    oscillator.stop(startAt + duration);
  }

  return {
    get enabled() {
      return enabled;
    },
    set enabled(value) {
      enabled = value;
      localStorage.setItem(SOUND_KEY, String(value));
      btnSound.textContent = value ? "🔊" : "🔇";
      btnSound.classList.toggle("muted", !value);
      if (value) ensureContext();
    },
    unlock() {
      if (enabled) ensureContext();
    },
    eat() {
      playTone({ frequency: 520, duration: 0.07, volume: 0.07 });
      playTone({ frequency: 780, duration: 0.09, volume: 0.06, when: 0.05 });
    },
    golden() {
      playTone({ frequency: 660, duration: 0.08, volume: 0.08 });
      playTone({ frequency: 880, duration: 0.1, volume: 0.07, when: 0.06 });
      playTone({ frequency: 1100, duration: 0.12, volume: 0.06, when: 0.12 });
    },
    speed() {
      playTone({ frequency: 400, duration: 0.05, type: "square", volume: 0.05 });
      playTone({ frequency: 600, duration: 0.05, type: "square", volume: 0.05, when: 0.04 });
      playTone({ frequency: 800, duration: 0.05, type: "square", volume: 0.05, when: 0.08 });
    },
    combo() {
      playTone({ frequency: 550, duration: 0.06, volume: 0.06 });
      playTone({ frequency: 750, duration: 0.08, volume: 0.06, when: 0.05 });
    },
    start() {
      playTone({ frequency: 330, duration: 0.08, volume: 0.07 });
      playTone({ frequency: 440, duration: 0.1, volume: 0.07, when: 0.07 });
      playTone({ frequency: 550, duration: 0.12, volume: 0.07, when: 0.14 });
    },
    pause() {
      playTone({ frequency: 280, duration: 0.1, type: "triangle", volume: 0.05 });
    },
    resume() {
      playTone({ frequency: 360, duration: 0.08, type: "triangle", volume: 0.05 });
    },
    gameOver() {
      playTone({ frequency: 220, duration: 0.18, type: "sawtooth", volume: 0.06 });
      playTone({ frequency: 140, duration: 0.28, type: "sawtooth", volume: 0.05, when: 0.12 });
    },
    rankUp() {
      playTone({ frequency: 440, duration: 0.08, volume: 0.07 });
      playTone({ frequency: 660, duration: 0.1, volume: 0.07, when: 0.08 });
      playTone({ frequency: 880, duration: 0.14, volume: 0.07, when: 0.16 });
    },
  };
}

function getPlayerName() {
  const name = playerNameInput.value.trim();
  return name || DEFAULT_NAME;
}

function getDifficulty() {
  return difficulty;
}

function applyDifficulty(level) {
  difficulty = level in DIFFICULTIES ? level : "easy";
  config = DIFFICULTIES[difficulty];
  gridSize = config.gridSize;
  cellSize = CANVAS_SIZE / gridSize;
  tickMs = config.tickMs;
  difficultyDescEl.textContent = config.desc;
  localStorage.setItem(DIFFICULTY_KEY, difficulty);
}

function setDifficultyControlsEnabled(enabled) {
  difficultyInputs.forEach((input) => {
    input.disabled = !enabled;
  });
  difficultyField.classList.toggle("is-locked", !enabled);
}

function setBoardStatus(message, isError = false) {
  boardStatusEl.textContent = message;
  boardStatusEl.classList.toggle("is-error", isError);
}

async function apiRequest(path, options = {}) {
  const response = await fetch(`${API_BASE}${path}`, {
    headers: { "Content-Type": "application/json", ...options.headers },
    ...options,
  });

  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    throw new Error(data.error || "请求失败");
  }

  return data;
}

async function checkServerHealth() {
  try {
    await apiRequest("/api/health");
    serverOnline = true;
    setBoardStatus("全网 Top 10，所有玩家成绩实时同步");
    return true;
  } catch {
    serverOnline = false;
    setBoardStatus("未连接服务器，请检查网络后刷新页面", true);
    return false;
  }
}

async function fetchLeaderboard() {
  try {
    const data = await apiRequest("/api/leaderboard");
    leaderboardEntries = Array.isArray(data.entries) ? data.entries : [];
    serverOnline = true;
    setBoardStatus("全网 Top 10，所有玩家成绩实时同步");
    renderLeaderboard();
    return leaderboardEntries;
  } catch (error) {
    serverOnline = false;
    setBoardStatus(`排行榜加载失败：${error.message}`, true);
    renderLeaderboard();
    return [];
  }
}

async function fetchPersonalBest(name) {
  try {
    const data = await apiRequest(`/api/personal-best?name=${encodeURIComponent(name)}`);
    return Number(data.best) || 0;
  } catch {
    return 0;
  }
}

async function submitToLeaderboard(name, finalScore, finalLength) {
  if (!serverOnline || finalScore <= 0) {
    return { added: false, rank: null };
  }

  try {
    const data = await apiRequest("/api/leaderboard", {
      method: "POST",
      body: JSON.stringify({
        name,
        score: finalScore,
        length: finalLength,
      }),
    });

    leaderboardEntries = Array.isArray(data.entries) ? data.entries : leaderboardEntries;
    renderLeaderboard();
    return {
      added: Boolean(data.added),
      rank: data.rank ?? null,
    };
  } catch (error) {
    setBoardStatus(`成绩提交失败：${error.message}`, true);
    return { added: false, rank: null };
  }
}

function formatDate(iso) {
  const date = new Date(iso);
  return `${date.getMonth() + 1}/${date.getDate()} ${String(date.getHours()).padStart(2, "0")}:${String(date.getMinutes()).padStart(2, "0")}`;
}

function renderLeaderboard() {
  const currentName = getPlayerName();

  if (!serverOnline) {
    leaderboardEl.innerHTML = '<li class="leaderboard-empty">无法连接服务器，请检查网络后刷新</li>';
    return;
  }

  if (leaderboardEntries.length === 0) {
    leaderboardEl.innerHTML = '<li class="leaderboard-empty">暂无记录，开始游戏争夺榜首吧！</li>';
    return;
  }

  leaderboardEl.innerHTML = leaderboardEntries
    .map((entry, index) => {
      const rank = index + 1;
      const rankClass = rank <= 3 ? ` top${rank}` : "";
      const isMe = entry.name === currentName ? " is-me" : "";

      return `
        <li class="leaderboard-item${isMe}">
          <span class="leaderboard-rank${rankClass}">${rank}</span>
          <div>
            <div class="leaderboard-name">${escapeHtml(entry.name)}</div>
            <div class="leaderboard-meta">长度 ${entry.length} · ${formatDate(entry.date)}</div>
          </div>
          <span class="leaderboard-score">${entry.score}</span>
        </li>
      `;
    })
    .join("");
}

function escapeHtml(text) {
  return text
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

async function updatePersonalBest() {
  const best = await fetchPersonalBest(getPlayerName());
  highScoreEl.textContent = String(best);
}

function getOccupiedCells() {
  const occupied = new Set();
  snake.forEach((part) => occupied.add(`${part.x},${part.y}`));
  obstacles.forEach((obs) => occupied.add(`${obs.x},${obs.y}`));
  if (food) occupied.add(`${food.x},${food.y}`);
  return occupied;
}

function generateObstacles() {
  obstacles = [];
  if (config.obstacleCount <= 0) return;

  const centerX = Math.floor(gridSize / 2);
  const centerY = Math.floor(gridSize / 2);
  const safeRadius = 5;
  const occupied = new Set();
  snake.forEach((part) => occupied.add(`${part.x},${part.y}`));

  let attempts = 0;
  while (obstacles.length < config.obstacleCount && attempts < 500) {
    attempts += 1;
    const x = Math.floor(Math.random() * gridSize);
    const y = Math.floor(Math.random() * gridSize);
    const key = `${x},${y}`;

    const dist = Math.abs(x - centerX) + Math.abs(y - centerY);
    if (dist < safeRadius || occupied.has(key)) continue;

    obstacles.push({ x, y });
    occupied.add(key);
  }
}

function pickFoodType() {
  const roll = Math.random();
  if (roll < config.specialFoodChance * 0.45) return "golden";
  if (roll < config.specialFoodChance) return "speed";
  return "normal";
}

function spawnFood() {
  const occupied = getOccupiedCells();
  let x;
  let y;

  do {
    x = Math.floor(Math.random() * gridSize);
    y = Math.floor(Math.random() * gridSize);
  } while (occupied.has(`${x},${y}`));

  food = { x, y, type: pickFoodType() };
}

function addFloatText(text, x, y, color = "#3dd68c") {
  floatTexts.push({
    text,
    x: x * cellSize + cellSize / 2,
    y: y * cellSize,
    color,
    life: 40,
  });
}

function resetGame() {
  applyDifficulty(getDifficulty());

  const startX = Math.floor(gridSize / 2);
  const startY = Math.floor(gridSize / 2);

  snake = [
    { x: startX - 2, y: startY },
    { x: startX - 1, y: startY },
    { x: startX, y: startY },
  ];

  direction = Direction.right;
  nextDirection = Direction.right;
  score = 0;
  combo = 1;
  lastEatTime = 0;
  speedBoostTicks = 0;
  floatTexts = [];
  tickMs = config.tickMs;

  generateObstacles();
  spawnFood();
  updateStats();
  draw();
}

function updateStats() {
  scoreEl.textContent = String(score);
  lengthEl.textContent = String(snake.length);
  comboEl.textContent = combo > 1 ? `×${combo}` : "×1";
  comboEl.classList.toggle("is-hot", combo >= 3);
  updatePersonalBest();
}

function showOverlay(title, message, buttonText, extra = "") {
  overlayTitle.textContent = title;
  overlayMessage.textContent = message;
  overlayBtn.textContent = buttonText;

  if (extra) {
    overlayExtra.textContent = extra;
    overlayExtra.classList.remove("hidden");
  } else {
    overlayExtra.textContent = "";
    overlayExtra.classList.add("hidden");
  }

  overlay.classList.remove("hidden");
}

function hideOverlay() {
  overlay.classList.add("hidden");
  overlayExtra.classList.add("hidden");
}

function setButtons() {
  const running = state === "running";
  const paused = state === "paused";
  const ended = state === "ended";

  btnStart.disabled = running || paused;
  btnPause.disabled = !running;
  btnRestart.disabled = state === "idle";
  btnPause.textContent = paused ? "继续" : "暂停";
  btnStart.textContent = ended ? "再来一局" : "开始游戏";
  setDifficultyControlsEnabled(state === "idle" || state === "ended");
}

function drawGrid() {
  ctx.strokeStyle = "#243044";
  ctx.lineWidth = 1;

  for (let i = 0; i <= gridSize; i++) {
    const pos = i * cellSize;
    ctx.beginPath();
    ctx.moveTo(pos, 0);
    ctx.lineTo(pos, canvas.height);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(0, pos);
    ctx.lineTo(canvas.width, pos);
    ctx.stroke();
  }
}

function drawRoundedCell(x, y, color, radius = 4, glow = null) {
  const px = x * cellSize + 1;
  const py = y * cellSize + 1;
  const size = cellSize - 2;

  if (glow) {
    ctx.shadowColor = glow;
    ctx.shadowBlur = 8;
  }

  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.roundRect(px, py, size, size, radius);
  ctx.fill();

  ctx.shadowBlur = 0;
}

function drawObstacles() {
  obstacles.forEach((obs) => {
    drawRoundedCell(obs.x, obs.y, "#5c6778", 3);
    const inner = cellSize * 0.3;
    ctx.fillStyle = "#3a4454";
    ctx.fillRect(
      obs.x * cellSize + inner,
      obs.y * cellSize + inner,
      cellSize - inner * 2,
      cellSize - inner * 2
    );
  });
}

function drawFood() {
  if (!food) return;

  const info = FOOD_TYPES[food.type];
  const pulse = food.type !== "normal" ? Math.sin(Date.now() / 200) * 0.15 + 1 : 1;
  const radius = food.type === "golden" ? 8 : food.type === "speed" ? 6 : 5;

  drawRoundedCell(food.x, food.y, info.color, radius * pulse, info.glow);

  if (food.type === "golden") {
    ctx.fillStyle = "#fff8e0";
    ctx.font = `bold ${Math.floor(cellSize * 0.45)}px sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("★", food.x * cellSize + cellSize / 2, food.y * cellSize + cellSize / 2 + 1);
  }

  if (food.type === "speed") {
    ctx.fillStyle = "#e7f5ff";
    ctx.font = `bold ${Math.floor(cellSize * 0.5)}px sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("⚡", food.x * cellSize + cellSize / 2, food.y * cellSize + cellSize / 2 + 1);
  }
}

function drawFloatTexts() {
  floatTexts = floatTexts.filter((item) => item.life > 0);

  floatTexts.forEach((item) => {
    ctx.globalAlpha = item.life / 40;
    ctx.fillStyle = item.color;
    ctx.font = "bold 14px sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(item.text, item.x, item.y - (40 - item.life));
    item.life -= 1;
  });

  ctx.globalAlpha = 1;
}

function drawSpeedBoostIndicator() {
  if (speedBoostTicks <= 0) return;

  ctx.fillStyle = "rgba(77, 171, 247, 0.85)";
  ctx.font = "bold 13px sans-serif";
  ctx.textAlign = "left";
  ctx.fillText(`⚡ 加速 ${Math.ceil(speedBoostTicks / 5)}s`, 10, 20);
}

function draw() {
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  drawGrid();
  drawObstacles();

  snake.forEach((part, index) => {
    const isHead = index === snake.length - 1;
    const headColor = speedBoostTicks > 0 ? "#74c0fc" : "#3dd68c";
    drawRoundedCell(part.x, part.y, isHead ? headColor : "#2ba86a", isHead ? 6 : 4);
  });

  drawFood();
  drawFloatTexts();
  drawSpeedBoostIndicator();
}

function isOpposite(a, b) {
  return a.x + b.x === 0 && a.y + b.y === 0;
}

function setDirection(dir) {
  if (state !== "running" && state !== "paused") return;
  if (isOpposite(dir, direction)) return;
  nextDirection = dir;
}

function wrapPosition(pos) {
  if (config.wrapWalls) {
    return {
      x: (pos.x + gridSize) % gridSize,
      y: (pos.y + gridSize) % gridSize,
    };
  }
  return pos;
}

function hitsObstacle(x, y) {
  return obstacles.some((obs) => obs.x === x && obs.y === y);
}

function handleEat(newHead) {
  const foodInfo = FOOD_TYPES[food.type];
  const now = Date.now();

  if (now - lastEatTime <= config.comboWindowMs) {
    combo = Math.min(combo + 1, 8);
    if (combo > 1) sound.combo();
  } else {
    combo = 1;
  }

  lastEatTime = now;

  const comboBonus = combo > 1 ? (combo - 1) * 5 : 0;
  const totalPoints = foodInfo.points + comboBonus;
  score += totalPoints;

  if (food.type === "golden") sound.golden();
  else if (food.type === "speed") {
    sound.speed();
    speedBoostTicks = 25;
    tickMs = Math.max(config.minTick - 15, tickMs - 8);
  } else {
    sound.eat();
  }

  const bonusLabel = comboBonus > 0 ? ` +${comboBonus}连击` : "";
  addFloatText(`+${totalPoints}${bonusLabel}`, newHead.x, newHead.y, foodInfo.color);

  if (speedBoostTicks <= 0 || food.type !== "speed") {
    tickMs = Math.max(config.minTick, tickMs - config.speedDecrement);
  }

  spawnFood();
  updateStats();
  restartLoop();
}

function step() {
  direction = nextDirection;
  const head = snake[snake.length - 1];
  let newHead = {
    x: head.x + direction.x,
    y: head.y + direction.y,
  };

  if (config.wrapWalls) {
    newHead = wrapPosition(newHead);
  } else {
    const hitWall =
      newHead.x < 0 ||
      newHead.x >= gridSize ||
      newHead.y < 0 ||
      newHead.y >= gridSize;

    if (hitWall) {
      endGame();
      return;
    }
  }

  if (hitsObstacle(newHead.x, newHead.y)) {
    endGame();
    return;
  }

  const hitSelf = snake.some((part) => part.x === newHead.x && part.y === newHead.y);
  if (hitSelf) {
    endGame();
    return;
  }

  snake.push(newHead);

  if (food && newHead.x === food.x && newHead.y === food.y) {
    handleEat(newHead);
  } else {
    snake.shift();
  }

  if (speedBoostTicks > 0) {
    speedBoostTicks -= 1;
    if (speedBoostTicks === 0 && state === "running") {
      tickMs = Math.max(config.minTick, tickMs);
      restartLoop();
    }
  }

  draw();
}

function startLoop() {
  clearInterval(gameLoop);
  gameLoop = setInterval(step, tickMs);
}

function restartLoop() {
  if (state === "running") {
    startLoop();
  }
}

function startGame() {
  sound.unlock();
  resetGame();
  state = "running";
  hideOverlay();
  setButtons();
  sound.start();
  startLoop();
}

function pauseGame() {
  if (state !== "running") return;
  state = "paused";
  clearInterval(gameLoop);
  sound.pause();
  showOverlay("游戏暂停", "按空格键或点击按钮继续", "继续游戏");
  setButtons();
}

function resumeGame() {
  if (state !== "paused") return;
  state = "running";
  hideOverlay();
  setButtons();
  sound.resume();
  startLoop();
}

async function endGame() {
  state = "ended";
  clearInterval(gameLoop);
  sound.gameOver();

  const playerName = getPlayerName();
  localStorage.setItem(PLAYER_NAME_KEY, playerName);

  const result = await submitToLeaderboard(playerName, score, snake.length);
  await updatePersonalBest();

  let extra = "";
  if (result.added && result.rank) {
    sound.rankUp();
    extra = `恭喜 ${playerName} 登上全网榜！当前排名第 ${result.rank} 名`;
  } else if (score > 0 && serverOnline) {
    extra = "本次分数未进入全网 Top 10，继续加油！";
  } else if (!serverOnline) {
    extra = "服务器未连接，成绩未能上传";
  }

  showOverlay(
    "游戏结束",
    `[${config.label}难度] 最终得分：${score}，按 Enter 再来一局`,
    "再来一局",
    extra
  );
  setButtons();
}

function restartGame() {
  startGame();
}

document.addEventListener("keydown", (event) => {
  const key = event.key.toLowerCase();

  if (["arrowup", "arrowdown", "arrowleft", "arrowright", "w", "a", "s", "d", " "].includes(key)) {
    event.preventDefault();
  }

  if (key === "arrowup" || key === "w") setDirection(Direction.up);
  if (key === "arrowdown" || key === "s") setDirection(Direction.down);
  if (key === "arrowleft" || key === "a") setDirection(Direction.left);
  if (key === "arrowright" || key === "d") setDirection(Direction.right);

  if (key === " ") {
    if (state === "running") pauseGame();
    else if (state === "paused") resumeGame();
  }

  if (key === "enter") {
    if (state === "ended" || state === "idle") startGame();
    else if (state === "paused") resumeGame();
  }
});

btnStart.addEventListener("click", () => {
  sound.unlock();
  if (state === "idle" || state === "ended") startGame();
});

btnPause.addEventListener("click", () => {
  if (state === "running") pauseGame();
  else if (state === "paused") resumeGame();
});

btnRestart.addEventListener("click", restartGame);

overlayBtn.addEventListener("click", () => {
  if (state === "paused") resumeGame();
  else if (state === "ended" || state === "idle") startGame();
  else hideOverlay();
});

btnSound.addEventListener("click", () => {
  sound.enabled = !sound.enabled;
});

btnRefreshBoard.addEventListener("click", () => {
  fetchLeaderboard();
  updatePersonalBest();
});

playerNameInput.addEventListener("input", () => {
  localStorage.setItem(PLAYER_NAME_KEY, playerNameInput.value.trim());
  updatePersonalBest();
  renderLeaderboard();
});

playerNameInput.addEventListener("blur", () => {
  if (!playerNameInput.value.trim()) {
    playerNameInput.value = DEFAULT_NAME;
  }
  localStorage.setItem(PLAYER_NAME_KEY, getPlayerName());
  updatePersonalBest();
  renderLeaderboard();
});

difficultyInputs.forEach((input) => {
  input.addEventListener("change", () => {
    if (input.checked) {
      applyDifficulty(input.value);
      if (state === "idle" || state === "ended") {
        resetGame();
      }
    }
  });
});

document.querySelectorAll(".dpad-btn").forEach((button) => {
  button.addEventListener("click", () => {
    sound.unlock();
    const dir = button.dataset.dir;
    if (dir === "up") setDirection(Direction.up);
    if (dir === "down") setDirection(Direction.down);
    if (dir === "left") setDirection(Direction.left);
    if (dir === "right") setDirection(Direction.right);
  });
});

const savedName = localStorage.getItem(PLAYER_NAME_KEY);
playerNameInput.value = savedName || DEFAULT_NAME;
sound.enabled = localStorage.getItem(SOUND_KEY) !== "false";

const savedDifficulty = localStorage.getItem(DIFFICULTY_KEY) || "easy";
difficultyInputs.forEach((input) => {
  input.checked = input.value === savedDifficulty;
});
applyDifficulty(savedDifficulty);

resetGame();
checkServerHealth().then(() => fetchLeaderboard());
setInterval(() => {
  if (document.visibilityState === "visible") fetchLeaderboard();
}, LEADERBOARD_REFRESH_MS);
updatePersonalBest();
showOverlay("准备好了吗？", "选择难度后开始游戏 · 大地图 + 特殊食物 + 连击加分", "开始游戏");
setButtons();
