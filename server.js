const express = require("express");
const fs = require("fs/promises");
const path = require("path");
const crypto = require("crypto");

const app = express();
const PORT = process.env.PORT || 3000;
const ROOT_DIR = __dirname;
const DATA_DIR = path.join(ROOT_DIR, "data");
const DATA_FILE = path.join(DATA_DIR, "leaderboard.json");
const MAX_LEADERBOARD = 10;
const MAX_NAME_LENGTH = 12;
const MAX_SCORE = 10000;
const RATE_LIMIT_WINDOW_MS = 60_000;
const RATE_LIMIT_MAX = 30;

const rateLimitMap = new Map();

app.use(express.json({ limit: "1kb" }));
app.use(express.static(ROOT_DIR));

function createId() {
  return crypto.randomUUID();
}

function sanitizeName(name) {
  return String(name || "")
    .trim()
    .replace(/\s+/g, " ")
    .slice(0, MAX_NAME_LENGTH);
}

function isValidScore(score) {
  return Number.isInteger(score) && score >= 0 && score <= MAX_SCORE;
}

function isValidLength(length, score) {
  if (!Number.isInteger(length) || length < 3 || length > 400) {
    return false;
  }

  if (length === 3) {
    return score === 0;
  }

  const foodsEaten = length - 3;
  const minScore = foodsEaten * 5;
  const maxScore = foodsEaten * 50;
  return score >= minScore && score <= maxScore;
}

function sortEntries(entries) {
  return [...entries].sort(
    (a, b) => b.score - a.score || new Date(a.date).getTime() - new Date(b.date).getTime()
  );
}

function getTopEntries(entries) {
  return sortEntries(entries).slice(0, MAX_LEADERBOARD);
}

function getClientIp(req) {
  const forwarded = req.headers["x-forwarded-for"];
  if (typeof forwarded === "string" && forwarded.length > 0) {
    return forwarded.split(",")[0].trim();
  }
  return req.socket.remoteAddress || "unknown";
}

function checkRateLimit(ip) {
  const now = Date.now();
  const bucket = rateLimitMap.get(ip) || { count: 0, resetAt: now + RATE_LIMIT_WINDOW_MS };

  if (now > bucket.resetAt) {
    bucket.count = 0;
    bucket.resetAt = now + RATE_LIMIT_WINDOW_MS;
  }

  bucket.count += 1;
  rateLimitMap.set(ip, bucket);
  return bucket.count <= RATE_LIMIT_MAX;
}

async function ensureDataFile() {
  await fs.mkdir(DATA_DIR, { recursive: true });
  try {
    await fs.access(DATA_FILE);
  } catch {
    await fs.writeFile(DATA_FILE, "[]", "utf8");
  }
}

async function readEntries() {
  await ensureDataFile();
  const raw = await fs.readFile(DATA_FILE, "utf8");
  const parsed = JSON.parse(raw);
  return Array.isArray(parsed) ? parsed : [];
}

async function writeEntries(entries) {
  await ensureDataFile();
  await fs.writeFile(DATA_FILE, JSON.stringify(entries, null, 2), "utf8");
}

function qualifiesForTop(score, topEntries) {
  if (score <= 0) return false;
  if (topEntries.length < MAX_LEADERBOARD) return true;
  const lowest = topEntries[topEntries.length - 1]?.score ?? 0;
  return score >= lowest;
}

app.get("/api/health", (_req, res) => {
  res.json({ ok: true });
});

app.get("/api/leaderboard", async (_req, res) => {
  try {
    const entries = await readEntries();
    res.json({ entries: getTopEntries(entries) });
  } catch (error) {
    console.error("GET /api/leaderboard failed:", error);
    res.status(500).json({ error: "读取排行榜失败" });
  }
});

app.get("/api/personal-best", async (req, res) => {
  try {
    const name = sanitizeName(req.query.name);
    if (!name) {
      res.status(400).json({ error: "昵称不能为空" });
      return;
    }

    const entries = await readEntries();
    const best = entries
      .filter((entry) => entry.name === name)
      .reduce((max, entry) => Math.max(max, entry.score), 0);

    res.json({ name, best });
  } catch (error) {
    console.error("GET /api/personal-best failed:", error);
    res.status(500).json({ error: "读取个人最高分失败" });
  }
});

app.post("/api/leaderboard", async (req, res) => {
  try {
    const ip = getClientIp(req);
    if (!checkRateLimit(ip)) {
      res.status(429).json({ error: "提交太频繁，请稍后再试" });
      return;
    }

    const name = sanitizeName(req.body?.name);
    const score = Number(req.body?.score);
    const length = Number(req.body?.length);

    if (!name) {
      res.status(400).json({ error: "昵称不能为空" });
      return;
    }

    if (!isValidScore(score)) {
      res.status(400).json({ error: "得分无效" });
      return;
    }

    if (!isValidLength(length, score)) {
      res.status(400).json({ error: "蛇长度与得分不匹配" });
      return;
    }

    const entries = await readEntries();
    const topBefore = getTopEntries(entries);

    if (!qualifiesForTop(score, topBefore)) {
      res.json({ added: false, rank: null, entries: topBefore });
      return;
    }

    const entry = {
      id: createId(),
      name,
      score,
      length,
      date: new Date().toISOString(),
    };

    entries.push(entry);
    await writeEntries(entries);

    const topAfter = getTopEntries(entries);
    const rank = topAfter.findIndex((item) => item.id === entry.id);

    res.json({
      added: rank >= 0,
      rank: rank >= 0 ? rank + 1 : null,
      entries: topAfter,
    });
  } catch (error) {
    console.error("POST /api/leaderboard failed:", error);
    res.status(500).json({ error: "提交成绩失败" });
  }
});

app.get("*", (_req, res) => {
  res.sendFile(path.join(ROOT_DIR, "index.html"));
});

app.listen(PORT, "0.0.0.0", () => {
  console.log(`贪吃蛇服务已启动: http://0.0.0.0:${PORT}`);
});
