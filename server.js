import http from 'node:http';
import crypto from 'node:crypto';
import { WebSocketServer } from 'ws';

const PORT = Number(process.env.PORT || 3000);
const TICK_RATE = 20;
const TICK_MS = 1000 / TICK_RATE;
const MATCH_DURATION_SEC = 300; // 5 минут
const ARENA_HALF_SIZE = 14;
const MAX_PLAYERS_PER_TEAM = 3;
const RECONNECT_GRACE_MS = 15000;
const EMPTY_ROOM_TTL_MS = 30000;
const HEARTBEAT_MS = 15000;

const sessions = new Map();
const rooms = new Map();

function sendJson(res, statusCode, payload) {
  res.writeHead(statusCode, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(payload));
}

function sendWs(ws, payload) {
  if (ws && ws.readyState === 1) {
    ws.send(JSON.stringify(payload));
  }
}

function clampPos(x, z) {
  return {
    x: Math.max(-ARENA_HALF_SIZE, Math.min(ARENA_HALF_SIZE, x)),
    z: Math.max(-ARENA_HALF_SIZE, Math.min(ARENA_HALF_SIZE, z))
  };
}

function createRoom(roomId) {
  const room = {
    id: roomId,
    status: 'waiting', // 'waiting' | 'active' | 'finished'
    score: { A: 0, B: 0 },
    matchTime: MATCH_DURATION_SEC,
    players: new Map(),
    standings: null,
    winnerTeam: null,
    emptySince: null
  };
  rooms.set(roomId, room);
  return room;
}

function pickTeam(room) {
  let countA = 0;
  let countB = 0;
  for (const p of room.players.values()) {
    if (p.team === 'A') countA++;
    else if (p.team === 'B') countB++;
  }
  if (countA <= countB && countA < MAX_PLAYERS_PER_TEAM) return 'A';
  if (countB < MAX_PLAYERS_PER_TEAM) return 'B';
  return null;
}

function createPlayerState(session, team, heroId = 'warrior') {
  const spawnZ = team === 'A' ? 8 : -8;
  const spawnX = (Math.random() - 0.5) * 6;
  return {
    playerId: session.playerId,
    sessionId: session.sessionId,
    team,
    heroId,
    x: spawnX,
    z: spawnZ,
    yaw: team === 'A' ? Math.PI : 0,
    vx: 0,
    vz: 0,
    speed: 6.5,
    hp: 100,
    maxHp: 100,
    kills: 0,
    deaths: 0,
    damageDealt: 0,
    connected: true,
    disconnectedAt: null,
    skillCd: { S1: 0, S2: 0, S3: 0, ULT: 0 }
  };
}

function broadcastRoom(room, payload, excludePlayerId = null) {
  const raw = JSON.stringify(payload);
  for (const p of room.players.values()) {
    if (excludePlayerId && p.playerId === excludePlayerId) continue;
    const sess = sessions.get(p.sessionId);
    if (sess?.ws && sess.ws.readyState === 1) {
      sess.ws.send(raw);
    }
  }
}

function buildStandings(room) {
  let winnerTeam = 'draw';
  if (room.score.A > room.score.B) winnerTeam = 'A';
  else if (room.score.B > room.score.A) winnerTeam = 'B';

  const rows = Array.from(room.players.values()).map((p) => {
    const isTeamWinner = winnerTeam !== 'draw' && p.team === winnerTeam;
    const points = p.kills * 100 + Math.round(p.damageDealt * 0.5) + (isTeamWinner ? 150 : 0);
    return {
      playerId: p.playerId,
      team: p.team,
      heroId: p.heroId,
      kills: p.kills,
      deaths: p.deaths,
      damageDealt: p.damageDealt,
      points,
      won: isTeamWinner
    };
  });

  rows.sort((a, b) => {
    if (b.points !== a.points) return b.points - a.points;
    if (b.kills !== a.kills) return b.kills - a.kills;
    return b.damageDealt - a.damageDealt;
  });

  rows.forEach((row, idx) => {
    row.rank = idx + 1;
  });

  return { winnerTeam, rows };
}

function finishMatch(room) {
  if (room.status === 'finished') return;
  room.status = 'finished';
  room.matchTime = 0;

  for (const p of room.players.values()) {
    p.vx = 0;
    p.vz = 0;
  }

  const { winnerTeam, rows } = buildStandings(room);
  room.winnerTeam = winnerTeam;
  room.standings = rows;

  broadcastRoom(room, {
    type: 'match_end',
    roomId: room.id,
    winnerTeam,
    score: room.score,
    standings: rows
  });
}

function removePlayerFromRoom(room, playerId, reason = 'left') {
  const player = room.players.get(playerId);
  if (!player) return;
  room.players.delete(playerId);
  broadcastRoom(room, { type: 'player_left', playerId, reason });

  if (room.players.size === 0 && room.emptySince === null) {
    room.emptySince = Date.now();
  }
}

