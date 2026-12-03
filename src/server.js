'use strict';

const http = require('node:http');
const { handleRequest } = require('./routes');

function getPort(value = process.env.PORT) {
  if (value === undefined || value === '') return 8080;

  const port = Number(value);
  if (!/^\d+$/u.test(value) || port < 1 || port > 65_535) {
    throw new Error('PORT must be an integer between 1 and 65535');
  }
  return port;
}

function createServer() {
  const server = http.createServer({
    headersTimeout: 10_000,
    requestTimeout: 30_000,
    // The handler returns a JSON error for HTTP/1.1 requests missing Host.
    requireHostHeader: false,
  }, handleRequest);

  // Parser errors arrive before Node creates a ServerResponse.
  server.on('clientError', (error, socket) => {
    if (!error.code?.startsWith('HPE_') || !socket.writable || socket.writableEnded) {
      socket.destroy();
      return;
    }

    const body = JSON.stringify({ error: 'Invalid request' });
    socket.end([
      'HTTP/1.1 400 Bad Request',
      'Connection: close',
      'Content-Type: application/json; charset=utf-8',
      `Content-Length: ${Buffer.byteLength(body)}`,
      '',
      body,
    ].join('\r\n'));
  });
  return server;
}

if (require.main === module) {
  let port;
  try {
    port = getPort();
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }

  if (port !== undefined) {
    const server = createServer();
    server.on('error', (error) => {
      console.error(`Server error: ${error.message}`);
      process.exitCode = 1;
    });
    server.listen(port, '0.0.0.0', () => {
      console.log(`HTTP service listening on 0.0.0.0:${port}`);
    });
    process.once('SIGTERM', () => {
      const deadline = setTimeout(() => server.closeAllConnections(), 5000);
      deadline.unref();
      server.close(() => clearTimeout(deadline));
    });
  }
}

module.exports = { createServer, getPort };
