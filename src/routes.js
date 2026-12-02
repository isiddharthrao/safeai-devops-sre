'use strict';

const MAX_URL_LENGTH = 2_048;
const MAX_NAME_LENGTH = 100;

function sendJson(response, statusCode, body, headers = {}) {
  const payload = JSON.stringify(body);

  response.writeHead(statusCode, {
    'content-type': 'application/json; charset=utf-8',
    'content-length': Buffer.byteLength(payload),
    'cache-control': 'no-store',
    'x-content-type-options': 'nosniff',
    ...headers,
  });
  response.end(payload);
}

function handleRequest(request, response) {
  const requestTarget = request.url;

  if (
    (request.httpVersion === '1.1' && !request.headers.host) ||
    !requestTarget.startsWith('/') ||
    requestTarget.length > MAX_URL_LENGTH ||
    /[#\\]/u.test(requestTarget)
  ) {
    sendJson(response, 400, { error: 'Invalid request' });
    return;
  }

  // URLSearchParams tolerates malformed escapes and UTF-8. Reject them first.
  try {
    decodeURIComponent(requestTarget);
  } catch {
    sendJson(response, 400, { error: 'Invalid request' });
    return;
  }

  const queryStart = requestTarget.indexOf('?');
  const path = queryStart === -1 ? requestTarget : requestTarget.slice(0, queryStart);
  if (path !== '/health' && path !== '/hello') {
    sendJson(response, 404, { error: 'Not found' });
    return;
  }

  if (request.method !== 'GET') {
    sendJson(response, 405, { error: 'Method not allowed' }, { allow: 'GET' });
    return;
  }

  if (path === '/health') {
    sendJson(response, 200, { status: 'ok' });
    return;
  }

  const query = queryStart === -1 ? '' : requestTarget.slice(queryStart + 1);
  const names = new URLSearchParams(query).getAll('name');
  if (names.length > 1) {
    sendJson(response, 400, { error: 'Invalid name' });
    return;
  }

  const name = names.length === 0 ? 'world' : names[0];
  if (
    name.length === 0 ||
    name.length > MAX_NAME_LENGTH ||
    /[\u0000-\u001f\u007f]/u.test(name)
  ) {
    sendJson(response, 400, { error: 'Invalid name' });
    return;
  }

  sendJson(response, 200, { message: `Hello, ${name}!` });
}

module.exports = { handleRequest };
