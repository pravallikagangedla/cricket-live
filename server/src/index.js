import "dotenv/config";
import express from "express";
import cors from "cors";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import rateLimit from "express-rate-limit";
import { createServer } from "node:http";
import { WebSocketServer } from "ws";
import { db, seedMatch } from "./db.js";
import { ballCommentary, moderate } from "./ai.js";

const app = express();
const server = createServer(app);
const PORT = Number(process.env.PORT || 4000);
const SECRET = process.env.JWT_SECRET || "local-development-secret-change-before-deploy";
const MATCH_ID = "demo";
app.use(cors({ origin: process.env.CLIENT_ORIGIN?.split(",") || true }));
app.use(express.json({ limit: "32kb" }));
app.disable("x-powered-by");
seedMatch();

const squads = {
  India: {
    flag: "🇮🇳",
    players: ["Rohit Sharma", "Shubman Gill", "Virat Kohli", "Suryakumar Yadav", "Hardik Pandya", "Rishabh Pant", "Ravindra Jadeja", "Axar Patel", "Kuldeep Yadav", "Jasprit Bumrah", "Arshdeep Singh"],
    bowlers: ["Jasprit Bumrah", "Arshdeep Singh", "Hardik Pandya", "Kuldeep Yadav", "Ravindra Jadeja"]
  },
  Australia: {
    flag: "🇦🇺",
    players: ["Travis Head", "David Warner", "Mitchell Marsh", "Steven Smith", "Glenn Maxwell", "Josh Inglis", "Marcus Stoinis", "Pat Cummins", "Mitchell Starc", "Adam Zampa", "Josh Hazlewood"],
    bowlers: ["Pat Cummins", "Mitchell Starc", "Josh Hazlewood", "Adam Zampa", "Glenn Maxwell"]
  }
};

const subscribers = new Map();
const json = (value) => JSON.stringify(value);
function broadcast(matchId, payload) {
  const sockets = subscribers.get(matchId);
  if (!sockets) return;
  for (const ws of sockets) {
    if (ws.readyState === 1) {
      if (ws.deliver) ws.deliver(payload);
      else ws.send(json(payload));
    }
  }
}
function createToken(user) {
  return jwt.sign({ id: user.id, role: user.role, name: user.name, email: user.email }, SECRET, { expiresIn: "7d" });
}
function authenticate(req, res, next) {
  try {
    const header = req.headers.authorization || "";
    const token = header.match(/^Bearer\s+(.+)$/i)?.[1];
    if (!token) return res.status(401).json({ error: "Authentication required" });
    req.user = jwt.verify(token, SECRET);
    next();
  } catch {
    return res.status(401).json({ error: "Invalid or expired token" });
  }
}
function requireAdmin(req, res, next) {
  if (req.user?.role !== "admin") return res.status(403).json({ error: "Admin access required" });
  next();
}
function requireMatch(req, res, next) {
  if (!db.prepare("SELECT id FROM matches WHERE id = ?").get(req.params.id)) return res.status(404).json({ error: "Match not found" });
  next();
}
function currentCycle(matchId) {
  return db.prepare("SELECT COALESCE(MAX(cycle),1) AS cycle FROM balls WHERE match_id = ?").get(matchId).cycle;
}
function getScore(matchId) {
  const cycle = currentCycle(matchId);
  return db.prepare(`
    SELECT innings, COALESCE(SUM(total),0) AS runs,
      COALESCE(SUM(wicket),0) AS wickets,
      COALESCE(SUM(legal),0) AS legalBalls
    FROM balls WHERE match_id = ? AND cycle = ? GROUP BY innings ORDER BY innings
  `).all(matchId, cycle).map((row) => ({
    cycle,
    innings: row.innings,
    runs: row.runs,
    wickets: row.wickets,
    legalBalls: row.legalBalls,
    overs: `${Math.floor(row.legalBalls / 6)}.${row.legalBalls % 6}`,
    runRate: row.legalBalls ? (row.runs / (row.legalBalls / 6)).toFixed(2) : "0.00"
  }));
}
function runBucket(total) { return total <= 5 ? "0-5" : total <= 10 ? "6-10" : "11+"; }

