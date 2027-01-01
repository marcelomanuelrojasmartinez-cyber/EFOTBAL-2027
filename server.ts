import 'dotenv/config';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import { GoogleGenAI } from '@google/genai';
import { WebSocket, WebSocketServer } from 'ws';
import { CLUBS, getClubById } from './src/data/clubs';
import { EMPTY_INPUT, MatchSimulation } from './src/game/matchSim';
import type {
  MultiplayerChatMessage,
  MultiplayerLobbyRoom,
  PlayerInputState,
} from './src/game/types';

const PORT = Number(process.env.PORT ?? 3000);
const isProd = process.env.NODE_ENV === 'production';
const VALID_CLUB_IDS = new Set(CLUBS.map((c) => c.id));
const MAX_ROOMS = 60;
const MAX_CHAT_HISTORY = 40;

// Dedicated module-scope Gemini audio client (v1beta required for Gemini 3.8 TTS)
const audioAi = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  apiVersion: 'v1beta',
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build',
    },
    timeout: 15000,
  },
});

const TTS_CACHE_MAX = 64;
const TTS_CACHE_MAX_BYTES = 384 * 1024;
const ttsCache = new Map<string, Buffer>();
let ttsInFlight = 0;
const TTS_MAX_IN_FLIGHT = 6;
const ttsRateBuckets = new Map<string, number[]>();
const ttsQuotaBlockedUntil = new Map<string, number>();

function getCachedPcm(key: string): Buffer | null {
  const hit = ttsCache.get(key);
  if (!hit) return null;
  // Refresh LRU order
  ttsCache.delete(key);
  ttsCache.set(key, hit);
  return hit;
}

function setCachedPcm(key: string, pcm: Buffer): void {
  if (!key || pcm.length === 0 || pcm.length > TTS_CACHE_MAX_BYTES) return;
  if (ttsCache.has(key)) ttsCache.delete(key);
  ttsCache.set(key, pcm);
  while (ttsCache.size > TTS_CACHE_MAX) {
    const oldest = ttsCache.keys().next().value;
    if (oldest) ttsCache.delete(oldest);
    else break;
  }
}

function allowTtsRate(ip: string): boolean {
  const now = Date.now();
  const cutoff = now - 60_000;
  const list = (ttsRateBuckets.get(ip) ?? []).filter((t) => t > cutoff);
  if (list.length >= 90) return false;
  list.push(now);
  ttsRateBuckets.set(ip, list);
  if (ttsRateBuckets.size > 120) {
    const first = ttsRateBuckets.keys().next().value;
    if (first) ttsRateBuckets.delete(first);
  }
  return true;
}

interface ServerRoom {
  code: string;
  hostName: string;
  hostClubId: string;
  hostWs: WebSocket;
  hostReady: boolean;
  hostInput: PlayerInputState;
  guestName: string | null;
  guestClubId: string | null;
  guestWs: WebSocket | null;
  guestReady: boolean;
  guestInput: PlayerInputState;
  status: 'waiting' | 'ready' | 'playing';
  createdAt: number;
  chat: MultiplayerChatMessage[];
  sim: MatchSimulation | null;
  timer: NodeJS.Timeout | null;
}

const rooms = new Map<string, ServerRoom>();
const socketRoom = new Map<WebSocket, { code: string; role: 'host' | 'guest' }>();
const chatSeq = { value: 0 };

function cleanText(raw: unknown, maxLen: number, fallback: string): string {
  if (typeof raw !== 'string') return fallback;
  const trimmed = raw.replace(/[\u0000-\u001F\u007F]/g, '').trim();
  return trimmed.length > 0 ? trimmed.slice(0, maxLen) : fallback;
}

function cleanClubId(raw: unknown, fallback: string): string {
  if (typeof raw === 'string' && VALID_CLUB_IDS.has(raw)) return raw;
  return fallback;
}

function clampNum(raw: unknown, min: number, max: number): number {
  const n = typeof raw === 'number' && Number.isFinite(raw) ? raw : 0;
  return Math.max(min, Math.min(max, n));
}

function sanitizeInput(raw: unknown): PlayerInputState {
  if (!raw || typeof raw !== 'object') return { ...EMPTY_INPUT };
  const obj = raw as Record<string, unknown>;
  return {
    moveX: clampNum(obj.moveX, -1, 1),
    moveZ: clampNum(obj.moveZ, -1, 1),
    sprint: Boolean(obj.sprint),
    shootHeld: Boolean(obj.shootHeld),
    shootReleasedPower: clampNum(obj.shootReleasedPower, 0, 1),
    passPressed: Boolean(obj.passPressed),
    throughPressed: Boolean(obj.throughPressed),
    tacklePressed: Boolean(obj.tacklePressed),
    switchPressed: Boolean(obj.switchPressed),
    curve: clampNum(obj.curve, -1, 1),
  };
}