function attachSessionToRoom(session, roomId, preferredHero = 'warrior') {
  const room = rooms.get(roomId) || createRoom(roomId);
  room.emptySince = null;

  let player = room.players.get(session.playerId);
  if (player) {
    player.sessionId = session.sessionId;
    player.connected = true;
    player.disconnectedAt = null;
    session.roomId = roomId;
    return { room, player, resumedInMatch: true };
  }

  const team = pickTeam(room);
  if (!team) {
    return { error: 'room_full' };
  }

  player = createPlayerState(session, team, preferredHero);
  room.players.set(session.playerId, player);
  session.roomId = roomId;

  if (room.players.size >= 2 && room.status === 'waiting') {
    room.status = 'active';
  }

  return { room, player, resumedInMatch: false };
}

function createSession(ws) {
  const sessionId = crypto.randomUUID();
  const playerId = `p_${sessionId.slice(0, 8)}`;
  const session = {
    sessionId,
    playerId,
    roomId: null,
    ws,
    graceTimer: null,
    lastSeen: Date.now()
  };
  sessions.set(sessionId, session);
  ws.sessionId = sessionId;
  ws.isAlive = true;
  return session;
}

function resumeSession(ws, sessionId) {
  const existing = sessions.get(sessionId);
  if (!existing) return null;

  if (existing.graceTimer) {
    clearTimeout(existing.graceTimer);
    existing.graceTimer = null;
  }

  const oldWs = existing.ws;
  existing.ws = ws;
  existing.lastSeen = Date.now();
  ws.sessionId = existing.sessionId;
  ws.isAlive = true;

  if (oldWs && oldWs !== ws) {
    oldWs.sessionId = null;
    try {
      oldWs.terminate();
    } catch {
      // ignore
    }
  }

  if (existing.roomId) {
    const room = rooms.get(existing.roomId);
    const player = room?.players.get(existing.playerId);
    if (player) {
      player.connected = true;
      player.disconnectedAt = null;
      broadcastRoom(room, { type: 'player_reconnected', playerId: existing.playerId }, existing.playerId);
    }
  }

  return existing;
}

function applySkillDamage(room, attacker, slot) {
  if (room.status !== 'active') return;

  const multMap = { S1: 0.8, S2: 1.1, S3: 1.25, ULT: 2.0 };
  const cdMap = { S1: 4, S2: 6, S3: 8, ULT: 12 };
  const rangeMap = { S1: 3.5, S2: 5.5, S3: 6.5, ULT: 7.5 };

  if ((attacker.skillCd[slot] || 0) > 0) return;
  attacker.skillCd[slot] = cdMap[slot] ?? 5;

  const dmg = Math.round(18 * (multMap[slot] ?? 1));
  const range = rangeMap[slot] ?? 4.5;

  for (const target of room.players.values()) {
    if (target.playerId === attacker.playerId) continue;
    if (target.team === attacker.team) continue;
    if (target.hp <= 0) continue;

    const dist = Math.hypot(target.x - attacker.x, target.z - attacker.z);
    if (dist <= range) {
      const actualDmg = Math.min(target.hp, dmg);
      target.hp -= actualDmg;
      attacker.damageDealt += actualDmg;

      if (target.hp === 0) {
        attacker.kills += 1;
        target.deaths += 1;
        if (attacker.team === 'A') room.score.A += 1;
        else room.score.B += 1;

        target.hp = target.maxHp;
        const pos = clampPos((Math.random() - 0.5) * 6, target.team === 'A' ? 8 : -8);
        target.x = pos.x;
        target.z = pos.z;
      }
    }
  }
}

const server = http.createServer((req, res) => {
  if (req.url === '/health') {
    sendJson(res, 200, {
      ok: true,
      uptime: Math.round(process.uptime()),
      sessions: sessions.size,
      rooms: rooms.size
    });
    return;
  }
  sendJson(res, 404, { error: 'Not found' });
});

const wss = new WebSocketServer({ server });