app.get("/api/health", (_req, res) => res.json({ status: "ok" }));
app.post("/api/auth/signup", async (req, res) => {
  const name = String(req.body?.name || "").trim();
  const email = String(req.body?.email || "").trim().toLowerCase();
  const password = String(req.body?.password || "");
  if (!name || name.length > 60 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || password.length < 8 || password.length > 100) {
    return res.status(400).json({ error: "Enter a name, valid email and password (8–100 characters)" });
  }
  const isAdmin = Boolean(process.env.ADMIN_EMAIL && process.env.ADMIN_PASSWORD && email === process.env.ADMIN_EMAIL.toLowerCase() && password === process.env.ADMIN_PASSWORD);
  try {
    const hash = await bcrypt.hash(password, 12);
    const result = db.prepare("INSERT INTO users(name,email,password,role) VALUES(?,?,?,?)").run(name, email, hash, isAdmin ? "admin" : "fan");
    const user = db.prepare("SELECT id,name,email,role FROM users WHERE id = ?").get(result.lastInsertRowid);
    return res.status(201).json({ token: createToken(user), user });
  } catch (error) {
    if (String(error.code).includes("SQLITE_CONSTRAINT")) return res.status(409).json({ error: "Email is already registered" });
    return res.status(500).json({ error: "Could not create account" });
  }
});
app.post("/api/auth/login", async (req, res) => {
  const email = String(req.body?.email || "").trim().toLowerCase();
  const password = String(req.body?.password || "");
  const row = db.prepare("SELECT * FROM users WHERE email = ?").get(email);
  if (!row || !(await bcrypt.compare(password, row.password))) return res.status(401).json({ error: "Invalid email or password" });
  const user = { id: row.id, name: row.name, email: row.email, role: row.role };
  return res.json({ token: createToken(user), user });
});

app.get("/api/matches", (_req, res) => res.json({ matches: db.prepare("SELECT id,title,team_a,team_b,status,created_at FROM matches ORDER BY created_at DESC").all() }));
app.get("/api/matches/:id/players", requireMatch, (_req, res) => res.json({ squads }));
app.get("/api/matches/:id/balls", requireMatch, (req, res) => {
  const since = Number(req.query.since ?? 0);
  if (!Number.isSafeInteger(since) || since < 0) return res.status(400).json({ error: "since must be a non-negative integer" });
  const balls = db.prepare("SELECT * FROM balls WHERE match_id = ? AND seq > ? ORDER BY seq ASC LIMIT 5000").all(req.params.id, since);
  res.json({ balls });
});
app.get("/api/matches/:id/score", requireMatch, (req, res) => res.json({ innings: getScore(req.params.id) }));

app.post("/api/matches/:id/predictions", authenticate, requireMatch, (req, res) => {
  const { innings, over, bucket } = req.body || {};
  if (!Number.isInteger(innings) || innings < 1 || innings > 2 || !Number.isInteger(over) || over < 0 || over > 19 || !["0-5", "6-10", "11+"].includes(bucket)) {
    return res.status(400).json({ error: "Use innings 1–2, over 0–19 and bucket 0-5, 6-10 or 11+" });
  }
  const cycle = currentCycle(req.params.id);
  const alreadyStarted = db.prepare("SELECT 1 FROM balls WHERE match_id = ? AND cycle = ? AND innings = ? AND over_no = ? LIMIT 1").get(req.params.id, cycle, innings, over);
  if (alreadyStarted) return res.status(409).json({ error: "This over has started; predictions are locked" });
  try {
    db.prepare("INSERT INTO predictions(user_id,match_id,cycle,innings,over_no,bucket) VALUES(?,?,?,?,?,?)").run(req.user.id, req.params.id, cycle, innings, over, bucket);
    return res.status(201).json({ ok: true, cycle, innings, over, bucket });
  } catch {
    return res.status(409).json({ error: "You already predicted for this over" });
  }
});
app.get("/api/matches/:id/leaderboard", requireMatch, (req, res) => {
  const leaderboard = db.prepare(`SELECT u.name, SUM(p.points) AS points, COUNT(*) AS predictions
    FROM predictions p JOIN users u ON u.id = p.user_id
    WHERE p.match_id = ? GROUP BY u.id ORDER BY points DESC, predictions DESC, u.name ASC LIMIT 100`).all(req.params.id);
  res.json({ leaderboard });
});

