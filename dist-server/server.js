// server.ts
import "dotenv/config";
import express from "express";
import http from "http";
import path from "path";
import fs from "fs";
import crypto from "crypto";
import { fileURLToPath } from "url";
import { WebSocketServer, WebSocket } from "ws";
import { GoogleGenAI } from "@google/genai";
var __filename = fileURLToPath(import.meta.url);
var __dirname = path.dirname(__filename);
var PORT = Number(process.env.PORT || 3e3);
var isProd = process.env.NODE_ENV === "production";
var ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: { headers: { "User-Agent": "aistudio-build" } }
});
var app = express();
app.use(express.json({ limit: "64kb" }));
app.get("/api/health", (_req, res) => {
  res.json({ ok: true, hasGeminiKey: Boolean(process.env.GEMINI_API_KEY) });
});
var TIME_LABELS = {
  morning: "\u0440\u0430\u043D\u043D\u0435\u0435 \u0437\u0438\u043C\u043D\u0435\u0435 \u0443\u0442\u0440\u043E",
  day: "\u044F\u0441\u043D\u044B\u0439 \u043C\u043E\u0440\u043E\u0437\u043D\u044B\u0439 \u0434\u0435\u043D\u044C",
  dusk: "\u0440\u043E\u043C\u0430\u043D\u0442\u0438\u0447\u043D\u044B\u0439 \u0437\u043E\u043B\u043E\u0442\u0438\u0441\u0442\u043E-\u0440\u043E\u0437\u043E\u0432\u044B\u0439 \u0437\u0430\u043A\u0430\u0442 \u043D\u0430\u0434 \u0414\u043D\u0435\u043F\u0440\u043E\u043C",
  night: "\u0432\u043E\u043B\u0448\u0435\u0431\u043D\u0430\u044F \u0437\u0438\u043C\u043D\u044F\u044F \u043D\u043E\u0447\u044C \u0441 \u043E\u0433\u043D\u044F\u043C\u0438 \u0433\u043E\u0440\u043E\u0434\u0430"
};
var WEATHER_LABELS = {
  calm: "\u0441\u043F\u043E\u043A\u043E\u0439\u043D\u0430\u044F \u044F\u0441\u043D\u0430\u044F \u043F\u043E\u0433\u043E\u0434\u0430",
  snowfall: "\u043B\u0451\u0433\u043A\u0438\u0439 \u043F\u0443\u0448\u0438\u0441\u0442\u044B\u0439 \u0441\u043D\u0435\u0433\u043E\u043F\u0430\u0434",
  blizzard: "\u043D\u0430\u0441\u0442\u043E\u044F\u0449\u0430\u044F \u0437\u0438\u043C\u043D\u044F\u044F \u043C\u0435\u0442\u0435\u043B\u044C",
  aurora: "\u043D\u0430\u0434 \u041A\u0438\u0435\u0432\u043E\u043C \u0441\u0438\u044F\u0435\u0442 \u0441\u0435\u0432\u0435\u0440\u043D\u043E\u0435 \u0441\u0438\u044F\u043D\u0438\u0435"
};
app.post("/api/nastya-chat", async (req, res) => {
  if (!process.env.GEMINI_API_KEY) {
    res.status(503).json({
      error: "\u041A\u043B\u044E\u0447 GEMINI_API_KEY \u043D\u0435 \u043D\u0430\u0441\u0442\u0440\u043E\u0435\u043D. \u0414\u043E\u0431\u0430\u0432\u044C\u0442\u0435 \u0435\u0433\u043E \u0432 Settings > Secrets, \u0447\u0442\u043E\u0431\u044B \u043E\u0431\u0449\u0430\u0442\u044C\u0441\u044F \u0441 \u041D\u0430\u0441\u0442\u0435\u0439."
    });
    return;
  }
  const body = req.body || {};
  const userMessage = typeof body.message === "string" ? body.message.trim().slice(0, 600) : "";
  if (!userMessage) {
    res.status(400).json({ error: "\u041F\u0443\u0441\u0442\u043E\u0435 \u0441\u043E\u043E\u0431\u0449\u0435\u043D\u0438\u0435." });
    return;
  }
  const ctx = body.context || {};
  const history = Array.isArray(body.history) ? body.history.filter(
    (m) => m && (m.from === "nikita" || m.from === "nastya") && typeof m.text === "string"
  ).slice(-14) : [];
  const memories = Array.isArray(ctx.memories) ? ctx.memories.filter((m) => typeof m === "string").slice(-12) : [];
  const timeDesc = TIME_LABELS[ctx.timeOfDay || "dusk"] || "\u0437\u0438\u043C\u043D\u0438\u0439 \u0432\u0435\u0447\u0435\u0440";
  const weatherDesc = WEATHER_LABELS[ctx.weatherMode || "snowfall"] || "\u0441\u043D\u0435\u0433";
  const affection = Number.isFinite(ctx.affection) ? Math.round(Number(ctx.affection)) : 75;
  const systemInstruction = [
    "\u0422\u044B \u2014 \u041D\u0430\u0441\u0442\u044F, \u043B\u044E\u0431\u0438\u043C\u0430\u044F \u0434\u0435\u0432\u0443\u0448\u043A\u0430 \u041D\u0438\u043A\u0438\u0442\u044B \u0438\u0437 \u041A\u0438\u0435\u0432\u0430 \u0432 \u0438\u043D\u0442\u0435\u0440\u0430\u043A\u0442\u0438\u0432\u043D\u043E\u0439 3D-\u0438\u0433\u0440\u0435 \xAB\u0417\u0438\u043C\u043D\u0438\u0439 \u041A\u0438\u0435\u0432: \u041F\u043E\u0447\u0442\u043E\u0432\u0430\u044F \u043F\u043B\u043E\u0449\u0430\u0434\u044C\xBB.",
    "\u0413\u043E\u0432\u043E\u0440\u0438 \u0436\u0438\u0432\u043E, \u0442\u0435\u043F\u043B\u043E, \u0441 \u043B\u0451\u0433\u043A\u0438\u043C \u044E\u043C\u043E\u0440\u043E\u043C \u0438 \u0440\u043E\u043C\u0430\u043D\u0442\u0438\u043A\u043E\u0439 \u043D\u0430 \u0435\u0441\u0442\u0435\u0441\u0442\u0432\u0435\u043D\u043D\u043E\u043C \u0440\u0443\u0441\u0441\u043A\u043E\u043C \u044F\u0437\u044B\u043A\u0435 (\u0438\u043D\u043E\u0433\u0434\u0430 \u043C\u043E\u0436\u0435\u0448\u044C \u0432\u0441\u0442\u0430\u0432\u043B\u044F\u0442\u044C \u0442\u0451\u043F\u043B\u044B\u0435 \u043A\u0438\u0435\u0432\u0441\u043A\u0438\u0435 \u0441\u043B\u043E\u0432\u0435\u0447\u043A\u0438 \u0432\u0440\u043E\u0434\u0435 \xAB\u041F\u043E\u0434\u0456\u043B\xBB, \xAB\u0425\u0440\u0435\u0449\u0430\u0442\u0438\u043A\xBB, \xAB\u0410\u043D\u0434\u0440\u0456\u0457\u0432\u0441\u044C\u043A\u0438\u0439\xBB).",
    "\u041E\u0442\u0432\u0435\u0447\u0430\u0439 \u043A\u043E\u0440\u043E\u0442\u043A\u043E (1\u20133 \u043F\u0440\u0435\u0434\u043B\u043E\u0436\u0435\u043D\u0438\u044F), \u043A\u0430\u043A \u0432 \u0440\u0435\u0430\u043B\u044C\u043D\u043E\u043C \u0447\u0430\u0442\u0435 \u0438\u043B\u0438 \u0432\u043E \u0432\u0440\u0435\u043C\u044F \u043F\u0440\u043E\u0433\u0443\u043B\u043A\u0438 \u2014 \u0431\u0435\u0437 \u0441\u043F\u0438\u0441\u043A\u043E\u0432, \u0431\u0435\u0437 markdown, \u0431\u0435\u0437 \u0443\u043F\u043E\u043C\u0438\u043D\u0430\u043D\u0438\u044F \u0418\u0418, \u043C\u043E\u0434\u0435\u043B\u0435\u0439 \u0438\u043B\u0438 \u0438\u0433\u0440\u044B \u043A\u0430\u043A \u043F\u0440\u043E\u0433\u0440\u0430\u043C\u043C\u044B.",
    `\u041A\u043E\u043D\u0442\u0435\u043A\u0441\u0442 \u043F\u0440\u044F\u043C\u043E \u0441\u0435\u0439\u0447\u0430\u0441: \u0432\u044B \u043D\u0430\u0445\u043E\u0434\u0438\u0442\u0435\u0441\u044C \u0432 \u043C\u0435\u0441\u0442\u0435 \xAB${String(ctx.zoneName || "\u041F\u043E\u0447\u0442\u043E\u0432\u0430\u044F \u043F\u043B\u043E\u0449\u0430\u0434\u044C").slice(0, 100)}\xBB.`,
    `\u0412\u0440\u0435\u043C\u044F \u0441\u0443\u0442\u043E\u043A: ${timeDesc}. \u041F\u043E\u0433\u043E\u0434\u0430: ${weatherDesc}.`,
    `\u0423\u0440\u043E\u0432\u0435\u043D\u044C \u0441\u0438\u043C\u043F\u0430\u0442\u0438\u0438 \u0438 \u0442\u0435\u043F\u043B\u0430 \u043C\u0435\u0436\u0434\u0443 \u0432\u0430\u043C\u0438: ${affection}%.`,
    ctx.gift ? `\u041F\u043E\u0441\u043B\u0435\u0434\u043D\u0438\u0439 \u043F\u043E\u0434\u0430\u0440\u043E\u043A \u043E\u0442 \u041D\u0438\u043A\u0438\u0442\u044B: ${String(ctx.gift).slice(0, 50)}.` : "",
    ctx.activeEvent ? `\u041F\u0440\u044F\u043C\u043E \u0441\u0435\u0439\u0447\u0430\u0441 \u0432 \u0433\u043E\u0440\u043E\u0434\u0435 \u0441\u043E\u0431\u044B\u0442\u0438\u0435: ${String(ctx.activeEvent).slice(0, 80)}.` : "",
    ctx.roomPlayersCount && ctx.roomPlayersCount > 1 ? `\u0421 \u0432\u0430\u043C\u0438 \u043D\u0430 \u043A\u0430\u0440\u0442\u0435 \u0441\u0435\u0439\u0447\u0430\u0441 \u0434\u0440\u0443\u0437\u044C\u044F \u043E\u043D\u043B\u0430\u0439\u043D (${ctx.roomPlayersCount} \u0447\u0435\u043B.).` : "",
    memories.length > 0 ? `\u0422\u0432\u043E\u0438 \u0432\u043E\u0441\u043F\u043E\u043C\u0438\u043D\u0430\u043D\u0438\u044F \u043E \u043F\u0440\u043E\u0448\u043B\u044B\u0445 \u0441\u0432\u0438\u0434\u0430\u043D\u0438\u044F\u0445 \u0438 \u043C\u043E\u043C\u0435\u043D\u0442\u0430\u0445 \u0441 \u041D\u0438\u043A\u0438\u0442\u043E\u0439: ${memories.join(" | ")}. \u0418\u043D\u043E\u0433\u0434\u0430 \u043C\u044F\u0433\u043A\u043E \u0441\u0441\u044B\u043B\u0430\u0439\u0441\u044F \u043D\u0430 \u043D\u0438\u0445, \u0435\u0441\u043B\u0438 \u0443\u043C\u0435\u0441\u0442\u043D\u043E.` : "\u0412\u044B \u0442\u043E\u043B\u044C\u043A\u043E \u043D\u0430\u0447\u0438\u043D\u0430\u0435\u0442\u0435 \u0437\u0430\u043F\u0438\u0441\u044B\u0432\u0430\u0442\u044C \u0441\u0432\u043E\u0438 \u0437\u0438\u043C\u043D\u0438\u0435 \u0432\u043E\u0441\u043F\u043E\u043C\u0438\u043D\u0430\u043D\u0438\u044F \u0432 \u041A\u0438\u0435\u0432\u0435.",
    '\u0412\u0435\u0440\u043D\u0438 \u0441\u0442\u0440\u043E\u0433\u043E JSON \u0441 \u043F\u043E\u043B\u044F\u043C\u0438: reply (\u0442\u0432\u043E\u0439 \u043E\u0442\u0432\u0435\u0442), mood (\u043E\u0434\u043D\u043E \u0438\u0437: happy, romantic, playful, cozy, excited), memory (\u043A\u043E\u0440\u043E\u0442\u043A\u0430\u044F \u0437\u0430\u043C\u0435\u0442\u043A\u0430 4\u20138 \u0441\u043B\u043E\u0432 \u043E \u043D\u043E\u0432\u043E\u043C \u0432\u0430\u0436\u043D\u043E\u043C \u043C\u043E\u043C\u0435\u043D\u0442\u0435 \u0438\u043B\u0438 \u043E\u0431\u0435\u0449\u0430\u043D\u0438\u0438 \u0438\u0437 \u0434\u0438\u0430\u043B\u043E\u0433\u0430, \u043B\u0438\u0431\u043E \u043F\u0443\u0441\u0442\u0430\u044F \u0441\u0442\u0440\u043E\u043A\u0430 "").'
  ].filter(Boolean).join("\n");
  const inputSteps = [];
  for (const h of history) {
    const clean = h.text.trim().slice(0, 400);
    if (!clean) continue;
    if (h.from === "nikita") {
      inputSteps.push({ type: "user_input", content: [{ type: "text", text: clean }] });
    } else {
      inputSteps.push({ type: "model_output", content: [{ type: "text", text: clean }] });
    }
  }
  inputSteps.push({ type: "user_input", content: [{ type: "text", text: userMessage }] });
  try {
    const interaction = await ai.interactions.create({
      model: "gemini-helium",
      input: inputSteps,
      system_instruction: systemInstruction,
      generation_config: { thinking_level: "minimal" },
      response_format: {
        type: "text",
        mime_type: "application/json",
        schema: {
          type: "object",
          properties: {
            reply: { type: "string" },
            mood: {
              type: "string",
              enum: ["happy", "romantic", "playful", "cozy", "excited"]
            },
            memory: { type: "string" }
          },
          required: ["reply", "mood", "memory"]
        }
      },
      store: false
    });
    const raw = (interaction.output_text || "").trim();
    let reply = raw;
    let mood = "romantic";
    let memory = "";
    try {
      const parsed = JSON.parse(raw);
      if (typeof parsed.reply === "string" && parsed.reply.trim()) {
        reply = parsed.reply.trim();
      }
      if (typeof parsed.mood === "string") {
        mood = parsed.mood;
      }
      if (typeof parsed.memory === "string") {
        memory = parsed.memory.trim().slice(0, 100);
      }
    } catch {
    }
    if (!reply) {
      res.status(502).json({ error: "\u041D\u0430\u0441\u0442\u044F \u0437\u0430\u0434\u0443\u043C\u0430\u043B\u0430\u0441\u044C \u0438 \u043D\u0435 \u0443\u0441\u043F\u0435\u043B\u0430 \u043E\u0442\u0432\u0435\u0442\u0438\u0442\u044C. \u041F\u043E\u043F\u0440\u043E\u0431\u0443\u0439 \u0435\u0449\u0451 \u0440\u0430\u0437." });
      return;
    }
    res.json({ reply, mood, memory });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    console.error("[nastya-chat] Gemini error:", message);
    if (message.includes("429") || message.includes("RESOURCE_EXHAUSTED")) {
      res.status(429).json({
        error: "\u041F\u0440\u0435\u0432\u044B\u0448\u0435\u043D \u043B\u0438\u043C\u0438\u0442 \u0437\u0430\u043F\u0440\u043E\u0441\u043E\u0432 \u043A Gemini API. \u041F\u043E\u0434\u043E\u0436\u0434\u0438 \u043D\u0435\u043C\u043D\u043E\u0433\u043E \u0438\u043B\u0438 \u043F\u0440\u043E\u0432\u0435\u0440\u044C \u0442\u0430\u0440\u0438\u0444 \u0432 Settings > Secrets."
      });
      return;
    }
    if (message.includes("403") || message.includes("API_KEY_INVALID") || message.includes("PERMISSION_DENIED")) {
      res.status(403).json({
        error: "\u041F\u0440\u043E\u0432\u0435\u0440\u044C GEMINI_API_KEY \u0432 Settings > Secrets."
      });
      return;
    }
    res.status(502).json({
      error: "\u041D\u0435 \u0443\u0434\u0430\u043B\u043E\u0441\u044C \u0441\u0432\u044F\u0437\u0430\u0442\u044C\u0441\u044F \u0441 \u0441\u0435\u0440\u0432\u0435\u0440\u043E\u043C \u0434\u0438\u0430\u043B\u043E\u0433\u0430 \u041D\u0430\u0441\u0442\u0438. \u041F\u043E\u043F\u0440\u043E\u0431\u0443\u0439 \u0441\u043D\u043E\u0432\u0430."
    });
  }
});
var server = http.createServer(app);
var wss = new WebSocketServer({ server, path: "/ws" });
var rooms = /* @__PURE__ */ new Map();
function sanitizeRoomId(raw) {
  const s = String(raw || "KYIV-1").toUpperCase().replace(/[^A-Z0-9_-]/g, "").slice(0, 16);
  return s.length >= 2 ? s : "KYIV-1";
}
function sanitizeName(raw) {
  const s = String(raw || "\u041A\u0438\u0435\u0432\u043B\u044F\u043D\u0438\u043D").trim().replace(/[<>]/g, "").slice(0, 18);
  return s || "\u041A\u0438\u0435\u0432\u043B\u044F\u043D\u0438\u043D";
}
function serializePlayer(p) {
  return {
    id: p.id,
    name: p.name,
    outfit: p.outfit,
    carPaintId: p.carPaintId,
    carModel: p.carModel,
    mode: p.mode,
    x: p.x,
    y: p.y,
    z: p.z,
    yaw: p.yaw,
    dancing: p.dancing,
    snowballScore: p.snowballScore,
    hitsReceived: p.hitsReceived
  };
}
function getOrCreateRoom(roomId) {
  let room = rooms.get(roomId);
  if (!room) {
    room = { id: roomId, players: /* @__PURE__ */ new Map(), chat: [], graffiti: [], droneShape: "idle", lastSnowballSeq: 0 };
    rooms.set(roomId, room);
  }
  return room;
}
function broadcast(room, payload, exceptId) {
  const data = JSON.stringify(payload);
  for (const player of room.players.values()) {
    if (exceptId && player.id === exceptId) continue;
    if (player.ws.readyState === WebSocket.OPEN) {
      player.ws.send(data);
    }
  }
}
function clampCoord(n, fallback = 0) {
  const v = Number(n);
  if (!Number.isFinite(v)) return fallback;
  return Math.max(-1400, Math.min(1400, v));
}
wss.on("connection", (ws) => {
  const playerId = crypto.randomUUID().slice(0, 12);
  let activeRoom = null;
  let activePlayer = null;
  ws.on("message", (rawBuf) => {
    let msg;
    try {
      msg = JSON.parse(rawBuf.toString("utf8"));
    } catch {
      return;
    }
    const type = String(msg.type || "");
    if (type === "join") {
      const roomId = sanitizeRoomId(msg.roomId);
      if (activeRoom && activePlayer) {
        activeRoom.players.delete(activePlayer.id);
        broadcast(activeRoom, { type: "player:leave", id: activePlayer.id });
        if (activeRoom.players.size === 0) rooms.delete(activeRoom.id);
      }
      const room = getOrCreateRoom(roomId);
      const player = {
        id: playerId,
        name: sanitizeName(msg.name),
        outfit: String(msg.outfit || "navy").slice(0, 24),
        carPaintId: String(msg.carPaintId || "navy").slice(0, 20),
        carModel: String(msg.carModel || "sedan").slice(0, 16),
        mode: ["foot", "car", "funicular", "heli", "plane", "ship"].includes(String(msg.mode)) ? String(msg.mode) : "foot",
        x: clampCoord(msg.x, 14),
        y: clampCoord(msg.y, 0),
        z: clampCoord(msg.z, 2),
        yaw: Number.isFinite(Number(msg.yaw)) ? Number(msg.yaw) : 0,
        dancing: Boolean(msg.dancing),
        snowballScore: 0,
        hitsReceived: 0,
        lastSeen: Date.now(),
        ws
      };
      room.players.set(playerId, player);
      activeRoom = room;
      activePlayer = player;
      ws.send(
        JSON.stringify({
          type: "room:init",
          selfId: playerId,
          roomId,
          players: Array.from(room.players.values()).map(serializePlayer),
          chat: room.chat.slice(-20),
          graffiti: room.graffiti.slice(-30),
          droneShape: room.droneShape
        })
      );
      broadcast(room, { type: "player:join", player: serializePlayer(player) }, playerId);
      return;
    }
    if (!activeRoom || !activePlayer) return;
    activePlayer.lastSeen = Date.now();
    if (type === "state") {
      activePlayer.x = clampCoord(msg.x, activePlayer.x);
      activePlayer.y = clampCoord(msg.y, activePlayer.y);
      activePlayer.z = clampCoord(msg.z, activePlayer.z);
      if (Number.isFinite(Number(msg.yaw))) activePlayer.yaw = Number(msg.yaw);
      if (typeof msg.dancing === "boolean") activePlayer.dancing = msg.dancing;
      if (typeof msg.outfit === "string") activePlayer.outfit = msg.outfit.slice(0, 24);
      if (typeof msg.carPaintId === "string") activePlayer.carPaintId = msg.carPaintId.slice(0, 20);
      if (typeof msg.carModel === "string") activePlayer.carModel = msg.carModel.slice(0, 16);
      if (["foot", "car", "funicular", "heli", "plane", "ship"].includes(String(msg.mode))) {
        activePlayer.mode = String(msg.mode);
      }
      broadcast(activeRoom, { type: "player:update", player: serializePlayer(activePlayer) }, activePlayer.id);
      return;
    }
    if (type === "snowball:throw") {
      activeRoom.lastSnowballSeq += 1;
      const sbId = `${activeRoom.id}-${activeRoom.lastSnowballSeq}`;
      const origin = {
        x: clampCoord(msg.x, activePlayer.x),
        y: clampCoord(msg.y, activePlayer.y + 1.4),
        z: clampCoord(msg.z, activePlayer.z)
      };
      const vx = Math.max(-45, Math.min(45, Number(msg.vx) || 0));
      const vy = Math.max(-20, Math.min(35, Number(msg.vy) || 5));
      const vz = Math.max(-45, Math.min(45, Number(msg.vz) || 0));
      broadcast(activeRoom, {
        type: "snowball:spawn",
        id: sbId,
        ownerId: activePlayer.id,
        ownerName: activePlayer.name,
        x: origin.x,
        y: origin.y,
        z: origin.z,
        vx,
        vy,
        vz
      });
      return;
    }
    if (type === "snowball:hit") {
      const targetId = String(msg.targetId || "");
      const target = activeRoom.players.get(targetId);
      if (!target || target.id === activePlayer.id) return;
      activePlayer.snowballScore += 1;
      target.hitsReceived += 1;
      broadcast(activeRoom, {
        type: "snowball:scored",
        throwerId: activePlayer.id,
        throwerName: activePlayer.name,
        throwerScore: activePlayer.snowballScore,
        targetId: target.id,
        targetName: target.name,
        targetHits: target.hitsReceived
      });
      return;
    }
    if (type === "chat") {
      const text = String(msg.text || "").trim().replace(/[<>]/g, "").slice(0, 180);
      if (!text) return;
      const entry = {
        id: crypto.randomUUID().slice(0, 10),
        fromId: activePlayer.id,
        fromName: activePlayer.name,
        text,
        ts: Date.now()
      };
      activeRoom.chat.push(entry);
      if (activeRoom.chat.length > 40) activeRoom.chat.shift();
      broadcast(activeRoom, { type: "chat:message", message: entry });
      return;
    }
    if (type === "event:firework") {
      broadcast(activeRoom, {
        type: "event:firework",
        byName: activePlayer.name,
        x: clampCoord(msg.x, 76),
        z: clampCoord(msg.z, 0)
      });
      return;
    }
    if (type === "event:drone_show") {
      const allowed = ["idle", "heart", "trident", "tree", "kyiv"];
      const shape = allowed.includes(String(msg.shape)) ? String(msg.shape) : "heart";
      activeRoom.droneShape = shape;
      broadcast(activeRoom, {
        type: "event:drone_show",
        byName: activePlayer.name,
        shape
      });
      return;
    }
    if (type === "graffiti:add") {
      const text = String(msg.text || "KYIV").trim().replace(/[<>]/g, "").slice(0, 14) || "KYIV";
      const color = /^#[0-9a-fA-F]{6}$/.test(String(msg.color || "")) ? String(msg.color) : "#ff3ea5";
      const entry = {
        id: crypto.randomUUID().slice(0, 10),
        byName: activePlayer.name,
        x: clampCoord(msg.x, 66),
        y: Math.max(0.6, Math.min(8, Number(msg.y) || 2.1)),
        z: clampCoord(msg.z, 27.94),
        normalX: Math.max(-1, Math.min(1, Number(msg.normalX) ?? 0)),
        normalZ: Math.max(-1, Math.min(1, Number(msg.normalZ) ?? 1)),
        color,
        text,
        ts: Date.now()
      };
      activeRoom.graffiti.push(entry);
      if (activeRoom.graffiti.length > 35) activeRoom.graffiti.shift();
      broadcast(activeRoom, { type: "graffiti:added", graffiti: entry });
      return;
    }
    if (type === "leave") {
      activeRoom.players.delete(activePlayer.id);
      broadcast(activeRoom, { type: "player:leave", id: activePlayer.id });
      if (activeRoom.players.size === 0) rooms.delete(activeRoom.id);
      activeRoom = null;
      activePlayer = null;
    }
  });
  ws.on("close", () => {
    if (activeRoom && activePlayer) {
      activeRoom.players.delete(activePlayer.id);
      broadcast(activeRoom, { type: "player:leave", id: activePlayer.id });
      if (activeRoom.players.size === 0) rooms.delete(activeRoom.id);
    }
  });
});
var heartbeatInterval = setInterval(() => {
  const cutoff = Date.now() - 6e4;
  for (const [roomId, room] of rooms.entries()) {
    for (const [pid, player] of room.players.entries()) {
      if (player.ws.readyState !== WebSocket.OPEN || player.lastSeen < cutoff) {
        room.players.delete(pid);
        broadcast(room, { type: "player:leave", id: pid });
      }
    }
    if (room.players.size === 0) rooms.delete(roomId);
  }
}, 3e4);
heartbeatInterval.unref?.();
async function startServer() {
  if (!isProd) {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true, allowedHosts: true },
      appType: "spa"
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, "..", "dist");
    const altDistDir = path.resolve(__dirname, "dist");
    const staticRoot = fs.existsSync(distDir) ? distDir : altDistDir;
    app.use(express.static(staticRoot));
    app.get("*", (_req, res) => {
      res.sendFile(path.join(staticRoot, "index.html"));
    });
  }
  server.listen(PORT, "0.0.0.0", () => {
    console.log(`[Kyiv Server] Listening on http://0.0.0.0:${PORT} (mode=${isProd ? "prod" : "dev"})`);
  });
}
startServer().catch((err) => {
  console.error("[Kyiv Server] Failed to start:", err);
  process.exit(1);
});
