'use strict';

const REQUEST_DRAIN_TIMEOUT_MS = 30_000;

function installShutdownHandlers(server) {
  // The preStop hook gives existing keep-alive clients a chance to reconnect.
  let draining = false;
  process.on('SIGUSR2', () => {
    draining = true;
  });
  server.prependListener('request', (_request, response) => {
    if (draining) response.setHeader('Connection', 'close');
  });

  process.once('SIGTERM', () => {
    const deadline = setTimeout(() => server.closeAllConnections(), REQUEST_DRAIN_TIMEOUT_MS);
    deadline.unref();
    server.close(() => clearTimeout(deadline));
  });
}

module.exports = { installShutdownHandlers };