const chatRateLimit = rateLimit({
  windowMs: 10_000,
  limit: 5,
  keyGenerator: (req) => `user-${req.user.id}`,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  message: { error: "Chat limit reached: maximum 5 messages per 10 seconds" }
});
app.get("/api/matches/:id/chat", requireMatch, (_req, res) => {
  const chats = db.prepare("SELECT id,name,text,created_at FROM chats WHERE match_id = ? ORDER BY id DESC LIMIT 60").all(_req.params.id).reverse();
  res.json({ chats });
});
app.post("/api/matches/:id/chat", authenticate, requireMatch, chatRateLimit, async (req, res) => {
  const text = String(req.body?.text || "").trim();
  if (!text || text.length > 300) return res.status(400).json({ error: "Message must contain 1–300 characters" });
  if (!(await moderate(text))) return res.status(422).json({ error: "Message blocked by chat moderation" });
  const result = db.prepare("INSERT INTO chats(match_id,user_id,name,text) VALUES(?,?,?,?)").run(req.params.id, req.user.id, req.user.name, text);
  const chat = db.prepare("SELECT id,name,text,created_at FROM chats WHERE id = ?").get(result.lastInsertRowid);
  broadcast(req.params.id, { type: "chat", chat });
  res.status(201).json({ chat });
});

app.post("/api/matches/:id/ask", authenticate, requireMatch, (req, res) => {
  const question = String(req.body?.question || "").trim().toLowerCase();
  if (!question || question.length > 300) return res.status(400).json({ error: "Question must contain 1–300 characters" });
  const cycle = currentCycle(req.params.id);
  const totals = getScore(req.params.id);
  const topScorers = db.prepare(`SELECT batter, SUM(runs) AS runs FROM balls WHERE match_id = ? AND cycle = ? GROUP BY batter ORDER BY runs DESC, batter ASC`).all(req.params.id, cycle);
  let answer = "I can only answer questions supported by the stored demo match data. Try asking who the top scorer is, the score, or the number of wickets.";
  if (/top scorer|most runs|highest scorer|who scored most/.test(question)) {
    answer = topScorers.length ? `${topScorers[0].batter} is the top scorer in the recorded data with ${topScorers[0].runs} batter runs.` : "No batting data has been recorded yet.";
  } else if (/total runs|current score|score now|what is the score/.test(question)) {
    answer = totals.length ? totals.map((item) => `Innings ${item.innings}: ${item.runs}/${item.wickets} in ${item.overs} overs (run rate ${item.runRate}).`).join(" ") : "No score data has been recorded yet.";
  } else if (/wicket|outs/.test(question)) {
    answer = totals.length ? `The recorded total is ${totals.reduce((sum, item) => sum + item.wickets, 0)} wickets across ${totals.length} innings.` : "No wicket data has been recorded yet.";
  } else if (/which bowler|bowling figures|bowler.*wicket/.test(question)) {
    const bowler = db.prepare("SELECT bowler, SUM(wicket) AS wickets FROM balls WHERE match_id = ? AND cycle = ? GROUP BY bowler ORDER BY wickets DESC, bowler ASC LIMIT 1").get(req.params.id, cycle);
    answer = bowler ? `${bowler.bowler} has the most recorded wickets with ${bowler.wickets}.` : "No bowling data has been recorded yet.";
  }
  res.json({ answer });
});