wss.on('connection', (ws) => {
  ws.isAlive = true;
  ws.sessionId = null;

  ws.on('pong', () => {
    ws.isAlive = true;
    const sess = ws.sessionId ? sessions.get(ws.sessionId) : null;
    if (sess) sess.lastSeen = Date.now();
  });

  ws.on('message', (raw) => {
    let msg;
    try {
      msg = JSON.parse(raw.toString());
    } catch {
      return;
    }

    let session = ws.sessionId ? sessions.get(ws.sessionId) : null;
    if (session) session.lastSeen = Date.now();

    if (msg.type === 'hello') {
      if (typeof msg.sessionId === 'string' && msg.sessionId) {
        session = resumeSession(ws, msg.sessionId) || createSession(ws);
      } else if (!session) {
        session = createSession(ws);
      }

      const roomId =
        typeof msg.roomId === 'string' && msg.roomId.trim()
          ? msg.roomId.trim().slice(0, 32)
          : 'match_3v3_1';

      const heroId =
        typeof msg.heroId === 'string' && ['warrior', 'archer', 'mage'].includes(msg.heroId)
          ? msg.heroId
          : 'warrior';

      const joined = attachSessionToRoom(session, roomId, heroId);
      if (joined.error) {
        sendWs(ws, { type: 'error', code: joined.error });
        return;
      }

      sendWs(ws, {
        type: joined.resumedInMatch ? 'resumed' : 'welcome',
        sessionId: session.sessionId,
        playerId: session.playerId,
        roomId: joined.room.id,
        team: joined.player.team,
        heroId: joined.player.heroId,
        status: joined.room.status,
        matchTime: Math.ceil(joined.room.matchTime),
        standings: joined.room.standings || null,
        winnerTeam: joined.room.winnerTeam || null
      });
      return;
    }

    if (!session) {
      session = createSession(ws);
    }

    const room = session.roomId ? rooms.get(session.roomId) : null;
    const player = room ? room.players.get(session.playerId) : null;
    if (!room || !player || room.status !== 'active') return;

    if (msg.type === 'move') {
      const ix = Number(msg.x) || 0;
      const iz = Number(msg.z) || 0;
      const len = Math.hypot(ix, iz);
      if (len > 1) {
        player.vx = ix / len;
        player.vz = iz / len;
      } else {
        player.vx = ix;
        player.vz = iz;
      }
      if (typeof msg.yaw === 'number' && !Number.isNaN(msg.yaw)) {
        player.yaw = msg.yaw;
      }
      return;
    }

    if (msg.type === 'skill') {
      const slot = msg.slot;
      if (['S1', 'S2', 'S3', 'ULT'].includes(slot)) {
        applySkillDamage(room, player, slot);
        broadcastRoom(room, {
          type: 'skill_cast',
          playerId: player.playerId,
          slot,
          x: player.x,
          z: player.z,
          yaw: player.yaw
        });
      }
    }
  });

  ws.on('close', () => {
    const sid = ws.sessionId;
    if (!sid) return;
    const session = sessions.get(sid);
    if (!session || session.ws !== ws) return;

    session.ws = null;
    if (session.roomId) {
      const room = rooms.get(session.roomId);
      const player = room?.players.get(session.playerId);
      if (player) {
        player.connected = false;
        player.disconnectedAt = Date.now();
        player.vx = 0;
        player.vz = 0;
        broadcastRoom(room, { type: 'player_reconnecting', playerId: player.playerId }, player.playerId);
      }
    }

    if (!session.graceTimer) {
      session.graceTimer = setTimeout(() => {
        if (session.roomId) {
          const room = rooms.get(session.roomId);
          if (room) removePlayerFromRoom(room, session.playerId, 'grace_expired');
        }
        sessions.delete(sid);
      }, RECONNECT_GRACE_MS);
    }
  });
});

const gameLoop = setInterval(() => {
  const dt = TICK_MS / 1000;
  const now = Date.now();

  for (const [roomId, room] of rooms.entries()) {
    if (room.players.size === 0) {
      if (room.emptySince && now - room.emptySince > EMPTY_ROOM_TTL_MS) {
        rooms.delete(roomId);
      }
      continue;
    }

    if (room.status === 'active') {
      room.matchTime = Math.max(0, room.matchTime - dt);
      if (room.matchTime <= 0) {
        finishMatch(room);
      }
    }

    const snapshotPlayers = [];
    for (const p of room.players.values()) {
      for (const k of Object.keys(p.skillCd)) {
        if (p.skillCd[k] > 0) p.skillCd[k] = Math.max(0, p.skillCd[k] - dt);
      }

      if (room.status === 'active' && p.connected && (p.vx !== 0 || p.vz !== 0)) {
        const clamped = clampPos(p.x + p.vx * p.speed * dt, p.z + p.vz * p.speed * dt);
        p.x = clamped.x;
        p.z = clamped.z;
      }

      snapshotPlayers.push({
        playerId: p.playerId,
        team: p.team,
        heroId: p.heroId,
        x: Number(p.x.toFixed(2)),
        z: Number(p.z.toFixed(2)),
        yaw: Number(p.yaw.toFixed(2)),
        hp: p.hp,
        maxHp: p.maxHp,
        kills: p.kills,
        deaths: p.deaths,
        damageDealt: p.damageDealt,
        connected: p.connected
      });
    }

    broadcastRoom(room, {
      type: 'snapshot',
      status: room.status,
      matchTime: Math.ceil(room.matchTime),
      score: room.score,
      players: snapshotPlayers
    });
  }
}, TICK_MS);

const heartbeat = setInterval(() => {
  for (const session of sessions.values()) {
    const ws = session.ws;
    if (!ws) continue;
    if (ws.isAlive === false) {
      ws.sessionId = null;
      try {
        ws.terminate();
      } catch {
        // ignore
      }
      session.ws = null;
      continue;
    }
    ws.isAlive = false;
    try {
      ws.ping();
    } catch {
      ws.isAlive = false;
    }
  }
}, HEARTBEAT_MS);

server.on('close', () => {
  clearInterval(gameLoop);
  clearInterval(heartbeat);
});

server.listen(PORT, () => {
  console.log(`[3v3-server] Listening on http://localhost:${PORT}`);
});