function generateRoomCode(): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  for (let attempt = 0; attempt < 25; attempt++) {
    let code = '';
    for (let i = 0; i < 5; i++) {
      code += alphabet[Math.floor(Math.random() * alphabet.length)];
    }
    if (!rooms.has(code)) return code;
  }
  return `S${Date.now().toString(36).slice(-4).toUpperCase()}`;
}

function toPublicRoom(room: ServerRoom): MultiplayerLobbyRoom {
  return {
    code: room.code,
    hostName: room.hostName,
    hostClubId: room.hostClubId,
    guestName: room.guestName,
    guestClubId: room.guestClubId,
    hostReady: room.hostReady,
    guestReady: room.guestReady,
    status: room.status,
    createdAt: room.createdAt,
  };
}

function sendJson(ws: WebSocket | null, payload: unknown): void {
  if (!ws || ws.readyState !== WebSocket.OPEN) return;
  try {
    ws.send(JSON.stringify(payload));
  } catch {
    // ignore closed socket error
  }
}

function broadcastRoomState(room: ServerRoom): void {
  const payload = {
    type: 'room:state',
    room: toPublicRoom(room),
    chat: room.chat,
  };
  sendJson(room.hostWs, payload);
  sendJson(room.guestWs, payload);
}

function stopRoomMatch(room: ServerRoom): void {
  if (room.timer) {
    clearInterval(room.timer);
    room.timer = null;
  }
  room.sim = null;
}

function startRoomMatch(room: ServerRoom): void {
  if (room.status === 'playing' || !room.guestWs || !room.guestClubId) return;
  const homeClub = getClubById(room.hostClubId);
  const awayClub = getClubById(room.guestClubId);
  room.status = 'playing';
  room.hostInput = { ...EMPTY_INPUT };
  room.guestInput = { ...EMPTY_INPUT };
  room.sim = new MatchSimulation({
    homeClubId: homeClub.id,
    awayClubId: awayClub.id,
    homeFormation: homeClub.formation,
    awayFormation: awayClub.formation,
    durationMinutes: 4,
    difficulty: 'pro',
    onlineMode: true,
  });

  const startPayload = {
    type: 'match:start',
    roomCode: room.code,
    homeClubId: homeClub.id,
    awayClubId: awayClub.id,
  };
  sendJson(room.hostWs, startPayload);
  sendJson(room.guestWs, startPayload);

  const dt = 0.05;
  room.timer = setInterval(() => {
    const sim = room.sim;
    if (!sim) return;
    if (sim.status === 'halftime') {
      sim.startSecondHalf();
    }
    sim.step(dt, room.hostInput, room.guestInput);
    // Reset one-shot edge triggers after each tick
    room.hostInput.shootReleasedPower = 0;
    room.hostInput.passPressed = false;
    room.hostInput.throughPressed = false;
    room.hostInput.tacklePressed = false;
    room.hostInput.switchPressed = false;
    room.guestInput.shootReleasedPower = 0;
    room.guestInput.passPressed = false;
    room.guestInput.throughPressed = false;
    room.guestInput.tacklePressed = false;
    room.guestInput.switchPressed = false;

    const snap = { type: 'match:snapshot', snapshot: sim.toNetSnapshot() };
    sendJson(room.hostWs, snap);
    sendJson(room.guestWs, snap);

    if (sim.status === 'fulltime') {
      stopRoomMatch(room);
      room.status = 'waiting';
      room.hostReady = false;
      room.guestReady = false;
      broadcastRoomState(room);
    }
  }, 50);
}

function detachSocket(ws: WebSocket): void {
  const membership = socketRoom.get(ws);
  if (!membership) return;
  socketRoom.delete(ws);

  const room = rooms.get(membership.code);
  if (!room) return;

  if (membership.role === 'host') {
    stopRoomMatch(room);
    rooms.delete(room.code);
    if (room.guestWs) {
      socketRoom.delete(room.guestWs);
      sendJson(room.guestWs, {
        type: 'room:closed',
        reason: 'El anfitrión ha salido de la sala.',
      });
    }
  } else {
    stopRoomMatch(room);
    room.guestWs = null;
    room.guestName = null;
    room.guestClubId = null;
    room.guestReady = false;
    room.guestInput = { ...EMPTY_INPUT };
    room.status = 'waiting';
    room.hostReady = false;
    broadcastRoomState(room);
  }
}

