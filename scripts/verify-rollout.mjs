import { execFile } from 'node:child_process';
import http from 'node:http';
import { setTimeout as sleep } from 'node:timers/promises';
import { promisify } from 'node:util';
import { fileURLToPath } from 'node:url';

const run = promisify(execFile);
const root = fileURLToPath(new URL('../', import.meta.url));
const { stdout: apiUrl } = await run('terraform', ['-chdir=infra/cluster', 'output', '-raw', 'api_url'], { cwd: root });
const kube = ['--kubeconfig=infra/cluster/kubeconfig', '-n', 'tiny-http'];
const kubectl = (...args) => run('kubectl', [...kube, ...args], { cwd: root });
const paths = [
  ['/health', '{"status":"ok"}'],
  ['/hello?name=Sid', '{"message":"Hello, Sid!"}'],
];
const oldPods = (await kubectl('get', 'pods', '-l', 'app=tiny-http', '-o', 'name')).stdout.trim().split(/\s+/);
if (oldPods.length !== 2) throw new Error('Start with both application replicas running.');
await kubectl('wait', '--for=condition=Ready', ...oldPods, '--timeout=30s');

const mode = process.argv[2] ?? '--restart';
if (!['--apply', '--restart'].includes(mode)) throw new Error('Use --apply or --restart.');

// Node's HTTP client issues one request per call. Count every timeout or reset.
function check(path, expected, agent) {
  return new Promise((resolve, reject) => {
    const request = http.get(new URL(path, apiUrl.trim()), {
      agent, signal: AbortSignal.timeout(2000),
    }, async response => {
      try {
        let body = '';
        for await (const chunk of response) body += chunk;
        if (response.statusCode !== 200 || body !== expected) {
          throw new Error(path + ' returned ' + response.statusCode + ' ' + body);
        }
        resolve();
      } catch (error) {
        reject(error);
      }
    });
    request.on('error', reject);
  });
}

let running = true;
let passed = 0;
let failed = 0;
async function traffic(path, expected, agent) {
  while (running) {
    try {
      await check(path, expected, agent);
      passed++;
    } catch (error) {
      if (++failed <= 5) console.error(path, error.message);
    }
    await sleep(40);
  }
}

const persistent = new http.Agent({ keepAlive: true, maxSockets: 2 });
const workers = paths.flatMap(([path, expected]) =>
  [persistent, false].map(agent => traffic(path, expected, agent)));
try {
  await sleep(1000);
  if (!passed || failed) throw new Error('Pre-rollout traffic check failed.');
  if (mode === '--apply') {
    await run('terraform', ['-chdir=infra/workloads', 'apply', '-input=false', '-auto-approve', '-no-color'], { cwd: root });
  } else {
    await kubectl('rollout', 'restart', 'deployment/tiny-http');
  }
  await kubectl('rollout', 'status', 'deployment/tiny-http', '--timeout=180s');
  // Also cover old keep-alive connections through the end of pod termination.
  await kubectl('wait', '--for=delete', ...oldPods, '--timeout=60s');
  await sleep(1000);
  const newPods = (await kubectl('get', 'pods', '-l', 'app=tiny-http', '-o', 'name')).stdout.trim().split(/\s+/);
  if (newPods.length !== 2 || newPods.some(pod => oldPods.includes(pod))) {
    throw new Error('Expected two replacement pods.');
  }
  await kubectl('wait', '--for=condition=Ready', ...newPods, '--timeout=10s');
  console.log('Replaced', oldPods.join(', '), 'with', newPods.join(', '));
} finally {
  running = false;
  await Promise.all(workers);
  persistent.destroy();
  console.log(`HTTP requests: ${passed} passed, ${failed} failed`);
}
if (failed) process.exitCode = 1;