// One process owns the demo simulator. A multi-instance deployment must elect one
// simulator leader and use Redis pub/sub for cross-instance fan-out.
const simulation = { cycle: 1, innings: 1, over: 0, legalBalls: 0, wickets: 0, batterIndex: 0, deliveryNo: 0 };
function scoreCompletedOver(matchId, cycle, innings, overNo) {
  const total = db.prepare("SELECT COALESCE(SUM(total),0) AS runs FROM balls WHERE match_id = ? AND cycle = ? AND innings = ? AND over_no = ?").get(matchId, cycle, innings, overNo).runs;
  const actual = runBucket(total);
  const rank = { "0-5": 0, "6-10": 1, "11+": 2 };
  const predictions = db.prepare("SELECT id,bucket FROM predictions WHERE match_id = ? AND cycle = ? AND innings = ? AND over_no = ? AND scored = 0").all(matchId, cycle, innings, overNo);
  const update = db.prepare("UPDATE predictions SET points = ?, scored = 1 WHERE id = ?");
  for (const prediction of predictions) {
    const distance = Math.abs(rank[prediction.bucket] - rank[actual]);
    update.run(distance === 0 ? 10 : distance === 1 ? 3 : 0, prediction.id);
  }
  const leaderboard = db.prepare(`SELECT u.name, SUM(p.points) AS points FROM predictions p
    JOIN users u ON u.id = p.user_id WHERE p.match_id = ? GROUP BY u.id
    ORDER BY points DESC, u.name ASC LIMIT 100`).all(matchId);
  broadcast(matchId, { type: "leaderboard", leaderboard });
}
function resetInnings(nextInnings) {
  simulation.innings = nextInnings;
  simulation.over = 0;
  simulation.legalBalls = 0;
  simulation.wickets = 0;
  simulation.batterIndex = 0;
  simulation.deliveryNo = 0;
}

// Resume from the last persisted delivery after a server restart.
function resumeSimulation() {
  const cycle = currentCycle(MATCH_ID);
  const last = db.prepare("SELECT * FROM balls WHERE match_id = ? AND cycle = ? ORDER BY seq DESC LIMIT 1").get(MATCH_ID, cycle);
  if (!last) return;
  const inningsStats = db.prepare("SELECT COALESCE(SUM(wicket),0) AS wickets FROM balls WHERE match_id = ? AND cycle = ? AND innings = ?").get(MATCH_ID, cycle, last.innings);
  const overStats = db.prepare("SELECT COALESCE(SUM(legal),0) AS legalBalls FROM balls WHERE match_id = ? AND cycle = ? AND innings = ? AND over_no = ?").get(MATCH_ID, cycle, last.innings, last.over_no);
  simulation.cycle = cycle;
  simulation.wickets = inningsStats.wickets;
  simulation.batterIndex = Math.min(simulation.wickets, 10);
  const inningsComplete = simulation.wickets >= 10 || (last.over_no === 19 && overStats.legalBalls >= 6);
  if (inningsComplete) {
    if (last.innings === 1) resetInnings(2);
    else { simulation.cycle = cycle + 1; resetInnings(1); }
    return;
  }
  simulation.innings = last.innings;
  simulation.over = last.over_no;
  simulation.legalBalls = overStats.legalBalls;
  if (simulation.legalBalls >= 6) {
    simulation.over += 1;
    simulation.legalBalls = 0;
  }
}

