import dotenv from 'dotenv';
import express from 'express';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import { WebSocketServer } from 'ws';
import { roomManager } from './server/roomManager.ts';
import { store } from './server/store.ts';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PORT = Number(process.env.PORT) || 3000;
const isProd = process.env.NODE_ENV === 'production';

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '64kb' }));

  // Public read-only API endpoints for transparency & diagnostics
  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      activeRooms: roomManager.getRoomsList().length,
      verifiedMatches: store.getMatchHistory(undefined, 120).length,
      antiCheatBlocked: store.getBlockedViolationsCount(),
    });
  });

  app.get('/api/rooms', (_req, res) => {
    res.json({ rooms: roomManager.getRoomsList() });
  });

  app.get('/api/leaderboard', (_req, res) => {
    res.json({ entries: store.getLeaderboard(50) });
  });

  app.get('/api/history', (req, res) => {
    const roomId = typeof req.query.roomId === 'string' ? req.query.roomId.slice(0, 32) : undefined;
    res.json({ matches: store.getMatchHistory(roomId, 50) });
  });

  const httpServer = http.createServer(app);

  // WebSocket server mounted on /ws so it never collides with Vite paths
  const wss = new WebSocketServer({
    server: httpServer,
    path: '/ws',
    maxPayload: 32 * 1024, // 32KB max message size
  });

  wss.on('connection', (ws) => {
    ws.on('message', (data) => {
      const text = typeof data === 'string' ? data : data.toString('utf-8');
      roomManager.handleMessage(ws, text);
    });

    ws.on('close', () => {
      roomManager.handleDisconnect(ws);
    });

    ws.on('error', () => {
      roomManager.handleDisconnect(ws);
    });
  });

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.resolve(distDir, 'index.html'));
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`Sâm Lốc Hoàng Gia server running at http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