async function bootstrap(): Promise<void> {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '64kb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, rooms: rooms.size });
  });

  app.get('/api/rooms', (_req, res) => {
    const openRooms: MultiplayerLobbyRoom[] = [];
    for (const room of rooms.values()) {
      if (room.status === 'waiting' && !room.guestWs) {
        openRooms.push(toPublicRoom(room));
      }
    }
    res.json({ rooms: openRooms.slice(0, 30) });
  });

  app.post('/api/commentary/stream', async (req, res) => {
    if (!process.env.GEMINI_API_KEY) {
      res.status(503).json({
        error: 'La voz neuronal no está configurada en el servidor.',
        code: 'MISSING_KEY',
      });
      return;
    }

    const clientIp = String(req.ip || req.socket.remoteAddress || 'local');
    if (!allowTtsRate(clientIp)) {
      res.status(429).json({
        error: 'Demasiadas solicitudes de narración por minuto. Espera unos segundos.',
        code: 'RATE_LIMIT',
      });
      return;
    }

    const body = req.body as Record<string, unknown> | null;
    if (!body || typeof body !== 'object') {
      res.status(400).json({ error: 'Solicitud inválida.', code: 'BAD_REQUEST' });
      return;
    }

    const rawTurns = Array.isArray(body.turns) ? body.turns : [];
    const turns: Array<{ speaker: 'mateo' | 'martin'; text: string; style: string }> = [];
    let totalChars = 0;
    for (const item of rawTurns.slice(0, 3)) {
      if (!item || typeof item !== 'object') continue;
      const obj = item as Record<string, unknown>;
      const speaker: 'mateo' | 'martin' = obj.speaker === 'martin' ? 'martin' : 'mateo';
      const text = cleanText(obj.text, 300, '');
      const style = cleanText(obj.style, 200, 'Relator de fútbol latinoamericano de TV, natural y expresivo');
      if (!text) continue;
      totalChars += text.length;
      if (totalChars > 600) break;
      turns.push({ speaker, text, style });
    }

    if (turns.length === 0) {
      res.status(400).json({ error: 'No hay texto para narrar.', code: 'EMPTY_TEXT' });
      return;
    }

    const cacheKey = typeof body.cacheKey === 'string' ? body.cacheKey.slice(0, 120) : '';
    const requestedMode = body.mode === 'duo' && turns.length >= 2 ? 'duo' : 'fast';

    if (cacheKey) {
      const cached = getCachedPcm(cacheKey);
      if (cached) {
        res.status(200);
        res.setHeader('Content-Type', 'application/octet-stream');
        res.setHeader('X-Audio-Format', 'pcm-24000-s16le');
        res.setHeader('X-Cache', 'HIT');
        res.setHeader('Cache-Control', 'no-store');
        res.end(cached);
        return;
      }
    }

    const modelName = requestedMode === 'duo' ? 'gemini-3.8-flash-tts' : 'gemini-3.8-flash-lite-tts';
    const blockedUntil = ttsQuotaBlockedUntil.get(modelName) ?? 0;
    if (blockedUntil > Date.now()) {
      res.status(429).json({
        error: 'Límite diario de voz neuronal alcanzado. Narrando continuamente con Voz Local.',
        code: 'QUOTA_EXHAUSTED',
        quotaExhausted: true,
      });
      return;
    }

    if (ttsInFlight >= TTS_MAX_IN_FLIGHT) {
      res.status(429).json({
        error: 'Cabina ocupada generando otra locución.',
        code: 'BUSY',
      });
      return;
    }

    let clientClosed = false;
    let headersSent = false;
    const reqTimer = setTimeout(() => {
      clientClosed = true;
      if (!headersSent && !res.writableEnded) {
        headersSent = true;
        res.status(504).json({
          error: 'Tiempo de espera agotado generando voz neuronal.',
          code: 'TIMEOUT',
        });
      } else if (!res.writableEnded) {
        res.end();
      }
    }, 12_000);
    res.on('close', () => {
      if (!res.writableEnded) clientClosed = true;
    });

    ttsInFlight++;
    const chunks: Buffer[] = [];

    try {
      const stream =
        requestedMode === 'duo'
          ? await audioAi.interactions.create({
              model: 'gemini-3.8-flash-tts',
              input: turns.map((t) => {
                const label = t.speaker === 'martin' ? 'Martín' : 'Mateo';
                return {
                  type: 'text' as const,
                  text: `${label}: ${t.text}`,
                  annotations: [
                    {
                      type: 'speech_metadata' as const,
                      speaker: label,
                      style: t.style,
                    },
                  ],
                };
              }),
              response_format: { type: 'audio' },
              generation_config: {
                speech_config: {
                  speakers: [
                    { speaker: 'Mateo', voice: 'Fenrir' },
                    { speaker: 'Martín', voice: 'Charon' },
                  ],
                },
              },
              stream: true,
              store: false,
            })
          : await audioAi.interactions.create({
              model: 'gemini-3.8-flash-lite-tts',
              input: [
                {
                  type: 'text',
                  text: turns[0].text,
                  annotations: [
                    {
                      type: 'speech_metadata',
                      style: turns[0].style,
                    },
                  ],
                },
              ],
              response_format: { type: 'audio' },
              generation_config: {
                speech_config: [
                  {
                    language: 'es-MX',
                    voice: turns[0].speaker === 'martin' ? 'Charon' : 'Fenrir',
                  },
                ],
              },
              stream: true,
              store: false,
            });

      for await (const event of stream) {
        if (clientClosed) break;
        if (event.event_type === 'step.delta' && event.delta.type === 'audio' && event.delta.data) {
          const buf = Buffer.from(event.delta.data, 'base64');
          if (buf.length === 0) continue;
          if (!headersSent) {
            headersSent = true;
            res.status(200);
            res.setHeader('Content-Type', 'application/octet-stream');
            res.setHeader('X-Audio-Format', 'pcm-24000-s16le');
            res.setHeader('X-Cache', 'MISS');
            res.setHeader('Cache-Control', 'no-store');
            res.flushHeaders();
          }
          res.write(buf);
          if (cacheKey) chunks.push(buf);
        }
      }

      if (!clientClosed && headersSent) {
        res.end();
        if (cacheKey && chunks.length > 0) {
          const total = Buffer.concat(chunks);
          setCachedPcm(cacheKey, total);
        }
      } else if (clientClosed && headersSent && !res.writableEnded) {
        res.end();
      } else if (!clientClosed && !headersSent) {
        res.status(502).json({
          error: 'No se recibió audio del motor neuronal.',
          code: 'EMPTY_AUDIO',
        });
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      const statusRaw = (err as { status?: number })?.status;
      const status =
        typeof statusRaw === 'number' && statusRaw >= 400 && statusRaw < 600
          ? statusRaw
          : /429|RESOURCE_EXHAUSTED/i.test(msg)
            ? 429
            : /403|PERMISSION_DENIED|API_KEY_INVALID/i.test(msg)
              ? 403
              : /404|NOT_FOUND/i.test(msg)
                ? 404
                : 500;
      const isDailyQuota = status === 429 && /per day|daily|free tier|retry in \d+h/i.test(msg);
      if (isDailyQuota) {
        // Respect daily quota gracefully without hammering upstream on every match event
        ttsQuotaBlockedUntil.set(modelName, Date.now() + 10 * 60_000);
      }
      const friendly = isDailyQuota
        ? 'Límite diario de voz neuronal alcanzado. Narrando continuamente con Voz Local.'
        : status === 429
          ? 'Se alcanzó el límite temporal de la voz neuronal. Usando recuperación automática.'
          : status === 403
            ? 'La clave de servicio de voz no tiene permisos o no es válida.'
            : 'Error temporal generando la voz neuronal.';
      console.error('[TTS]', status, isDailyQuota ? '(daily quota)' : '', msg);
      if (!headersSent && !clientClosed && !res.writableEnded) {
        res.status(status).json({
          error: friendly,
          code: isDailyQuota ? 'QUOTA_EXHAUSTED' : `UPSTREAM_${status}`,
          quotaExhausted: isDailyQuota || undefined,
        });
      } else if (!res.writableEnded) {
        res.end();
      }
    } finally {
      clearTimeout(reqTimer);
      ttsInFlight = Math.max(0, ttsInFlight - 1);
    }
  });

  const server = http.createServer(app);
  const wss = new WebSocketServer({ server, path: '/ws', maxPayload: 16 * 1024 });

  wss.on('connection', (ws) => {
    ws.on('message', (data) => {
      let msg: Record<string, unknown>;
      try {
        msg = JSON.parse(String(data)) as Record<string, unknown>;
      } catch {
        sendJson(ws, { type: 'room:error', message: 'Mensaje inválido.' });
        return;
      }

      const type = String(msg.type ?? '');

      if (type === 'room:create') {
        detachSocket(ws);
        if (rooms.size >= MAX_ROOMS) {
          sendJson(ws, { type: 'room:error', message: 'Servidor lleno de salas activas. Inténtalo en un momento.' });
          return;
        }
        const code = generateRoomCode();
        const hostName = cleanText(msg.playerName, 20, 'Entrenador');
        const hostClubId = cleanClubId(msg.clubId, 'real-madrid');
        const room: ServerRoom = {
          code,
          hostName,
          hostClubId,
          hostWs: ws,
          hostReady: false,
          hostInput: { ...EMPTY_INPUT },
          guestName: null,
          guestClubId: null,
          guestWs: null,
          guestReady: false,
          guestInput: { ...EMPTY_INPUT },
          status: 'waiting',
          createdAt: Date.now(),
          chat: [],
          sim: null,
          timer: null,
        };
        rooms.set(code, room);
        socketRoom.set(ws, { code, role: 'host' });
        sendJson(ws, { type: 'room:joined', role: 'host', room: toPublicRoom(room), chat: room.chat });
        return;
      }

      if (type === 'room:join') {
        const code = cleanText(msg.code, 8, '').toUpperCase();
        const room = rooms.get(code);
        if (!room) {
          sendJson(ws, { type: 'room:error', message: `No se encontró ninguna sala con el código ${code}.` });
          return;
        }
        if (room.guestWs || room.status === 'playing') {
          sendJson(ws, { type: 'room:error', message: 'Esta sala ya está completa.' });
          return;
        }
        detachSocket(ws);
        room.guestWs = ws;
        room.guestName = cleanText(msg.playerName, 20, 'Invitado');
        room.guestClubId = cleanClubId(msg.clubId, room.hostClubId === 'arsenal' ? 'real-madrid' : 'arsenal');
        room.guestReady = false;
        socketRoom.set(ws, { code: room.code, role: 'guest' });
        sendJson(ws, { type: 'room:joined', role: 'guest', room: toPublicRoom(room), chat: room.chat });
        broadcastRoomState(room);
        return;
      }

      if (type === 'room:leave') {
        detachSocket(ws);
        return;
      }

      const membership = socketRoom.get(ws);
      if (!membership) return;
      const room = rooms.get(membership.code);
      if (!room) return;

      if (type === 'room:team') {
        const clubId = cleanClubId(msg.clubId, 'real-madrid');
        if (membership.role === 'host') room.hostClubId = clubId;
        else room.guestClubId = clubId;
        broadcastRoomState(room);
        return;
      }

      if (type === 'room:ready') {
        const ready = Boolean(msg.ready);
        if (membership.role === 'host') room.hostReady = ready;
        else room.guestReady = ready;
        if (room.hostReady && room.guestReady && room.guestWs) {
          startRoomMatch(room);
        } else {
          broadcastRoomState(room);
        }
        return;
      }

      if (type === 'room:chat') {
        const text = cleanText(msg.text, 120, '');
        if (!text) return;
        const sender = membership.role === 'host' ? room.hostName : (room.guestName ?? 'Invitado');
        const entry: MultiplayerChatMessage = {
          id: `c-${++chatSeq.value}`,
          sender,
          text,
          time: Date.now(),
        };
        room.chat = [...room.chat, entry].slice(-MAX_CHAT_HISTORY);
        broadcastRoomState(room);
        return;
      }

      if (type === 'match:input') {
        const clean = sanitizeInput(msg.input);
        if (membership.role === 'host') {
          room.hostInput = {
            ...clean,
            shootReleasedPower: Math.max(room.hostInput.shootReleasedPower, clean.shootReleasedPower),
            passPressed: room.hostInput.passPressed || clean.passPressed,
            throughPressed: room.hostInput.throughPressed || clean.throughPressed,
            tacklePressed: room.hostInput.tacklePressed || clean.tacklePressed,
            switchPressed: room.hostInput.switchPressed || clean.switchPressed,
          };
        } else {
          room.guestInput = {
            ...clean,
            shootReleasedPower: Math.max(room.guestInput.shootReleasedPower, clean.shootReleasedPower),
            passPressed: room.guestInput.passPressed || clean.passPressed,
            throughPressed: room.guestInput.throughPressed || clean.throughPressed,
            tacklePressed: room.guestInput.tacklePressed || clean.tacklePressed,
            switchPressed: room.guestInput.switchPressed || clean.switchPressed,
          };
        }
      }
    });

    ws.on('close', () => detachSocket(ws));
    ws.on('error', () => detachSocket(ws));
  });

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`Estadio Total 3D listening on http://localhost:${PORT}`);
  });
}

bootstrap().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