function simulateBall(matchId = MATCH_ID) {
  const cycle = simulation.cycle;
  const innings = simulation.innings;
  const overNo = simulation.over;
  const battingTeam = innings === 1 ? "India" : "Australia";
  const bowlingTeam = innings === 1 ? "Australia" : "India";
  const batter = squads[battingTeam].players[simulation.batterIndex % squads[battingTeam].players.length];
  const bowler = squads[bowlingTeam].bowlers[overNo % squads[bowlingTeam].bowlers.length];
  const legal = Math.random() >= 0.07 ? 1 : 0;
  const wicket = Math.random() < 0.045 ? 1 : 0;
  const batRuns = wicket ? 0 : [0, 0, 1, 1, 1, 2, 2, 3, 4, 4, 6][Math.floor(Math.random() * 11)];
  const extras = legal ? 0 : 1; // Simplified wide/no-ball: one extra, not a legal ball.
  const total = batRuns + extras;
  const ballNo = simulation.legalBalls + (legal ? 1 : 0);
  const result = db.prepare(`INSERT INTO balls(match_id,cycle,innings,over_no,ball_no,batter,bowler,runs,extras,total,wicket,legal)
    VALUES(?,?,?,?,?,?,?,?,?,?,?,?)`).run(matchId, cycle, innings, overNo, ballNo || 1, batter, bowler, batRuns, extras, total, wicket, legal);
  const ball = { seq: Number(result.lastInsertRowid), match_id: matchId, cycle, innings, over_no: overNo, ball_no: ballNo || 1, batter, bowler, runs: batRuns, extras, total, wicket, legal, commentary: "" };

  simulation.deliveryNo += 1;
  if (legal) simulation.legalBalls += 1;
  if (wicket) { simulation.wickets += 1; simulation.batterIndex += 1; }
  const overEnded = simulation.legalBalls === 6;
  if (overEnded) {
    scoreCompletedOver(matchId, cycle, innings, overNo);
    simulation.over += 1;
    simulation.legalBalls = 0;
  }
  const inningsEnded = simulation.wickets >= 10 || simulation.over >= 20;
  if (inningsEnded && !overEnded) scoreCompletedOver(matchId, cycle, innings, overNo);
  if (inningsEnded) {
    if (innings === 1) resetInnings(2);
    else { simulation.cycle += 1; resetInnings(1); } // Keep the full history while starting a fresh scorecard cycle.
  }

  // Fan out immediately. AI work runs asynchronously and cannot delay the ball.
  broadcast(matchId, { type: "ball", ...ball });
  ballCommentary(ball).then((commentary) => {
    db.prepare("UPDATE balls SET commentary = ? WHERE seq = ?").run(commentary, ball.seq);
    broadcast(matchId, { type: "commentary", seq: ball.seq, commentary });
  }).catch(() => {});
  return ball;
}

app.post("/api/matches/:id/simulate", authenticate, requireAdmin, requireMatch, (req, res) => {
  res.json({ ball: simulateBall(req.params.id) });
});

const wss = new WebSocketServer({ noServer: true, perMessageDeflate: false, maxPayload: 16 * 1024 });
server.on("upgrade", (req, socket, head) => {
  const url = new URL(req.url, "http://localhost");
  if (url.pathname !== "/ws") { socket.destroy(); return; }
  wss.handleUpgrade(req, socket, head, (ws) => wss.emit("connection", ws, req));
});
wss.on("connection", (ws, req) => {
  const url = new URL(req.url, "http://localhost");
  const matchId = url.searchParams.get("matchId") || MATCH_ID;
  const since = Number(url.searchParams.get("since") || 0);
  if (!Number.isSafeInteger(since) || since < 0 || !db.prepare("SELECT id FROM matches WHERE id = ?").get(matchId)) {
    ws.close(1008, "Invalid match or sequence"); return;
  }
  if (!subscribers.has(matchId)) subscribers.set(matchId, new Set());
  const set = subscribers.get(matchId);
  set.add(ws); // Subscribe before replay so no live delivery can be missed.
  let replaying = true;
  const pending = [];
  ws.deliver = (payload) => {
    if (payload.type === "ball" && replaying) pending.push(payload);
    else if (ws.readyState === 1) ws.send(json(payload));
  };
  const missed = db.prepare("SELECT * FROM balls WHERE match_id = ? AND seq > ? ORDER BY seq ASC").all(matchId, since);
  for (const ball of missed) {
    if (ws.readyState !== 1) break;
    ws.send(json({ type: "ball", ...ball }));
  }
  replaying = false;
  pending.sort((a, b) => a.seq - b.seq).forEach((payload) => { if (ws.readyState === 1) ws.send(json(payload)); });
  ws.on("close", () => {
    set.delete(ws);
    if (set.size === 0) subscribers.delete(matchId);
  });
  ws.on("error", () => ws.close());
});

resumeSimulation();

const interval = Math.max(1000, Number(process.env.BALL_INTERVAL_MS || 2500));
const simulator = setInterval(() => simulateBall(MATCH_ID), interval);
simulator.unref?.();
server.listen(PORT, () => console.log(`Krikbuzz API + WebSocket listening on http://localhost:${PORT}`));
