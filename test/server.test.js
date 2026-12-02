'use strict';

const assert = require('node:assert/strict');
const net = require('node:net');
const { after, before, test } = require('node:test');
const { createServer, getPort } = require('../src/server');

const server = createServer();
let baseUrl;

before(async () => {
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  await new Promise((resolve, reject) => {
    server.close((error) => (error ? reject(error) : resolve()));
  });
});

async function request(path, options) {
  const response = await fetch(`${baseUrl}${path}`, options);
  return { response, body: await response.json() };
}

test('GET /health returns the service health status', async () => {
  const { response, body } = await request('/health');
  assert.equal(response.status, 200);
  assert.match(response.headers.get('content-type'), /^application\/json; charset=utf-8$/);
  assert.deepEqual(body, { status: 'ok' });
});

test('GET /hello greets the supplied name', async () => {
  const { response, body } = await request('/hello?name=Sid');
  assert.equal(response.status, 200);
  assert.deepEqual(body, { message: 'Hello, Sid!' });
});

test('GET /hello defaults to world when name is absent', async () => {
  const { response, body } = await request('/hello');
  assert.equal(response.status, 200);
  assert.deepEqual(body, { message: 'Hello, world!' });
});

test('GET /hello decodes UTF-8, spaces and escaped delimiters', async () => {
  const { response, body } = await request('/hello?name=Zo%C3%AB+%26+Sid');
  assert.equal(response.status, 200);
  assert.deepEqual(body, { message: 'Hello, Zoë & Sid!' });
});

test('unknown routes return a JSON 404', async () => {
  const { response, body } = await request('/missing');
  assert.equal(response.status, 404);
  assert.deepEqual(body, { error: 'Not found' });
});

test('unsupported methods on known routes return a JSON 405', async () => {
  const { response, body } = await request('/health', { method: 'POST' });
  assert.equal(response.status, 405);
  assert.equal(response.headers.get('allow'), 'GET');
  assert.deepEqual(body, { error: 'Method not allowed' });
});

test('invalid names return a JSON 400', async () => {
  for (const name of ['', '%00', 'a'.repeat(101)]) {
    const { response, body } = await request(`/hello?name=${name}`);
    assert.equal(response.status, 400);
    assert.deepEqual(body, { error: 'Invalid name' });
  }
});

test('duplicate name parameters return a JSON 400', async () => {
  const { response, body } = await request('/hello?name=Sid&name=Sam');
  assert.equal(response.status, 400);
  assert.deepEqual(body, { error: 'Invalid name' });
});

test('malformed encodings and oversized request targets return JSON 400', async () => {
  for (const query of ['name=%', 'name=%FF', 'x=' + 'a'.repeat(2048)]) {
    const { response, body } = await request(`/hello?${query}`);
    assert.equal(response.status, 400);
    assert.deepEqual(body, { error: 'Invalid request' });
  }
});

test('malformed headers and missing Host return JSON 400', async () => {
  for (const header of ['invalid header', 'Accept: */*']) {
    const socket = net.createConnection(server.address().port, '127.0.0.1');
    socket.setEncoding('utf8');
    socket.write(`GET /health HTTP/1.1\r\n${header}\r\nConnection: close\r\n\r\n`);
    let reply = '';
    for await (const chunk of socket) reply += chunk;
    const [headers, body] = reply.split('\r\n\r\n');
    assert.match(headers, /^HTTP\/1\.1 400 /);
    assert.match(headers, /\r\ncontent-type: application\/json/i);
    assert.deepEqual(JSON.parse(body), { error: 'Invalid request' });
  }
});

test('PORT defaults to 8080 and rejects invalid values', () => {
  assert.equal(getPort(''), 8080);
  assert.equal(getPort('3000'), 3000);
  for (const port of ['not-a-port', '0', '1e3', '65536']) {
    assert.throws(() => getPort(port), /PORT must be an integer/);
  }
});
