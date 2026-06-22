'use strict';

const http = require('http');
const fs   = require('fs');
const path = require('path');
const { WebSocketServer } = require('ws');

// Starts the GUI HTTP + WebSocket server.
// Returns a broadcast(message) function that index.js calls on every frame decision.
async function start(port) {
  const htmlPath = path.join(__dirname, 'index.html');

  const server = http.createServer((req, res) => {
    if (req.url === '/') {
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      fs.createReadStream(htmlPath).pipe(res);
    } else {
      res.writeHead(404);
      res.end('Not found');
    }
  });

  const wss = new WebSocketServer({ server });
  const clients = new Set();

  wss.on('connection', (ws) => {
    clients.add(ws);
    ws.on('close', () => clients.delete(ws));
    ws.on('error', () => clients.delete(ws));
  });

  await new Promise(resolve => server.listen(port, resolve));

  // Returns a broadcast function — call this with { type: 'SPEECH' | 'SILENCE' }
  return function broadcast(message) {
    const data = JSON.stringify(message);
    for (const client of clients) {
      if (client.readyState === 1 /* OPEN */) {
        client.send(data);
      }
    }
  };
}

module.exports = { start };
